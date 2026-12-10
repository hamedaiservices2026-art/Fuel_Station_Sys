import { describe, expect, it } from "vitest";
import { commandEnvelope, requestCommandPayloads, userPayloads } from "./index";

describe("commandEnvelope", () => {
  it("reads issuedAt as a Date and defaults deviceId to null", () => {
    const parsed = commandEnvelope.parse({
      commandId: "3f2b8c1e-8d4a-4f6b-9c1d-2e3f4a5b6c7d",
      type: "Take",
      payload: {},
      issuedAt: "2026-12-09T08:00:00+03:00",
    });
    expect(parsed.issuedAt).toEqual(new Date("2026-12-09T05:00:00Z"));
    expect(parsed.deviceId).toBeNull();
  });

  it("refuses a command id that is not a UUID", () => {
    expect(
      commandEnvelope.safeParse({
        commandId: "1",
        type: "Take",
        payload: {},
        issuedAt: "2026-12-09T08:00:00Z",
      }).success,
    ).toBe(false);
  });
});

describe("request command payloads", () => {
  it("refuses fractional litres and blank reasons", () => {
    const requestId = "3f2b8c1e-8d4a-4f6b-9c1d-2e3f4a5b6c7d";
    expect(
      requestCommandPayloads.RecordLoaded.safeParse({ requestId, loadedLitres: 1.5 }).success,
    ).toBe(false);
    expect(requestCommandPayloads.Reject.safeParse({ requestId, reason: "  " }).success).toBe(
      false,
    );
  });
});

describe("user commands", () => {
  const user = {
    code: "ST-004",
    fullName: "Saad",
    role: "station_supervisor",
    stationId: "00000000-0000-0000-0003-000000000001",
    carrierId: null,
    phone: null,
    password: "long-enough",
  };
  it("accepts a new account", () => {
    expect(userPayloads.CreateUser.safeParse(user).success).toBe(true);
  });
  it("refuses a short password and a code with spaces", () => {
    expect(userPayloads.CreateUser.safeParse({ ...user, password: "short" }).success).toBe(false);
    expect(userPayloads.CreateUser.safeParse({ ...user, code: "ST 4" }).success).toBe(false);
  });
});
