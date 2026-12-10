import { describe, expect, it } from "vitest";
import { keepDates, reviveDates } from "./kept-reads";

describe("kept reads", () => {
  it("brings Dates back as Dates and leaves date-like text as text", () => {
    const data = {
      dueAt: new Date("2026-12-10T05:00:00Z"),
      validFrom: "2026-12-10T05:00:00Z",
      n: [1],
    };
    const back = reviveDates<typeof data>(keepDates(data));
    expect(back.dueAt).toBeInstanceOf(Date);
    expect(back.dueAt.getTime()).toBe(data.dueAt.getTime());
    expect(back.validFrom).toBe("2026-12-10T05:00:00Z");
    expect(back.n).toEqual([1]);
  });
});
