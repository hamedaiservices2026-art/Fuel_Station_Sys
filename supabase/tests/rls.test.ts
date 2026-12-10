import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { regionOwnership } from "@okten/domain";
import { as, DATABASE_URL, freshDatabase, ids } from "./db";

describe.skipIf(!DATABASE_URL)("database: migrations, constraints and row-level security", () => {
  let pool: pg.Pool;
  const r1 = randomUUID(); // OKT-001, with Carrier A
  const r3 = randomUUID(); // OKT-003, no carrier yet
  const shift1 = randomUUID();

  beforeAll(async () => {
    pool = await freshDatabase("okten_rls_test");
    // Operational rows are written by the gateway; here the superuser stands in for it.
    await pool.query(
      `insert into fuel_requests (id, org_id, kind, station_id, delivery_station_id, product_id, requested_litres, status, owner_id)
       values ($1, $3, 'station', $4, $4, $6, 32000, 'assigned', $7),
              ($2, $3, 'station', $5, $5, $6, 32000, 'new', null)`,
      [
        r1,
        r3,
        ids.org,
        ids.stations.okt001,
        ids.stations.okt003,
        ids.products.p95,
        ids.users.msEast,
      ],
    );
    await pool.query(
      `insert into carrier_jobs (id, org_id, request_id, carrier_id, assigned_at, due_at)
       values ($1, $2, $3, $4, now(), now() + interval '14 hours')`,
      [randomUUID(), ids.org, r1, ids.carriers.a],
    );
    await pool.query(
      `insert into shifts (id, org_id, station_id, business_date, shift, starts_at, ends_at, closed_at, closed_by)
       values ($1, $2, $3, '2026-12-09', 'morning', '2026-12-09T06:00+03', '2026-12-09T18:00+03', now(), $4)`,
      [shift1, ids.org, ids.stations.okt001, ids.users.st001],
    );
    await pool.query(
      `insert into shift_money (shift_id, org_id, nozzle_sales_halalas, net_halalas, vat_halalas, takings_halalas, cash_gap_halalas)
       values ($1, $2, 1935500, 1683043, 252457, 1935000, -500)`,
      [shift1, ids.org],
    );
  });

  afterAll(async () => {
    await pool?.end();
  });

  const count = (client: pg.PoolClient, sql: string, params: unknown[] = []) =>
    client.query(sql, params).then((r) => r.rows.length);

  describe("fuel requests", () => {
    it("shows a station supervisor only their station's requests", async () => {
      expect(
        await as(pool, ids.users.st001, (c) =>
          c.query("select id from fuel_requests").then((r) => r.rows),
        ),
      ).toEqual([{ id: r1 }]);
      expect(await as(pool, ids.users.st002, (c) => count(c, "select id from fuel_requests"))).toBe(
        0,
      );
    });

    it("shows a carrier only the requests given to it", async () => {
      expect(await as(pool, ids.users.carA, (c) => count(c, "select id from fuel_requests"))).toBe(
        1,
      );
      expect(await as(pool, ids.users.carB, (c) => count(c, "select id from fuel_requests"))).toBe(
        0,
      );
      expect(await as(pool, ids.users.carB, (c) => count(c, "select id from carrier_jobs"))).toBe(
        0,
      );
    });

    it("shows movement supervisors and Management every request", async () => {
      expect(
        await as(pool, ids.users.msCentral, (c) => count(c, "select id from fuel_requests")),
      ).toBe(2);
      expect(await as(pool, ids.users.admin, (c) => count(c, "select id from fuel_requests"))).toBe(
        2,
      );
    });

    it("lets nobody but the gateway write a request", async () => {
      for (const user of [ids.users.st001, ids.users.msEast, ids.users.admin, ids.users.carA]) {
        await expect(
          as(pool, user, (c) =>
            c.query("update fuel_requests set status = 'cancelled' where id = $1", [r1]),
          ),
        ).rejects.toThrow(/permission denied/);
      }
    });

    it("shows anonymous callers nothing", async () => {
      await expect(as(pool, null, (c) => c.query("select id from fuel_requests"))).rejects.toThrow(
        /permission denied/,
      );
    });
  });

  describe("stock and shifts", () => {
    it("shows a station supervisor only their station's stock", async () => {
      const stations = await as(pool, ids.users.st001, (c) =>
        c
          .query("select distinct station_id from tank_stock")
          .then((r) => r.rows.map((row) => row.station_id)),
      );
      expect(stations).toEqual([ids.stations.okt001]);
    });

    it("hides a closed shift's SAR from the station supervisor, but not its litres", async () => {
      expect(await as(pool, ids.users.st001, (c) => count(c, "select * from shifts"))).toBe(1);
      expect(await as(pool, ids.users.st001, (c) => count(c, "select * from shift_money"))).toBe(0);
      expect(await as(pool, ids.users.msEast, (c) => count(c, "select * from shift_money"))).toBe(
        1,
      );
    });

    it("keeps stock movements append-only, even for the gateway", async () => {
      await expect(pool.query("update stock_movements set litres = 0")).rejects.toThrow(
        /append-only/,
      );
      await expect(pool.query("delete from stock_movements")).rejects.toThrow(/append-only/);
    });

    it("refuses a sale movement that adds stock", async () => {
      await expect(
        pool.query(
          `insert into stock_movements (id, org_id, station_id, tank_id, type, litres, at, business_date, posted_date, source_table, source_id)
           values ($1, $2, $3, $4, 'sale', 100, now(), '2026-12-09', '2026-12-09', 'test', $1)`,
          [randomUUID(), ids.org, ids.stations.okt001, ids.tanks.okt001_95],
        ),
      ).rejects.toThrow(/check constraint/);
    });

    it("refuses a movement on a tank of another station", async () => {
      await expect(
        pool.query(
          `insert into stock_movements (id, org_id, station_id, tank_id, type, litres, at, business_date, posted_date, source_table, source_id)
           values ($1, $2, $3, $4, 'adjustment', 1, now(), '2026-12-09', '2026-12-09', 'test', $1)`,
          [randomUUID(), ids.org, ids.stations.okt001, ids.tanks.okt003_95],
        ),
      ).rejects.toThrow(/foreign key/);
    });

    it("allows one closed shift per station per shift", async () => {
      await expect(
        pool.query(
          `insert into shifts (id, org_id, station_id, business_date, shift, starts_at, ends_at, closed_at, closed_by)
           values ($1, $2, $3, '2026-12-09', 'morning', '2026-12-09T06:00+03', '2026-12-09T18:00+03', now(), $4)`,
          [randomUUID(), ids.org, ids.stations.okt001, ids.users.st001],
        ),
      ).rejects.toThrow(/duplicate key/);
    });
  });

  describe("settings", () => {
    it("lets Management edit settings and keeps an audit trail", async () => {
      const audited = await as(pool, ids.users.admin, async (c) => {
        await c.query("update tanks set capacity_litres = 45000 where id = $1", [
          ids.tanks.okt001_95,
        ]);
        return c
          .query(
            "select action, user_id from audit_log where table_name = 'tanks' and row_id = $1 and action = 'update'",
            [ids.tanks.okt001_95],
          )
          .then((r) => r.rows);
      });
      expect(audited).toEqual([{ action: "update", user_id: ids.users.admin }]);
    });

    it("silently changes nothing when anyone else edits settings", async () => {
      for (const user of [ids.users.msEast, ids.users.st001, ids.users.carA]) {
        const updated = await as(pool, user, (c) =>
          c
            .query("update tanks set capacity_litres = 1 where id = $1", [ids.tanks.okt001_95])
            .then((r) => r.rowCount),
        );
        expect(updated).toBe(0);
      }
    });

    it("lets Management set up a new station from the settings screens, and no one else", async () => {
      const setUp = (user: string) =>
        as(pool, user, async (c) => {
          const station = await c.query(
            `insert into stations (org_id, code, name_ar, name_en, region_id, terminal_id, qr_code)
             values ($1, 'OKT-009', 'محطة', 'Station 9', $2, $3, 'QR-OKT-009') returning id`,
            [ids.org, ids.regions.east, ids.terminal],
          );
          const stationId = station.rows[0].id as string;
          const tank = await c.query(
            `insert into tanks (org_id, station_id, product_id, code, capacity_litres)
             values ($1, $2, $3, 'T1', 30000) returning id`,
            [ids.org, stationId, ids.products.p95],
          );
          await c.query(
            `insert into nozzles (org_id, station_id, tank_id, pump_no, nozzle_no)
             values ($1, $2, $3, 1, 1)`,
            [ids.org, stationId, tank.rows[0].id],
          );
          await c.query(
            `insert into product_prices (org_id, product_id, price_halalas, valid_from)
             values ($1, $2, 240, now() + interval '1 day')`,
            [ids.org, ids.products.p95],
          );
          return "done";
        });
      expect(await setUp(ids.users.admin)).toBe("done");
      await expect(setUp(ids.users.st001)).rejects.toThrow(/row-level security/);
    });

    it("lets everyone in the organization read settings", async () => {
      expect(await as(pool, ids.users.carA, (c) => count(c, "select id from stations"))).toBe(3);
    });
  });

  describe("notifications", () => {
    it("lets a user mark their own notifications read, and no one else's", async () => {
      const mine = randomUUID();
      const theirs = randomUUID();
      await pool.query(
        `insert into notifications (id, org_id, profile_id, kind) values ($1, $3, $4, 'test'), ($2, $3, $5, 'test')`,
        [mine, theirs, ids.org, ids.users.st001, ids.users.st002],
      );
      const changed = await as(pool, ids.users.st001, async (c) => {
        const a = await c.query("update notifications set read_at = now() where id = $1", [mine]);
        const b = await c.query("update notifications set read_at = now() where id = $1", [theirs]);
        return [a.rowCount, b.rowCount];
      });
      expect(changed).toEqual([1, 0]);
    });
  });

  describe("web app reads of closed shifts", () => {
    const reads: [string, unknown[]][] = [
      ["select * from shifts where station_id = $1", [ids.stations.okt001]],
      ["select * from effective_nozzle_readings where shift_id = $1", [shift1]],
      ["select * from effective_tank_dips where shift_id = $1", [shift1]],
      ["select * from office_shift_takings where shift_id = $1", [shift1]],
      ["select * from shift_prices where shift_id = $1", [shift1]],
      ["select * from correction_requests", []],
      ["select station_id, business_date from day_locks", []],
    ];
    const run = (user: string) =>
      as(pool, user, async (c) => {
        for (const [sql, params] of reads) await c.query(sql, params);
        return "ok";
      });

    it("lets Management, movement and station supervisors run the Closed shifts and Reports reads", async () => {
      expect(await run(ids.users.admin)).toBe("ok");
      expect(await run(ids.users.msEast)).toBe("ok");
      expect(await run(ids.users.st001)).toBe("ok");
    });

    it("shows takings amounts to the office only", async () => {
      await pool.query(
        `insert into shift_takings (org_id, shift_id, method_id, amount_halalas)
         select org_id, $1, id, 1935000 from payment_methods order by code limit 1`,
        [shift1],
      );
      const amounts = (user: string) =>
        as(pool, user, (c) =>
          count(
            c,
            "select 1 from effective_shift_takings where shift_id = $1 and amount_halalas is not null",
            [shift1],
          ),
        );
      expect(await amounts(ids.users.admin)).toBe(1);
      expect(await amounts(ids.users.st001)).toBe(0);
    });

    it("lets Management lock a day, and no one else", async () => {
      const lock = (c: pg.PoolClient, date: string) =>
        c.query("insert into day_locks (org_id, station_id, business_date) values ($1, $2, $3)", [
          ids.org,
          ids.stations.okt001,
          date,
        ]);
      expect(
        await as(pool, ids.users.admin, async (c) => {
          await lock(c, "2026-12-01");
          return count(c, "select 1 from day_locks");
        }),
      ).toBe(1);
      await expect(as(pool, ids.users.st001, (c) => lock(c, "2026-12-02"))).rejects.toThrow();
    });
  });

  describe("region ownership: SQL twin agrees with the domain module", () => {
    const rows = [
      {
        regionId: ids.regions.east,
        profileId: ids.users.msEast,
        fromDate: "2026-01-01",
        toDate: null,
        isCover: false,
      },
      {
        regionId: ids.regions.east,
        profileId: ids.users.msCentral,
        fromDate: "2026-12-10",
        toDate: "2026-12-20",
        isCover: true,
      },
      {
        regionId: ids.regions.central,
        profileId: ids.users.msCentral,
        fromDate: "2026-01-01",
        toDate: null,
        isCover: false,
      },
    ];
    const moments = [
      "2026-12-09T20:59:00Z", // 23:59 on 9 Dec in Riyadh
      "2026-12-09T21:00:00Z", // 00:00 on 10 Dec in Riyadh: cover starts
      "2026-12-20T20:59:00Z",
      "2026-12-20T21:00:00Z", // cover over
    ];

    beforeAll(async () => {
      await pool.query("delete from region_owners");
      for (const row of rows) {
        await pool.query(
          "insert into region_owners (org_id, region_id, profile_id, from_date, to_date, is_cover) values ($1, $2, $3, $4, $5, $6)",
          [ids.org, row.regionId, row.profileId, row.fromDate, row.toDate, row.isCover],
        );
      }
    });

    for (const moment of moments) {
      for (const region of [ids.regions.east, ids.regions.central]) {
        it(`${region.slice(-1)} at ${moment}`, async () => {
          const sql = await pool
            .query("select app.region_owner($1, $2) as owner", [region, moment])
            .then((r) => r.rows[0]?.owner);
          expect(sql).toBe(regionOwnership.ownerOf(region, new Date(moment), rows));
        });
      }
    }
  });
});
