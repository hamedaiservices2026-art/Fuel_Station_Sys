import { describe, expect, it } from "vitest";
import type { fuelRequest } from "@okten/domain";
import { createGateway } from "./gateway";
import { MemoryStore } from "./memory-store";
import type { Credentials, ResolvedActor } from "./ports";

const ORG = "00000000-0000-0000-0000-000000000001";
const S1 = "00000000-0000-0000-0003-000000000001";
const T95 = "00000000-0000-0000-0006-000000000012";
const P95 = "00000000-0000-0000-0005-000000000095";
const CARRIER_A = "00000000-0000-0000-0004-000000000001";
const R1 = "10000000-0000-4000-8000-000000000001";
const R2 = "10000000-0000-4000-8000-000000000002";
const MV1 = "20000000-0000-4000-8000-000000000001";

let seq = 0;
const cmdId = () => `30000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

const people: Record<string, ResolvedActor> = {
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
};
const links: Record<string, ResolvedActor> = {
  "token-r1": { orgId: ORG, profileId: null, actor: { kind: "driver", requestId: R1 } },
};

const session = (name: keyof typeof people): Credentials => ({ kind: "session", userId: name });
const link = (token: string): Credentials => ({ kind: "job_link", token });

function setup(now = new Date("2026-12-09T08:00:00+03:00")) {
  const station: fuelRequest.StationFacts = {
    id: S1,
    regionId: "east",
    qrCode: "QR-OKT-001",
    terminalId: "dammam",
    tanks: [{ id: T95, productId: P95, capacityLitres: 40_000 }],
  };
  const store = new MemoryStore({
    stations: [station],
    regionOwners: [
      {
        regionId: "east",
        profileId: "p-ahmed",
        fromDate: "2026-01-01",
        toDate: null,
        isCover: false,
      },
    ],
  });
  const clock = { now: () => now };
  const handle = createGateway({
    store,
    clock,
    actors: {
      resolve: async (c) => (c.kind === "session" ? people[c.userId] : links[c.token]) ?? null,
    },
  });
  const send = (type: string, payload: unknown, who: Credentials, commandId = cmdId()) =>
    handle(
      { commandId, type, payload, issuedAt: "2026-12-09T08:00:00+03:00", deviceId: "web" },
      who,
    );
  return { store, send, clock };
}

const raise = {
  stationId: S1,
  neededBy: null,
  notes: null,
  lines: [{ productId: P95, litresPerLoad: 32_000, currentBalance: 5_000, requestIds: [R1] }],
};

/** Drive R1 to Delivered through the gateway. */
async function deliver(send: ReturnType<typeof setup>["send"]) {
  await send("RaiseRequests", raise, session("st001"));
  await send("Take", { requestId: R1 }, session("ahmed"));
  await send("Approve", { requestId: R1 }, session("ahmed"));
  await send(
    "Book",
    { requestId: R1, booking: { bookingNo: "B-1", bookedLitres: 32_000 }, carrierId: CARRIER_A },
    session("ahmed"),
  );
  await send(
    "CarrierAccept",
    { requestId: R1, driverName: "Saleh", plate: "ABC 1234", driverMobile: "0500000000" },
    session("carA"),
  );
  await send("RecordLoaded", { requestId: R1, loadedLitres: 32_000 }, link("token-r1"));
  await send("CheckQr", { requestId: R1, code: "QR-OKT-001" }, link("token-r1"));
  return send(
    "RecordDelivered",
    { requestId: R1, deliveredLitres: 32_000, deliveryNotePath: "notes/r1.jpg" },
    link("token-r1"),
  );
}

describe("handle: accepting a command", () => {
  it("writes the new request, its events and a notification to the region owner", async () => {
    const { store, send } = setup();
    const outcome = await send("RaiseRequests", raise, session("st001"));
    expect(outcome).toMatchObject({ status: "accepted", requestIds: [R1] });
    expect(store.requests.get(R1)).toMatchObject({
      version: 1,
      request: { status: "new", stationId: S1 },
    });
    expect(store.events.map((e) => e.type)).toEqual(["Raised"]);
    expect(store.notifications).toEqual([
      { kind: "request_raised", requestId: R1, audience: { kind: "region_owner", stationId: S1 } },
    ]);
  });

  it("runs a whole request from raise to receipt, with a Driver on a Job link", async () => {
    const { store, send } = setup();
    expect(await deliver(send)).toMatchObject({ status: "accepted" });
    const receipt = await send(
      "ConfirmReceipt",
      {
        requestId: R1,
        tanks: [{ tankId: T95, dipBefore: 5_000, dipAfter: 37_000, receivedLitres: 32_000 }],
        dipAfterAt: "2026-12-09T07:30:00+03:00",
        movementIds: [MV1],
      },
      session("st001"),
    );
    expect(receipt).toMatchObject({ status: "accepted" });
    expect(store.requests.get(R1)?.request.status).toBe("completed");
    expect(store.movements).toEqual([
      expect.objectContaining({
        id: MV1,
        tankId: T95,
        stationId: S1,
        type: "delivery_in",
        litres: 32_000,
        businessDay: "2026-12-09",
        postedDay: "2026-12-09",
        sourceTable: "receipts",
        sourceId: R1,
      }),
    ]);
    expect(store.notifications.map((n) => n.kind)).toEqual([
      "request_raised",
      "job_assigned",
      "delivery_waiting_receipt",
    ]);
  });

  it("tells the owner and Management about a Delivery variance", async () => {
    const { store, send } = setup();
    await deliver(send);
    await send(
      "ConfirmReceipt",
      {
        requestId: R1,
        tanks: [{ tankId: T95, dipBefore: 5_000, dipAfter: 36_000, receivedLitres: 31_000 }],
        dipAfterAt: "2026-12-09T07:30:00+03:00",
        movementIds: [MV1],
      },
      session("st001"),
    );
    expect(
      store.notifications.filter((n) => n.kind === "delivery_variance").map((n) => n.audience),
    ).toEqual([{ kind: "profile", profileId: "p-ahmed" }, { kind: "management" }]);
  });
});

describe("handle: retries are safe", () => {
  it("answers a repeated command id with the first answer and writes nothing again", async () => {
    const { store, send } = setup();
    const id = cmdId();
    const first = await send("RaiseRequests", raise, session("st001"), id);
    const again = await send("RaiseRequests", raise, session("st001"), id);
    expect(again).toEqual(first);
    expect(store.commits).toBe(1);
    expect(store.events).toHaveLength(1);
  });

  it("keeps a refusal as the answer, even after the state changes", async () => {
    const { send } = setup();
    const id = cmdId();
    const early = await send("Take", { requestId: R1 }, session("ahmed"), id);
    expect(early).toMatchObject({ status: "refused", code: "not_found" });
    await send("RaiseRequests", raise, session("st001"));
    expect(await send("Take", { requestId: R1 }, session("ahmed"), id)).toEqual(early);
  });
});

describe("handle: two people acting at once", () => {
  it("accepts the first change and refuses the second with a conflict", async () => {
    const { store, send } = setup();
    await send("RaiseRequests", raise, session("st001"));
    const [a, b] = await Promise.all([
      send("Take", { requestId: R1 }, session("ahmed")),
      send("Cancel", { requestId: R1, reason: null }, session("st001")),
    ]);
    expect([a.status, b.status].sort()).toEqual(["accepted", "refused"]);
    expect([a, b].find((o) => o.status === "refused")).toMatchObject({ code: "conflict" });
    expect(store.requests.get(R1)?.version).toBe(2);
  });
});

describe("handle: refusals", () => {
  it("refuses an unknown session or Job link", async () => {
    const { send } = setup();
    expect(
      await send("Take", { requestId: R1 }, { kind: "session", userId: "nobody" }),
    ).toMatchObject({
      status: "refused",
      code: "unauthenticated",
    });
    expect(
      await send("RecordLoaded", { requestId: R1, loadedLitres: 1 }, link("revoked")),
    ).toMatchObject({
      code: "unauthenticated",
    });
  });

  it("refuses a malformed envelope, an unknown command and an invalid payload", async () => {
    const { send } = setup();
    expect(await send("Take", { requestId: R1 }, session("ahmed"), "not-a-uuid")).toMatchObject({
      code: "invalid_envelope",
    });
    expect(await send("DeleteEverything", {}, session("ahmed"))).toMatchObject({
      code: "unknown_command",
    });
    expect(
      await send("RecordLoaded", { requestId: R1, loadedLitres: -5 }, session("carA")),
    ).toMatchObject({
      code: "invalid_payload",
    });
  });

  it("passes the domain's reason through", async () => {
    const { send } = setup();
    const over = {
      ...raise,
      lines: [{ ...raise.lines[0], currentBalance: 9_000, requestIds: [R2] }],
    };
    expect(await send("RaiseRequests", over, session("st001"))).toMatchObject({
      status: "refused",
      code: "over_capacity",
    });
  });
});
