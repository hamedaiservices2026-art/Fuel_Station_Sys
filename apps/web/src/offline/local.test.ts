import { describe, expect, it } from "vitest";
import { createDemoBackend } from "../backend/demo/demo-backend";
import { catalog } from "../backend/demo/seed";
import { actorOf, applyLocally } from "./local";

function need<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("missing");
  return value;
}

const S1 = "00000000-0000-0000-0003-000000000001";
const P95 = "00000000-0000-0000-0005-000000000095";
const CARRIER_A = "00000000-0000-0000-0004-000000000001";
const R1 = "10000000-0000-4000-8000-000000000001";
const now = new Date("2026-12-10T08:00:00+03:00");

async function acceptedRows() {
  const backend = createDemoBackend({ now: () => now });
  const steps: [string, string, object][] = [
    [
      "ST-001",
      "RaiseRequests",
      {
        stationId: S1,
        neededBy: null,
        notes: null,
        lines: [{ productId: P95, litresPerLoad: 10_000, currentBalance: 1_000, requestIds: [R1] }],
      },
    ],
    ["MS-EAST", "Take", { requestId: R1 }],
    ["MS-EAST", "Approve", { requestId: R1 }],
    [
      "MS-EAST",
      "Book",
      { requestId: R1, booking: { bookingNo: "B", bookedLitres: 10_000 }, carrierId: CARRIER_A },
    ],
    [
      "CAR-A",
      "CarrierAccept",
      { requestId: R1, driverName: "S", driverMobile: "05", plate: "P 1" },
    ],
  ];
  for (const [code, type, payload] of steps) {
    await backend.signIn(code, "okten-demo");
    await backend.send(type, payload);
  }
  return backend.requests();
}

describe("applyLocally", () => {
  const facts = (code: string, carrierId: string | null = null) => ({
    actor: need(
      actorOf({
        id: code,
        code,
        fullName: code,
        role: "dispatcher",
        stationId: null,
        carrierId,
      }),
    ),
    catalog,
    drivers: [],
    carrierId,
    now,
  });

  it("moves a request on the phone, marked waiting, as the gateway would", async () => {
    const rows = await acceptedRows();
    const result = applyLocally(
      rows,
      "RecordLoaded",
      { requestId: R1, loadedLitres: 10_000 },
      facts("disp", CARRIER_A),
    );
    expect(result.ok && result.rows.find((r) => r.id === R1)).toMatchObject({
      status: "in_transit",
      waiting: true,
      job: { loadedLitres: 10_000 },
    });
  });

  it("refuses at once what the rules refuse, so it is never queued", async () => {
    const rows = await acceptedRows();
    const result = applyLocally(
      rows,
      "CheckQr",
      { requestId: R1, code: "QR-OKT-001" },
      facts("disp", CARRIER_A),
    );
    expect(result).toMatchObject({ ok: false, refusal: { code: "not_allowed_in_status" } });
  });

  it("adds a request raised offline at the top of the list", () => {
    const station = need(
      actorOf({
        id: "st",
        code: "ST-001",
        fullName: "s",
        role: "station_supervisor",
        stationId: S1,
        carrierId: null,
      }),
    );
    const result = applyLocally(
      [],
      "RaiseRequests",
      {
        stationId: S1,
        neededBy: null,
        notes: null,
        lines: [{ productId: P95, litresPerLoad: 10_000, currentBalance: 1_000, requestIds: [R1] }],
      },
      { actor: station, catalog, drivers: [], carrierId: null, now },
    );
    expect(result.ok && result.rows).toMatchObject([
      { id: R1, status: "new", waiting: true, no: 0 },
    ]);
  });
});
