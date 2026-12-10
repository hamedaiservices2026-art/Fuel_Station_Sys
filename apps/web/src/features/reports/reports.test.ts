import { describe, expect, it } from "vitest";
import { createDemoBackend } from "../../backend/demo/demo-backend";
import { catalog, DEMO_PASSWORD } from "../../backend/demo/seed";
import { summarize } from "./summary";
import { reportTable } from "./table";

const NOW = new Date("2026-12-10T08:00:00+03:00");
const t = (key: string) => key;

function need<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("missing fixture");
  return value;
}

/** ST-002 closes the Night shift of 9 Dec: 100 L on each nozzle, dips 200 L under opening. */
async function closedNight() {
  const backend = createDemoBackend({ now: () => NOW });
  await backend.signIn("ST-002", DEMO_PASSWORD);
  const stationId = need(catalog.stations[1]).id;
  const open = await backend.openShift(stationId);
  await backend.send("CloseShift", {
    shiftId: open.context.shiftId,
    stationId,
    businessDate: open.businessDate,
    shift: open.shift,
    attendantNames: ["Yousef"],
    readings: open.context.nozzles.map((n) => ({
      nozzleId: n.id,
      current: n.previous + 100,
      photoPath: "demo/p.jpg",
    })),
    dips: open.context.tanks.map((k) => ({ tankId: k.id, dip: k.opening - 200 })),
    takings: [{ methodId: need(catalog.paymentMethods[0]).id, amountHalalas: 180_400 }],
  });
  return { backend, stationId, open };
}

describe("reports", () => {
  it("adds up a day's shifts per product, with money for Management", async () => {
    const { backend, stationId, open } = await closedNight();
    await backend.signIn("ADM-1", DEMO_PASSWORD);
    const records = await backend.closedShifts(stationId, "2026-12-01", "2026-12-10");
    const day = summarize(records);
    expect(day.shifts).toBe(1);
    const sold = [...day.litresByProduct.values()].reduce((a, b) => a + b, 0);
    expect(sold).toBe(open.context.nozzles.length * 100);
    expect(day.takingsHalalas).toBe(180_400);
    expect(day.salesHalalas).toBeGreaterThan(0);

    const table = reportTable(records, catalog, t);
    expect(table.headers).toContain("cashGap");
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]?.slice(0, 3)).toEqual([need(catalog.stations[1]).code, "2026-12-09", 1]);
    expect(table.total[table.headers.indexOf("takings")]).toBe(1804);
  });

  it("leaves money out for a station supervisor", async () => {
    const { backend, stationId } = await closedNight();
    const records = await backend.closedShifts(stationId, "2026-12-09", "2026-12-09");
    expect(summarize(records).takingsHalalas).toBeNull();
    expect(reportTable(records, catalog, t).headers).not.toContain("takings");
  });
});
