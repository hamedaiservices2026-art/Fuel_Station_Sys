import { describe, expect, it } from "vitest";
import { scoreCarrier, type CarrierJobFacts } from "./carrier-performance";

const t = (hhmm: string, day = "09") => new Date(`2026-12-${day}T${hhmm}:00+03:00`);
const period = { from: t("00:00", "01"), to: t("00:00", "31") };

const job = (over: Partial<CarrierJobFacts>): CarrierJobFacts => ({
  requestId: "r",
  carrierId: "carrier-a",
  deliveryStationId: "OKT-001",
  assignedAt: t("08:00"),
  dueAt: t("22:00"),
  respondedAt: t("08:30"),
  response: "accepted",
  outcome: "delivered",
  deliveredAt: t("14:00"),
  deliveredLitres: 32_000,
  qrSkipped: false,
  ...over,
});

const jobs: CarrierJobFacts[] = [
  job({ requestId: "r1" }), // on time, responded in 30 min, delivered 6 h after assignment
  job({
    requestId: "r2",
    respondedAt: t("09:00"),
    deliveredAt: t("23:00"),
    deliveredLitres: 36_000,
    deliveryStationId: "OKT-002",
  }), // late
  job({
    requestId: "r3",
    respondedAt: t("08:15"),
    response: "rejected",
    outcome: null,
    deliveredAt: null,
    deliveredLitres: null,
  }),
  job({ requestId: "r4", outcome: "not_delivered", deliveredAt: null, deliveredLitres: null }),
  job({ requestId: "x1", deliveryStationId: null, deliveredLitres: 30_000, qrSkipped: false }), // External delivery
  job({ requestId: "r5", qrSkipped: true, deliveredLitres: 32_000 }),
];

describe("scoreCarrier", () => {
  const perf = scoreCarrier(jobs, period);

  it("counts assigned, accepted, rejected, delivered and not delivered jobs", () => {
    expect(perf).toMatchObject({
      assigned: 6,
      accepted: 5,
      rejected: 1,
      delivered: 4,
      notDelivered: 1,
    });
  });

  it("averages response and delivery time in minutes from assignment", () => {
    // responses: 30, 60, 15, 30, 30, 30 -> 195 / 6 = 32.5
    expect(perf.avgResponseMinutes).toBe(32.5);
    // deliveries: 360, 900, 360, 360 -> 495
    expect(perf.avgDeliveryMinutes).toBe(495);
  });

  it("counts On time against the Due time", () => {
    // 3 of 4 delivered by their Due time
    expect(perf.onTimePercent).toBe(75);
  });

  it("sums delivered litres, including External deliveries, and lists the stations served", () => {
    expect(perf.litres).toBe(32_000 + 36_000 + 30_000 + 32_000);
    expect(perf.stationsServed).toEqual(["OKT-001", "OKT-002"]);
    expect(perf.qrSkipped).toBe(1);
  });

  it("weights the Carrier score 40% on time, 30% acceptance, 30% delivery success", () => {
    // on time 75, acceptance 5/6 = 83.33, success 4/5 = 80 -> 30 + 25 + 24 = 79
    expect(perf.acceptancePercent).toBe(83.3);
    expect(perf.deliverySuccessPercent).toBe(80);
    expect(perf.score).toBe(79);
  });

  it("only counts jobs assigned inside the period", () => {
    const outside = job({
      requestId: "old",
      assignedAt: t("08:00", "01"),
      dueAt: t("22:00", "01"),
    });
    const narrow = { from: t("00:00", "05"), to: t("00:00", "31") };
    expect(scoreCarrier([...jobs, outside], narrow).assigned).toBe(6);
  });

  it("gives no score until the carrier has delivered or failed a job", () => {
    const pending = scoreCarrier(
      [job({ outcome: null, deliveredAt: null, deliveredLitres: null })],
      period,
    );
    expect(pending).toMatchObject({
      assigned: 1,
      onTimePercent: null,
      deliverySuccessPercent: null,
      score: null,
    });
    expect(scoreCarrier([], period)).toMatchObject({
      assigned: 0,
      avgResponseMinutes: null,
      score: null,
    });
  });
});
