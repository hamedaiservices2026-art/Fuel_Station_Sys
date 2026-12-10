import { describe, expect, it } from "vitest";
import { daysOfCover, post, stockOf, type DayCalendar, type StockMovement } from "./ledger";

const calendar: DayCalendar = { morningStart: "06:00", lockedDays: new Set() };

const move = (over: Partial<StockMovement> & Pick<StockMovement, "type" | "litres" | "at">) =>
  ({ id: `m-${over.at}`, tankId: "t95", ...over }) as StockMovement;

describe("post: the Business day of a movement", () => {
  it("puts a morning movement in its own calendar day", () => {
    const [posted] = post(
      [move({ type: "sale", litres: -500, at: new Date("2026-12-09T10:00:00+03:00") })],
      calendar,
    );
    expect(posted?.businessDay).toBe("2026-12-09");
    expect(posted?.postedDay).toBe("2026-12-09");
  });
});

describe("post: Night shift and Day lock", () => {
  it("puts a movement after midnight in the Business day the Night shift started", () => {
    const [posted] = post(
      [move({ type: "sale", litres: -500, at: new Date("2026-12-10T03:00:00+03:00") })],
      calendar,
    );
    expect(posted?.businessDay).toBe("2026-12-09");
  });

  it("starts the next Business day at the station's Morning shift start", () => {
    const early: DayCalendar = { morningStart: "05:00", lockedDays: new Set() };
    const [before, after] = post(
      [
        move({ type: "sale", litres: -1, at: new Date("2026-12-10T04:59:00+03:00") }),
        move({ type: "sale", litres: -1, at: new Date("2026-12-10T05:00:00+03:00") }),
      ],
      early,
    );
    expect(before?.businessDay).toBe("2026-12-09");
    expect(after?.businessDay).toBe("2026-12-10");
  });

  it("reports a movement for a locked day in the next open day, keeping its Business day", () => {
    const locked: DayCalendar = {
      morningStart: "06:00",
      lockedDays: new Set(["2026-12-07", "2026-12-08"]),
    };
    const [posted] = post(
      [move({ type: "correction", litres: 40, at: new Date("2026-12-07T12:00:00+03:00") })],
      locked,
    );
    expect(posted?.businessDay).toBe("2026-12-07");
    expect(posted?.postedDay).toBe("2026-12-09");
  });
});

describe("post: movement signs", () => {
  it.each([
    ["delivery_in", -100],
    ["delivery_in", 0],
    ["sale", 100],
  ] as const)("refuses a %s of %i litres", (type, litres) => {
    expect(() =>
      post([move({ type, litres, at: new Date("2026-12-09T10:00:00+03:00") })], calendar),
    ).toThrow();
  });

  it("refuses fractional litres", () => {
    expect(() =>
      post(
        [move({ type: "adjustment", litres: 1.5, at: new Date("2026-12-09T10:00:00+03:00") })],
        calendar,
      ),
    ).toThrow();
  });

  it("accepts adjustments and corrections of either sign, and a zero sale", () => {
    const at = new Date("2026-12-09T10:00:00+03:00");
    expect(
      post(
        [
          move({ type: "adjustment", litres: -30, at }),
          move({ type: "correction", litres: 30, at }),
          move({ type: "sale", litres: 0, at }),
        ],
        calendar,
      ),
    ).toHaveLength(3);
  });
});

describe("stockOf", () => {
  const posted = post(
    [
      move({
        id: "a",
        type: "delivery_in",
        litres: 32_000,
        at: new Date("2026-12-09T08:00:00+03:00"),
      }),
      move({ id: "b", type: "sale", litres: -9_000, at: new Date("2026-12-09T18:00:00+03:00") }),
      move({ id: "c", type: "adjustment", litres: -25, at: new Date("2026-12-09T18:00:00+03:00") }),
      move({
        id: "d",
        tankId: "t91",
        type: "delivery_in",
        litres: 20_000,
        at: new Date("2026-12-09T08:00:00+03:00"),
      }),
      move({ id: "e", type: "sale", litres: -7_000, at: new Date("2026-12-10T06:00:00+03:00") }),
    ],
    calendar,
  );

  it("is the sum of a tank's movements", () => {
    expect(stockOf(posted, "t95")).toBe(15_975);
  });

  it("counts only movements at or before asOf", () => {
    expect(stockOf(posted, "t95", new Date("2026-12-09T18:00:00+03:00"))).toBe(22_975);
  });

  it("is zero for a tank with no movements", () => {
    expect(stockOf(posted, "t98")).toBe(0);
  });
});

describe("daysOfCover", () => {
  it("divides stock by the average daily sales of the last seven days", () => {
    // average 5,000 L/day; 15,000 L lasts 3 days
    expect(daysOfCover(15_000, [4_000, 6_000, 5_000, 5_000, 5_000, 4_500, 5_500])).toEqual({
      days: 3,
      status: "ok",
    });
  });

  it("prompts the station to order below 2 days", () => {
    expect(daysOfCover(9_500, [5_000, 5_000, 5_000, 5_000, 5_000, 5_000, 5_000]).status).toBe(
      "order",
    );
  });

  it("raises a low-stock alert below 1.2 days", () => {
    expect(daysOfCover(5_900, [5_000, 5_000, 5_000, 5_000, 5_000, 5_000, 5_000])).toEqual({
      days: 1.18,
      status: "low",
    });
  });

  it("is exactly 2 days at the boundary, which is not yet an order prompt", () => {
    expect(daysOfCover(10_000, [5_000, 5_000, 5_000, 5_000, 5_000, 5_000, 5_000]).status).toBe(
      "ok",
    );
  });

  it("has no figure when the tank sold nothing", () => {
    expect(daysOfCover(10_000, [0, 0, 0, 0, 0, 0, 0])).toEqual({ days: null, status: "ok" });
    expect(daysOfCover(10_000, [])).toEqual({ days: null, status: "ok" });
  });
});

describe("post: automatic Day lock", () => {
  it("treats every day up to lockedThrough as locked", () => {
    const calendar: DayCalendar = {
      morningStart: "06:00",
      lockedDays: new Set(),
      lockedThrough: "2026-12-07",
    };
    const [old, open] = post(
      [
        move({
          id: "old",
          type: "correction",
          litres: 5,
          at: new Date("2026-12-05T12:00:00+03:00"),
        }),
        move({
          id: "open",
          type: "correction",
          litres: 5,
          at: new Date("2026-12-08T12:00:00+03:00"),
        }),
      ],
      calendar,
    );
    expect(old?.postedDay).toBe("2026-12-08");
    expect(open?.postedDay).toBe("2026-12-08");
  });
});
