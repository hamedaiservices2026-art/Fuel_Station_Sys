import { describe, expect, it } from "vitest";
import { commandEnvelope, driverPayloads, requestCommandPayloads, userPayloads } from "./index";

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

describe("driver commands (release 2)", () => {
  const requestId = "3f2b8c1e-8d4a-4f6b-9c1d-2e3f4a5b6c7d";
  const driverId = "4f2b8c1e-8d4a-4f6b-9c1d-2e3f4a5b6c7d";

  it("accepts a job with a driver account and a plate, or with a typed driver", () => {
    const accept = requestCommandPayloads.CarrierAccept;
    expect(accept.safeParse({ requestId, driverId, plate: "ABC 1" }).success).toBe(true);
    expect(
      accept.safeParse({ requestId, driverName: "Saleh", driverMobile: "05", plate: "ABC 1" })
        .success,
    ).toBe(true);
  });

  it("refuses an accept with neither a driver account nor a typed name and mobile", () => {
    const accept = requestCommandPayloads.CarrierAccept;
    expect(accept.safeParse({ requestId, plate: "ABC 1" }).success).toBe(false);
    expect(accept.safeParse({ requestId, driverName: "Saleh", plate: "ABC 1" }).success).toBe(
      false,
    );
    expect(accept.safeParse({ requestId, driverId, plate: " " }).success).toBe(false);
  });

  it("changes the driver with a driver id and plate", () => {
    expect(
      requestCommandPayloads.AssignDriver.safeParse({ requestId, driverId, plate: "X 9" }).success,
    ).toBe(true);
  });

  it("creates a driver with a code, name, mobile and password", () => {
    const driver = {
      code: "0501234567",
      fullName: "Saleh",
      mobile: "0501234567",
      password: "long-enough",
    };
    expect(driverPayloads.CreateDriver.safeParse(driver).success).toBe(true);
    expect(driverPayloads.CreateDriver.safeParse({ ...driver, mobile: "" }).success).toBe(false);
    expect(driverPayloads.RetireDriver.safeParse({ profileId: driverId }).success).toBe(true);
    expect(
      driverPayloads.ResetDriverPassword.safeParse({ profileId: driverId, password: "short" })
        .success,
    ).toBe(false);
  });
});
