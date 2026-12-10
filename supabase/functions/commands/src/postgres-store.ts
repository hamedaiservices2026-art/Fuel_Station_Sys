import { corrections, fuelRequest, type ledger, type regionOwnership } from "@okten/domain";
import type { NotificationIntent, Outcome, Store, StoredRequest, Write } from "./ports";
import { reviveDates, type SqlClient, type SqlDatabase } from "./sql";

type RequestEvent = fuelRequest.RequestEvent;

/** Thrown inside the transaction to roll it back when a request changed since it was loaded. */
class Conflict extends Error {}

/**
 * The Postgres Store adapter. A request is loaded by replaying its events (ADR 0010); the commit
 * appends events, refreshes the projection tables from them, and writes movements, notifications
 * and the command's answer in one transaction.
 */
export class PostgresStore implements Store {
  constructor(
    private readonly db: SqlDatabase,
    private readonly clock: { now(): Date },
  ) {}

  async findOutcome(commandId: string): Promise<Outcome | null> {
    const { rows } = await this.db.query<{ outcome: Outcome }>(
      "select outcome from command_log where command_id = $1",
      [commandId],
    );
    return rows[0]?.outcome ?? null;
  }

  async loadRequest(orgId: string, requestId: string): Promise<StoredRequest | null> {
    const { rows } = await this.db.query<{ data: unknown }>(
      "select data from request_events where org_id = $1 and request_id = $2 order by seq",
      [orgId, requestId],
    );
    if (rows.length === 0) return null;
    let request: fuelRequest.FuelRequest | null = null;
    for (const row of rows)
      request = fuelRequest.evolve(request, reviveDates<RequestEvent>(row.data));
    return { request: request as fuelRequest.FuelRequest, version: rows.length };
  }

  async loadStation(
    orgId: string,
    stationId: string,
  ): Promise<fuelRequest.StationFacts | undefined> {
    const { rows } = await this.db.query<{
      id: string;
      region_id: string;
      qr_code: string;
      terminal_id: string;
      tanks: fuelRequest.TankFacts[] | null;
    }>(
      `select s.id, s.region_id, s.qr_code, s.terminal_id,
              (select json_agg(json_build_object('id', t.id, 'productId', t.product_id, 'capacityLitres', t.capacity_litres))
                 from tanks t where t.station_id = s.id and t.active) as tanks
       from stations s where s.org_id = $1 and s.id = $2 and s.active`,
      [orgId, stationId],
    );
    const row = rows[0];
    if (!row) return undefined;
    return {
      id: row.id,
      regionId: row.region_id,
      qrCode: row.qr_code,
      terminalId: row.terminal_id,
      tanks: row.tanks ?? [],
    };
  }

  async loadDriver(orgId: string, profileId: string): Promise<fuelRequest.DriverFacts | undefined> {
    const { rows } = await this.db.query<fuelRequest.DriverFacts>(
      `select id, carrier_id as "carrierId", full_name as "fullName", coalesce(phone, '') as mobile, active
       from profiles where org_id = $1 and id = $2 and role = 'driver'`,
      [orgId, profileId],
    );
    return rows[0];
  }

  async stationOfTank(orgId: string, tankId: string): Promise<string | undefined> {
    const { rows } = await this.db.query<{ station_id: string }>(
      "select station_id from tanks where org_id = $1 and id = $2",
      [orgId, tankId],
    );
    return rows[0]?.station_id;
  }

  async loadRegionOwners(orgId: string): Promise<regionOwnership.RegionOwnerRow[]> {
    const { rows } = await this.db.query<regionOwnership.RegionOwnerRow>(
      `select region_id as "regionId", profile_id as "profileId", to_char(from_date, 'YYYY-MM-DD') as "fromDate",
              to_char(to_date, 'YYYY-MM-DD') as "toDate", is_cover as "isCover"
       from region_owners where org_id = $1`,
      [orgId],
    );
    return rows;
  }

  async loadRequestLimits(orgId: string): Promise<fuelRequest.RequestLimits> {
    const { rows } = await this.db.query<{ key: string; value: number }>(
      "select key, value from settings where org_id = $1 and key in ('capacity_tolerance_litres', 'delivery_variance_bp', 'due_hours')",
      [orgId],
    );
    const setting = (key: string, fallback: number) =>
      Number(rows.find((r) => r.key === key)?.value ?? fallback);
    const defaults = fuelRequest.DEFAULT_REQUEST_LIMITS;
    return {
      capacityToleranceLitres: setting(
        "capacity_tolerance_litres",
        defaults.capacityToleranceLitres,
      ),
      deliveryVarianceBasisPoints: setting(
        "delivery_variance_bp",
        defaults.deliveryVarianceBasisPoints,
      ),
      dueHours: setting("due_hours", defaults.dueHours),
    };
  }

  async loadDayCalendar(orgId: string, stationId: string): Promise<ledger.DayCalendar> {
    const { rows } = await this.db.query<{ morning_start: string; locked: string[] | null }>(
      `select to_char(s.morning_start, 'HH24:MI') as morning_start,
              (select array_agg(to_char(l.business_date, 'YYYY-MM-DD')) from day_locks l
                where l.org_id = s.org_id and (l.station_id is null or l.station_id = s.id)) as locked
       from stations s where s.org_id = $1 and s.id = $2`,
      [orgId, stationId],
    );
    const morningStart = rows[0]?.morning_start ?? "06:00";
    return {
      morningStart,
      lockedDays: new Set(rows[0]?.locked ?? []),
      lockedThrough: corrections.lockedThrough(this.clock.now(), morningStart),
    };
  }

  async recordRefusal(
    write: Omit<Write, "requests" | "movements" | "notifications">,
  ): Promise<void> {
    await this.db.query(
      `insert into command_log (command_id, org_id, type, actor, issued_at, device_id, outcome)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict (command_id) do nothing`,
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
  }

  async commit(write: Write): Promise<"committed" | "conflict"> {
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
        for (const entry of write.requests) await writeRequest(tx, write, entry);
        for (const m of write.movements) await writeMovement(tx, write, m);
        for (const n of write.notifications) await writeNotification(tx, write.orgId, n);
      });
      return "committed";
    } catch (error) {
      // 23505: a concurrent create of the same request or command id.
      if (error instanceof Conflict || (error as { code?: string }).code === "23505")
        return "conflict";
      throw error;
    }
  }
}

async function writeRequest(tx: SqlClient, write: Write, entry: Write["requests"][number]) {
  const { before, after, events } = entry;
  if (before) {
    const locked = await tx.query<{ version: number }>(
      "select version from fuel_requests where id = $1 for update",
      [after.id],
    );
    if (locked.rows[0]?.version !== before.version) throw new Conflict();
  }
  const version = (before?.version ?? 0) + events.length;
  await tx.query(
    `insert into fuel_requests (id, org_id, kind, station_id, delivery_station_id, customer_name, product_id, requested_litres,
       needed_by, notes, status, owner_id, carrier_id, assigned_at, due_at, delivered_at, reason, review_note, version, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
     on conflict (id) do update set
       station_id = excluded.station_id, delivery_station_id = excluded.delivery_station_id, status = excluded.status,
       owner_id = excluded.owner_id, carrier_id = excluded.carrier_id, assigned_at = excluded.assigned_at,
       due_at = excluded.due_at, delivered_at = excluded.delivered_at, reason = excluded.reason,
       review_note = excluded.review_note, version = excluded.version`,
    [
      after.id,
      write.orgId,
      after.kind,
      after.stationId,
      after.deliveryStationId,
      after.customerName,
      after.productId,
      after.requestedLitres,
      after.neededBy,
      after.notes,
      after.status,
      after.ownerId,
      after.job?.carrierId ?? null,
      after.assignedAt,
      after.dueAt,
      after.deliveredAt,
      after.reason,
      after.reviewNote,
      version,
      write.actor.profileId,
    ],
  );
  let seq = before?.version ?? 0;
  for (const event of events) {
    seq++;
    await tx.query(
      `insert into request_events (org_id, request_id, seq, type, at, by_kind, by_profile_id, data, command_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        write.orgId,
        after.id,
        seq,
        event.type,
        event.at,
        event.by.kind,
        write.actor.profileId,
        JSON.stringify(event),
        write.commandId,
      ],
    );
    await project(tx, write, after, event);
  }
}

/** Keep the booking, carrier job and receipt tables in step with one event. */
async function project(
  tx: SqlClient,
  write: Write,
  request: fuelRequest.FuelRequest,
  event: RequestEvent,
) {
  const openJob = "request_id = $1 and ended_at is null";
  const endJob = (why: string) =>
    tx.query(`update carrier_jobs set ended = $2, ended_at = $3 where ${openJob}`, [
      request.id,
      why,
      event.at,
    ]);
  const newBooking = (booking: fuelRequest.AramcoBooking) =>
    tx.query(
      `insert into aramco_bookings (id, org_id, request_id, booking_no, rad_no, terminal_id, slot_at, booked_litres, proof_path, created_by)
       values (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        write.orgId,
        request.id,
        booking.bookingNo,
        booking.radNo,
        booking.terminalId,
        booking.slotAt,
        booking.bookedLitres,
        booking.proofPath,
        write.actor.profileId,
      ],
    );
  const newJob = (carrierId: string, dueAt: Date) =>
    tx.query(
      `insert into carrier_jobs (id, org_id, request_id, carrier_id, assigned_at, due_at)
       values (gen_random_uuid(), $1, $2, $3, $4, $5)`,
      [write.orgId, request.id, carrierId, event.at, dueAt],
    );
  const supersedeBooking = () =>
    tx.query(
      "update aramco_bookings set superseded_at = $2 where request_id = $1 and superseded_at is null",
      [request.id, event.at],
    );

  switch (event.type) {
    case "Booked":
      await supersedeBooking();
      await newBooking(event.booking);
      await newJob(event.carrierId, event.dueAt);
      break;
    case "ExternalDeliveryBooked":
      await newBooking(event.booking);
      await newJob(event.carrierId, event.dueAt);
      break;
    case "CarrierSwapped":
      await endJob("swapped");
      await newJob(event.carrierId, event.dueAt);
      break;
    case "CarrierAccepted":
      await tx.query(
        `update carrier_jobs set responded_at = $2, response = 'accepted', driver_name = $3, plate = $4, driver_mobile = $5,
           driver_id = $6 where ${openJob}`,
        [
          request.id,
          event.at,
          event.driverName,
          event.plate,
          event.driverMobile,
          event.driverId ?? null,
        ],
      );
      break;
    case "DriverAssigned":
      // The old driver's Job links stop working: the job now belongs to the new driver.
      await tx.query(
        `update job_links set revoked_at = $2 where revoked_at is null
           and carrier_job_id in (select id from carrier_jobs where ${openJob})`,
        [request.id, event.at],
      );
      await tx.query(
        `update carrier_jobs set driver_id = $2, driver_name = $3, plate = $4, driver_mobile = $5 where ${openJob}`,
        [request.id, event.driverId, event.driverName, event.plate, event.driverMobile],
      );
      break;
    case "CarrierRejected":
      await tx.query(
        `update carrier_jobs set responded_at = $2, response = 'rejected', ended = 'rejected', ended_at = $2 where ${openJob}`,
        [request.id, event.at],
      );
      break;
    case "Loaded":
      await tx.query(`update carrier_jobs set loaded_litres = $2 where ${openJob}`, [
        request.id,
        event.loadedLitres,
      ]);
      break;
    case "QrChecked":
    case "QrSkipped":
      await tx.query(`update carrier_jobs set qr = $2 where ${openJob}`, [
        request.id,
        event.type === "QrChecked" ? "checked" : "skipped",
      ]);
      break;
    case "Delivered":
      await tx.query(
        `update carrier_jobs set delivered_litres = $2, delivered_at = $3, delivery_note_path = $4 where ${openJob}`,
        [request.id, event.deliveredLitres, event.at, event.deliveryNotePath],
      );
      if (request.kind === "external") await endJob("delivered");
      break;
    case "NotDelivered":
      await tx.query(
        `update carrier_jobs set not_delivered_reason = $2, not_delivered_note = $3, ended = 'not_delivered', ended_at = $4 where ${openJob}`,
        [request.id, event.reason, event.note, event.at],
      );
      break;
    case "Rebooked":
      await supersedeBooking();
      break;
    case "Cancelled":
      await endJob("cancelled");
      break;
    case "ReceiptConfirmed": {
      const receiptId = await tx.query<{ id: string }>(
        `insert into receipts (id, org_id, request_id, received_litres, delivery_variance, dip_after_at, confirmed_at, confirmed_by)
         values (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7) returning id`,
        [
          write.orgId,
          request.id,
          event.receipt.receivedLitres,
          event.receipt.deliveryVariance,
          event.receipt.dipAfterAt,
          event.at,
          write.actor.profileId,
        ],
      );
      for (const tank of event.receipt.tanks) {
        await tx.query(
          `insert into receipt_tanks (org_id, receipt_id, tank_id, dip_before, dip_after, received_litres) values ($1, $2, $3, $4, $5, $6)`,
          [
            write.orgId,
            receiptId.rows[0]?.id,
            tank.tankId,
            tank.dipBefore,
            tank.dipAfter,
            tank.receivedLitres,
          ],
        );
      }
      await endJob("delivered");
      break;
    }
    default:
      break;
  }
}

async function writeMovement(tx: SqlClient, write: Write, m: Write["movements"][number]) {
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

/** Turn an audience into one notification row per active profile. */
export async function writeNotification(tx: SqlClient, orgId: string, n: NotificationIntent) {
  const insert = `insert into notifications (org_id, profile_id, kind, ref) select $1, p.id, $2, $3 from profiles p where p.org_id = $1 and p.active and `;
  const a = n.audience;
  switch (a.kind) {
    case "station":
      return tx.query(`${insert} p.role = 'station_supervisor' and p.station_id = $4`, [
        orgId,
        n.kind,
        n.ref,
        a.stationId,
      ]);
    case "carrier":
      return tx.query(`${insert} p.role = 'dispatcher' and p.carrier_id = $4`, [
        orgId,
        n.kind,
        n.ref,
        a.carrierId,
      ]);
    case "profile":
      return tx.query(`${insert} p.id = $4`, [orgId, n.kind, n.ref, a.profileId]);
    case "management":
      return tx.query(`${insert} p.role = 'management'`, [orgId, n.kind, n.ref]);
    case "region_owner":
      return tx.query(
        `${insert} p.id = (select app.region_owner(s.region_id) from stations s where s.id = $4)`,
        [orgId, n.kind, n.ref, a.stationId],
      );
  }
}
