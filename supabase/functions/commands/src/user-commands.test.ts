import { describe, expect, it } from "vitest";
import { createGateway } from "./gateway";
import { MemoryStore } from "./memory-store";
import { MemoryUserStore } from "./user-commands";
import type { Credentials, ResolvedActor } from "./ports";

const ORG = "00000000-0000-0000-0000-000000000001";
const S1 = "00000000-0000-0000-0003-000000000001";
const CARRIER_A = "00000000-0000-0000-0004-000000000001";
const EXISTING = "00000000-0000-0000-0009-000000000001";

let seq = 0;
const cmdId = () => `40000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

const people: Record<string, ResolvedActor> = {
  adm: { orgId: ORG, profileId: "p-adm", actor: { kind: "management", profileId: "p-adm" } },
  st001: {
    orgId: ORG,
    profileId: "p-st001",
    actor: { kind: "station_supervisor", profileId: "p-st001", stationId: S1 },
  },
};

function setup() {
  const store = new MemoryStore({ stations: [], regionOwners: [] });
  const users = new MemoryUserStore(
    {
      stations: [S1],
      carriers: [CARRIER_A],
      profiles: [{ id: EXISTING, code: "ADM-1" }],
    },
    store.outcomes,
  );
  const handle = createGateway({
    store,
    users,
    clock: { now: () => new Date("2026-12-10T09:00:00Z") },
    actors: { resolve: async (c) => (c.kind === "session" ? people[c.userId] : null) ?? null },
  });
  const send = (type: string, payload: unknown, who: keyof typeof people, commandId = cmdId()) =>
    handle({ commandId, type, payload, issuedAt: "2026-12-10T09:00:00Z", deviceId: "web" }, {
      kind: "session",
      userId: who,
    } satisfies Credentials);
  return { users, send };
}

const supervisor = {
  code: "st-004",
  fullName: "Saad",
  role: "station_supervisor",
  stationId: S1,
  carrierId: null,
  phone: null,
  password: "long-enough",
};

describe("CreateUser", () => {
  it("makes a sign-in account and a profile, code upper-cased", async () => {
    const { users, send } = setup();
    const outcome = await send("CreateUser", supervisor, "adm");
    expect(outcome.status).toBe("accepted");
    const created = users.profiles.find((p) => p.code === "ST-004");
    expect(created).toMatchObject({ role: "station_supervisor", stationId: S1, fullName: "Saad" });
    expect(users.accounts.get("st-004@okten.local")).toBe("long-enough");
  });

  it("is Management's alone", async () => {
    const { send } = setup();
    const outcome = await send("CreateUser", supervisor, "st001");
    expect(outcome).toMatchObject({ status: "refused", code: "not_permitted" });
  });

  it("refuses a code already in use", async () => {
    const { send } = setup();
    const outcome = await send("CreateUser", { ...supervisor, code: "adm-1" }, "adm");
    expect(outcome).toMatchObject({ status: "refused", code: "code_taken" });
  });

  it("needs a station for a station supervisor and a carrier for a dispatcher, and nothing else", async () => {
    const { send } = setup();
    expect(await send("CreateUser", { ...supervisor, stationId: null }, "adm")).toMatchObject({
      code: "station_required",
    });
    expect(
      await send("CreateUser", { ...supervisor, role: "dispatcher", stationId: null }, "adm"),
    ).toMatchObject({ code: "carrier_required" });
    expect(
      await send("CreateUser", { ...supervisor, role: "management", carrierId: CARRIER_A }, "adm"),
    ).toMatchObject({ code: "invalid_payload" });
  });

  it("refuses a station of another organization", async () => {
    const { send } = setup();
    const outcome = await send(
      "CreateUser",
      { ...supervisor, stationId: "00000000-0000-0000-0003-000000000099" },
      "adm",
    );
    expect(outcome).toMatchObject({ status: "refused", code: "not_found" });
  });

  it("answers a repeated command with its first answer and makes one account", async () => {
    const { users, send } = setup();
    const id = cmdId();
    await send("CreateUser", supervisor, "adm", id);
    const again = await send("CreateUser", supervisor, "adm", id);
    expect(again.status).toBe("accepted");
    expect(users.profiles.filter((p) => p.code === "ST-004")).toHaveLength(1);
  });
});

describe("ResetPassword", () => {
  it("sets a new password for a profile of the organization", async () => {
    const { users, send } = setup();
    const outcome = await send(
      "ResetPassword",
      { profileId: EXISTING, password: "new-password" },
      "adm",
    );
    expect(outcome.status).toBe("accepted");
    expect(users.passwords.get(EXISTING)).toBe("new-password");
  });

  it("refuses an unknown profile, and anyone but Management", async () => {
    const { send } = setup();
    const unknown = "00000000-0000-0000-0009-000000000099";
    expect(
      await send("ResetPassword", { profileId: unknown, password: "new-password" }, "adm"),
    ).toMatchObject({ code: "not_found" });
    expect(
      await send("ResetPassword", { profileId: EXISTING, password: "new-password" }, "st001"),
    ).toMatchObject({ code: "not_permitted" });
  });
});
