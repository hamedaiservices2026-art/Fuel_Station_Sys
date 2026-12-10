import { describe, expect, it } from "vitest";
import { closableFrom, nextShift, previousShift, shiftAt, shiftHours } from "./shift-hours";

const times = { morningStart: "06:00", nightStart: "18:00" };

describe("shiftHours", () => {
  it("runs the Morning shift from morning start to night start, Riyadh time", () => {
    expect(shiftHours("2026-12-09", "morning", times)).toEqual({
      start: new Date("2026-12-09T06:00:00+03:00"),
      end: new Date("2026-12-09T18:00:00+03:00"),
    });
  });

  it("runs the Night shift into the next calendar day, belonging to the day it starts", () => {
    expect(shiftHours("2026-12-09", "night", times)).toEqual({
      start: new Date("2026-12-09T18:00:00+03:00"),
      end: new Date("2026-12-10T06:00:00+03:00"),
    });
  });

  it("follows a station's own hours", () => {
    expect(
      shiftHours("2026-12-09", "night", { morningStart: "05:00", nightStart: "17:00" }).end,
    ).toEqual(new Date("2026-12-10T05:00:00+03:00"));
  });
});

describe("previousShift", () => {
  it("is the same day's Morning before a Night, and the day before's Night before a Morning", () => {
    expect(previousShift("2026-12-09", "night")).toEqual({
      businessDate: "2026-12-09",
      shift: "morning",
    });
    expect(previousShift("2026-12-09", "morning")).toEqual({
      businessDate: "2026-12-08",
      shift: "night",
    });
  });
});

describe("nextShift", () => {
  it("is the same day's Night after a Morning, and the next day's Morning after a Night", () => {
    expect(nextShift("2026-12-09", "morning")).toEqual({
      businessDate: "2026-12-09",
      shift: "night",
    });
    expect(nextShift("2026-12-09", "night")).toEqual({
      businessDate: "2026-12-10",
      shift: "morning",
    });
  });
});

describe("shiftAt", () => {
  const times = { morningStart: "06:00", nightStart: "18:00" };
  it("finds the Shift whose hours include an instant", () => {
    expect(shiftAt(new Date("2026-12-09T06:00:00+03:00"), times)).toEqual({
      businessDate: "2026-12-09",
      shift: "morning",
    });
    expect(shiftAt(new Date("2026-12-09T17:59:59+03:00"), times)).toEqual({
      businessDate: "2026-12-09",
      shift: "morning",
    });
    expect(shiftAt(new Date("2026-12-09T18:00:00+03:00"), times)).toEqual({
      businessDate: "2026-12-09",
      shift: "night",
    });
  });

  it("gives the small hours to the Night shift of the day before", () => {
    expect(shiftAt(new Date("2026-12-10T05:59:00+03:00"), times)).toEqual({
      businessDate: "2026-12-09",
      shift: "night",
    });
  });
});

describe("closableFrom", () => {
  it("lets a shift close from 30 minutes before it ends", () => {
    const { end } = shiftHours("2026-12-09", "morning", times);
    expect(closableFrom(end)).toEqual(new Date("2026-12-09T17:30:00+03:00"));
  });
});
