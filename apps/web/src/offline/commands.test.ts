import { describe, expect, it } from "vitest";
import { scopeOf } from "./commands";
import { shelvePhoto, takePhotos } from "./photos";

describe("scopeOf", () => {
  it("keeps one request's steps together, and a shift's draft and close together", () => {
    expect(scopeOf("RecordLoaded", { requestId: "r1" })).toBe("request:r1");
    const shift = { stationId: "s1", businessDate: "2026-12-10", shift: "morning" };
    expect(scopeOf("SaveShiftDraft", { ...shift, draft: {} })).toBe(
      scopeOf("CloseShift", { ...shift, shiftId: "x" }),
    );
    expect(scopeOf("RaiseRequests", { stationId: "s1", lines: [] })).toBe("station:s1");
  });
});

describe("photo shelf", () => {
  it("hands a photo to the first command that names it, once", () => {
    const path = shelvePhoto("meters", new File(["x"], "reading 1.jpg"));
    expect(path).toMatch(/^meters\/.+-reading_1\.jpg$/);
    expect(takePhotos({ readings: [{ photoPath: "other" }] })).toEqual([]);
    expect(takePhotos({ readings: [{ photoPath: path }] }).map((p) => p.path)).toEqual([path]);
    expect(takePhotos({ readings: [{ photoPath: path }] })).toEqual([]);
  });
});
