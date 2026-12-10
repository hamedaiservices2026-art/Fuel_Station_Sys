import { shiftClose, type pricing } from "@okten/domain";
import type {
  ClosedShiftInputs,
  CommandBase,
  CorrectionRequestWrite,
  CorrectionWrite,
  DraftWrite,
  GoLiveSetup,
  GoLiveWrite,
  JobLinkStore,
  JobLinkWrite,
  OpenJob,
  ShiftSetup,
  ShiftStore,
  ShiftWrite,
} from "./ports";
import { writeNotification, type PostgresStore } from "./postgres-store";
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
                (select nr.current from effective_nozzle_readings nr join shifts sh on sh.id = nr.shift_id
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
                (select b.dip from effective_tank_dips b join shifts sh on sh.id = b.shift_id
                  where b.tank_id = t.id and sh.ends_at <= $3 order by sh.ends_at desc limit 1),
                (select o.dip from opening_dips o where o.tank_id = t.id)) as opening
       from tanks t where t.org_id = $1 and t.station_id = $2 and t.active order by t.code`,
      [orgId, stationId, start],
    );
    // Receipts no closed shift counted, up to this shift's end: those in its hours, and late ones
    // confirmed after an early close of an earlier shift. Their time is moved into this shift.
    const receipts = await this.db.query<{ tankId: string; litres: number; at: Date }>(
      `select tank_id as "tankId", received_litres as litres, greatest(dip_after_at, $2) as at
       from uncounted_receipt_tanks where station_id = $1 and dip_after_at < $3`,
      [stationId, start, end],
    );
    const prices = await this.db.query<pricing.PriceRow>(
      `select product_id as "productId", price_halalas as "priceHalalas", valid_from as "validFrom" from product_prices where org_id = $1`,
      [orgId],
    );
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
        limits: await this.loadLimits(orgId),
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
      for (const n of write.notifications) await writeNotification(tx, write.orgId, n);
      await tx.query(
        "delete from shift_drafts where station_id = $1 and business_date = $2 and shift = $3",
        [write.stationId, write.businessDate, write.shift],
      );
    });
  }

  async findClosedShiftId(
    orgId: string,
    stationId: string,
    businessDate: string,
    shift: shiftClose.ShiftKind,
  ): Promise<string | null> {
    const { rows } = await this.db.query<{ id: string }>(
      "select id from shifts where org_id = $1 and station_id = $2 and business_date = $3 and shift = $4",
      [orgId, stationId, businessDate, shift],
    );
    return rows[0]?.id ?? null;
  }

  /** A closed shift rebuilt from its effective figures, as if it were being closed again. */
  async loadClosedShift(orgId: string, shiftId: string): Promise<ClosedShiftInputs | null> {
    const found = await this.db.query<{
      station_id: string;
      business_date: string;
      shift: shiftClose.ShiftKind;
      starts_at: Date;
      ends_at: Date;
      attendant_names: string[];
    }>(
      `select station_id, to_char(business_date, 'YYYY-MM-DD') as business_date, shift::text as shift,
              starts_at, ends_at, attendant_names
       from shifts where org_id = $1 and id = $2`,
      [orgId, shiftId],
    );
    const row = found.rows[0];
    if (!row) return null;
    const readings = await this.db.query<{
      nozzle_id: string;
      tank_id: string;
      previous: number;
      current: number;
      photo_path: string;
    }>(
      `select r.nozzle_id, n.tank_id, r.previous, r.current, r.photo_path
       from effective_nozzle_readings r join nozzles n on n.id = r.nozzle_id
       where r.shift_id = $1 order by n.pump_no, n.nozzle_no`,
      [shiftId],
    );
    const tanks = await this.db.query<{
      tank_id: string;
      product_id: string;
      capacity_litres: number;
      opening: number;
      received: number;
      dip: number;
    }>(
      `select b.tank_id, t.product_id, t.capacity_litres, b.opening, b.received, b.dip
       from effective_tank_dips b join tanks t on t.id = b.tank_id where b.shift_id = $1 order by t.code`,
      [shiftId],
    );
    const takings = await this.db.query<{ methodId: string; amountHalalas: string }>(
      `select method_id as "methodId", amount_halalas as "amountHalalas"
       from effective_shift_takings where shift_id = $1 and amount_halalas is not null`,
      [shiftId],
    );
    const prices = await this.db.query<{ productId: string; priceHalalas: number }>(
      `select product_id as "productId", price_halalas as "priceHalalas" from shift_prices where shift_id = $1`,
      [shiftId],
    );
    const start = row.starts_at;
    return {
      stationId: row.station_id,
      businessDate: row.business_date,
      shift: row.shift,
      calendar: await this.store.loadDayCalendar(orgId, row.station_id),
      inputs: {
        draft: {
          attendantNames: row.attendant_names,
          readings: readings.rows.map((r) => ({
            nozzleId: r.nozzle_id,
            current: r.current,
            photoPath: r.photo_path,
          })),
          dips: tanks.rows.map((t) => ({ tankId: t.tank_id, dip: t.dip })),
          takings: takings.rows.map((t) => ({
            methodId: t.methodId,
            amountHalalas: Number(t.amountHalalas),
          })),
        },
        context: {
          shiftId,
          start,
          end: row.ends_at,
          alreadyClosed: true,
          nozzles: readings.rows.map((r) => ({
            id: r.nozzle_id,
            tankId: r.tank_id,
            previous: r.previous,
          })),
          tanks: tanks.rows.map((t) => ({
            id: t.tank_id,
            productId: t.product_id,
            capacityLitres: t.capacity_litres,
            opening: t.opening,
          })),
          // What the shift received, already settled at close: counted once, inside its hours.
          receipts: tanks.rows
            .filter((t) => t.received > 0)
            .map((t) => ({ tankId: t.tank_id, litres: t.received, at: start })),
          prices: prices.rows.map((p) => ({ ...p, validFrom: start })),
          limits: await this.loadLimits(orgId),
        },
      },
    };
  }

  async commitCorrection(write: CorrectionWrite): Promise<"committed" | "conflict"> {
    const { record } = write;
    return this.inTransaction(write, async (tx) => {
      await tx.query(
        `insert into corrections (id, org_id, shift_id, next_shift_id, change, reason, figures, at, by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          record.id,
          write.orgId,
          record.shift.shiftId,
          record.next?.shiftId ?? null,
          JSON.stringify(record.change),
          record.reason,
          JSON.stringify({ shift: record.shift, next: record.next, handOver: record.handOver }),
          record.at,
          write.actor.profileId,
        ],
      );
      for (const v of write.values) {
        await tx.query(
          `insert into correction_values (org_id, correction_id, shift_id, kind, ref_id, value, at)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [write.orgId, record.id, v.shiftId, v.kind, v.refId, v.value, record.at],
        );
      }
      if (write.correctionRequestId) {
        await tx.query(
          "update correction_requests set correction_id = $1 where id = $2 and org_id = $3 and correction_id is null",
          [record.id, write.correctionRequestId, write.orgId],
        );
      }
      await insertMovements(tx, write);
      for (const n of write.notifications) await writeNotification(tx, write.orgId, n);
    });
  }

  async commitCorrectionRequest(write: CorrectionRequestWrite): Promise<"committed" | "conflict"> {
    return this.inTransaction(write, async (tx) => {
      await tx.query(
        `insert into correction_requests (id, org_id, shift_id, note, requested_by, requested_at)
         values ($1, $2, $3, $4, $5, now())`,
        [write.correctionRequestId, write.orgId, write.shiftId, write.note, write.actor.profileId],
      );
      for (const n of write.notifications) await writeNotification(tx, write.orgId, n);
    });
  }

  async saveDraft(write: DraftWrite): Promise<"committed" | "conflict"> {
    return this.inTransaction(write, async (tx) => {
      await tx.query(
        `insert into shift_drafts (station_id, business_date, shift, org_id, draft, saved_at, saved_by)
         values ($1, $2, $3, $4, $5, now(), $6)
         on conflict (station_id, business_date, shift)
         do update set draft = excluded.draft, saved_at = excluded.saved_at, saved_by = excluded.saved_by`,
        [
          write.stationId,
          write.businessDate,
          write.shift,
          write.orgId,
          JSON.stringify(write.draft),
          write.actor.profileId,
        ],
      );
    });
  }

  private async loadLimits(orgId: string): Promise<shiftClose.ShiftLimits> {
    const settings = await this.db.query<{ key: string; value: number }>(
      `select key, value from settings where org_id = $1
         and key in ('tank_variance_bp', 'tank_variance_min_litres', 'unusual_reading_litres')`,
      [orgId],
    );
    const setting = (key: string, fallback: number) =>
      Number(settings.rows.find((r) => r.key === key)?.value ?? fallback);
    const defaults = shiftClose.DEFAULT_SHIFT_LIMITS;
    return {
      tankVarianceBasisPoints: setting("tank_variance_bp", defaults.tankVarianceBasisPoints),
      tankVarianceMinLitres: setting("tank_variance_min_litres", defaults.tankVarianceMinLitres),
      unusualReadingLitres: setting("unusual_reading_litres", defaults.unusualReadingLitres),
    };
  }

  private inTransaction(write: CommandBase, fn: (tx: SqlClient) => Promise<void>) {
    return logAndRun(this.db, write, fn);
  }
}

/** Job links in Postgres: one active link per open carrier job. */
export class PostgresJobLinkStore implements JobLinkStore {
  constructor(private readonly db: SqlDatabase) {}

  async openJobOf(orgId: string, requestId: string): Promise<OpenJob | null> {
    const { rows } = await this.db.query<OpenJob>(
      `select j.id as "carrierJobId", j.carrier_id as "carrierId", r.status::text as status
       from carrier_jobs j join fuel_requests r on r.id = j.request_id
       where r.org_id = $1 and j.request_id = $2 and j.ended_at is null`,
      [orgId, requestId],
    );
    return rows[0] ?? null;
  }

  async commitJobLink(write: JobLinkWrite): Promise<"committed" | "conflict"> {
    return logAndRun(this.db, write, async (tx) => {
      await tx.query(
        "update job_links set revoked_at = now() where carrier_job_id = $1 and revoked_at is null",
        [write.carrierJobId],
      );
      await tx.query(
        "insert into job_links (org_id, carrier_job_id, token_hash) values ($1, $2, $3)",
        [write.orgId, write.carrierJobId, write.tokenHash],
      );
    });
  }
}

/** Log the command and run its writes in one transaction; "conflict" if the id was taken. */
export async function logAndRun(
  db: SqlDatabase,
  write: CommandBase,
  fn: (tx: SqlClient) => Promise<void>,
): Promise<"committed" | "conflict"> {
  try {
    await db.transaction(async (tx) => {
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
