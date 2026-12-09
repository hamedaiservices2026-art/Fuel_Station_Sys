import { shiftClose, type pricing } from "@okten/domain";
import type { GoLiveSetup, GoLiveWrite, ShiftSetup, ShiftStore, ShiftWrite } from "./ports";
import type { PostgresStore } from "./postgres-store";
import type { SqlClient, SqlDatabase } from "./sql";

class Conflict extends Error {}

/** The shift side of the Postgres store: loads what a close needs and writes a closed shift at once. */
export class PostgresShiftStore implements ShiftStore {
  constructor(
    private readonly db: SqlDatabase,
    private readonly store: PostgresStore,
  ) {}

  async loadShiftSetup(
    orgId: string,
    stationId: string,
    businessDate: string,
    shift: shiftClose.ShiftKind,
    shiftId: string,
  ): Promise<ShiftSetup | null> {
    const station = await this.db.query<{
      region_id: string;
      morning_start: string;
      night_start: string;
      go_live_at: Date | null;
    }>(
      `select s.region_id, to_char(s.morning_start, 'HH24:MI') as morning_start, to_char(s.night_start, 'HH24:MI') as night_start,
              g.at as go_live_at
       from stations s left join station_go_live g on g.station_id = s.id
       where s.org_id = $1 and s.id = $2`,
      [orgId, stationId],
    );
    const row = station.rows[0];
    if (!row) return null;
    const times = { morningStart: row.morning_start, nightStart: row.night_start };
    const { start, end } = shiftClose.shiftHours(businessDate, shift, times);

    const nozzles = await this.db.query<{ id: string; tank_id: string; previous: number | null }>(
      `select n.id, n.tank_id,
              coalesce(
                (select nr.current from nozzle_readings nr join shifts sh on sh.id = nr.shift_id
                  where nr.nozzle_id = n.id and sh.ends_at <= $3 order by sh.ends_at desc limit 1),
                (select o.reading from opening_readings o where o.nozzle_id = n.id)) as previous
       from nozzles n where n.org_id = $1 and n.station_id = $2 and n.active order by n.pump_no, n.nozzle_no`,
      [orgId, stationId, start],
    );
    const tanks = await this.db.query<{
      id: string;
      product_id: string;
      capacity_litres: number;
      opening: number | null;
    }>(
      `select t.id, t.product_id, t.capacity_litres,
              coalesce(
                (select b.dip from tank_shift_balances b join shifts sh on sh.id = b.shift_id
                  where b.tank_id = t.id and sh.ends_at <= $3 order by sh.ends_at desc limit 1),
                (select o.dip from opening_dips o where o.tank_id = t.id)) as opening
       from tanks t where t.org_id = $1 and t.station_id = $2 and t.active order by t.code`,
      [orgId, stationId, start],
    );
    const receipts = await this.db.query<{ tankId: string; litres: number; at: Date }>(
      `select rt.tank_id as "tankId", rt.received_litres as litres, r.dip_after_at as at
       from receipt_tanks rt join receipts r on r.id = rt.receipt_id join tanks t on t.id = rt.tank_id
       where t.station_id = $1 and r.dip_after_at >= $2 and r.dip_after_at < $3`,
      [stationId, start, end],
    );
    const prices = await this.db.query<pricing.PriceRow>(
      `select product_id as "productId", price_halalas as "priceHalalas", valid_from as "validFrom" from product_prices where org_id = $1`,
      [orgId],
    );
    const settings = await this.db.query<{ key: string; value: number }>(
      `select key, value from settings where org_id = $1
         and key in ('tank_variance_bp', 'tank_variance_min_litres', 'unusual_reading_litres')`,
      [orgId],
    );
    const setting = (key: string, fallback: number) =>
      Number(settings.rows.find((r) => r.key === key)?.value ?? fallback);
    const closed = await this.db.query<{ business_date: string; shift: string }>(
      `select to_char(business_date, 'YYYY-MM-DD') as business_date, shift::text from shifts
       where station_id = $1 and ((business_date = $2 and shift = $3) or (business_date = $4 and shift = $5))`,
      [
        stationId,
        businessDate,
        shift,
        ...Object.values(shiftClose.previousShift(businessDate, shift)),
      ],
    );
    const prev = shiftClose.previousShift(businessDate, shift);
    const prevHours = shiftClose.shiftHours(prev.businessDate, prev.shift, times);
    const isClosed = (date: string, kind: string) =>
      closed.rows.some((r) => r.business_date === date && r.shift === kind);
    const defaults = shiftClose.DEFAULT_SHIFT_LIMITS;

    return {
      context: {
        shiftId,
        start,
        end,
        alreadyClosed: isClosed(businessDate, shift),
        nozzles: nozzles.rows.flatMap((n) =>
          n.previous === null ? [] : [{ id: n.id, tankId: n.tank_id, previous: n.previous }],
        ),
        tanks: tanks.rows.map((t) => ({
          id: t.id,
          productId: t.product_id,
          capacityLitres: t.capacity_litres,
          opening: t.opening ?? 0,
        })),
        receipts: receipts.rows,
        prices: prices.rows,
        limits: {
          tankVarianceBasisPoints: setting("tank_variance_bp", defaults.tankVarianceBasisPoints),
          tankVarianceMinLitres: setting(
            "tank_variance_min_litres",
            defaults.tankVarianceMinLitres,
          ),
          unusualReadingLitres: setting("unusual_reading_litres", defaults.unusualReadingLitres),
        },
      },
      goLiveAt: row.go_live_at,
      nozzlesWithoutOpening: nozzles.rows.filter((n) => n.previous === null).map((n) => n.id),
      previousShiftOpen:
        row.go_live_at !== null &&
        prevHours.start >= row.go_live_at &&
        !isClosed(prev.businessDate, prev.shift),
      regionId: row.region_id,
      calendar: await this.store.loadDayCalendar(orgId, stationId),
    };
  }

  async loadGoLiveSetup(orgId: string, stationId: string, at: Date): Promise<GoLiveSetup | null> {
    const station = await this.db.query<{ live: boolean }>(
      "select exists (select 1 from station_go_live g where g.station_id = s.id) as live from stations s where s.org_id = $1 and s.id = $2",
      [orgId, stationId],
    );
    const row = station.rows[0];
    if (!row) return null;
    const nozzles = await this.db.query<{ id: string }>(
      "select id from nozzles where station_id = $1 and active",
      [stationId],
    );
    const tanks = await this.db.query<{ id: string; capacityLitres: number; stock: number }>(
      `select t.id, t.capacity_litres as "capacityLitres", coalesce(sum(m.litres), 0)::int as stock
       from tanks t left join stock_movements m on m.tank_id = t.id
       where t.station_id = $1 and t.active group by t.id`,
      [stationId],
    );
    return {
      context: { at, alreadyLive: row.live, nozzles: nozzles.rows, tanks: tanks.rows },
      calendar: await this.store.loadDayCalendar(orgId, stationId),
    };
  }

  async commitGoLive(write: GoLiveWrite): Promise<"committed" | "conflict"> {
    return this.inTransaction(write, async (tx) => {
      await tx.query(
        "insert into station_go_live (station_id, org_id, at, by) values ($1, $2, $3, $4)",
        [write.stationId, write.orgId, write.at, write.actor.profileId],
      );
      for (const r of write.input.readings) {
        await tx.query(
          "insert into opening_readings (station_id, nozzle_id, org_id, reading) values ($1, $2, $3, $4)",
          [write.stationId, r.nozzleId, write.orgId, r.reading],
        );
      }
      for (const d of write.input.dips) {
        await tx.query(
          "insert into opening_dips (station_id, tank_id, org_id, dip) values ($1, $2, $3, $4)",
          [write.stationId, d.tankId, write.orgId, d.dip],
        );
      }
      await insertMovements(tx, write);
    });
  }

  async commitShift(write: ShiftWrite): Promise<"committed" | "conflict"> {
    const { closed, context, draft } = write;
    return this.inTransaction(write, async (tx) => {
      await tx.query(
        `insert into shifts (id, org_id, station_id, business_date, shift, starts_at, ends_at, attendant_names, supervisor_id,
           closed_at, closed_by, flags)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now(), $9, $10)`,
        [
          context.shiftId,
          write.orgId,
          write.stationId,
          write.businessDate,
          write.shift,
          context.start,
          context.end,
          draft.attendantNames,
          write.actor.profileId,
          JSON.stringify({
            unusualNozzles: closed.nozzles.filter((n) => n.unusual).map((n) => n.nozzleId),
            redTanks: closed.tanks.filter((t) => t.red).map((t) => t.tankId),
            cashGap: closed.money.cashGapHalalas !== 0,
          }),
        ],
      );
      for (const n of closed.nozzles) {
        const photo = draft.readings.find((r) => r.nozzleId === n.nozzleId)?.photoPath;
        await tx.query(
          `insert into nozzle_readings (org_id, shift_id, nozzle_id, previous, current, photo_path, unusual)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [write.orgId, context.shiftId, n.nozzleId, n.previous, n.current, photo, n.unusual],
        );
      }
      for (const t of closed.tanks) {
        await tx.query(
          `insert into tank_shift_balances (org_id, shift_id, tank_id, opening, received, dispensed, book, dip, variance, variance_bp, red)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            write.orgId,
            context.shiftId,
            t.tankId,
            t.opening,
            t.received,
            t.dispensed,
            t.book,
            t.dip,
            t.stockVariance,
            t.varianceBasisPoints,
            t.red,
          ],
        );
      }
      const m = closed.money;
      await tx.query(
        `insert into shift_money (shift_id, org_id, nozzle_sales_halalas, net_halalas, vat_halalas, takings_halalas, cash_gap_halalas)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [
          context.shiftId,
          write.orgId,
          m.nozzleSalesHalalas,
          m.netHalalas,
          m.vatHalalas,
          m.takingsHalalas,
          m.cashGapHalalas,
        ],
      );
      const pricesByProduct = new Map<string, number>();
      for (const n of closed.nozzles) {
        const productId = context.tanks.find((t) => t.id === n.tankId)?.productId;
        if (productId && n.priceHalalas !== null) pricesByProduct.set(productId, n.priceHalalas);
      }
      for (const [productId, price] of pricesByProduct) {
        await tx.query(
          "insert into shift_prices (shift_id, product_id, org_id, price_halalas) values ($1, $2, $3, $4)",
          [context.shiftId, productId, write.orgId, price],
        );
      }
      for (const t of draft.takings) {
        await tx.query(
          "insert into shift_takings (org_id, shift_id, method_id, amount_halalas) values ($1, $2, $3, $4)",
          [write.orgId, context.shiftId, t.methodId, t.amountHalalas],
        );
      }
      await insertMovements(tx, write);
      for (const n of write.notifications) {
        const insert = `insert into notifications (org_id, profile_id, kind, ref) select $1, p.id, $2, $3 from profiles p where p.org_id = $1 and p.active and `;
        if (n.audience.kind === "management")
          await tx.query(`${insert} p.role = 'management'`, [write.orgId, n.kind, n.ref]);
        if (n.audience.kind === "region_owner") {
          await tx.query(
            `${insert} p.id = (select app.region_owner(s.region_id) from stations s where s.id = $4)`,
            [write.orgId, n.kind, n.ref, n.audience.stationId],
          );
        }
      }
    });
  }

  private async inTransaction(
    write: Pick<
      ShiftWrite,
      "commandId" | "orgId" | "type" | "actor" | "issuedAt" | "deviceId" | "outcome"
    >,
    fn: (tx: SqlClient) => Promise<void>,
  ): Promise<"committed" | "conflict"> {
    try {
      await this.db.transaction(async (tx) => {
        const logged = await tx.query(
          `insert into command_log (command_id, org_id, type, actor, issued_at, device_id, outcome)
           values ($1, $2, $3, $4, $5, $6, $7) on conflict (command_id) do nothing returning command_id`,
          [
            write.commandId,
            write.orgId,
            write.type,
            JSON.stringify(write.actor),
            write.issuedAt,
            write.deviceId,
            JSON.stringify(write.outcome),
          ],
        );
        if (logged.rows.length === 0) throw new Conflict();
        await fn(tx);
      });
      return "committed";
    } catch (error) {
      if (error instanceof Conflict || (error as { code?: string }).code === "23505")
        return "conflict";
      throw error;
    }
  }
}

async function insertMovements(
  tx: SqlClient,
  write: Pick<ShiftWrite, "orgId" | "actor" | "deviceId" | "movements">,
) {
  for (const m of write.movements) {
    await tx.query(
      `insert into stock_movements (id, org_id, station_id, tank_id, type, litres, at, business_date, posted_date,
         source_table, source_id, created_by, device_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        m.id,
        write.orgId,
        m.stationId,
        m.tankId,
        m.type,
        m.litres,
        m.at,
        m.businessDay,
        m.postedDay,
        m.sourceTable,
        m.sourceId,
        write.actor.profileId,
        write.deviceId,
      ],
    );
  }
}
