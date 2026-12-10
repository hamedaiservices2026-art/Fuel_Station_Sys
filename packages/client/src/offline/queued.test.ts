import { describe, expect, it } from "vitest";
import type { JobView, OpenShift, Profile } from "../types";
import { applyQueuedStep, mapCache } from "./queued";

const supervisor: Profile = {
  id: "p1",
  code: "ST-001",
  fullName: "Station one",
  role: "station_supervisor",
  stationId: "s1",
  carrierId: null,
};

describe("a queued step on the phone", () => {
  it("marks a closed shift as waiting to send", () => {
    const open = { stationId: "s1", closedWaiting: false } as unknown as OpenShift;
    const cache = mapCache([
      [["me"], supervisor],
      [["openShift", "s1"], open],
    ]);
    expect(applyQueuedStep(cache, "CloseShift", { stationId: "s1" }, undefined)).toBeNull();
    expect(cache.get<OpenShift>(["openShift", "s1"])?.closedWaiting).toBe(true);
  });

  it("keeps a shift draft", () => {
    const open = { stationId: "s1" } as unknown as OpenShift;
    const cache = mapCache([[["openShift", "s1"], open]]);
    const draft = { readings: [] };
    applyQueuedStep(cache, "SaveShiftDraft", { stationId: "s1", draft }, undefined);
    expect(cache.get<OpenShift>(["openShift", "s1"])?.draft).toEqual(draft);
  });

  it("moves a Job link page on", () => {
    const view = { status: "accepted", qr: "pending" } as unknown as JobView;
    const cache = mapCache([[["job", "tok"], view]]);
    applyQueuedStep(cache, "RecordLoaded", { loadedLitres: 20_000 }, "tok");
    expect(cache.get<JobView>(["job", "tok"])).toMatchObject({
      status: "in_transit",
      loadedLitres: 20_000,
    });
  });
});
