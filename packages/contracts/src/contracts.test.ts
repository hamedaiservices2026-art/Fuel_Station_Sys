import { describe, expect, it } from "vitest";
import { commandEnvelope, requestCommandPayloads } from "./index";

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
