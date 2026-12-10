import { describe, expect, it } from "vitest";
import type { fuelRequest } from "@okten/domain";
import { createGateway } from "./gateway";
import { MemoryStore } from "./memory-store";
import { MemoryUserStore } from "./user-commands";
import type { Credentials, ResolvedActor } from "./ports";

const ORG = "00000000-0000-0000-0000-000000000001";
const S1 = "00000000-0000-0000-0003-000000000001";
const P95 = "00000000-0000-0000-0005-000000000095";
const T95 = "00000000-0000-0000-0006-000000000012";
const CARRIER_A = "00000000-0000-0000-0004-000000000001";
const CARRIER_B = "00000000-0000-0000-0004-000000000002";
const SALEH = "00000000-0000-0000-0009-000000000101";
const BADR = "00000000-0000-0000-0009-000000000102";
const R1 = "10000000-0000-4000-8000-000000000001";

let seq = 0;
const cmdId = () => `50000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

const people: Record<string, ResolvedActor> = {
  adm: { orgId: ORG, profileId: "p-adm", actor: { kind: "management", profileId: "p-adm" } },
  st001: {
    orgId: ORG,
    profileId: "p-st001",
    actor: { kind: "station_supervisor", profileId: "p-st001", stationId: S1 },
  },
  ahmed: {
    orgId: ORG,
    profileId: "p-ahmed",
    actor: { kind: "movement_supervisor", profileId: "p-ahmed", canChangeDeliveryStation: true },
  },
  carA: {
    orgId: ORG,
    profileId: "p-cara",
    actor: { kind: "dispatcher", profileId: "p-cara", carrierId: CARRIER_A },
  },
  carB: {
    orgId: ORG,
    profileId: "p-carb",
    actor: { kind: "dispatcher", profileId: "p-carb", carrierId: CARRIER_B },
  },
  saleh: {
    orgId: ORG,
    profileId: SALEH,
    actor: { kind: "driver", via: "account", profileId: SALEH, carrierId: CARRIER_A },
  },
};

const drivers: fuelRequest.DriverFacts[] = [
  { id: SALEH, carrierId: CARRIER_A, fullName: "Saleh", mobile: "0501111111", active: true },
  { id: BADR, carrierId: CARRIER_B, fullName: "Badr", mobile: "0502222222", active: true },
];

function setup() {
  const store = new MemoryStore({
    stations: [
      {
        id: S1,
        regionId: "east",
        qrCode: "QR-OKT-001",
        terminalId: "dammam",
        tanks: [{ id: T95, productId: P95, capacityLitres: 40_000 }],
      },
    ],
    regionOwners: [
      {
        regionId: "east",
        profileId: "p-ahmed",
        fromDate: "2026-01-01",
        toDate: null,
        isCover: false,
      },
    ],
    drivers,
  });
  const users = new MemoryUserStore(
    {
      stations: [S1],
      carriers: [CARRIER_A, CARRIER_B],
      profiles: drivers.map((d) => ({
        id: d.id,
        code: d.mobile,
        role: "driver",
        carrierId: d.carrierId,
      })),
    },
    store.outcomes,
    store,
  );
  const handle = createGateway({
    store,
    users,
    clock: { now: () => new Date("2026-12-09T08:00:00+03:00") },
    actors: { resolve: async (c) => (c.kind === "session" ? people[c.userId] : null) ?? null },
  });
  const send = (type: string, payload: unknown, who: keyof typeof people, commandId = cmdId()) =>
    handle({ commandId, type, payload, issuedAt: "2026-12-09T08:00:00+03:00", deviceId: "web" }, {
      kind: "session",
      userId: who,
    } satisfies Credentials);
  return { store, users, send };
}

/** R1 raised, taken, approved and booked onto carrier A. */
async function assigned(send: ReturnType<typeof setup>["send"]) {
  await send(
    "RaiseRequests",
    {
      stationId: S1,
      neededBy: null,
      notes: null,
      lines: [{ productId: P95, litresPerLoad: 32_000, currentBalance: 5_000, requestIds: [R1] }],
    },
    "st001",
  );
  await send("Take", { requestId: R1 }, "ahmed");
  await send("Approve", { requestId: R1 }, "ahmed");
  await send(
    "Book",
    { requestId: R1, booking: { bookingNo: "B-1", bookedLitres: 32_000 }, carrierId: CARRIER_A },
    "ahmed",
  );
}

const newDriver = {
  code: "0509999999",
  fullName: "Nasser",
  mobile: "0509999999",
  password: "long-enough",
};

describe("CreateDriver", () => {
  it("lets a dispatcher make a driver account for their own carrier", async () => {
    const { users, send } = setup();
    const outcome = await send("CreateDriver", newDriver, "carA");
    expect(outcome).toMatchObject({ status: "accepted" });
    expect(users.profiles.find((p) => p.code === "0509999999")).toMatchObject({
      role: "driver",
      carrierId: CARRIER_A,
      fullName: "Nasser",
      phone: "0509999999",
      stationId: null,
    });
    expect(users.accounts.get("0509999999@okten.local")).toBe("long-enough");
  });

  it("is the dispatchers' alone", async () => {
    const { send } = setup();
    for (const who of ["adm", "st001", "saleh"] as const)
      expect(await send("CreateDriver", newDriver, who)).toMatchObject({ code: "not_permitted" });
  });

  it("refuses a code already in use", async () => {
    const { send } = setup();
    expect(await send("CreateDriver", { ...newDriver, code: "0501111111" }, "carA")).toMatchObject({
      code: "code_taken",
    });
  });
});

describe("ResetDriverPassword and RetireDriver", () => {
  it("lets the dispatcher reset and retire their own driver", async () => {
    const { users, send } = setup();
    expect(
      await send("ResetDriverPassword", { profileId: SALEH, password: "new-password" }, "carA"),
    ).toMatchObject({ status: "accepted" });
    expect(users.passwords.get(SALEH)).toBe("new-password");
    expect(await send("RetireDriver", { profileId: SALEH }, "carA")).toMatchObject({
      status: "accepted",
    });
    expect(users.retired.has(SALEH)).toBe(true);
  });

  it("refuses another carrier's driver", async () => {
    const { send } = setup();
    expect(
      await send("ResetDriverPassword", { profileId: BADR, password: "new-password" }, "carA"),
    ).toMatchObject({ code: "not_found" });
    expect(await send("RetireDriver", { profileId: BADR }, "carA")).toMatchObject({
      code: "not_found",
    });
  });

  it("refuses to retire a driver who still has an open job", async () => {
    const { send } = setup();
    await assigned(send);
    await send("CarrierAccept", { requestId: R1, driverId: SALEH, plate: "ABC 1" }, "carA");
    expect(await send("RetireDriver", { profileId: SALEH }, "carA")).toMatchObject({
      code: "driver_has_open_job",
    });
  });
});

describe("Jobs with driver accounts", () => {
  it("accepts with a driver account, tells the driver, and lets them work the job", async () => {
    const { store, send } = setup();
    await assigned(send);
    expect(
      await send("CarrierAccept", { requestId: R1, driverId: SALEH, plate: "ABC 1" }, "carA"),
    ).toMatchObject({ status: "accepted" });
    expect(store.requests.get(R1)?.request.job).toMatchObject({
      driverId: SALEH,
      driverName: "Saleh",
      driverMobile: "0501111111",
    });
    expect(store.notifications).toContainEqual({
      kind: "job_given_to_driver",
      ref: R1,
      audience: { kind: "profile", profileId: SALEH },
    });
    expect(
      await send("RecordLoaded", { requestId: R1, loadedLitres: 32_000 }, "saleh"),
    ).toMatchObject({ status: "accepted" });
  });

  it("refuses another carrier's driver on accept", async () => {
    const { send } = setup();
    await assigned(send);
    expect(
      await send("CarrierAccept", { requestId: R1, driverId: BADR, plate: "ABC 1" }, "carA"),
    ).toMatchObject({ code: "driver_unavailable" });
  });

  it("gives a job to another driver with AssignDriver and tells the new driver", async () => {
    const { store, send } = setup();
    await assigned(send);
    await send(
      "CarrierAccept",
      { requestId: R1, driverName: "Typed", driverMobile: "05", plate: "ABC 1" },
      "carA",
    );
    expect(
      await send("AssignDriver", { requestId: R1, driverId: SALEH, plate: "XYZ 9" }, "carA"),
    ).toMatchObject({ status: "accepted" });
    expect(store.requests.get(R1)?.request.job).toMatchObject({ driverId: SALEH, plate: "XYZ 9" });
    expect(store.notifications.filter((n) => n.kind === "job_given_to_driver")).toHaveLength(1);
  });
});
