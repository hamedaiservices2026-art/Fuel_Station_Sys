import type { Instant, Litres } from "../shared/units";

/** One Carrier job as a carrier saw it, from the carrier jobs SQL view. A swapped job counts for each carrier it was assigned to. */
export interface CarrierJobFacts {
  requestId: string;
  carrierId: string;
  /** Null for an External delivery. */
  deliveryStationId: string | null;
  assignedAt: Instant;
  dueAt: Instant;
  respondedAt: Instant | null;
  response: "accepted" | "rejected" | null;
  outcome: "delivered" | "not_delivered" | null;
  deliveredAt: Instant | null;
  deliveredLitres: Litres | null;
  qrSkipped: boolean;
}

export interface Period {
  from: Instant;
  /** Exclusive. */
  to: Instant;
}

export interface CarrierPerformance {
  assigned: number;
  accepted: number;
  rejected: number;
  delivered: number;
  notDelivered: number;
  avgResponseMinutes: number | null;
  avgDeliveryMinutes: number | null;
  onTimePercent: number | null;
  acceptancePercent: number | null;
  deliverySuccessPercent: number | null;
  litres: Litres;
  stationsServed: string[];
  qrSkipped: number;
  /** 40% On time + 30% acceptance + 30% delivery success; null until all three can be measured. */
  score: number | null;
}

export const SCORE_WEIGHTS = { onTime: 0.4, acceptance: 0.3, deliverySuccess: 0.3 } as const;

const MINUTE = 60_000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (values: number[]) =>
  values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
const percent = (part: number, whole: number) => (whole ? (part * 100) / whole : null);
const maybe = (n: number | null) => (n === null ? null : round1(n));

/** A Carrier's performance over the jobs assigned to it in a period. */
export function scoreCarrier(jobs: readonly CarrierJobFacts[], period: Period): CarrierPerformance {
  const inPeriod = jobs.filter((j) => j.assignedAt >= period.from && j.assignedAt < period.to);
  const accepted = inPeriod.filter((j) => j.response === "accepted").length;
  const rejected = inPeriod.filter((j) => j.response === "rejected").length;
  const deliveredJobs = inPeriod.filter((j) => j.outcome === "delivered");
  const notDelivered = inPeriod.filter((j) => j.outcome === "not_delivered").length;

  const responseMinutes = inPeriod
    .filter((j) => j.respondedAt)
    .map((j) => ((j.respondedAt as Instant).getTime() - j.assignedAt.getTime()) / MINUTE);
  const deliveryMinutes = deliveredJobs
    .filter((j) => j.deliveredAt)
    .map((j) => ((j.deliveredAt as Instant).getTime() - j.assignedAt.getTime()) / MINUTE);
  const onTime = deliveredJobs.filter((j) => j.deliveredAt && j.deliveredAt <= j.dueAt).length;

  const onTimePercent = percent(onTime, deliveredJobs.length);
  const acceptancePercent = percent(accepted, accepted + rejected);
  const deliverySuccessPercent = percent(deliveredJobs.length, deliveredJobs.length + notDelivered);
  const score =
    onTimePercent === null || acceptancePercent === null || deliverySuccessPercent === null
      ? null
      : SCORE_WEIGHTS.onTime * onTimePercent +
        SCORE_WEIGHTS.acceptance * acceptancePercent +
        SCORE_WEIGHTS.deliverySuccess * deliverySuccessPercent;

  return {
    assigned: inPeriod.length,
    accepted,
    rejected,
    delivered: deliveredJobs.length,
    notDelivered,
    avgResponseMinutes: maybe(mean(responseMinutes)),
    avgDeliveryMinutes: maybe(mean(deliveryMinutes)),
    onTimePercent: maybe(onTimePercent),
    acceptancePercent: maybe(acceptancePercent),
    deliverySuccessPercent: maybe(deliverySuccessPercent),
    litres: deliveredJobs.reduce((sum, j) => sum + (j.deliveredLitres ?? 0), 0),
    stationsServed: [
      ...new Set(deliveredJobs.flatMap((j) => (j.deliveryStationId ? [j.deliveryStationId] : []))),
    ].sort(),
    qrSkipped: inPeriod.filter((j) => j.qrSkipped).length,
    score: maybe(score),
  };
}
