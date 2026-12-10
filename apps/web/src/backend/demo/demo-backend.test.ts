import { describe, expect, it } from "vitest";
import { createDemoBackend } from "./demo-backend";
import { catalog, DEMO_PASSWORD } from "./seed";

function need<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("missing fixture");
  return value;
}

const NOW = new Date("2026-12-10T08:00:00+03:00");
const station = need(catalog.stations[0]);
const p95 = need(catalog.products.find((p) => p.code === "95"));
const carrierA = need(catalog.carriers[0]);
const ok = { status: "accepted" };

describe("demo backend", () => {
  it("refuses a wrong password", async () => {
    const backend = createDemoBackend({ now: () => NOW });
    expect(await backend.signIn("ST-001", "nope")).toBeNull();
    expect(await backend.signIn("st-001", DEMO_PASSWORD)).toMatchObject({ code: "ST-001" });
  });

  it("runs a request from raise to receipt through the real gateway", async () => {
    const backend = createDemoBackend({ now: () => NOW });
    const as = (code: string) => backend.signIn(code, DEMO_PASSWORD);
    const requestId = crypto.randomUUID();

    await as("ST-001");
    expect(
      await backend.send("RaiseRequests", {
        stationId: station.id,
        neededBy: null,
        notes: null,
        lines: [
          {
            productId: p95.id,
            litresPerLoad: 32_000,
            currentBalance: 20_000,
            requestIds: [requestId],
          },
        ],
      }),
    ).toMatchObject(ok);
    expect(await backend.requests()).toMatchObject([{ id: requestId, status: "new", no: 1001 }]);

    await as("ST-003");
    expect(await backend.requests()).toEqual([]);

    await as("MS-EAST");
    expect(await backend.send("Take", { requestId })).toMatchObject(ok);
    expect(await backend.send("Approve", { requestId })).toMatchObject(ok);
    expect(
      await backend.send("Book", {
        requestId,
        booking: { bookingNo: "B-1", bookedLitres: 32_000 },
        carrierId: carrierA.id,
      }),
    ).toMatchObject(ok);

    await as("CAR-A");
    expect(
      await backend.send("CarrierAccept", {
        requestId,
        driverName: "Saleh",
        plate: "ABC 123",
        driverMobile: "0500000000",
      }),
    ).toMatchObject(ok);
    const token = "a".repeat(40);
    expect(await backend.send("IssueJobLink", { requestId, token })).toMatchObject(ok);
    expect(await backend.jobForLink(token)).toMatchObject({
      requestId,
      station: { code: "OKT-001" },
      productCode: "95",
    });

    await backend.signOut();
    const driver = (type: string, payload: object) =>
      backend.send(type, { requestId, ...payload }, token);
    expect(await driver("RecordLoaded", { loadedLitres: 32_000 })).toMatchObject(ok);
    expect(await driver("CheckQr", { code: station.qrCode })).toMatchObject(ok);
    expect(
      await driver("RecordDelivered", { deliveredLitres: 32_000, deliveryNotePath: "demo/x.jpg" }),
    ).toMatchObject(ok);
    expect(await backend.jobForLink(token)).toBeNull();

    await as("ST-001");
    const t2 = need(catalog.tanks.find((t) => t.stationId === station.id && t.code === "T2"));
    const before = need((await backend.stock(station.id)).find((s) => s.tankId === t2.id)).litres;
    expect(
      await backend.send("ConfirmReceipt", {
        requestId,
        tanks: [{ tankId: t2.id, dipBefore: 8_000, dipAfter: 39_990 }],
        dipAfterAt: NOW.toISOString(),
        movementIds: [crypto.randomUUID()],
      }),
    ).toMatchObject(ok);
    const after = need((await backend.stock(station.id)).find((s) => s.tankId === t2.id)).litres;
    expect(after - before).toBe(31_990);
    expect((await backend.requests())[0]).toMatchObject({ status: "completed" });
  });

  it("opens the shift before the current one and closes it", async () => {
    const backend = createDemoBackend({ now: () => NOW });
    await backend.signIn("ST-002", DEMO_PASSWORD);
    const stationId = need(catalog.stations[1]).id;
    const open = await backend.openShift(stationId);
    // 08:00 on 10 Dec is in the Morning shift; the station went live at the Night shift of 9 Dec.
    expect(open).toMatchObject({ businessDate: "2026-12-09", shift: "night", draft: null });
    const cash = need(catalog.paymentMethods[0]);
    const readings = open.context.nozzles.map((n) => ({
      nozzleId: n.id,
      current: n.previous + 100,
      photoPath: "demo/p.jpg",
    }));
    const dips = open.context.tanks.map((t) => ({ tankId: t.id, dip: t.opening - 200 }));
    // 400 L of 91 at 2.18 + 400 L of 95 at 2.33
    const outcome = await backend.send("CloseShift", {
      shiftId: open.context.shiftId,
      stationId,
      businessDate: open.businessDate,
      shift: open.shift,
      attendantNames: ["Yousef"],
      readings,
      dips,
      takings: [{ methodId: cash.id, amountHalalas: 180_400 }],
    });
    expect(outcome).toMatchObject(ok);
    expect(await backend.openShift(stationId)).toMatchObject({
      businessDate: "2026-12-10",
      shift: "morning",
    });
    const stock = await backend.stock(stationId);
    expect(stock.map((s) => s.litres)).toEqual(open.context.tanks.map((t) => t.opening - 200));
  });

  it("shows a closed shift, takes a station's correction request, and lets Management correct it", async () => {
    const backend = createDemoBackend({ now: () => NOW });
    await backend.signIn("ST-002", DEMO_PASSWORD);
    const stationId = need(catalog.stations[1]).id;
    const open = await backend.openShift(stationId);
    const tank = need(open.context.tanks[0]);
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
      dips: open.context.tanks.map((t) => ({ tankId: t.id, dip: t.opening - 200 })),
      takings: [{ methodId: need(catalog.paymentMethods[0]).id, amountHalalas: 180_400 }],
    });
    const [mine] = await backend.closedShifts(stationId, "2026-12-09", "2026-12-09");
    expect(mine).toMatchObject({ hasMoney: false, draft: { takings: [] } });
    expect(
      await backend.send("RequestCorrection", {
        correctionRequestId: crypto.randomUUID(),
        shiftId: need(mine).id,
        note: "Tank T1 dip was 100 L more",
      }),
    ).toMatchObject(ok);

    await backend.signIn("ADM-1", DEMO_PASSWORD);
    const [request] = await backend.correctionRequests();
    expect(request).toMatchObject({ shiftId: need(mine).id, done: false });
    expect(
      await backend.send("CorrectShift", {
        correctionId: crypto.randomUUID(),
        shiftId: need(mine).id,
        change: { kind: "dip", tankId: tank.id, dip: tank.opening - 100 },
        reason: "Station's request",
        correctionRequestId: need(request).id,
      }),
    ).toMatchObject(ok);
    const [corrected] = await backend.closedShifts(stationId, "2026-12-09", "2026-12-09");
    expect(corrected?.hasMoney).toBe(true);
    expect(corrected?.draft.dips.find((d) => d.tankId === tank.id)?.dip).toBe(tank.opening - 100);
    expect((await backend.correctionRequests())[0]?.done).toBe(true);

    await backend.lockDay({ stationId: null, businessDate: "2026-12-09" });
    expect(await backend.dayLocks()).toEqual([{ stationId: null, businessDate: "2026-12-09" }]);
  });

  it("lets Management add a station with a tank and nozzle, and an account that can sign in", async () => {
    const backend = createDemoBackend({ now: () => NOW });
    await backend.signIn("ADM-1", DEMO_PASSWORD);
    const before = await backend.settings();
    const region = need(before.regions[0]);
    const terminal = need(before.terminals[0]);
    await backend.saveSetting("station", {
      code: "OKT-009",
      nameAr: "محطة 9",
      nameEn: "Station 9",
      regionId: region.id,
      terminalId: terminal.id,
      qrCode: "QR-OKT-009",
      city: null,
      morningStart: "06:00",
      nightStart: "18:00",
      active: true,
    });
    const added = need((await backend.settings()).stations.find((s) => s.code === "OKT-009"));
    await backend.saveSetting("tank", {
      stationId: added.id,
      productId: p95.id,
      code: "T1",
      capacityLitres: 30_000,
      active: true,
    });
    expect((await backend.catalog()).tanks.filter((t) => t.stationId === added.id)).toHaveLength(1);

    expect(
      await backend.send("CreateUser", {
        code: "st-009",
        fullName: "Supervisor 9",
        role: "station_supervisor",
        stationId: added.id,
        carrierId: null,
        phone: null,
        password: "nine-nine-nine",
      }),
    ).toMatchObject(ok);
    expect(await backend.signIn("ST-009", DEMO_PASSWORD)).toBeNull();
    expect(await backend.signIn("ST-009", "nine-nine-nine")).toMatchObject({ stationId: added.id });
  });

  it("retires a station by switching it off, without deleting it", async () => {
    const backend = createDemoBackend({ now: () => NOW });
    await backend.saveSetting("station", { ...station, city: null, active: false });
    expect((await backend.catalog()).stations.some((s) => s.id === station.id)).toBe(false);
    expect((await backend.settings()).stations.some((s) => s.id === station.id)).toBe(true);
  });

  it("tells the region's movement supervisor about a new request, until it is read", async () => {
    const backend = createDemoBackend({ now: () => NOW });
    await backend.signIn("ST-001", DEMO_PASSWORD);
    await backend.send("RaiseRequests", {
      stationId: station.id,
      neededBy: null,
      notes: null,
      lines: [
        {
          productId: p95.id,
          litresPerLoad: 32_000,
          currentBalance: 20_000,
          requestIds: [crypto.randomUUID()],
        },
      ],
    });
    expect(await backend.notifications()).toEqual([]);
    await backend.signIn("MS-CENT", DEMO_PASSWORD);
    expect(await backend.notifications()).toEqual([]);
    await backend.signIn("MS-EAST", DEMO_PASSWORD);
    const [notice] = await backend.notifications();
    expect(notice).toMatchObject({ kind: "request_raised", readAt: null });
    await backend.markRead([need(notice).id]);
    expect((await backend.notifications())[0]?.readAt).not.toBeNull();
  });
});
