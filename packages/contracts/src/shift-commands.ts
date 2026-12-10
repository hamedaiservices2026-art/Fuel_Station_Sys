import { z } from "zod";
import { instant } from "./envelope";

const id = z.guid();
const whole = z.number().int().nonnegative();
const businessDate = z.iso.date();

/** Payload schemas of the shift commands, keyed by command type. */
export const shiftCommandPayloads = {
  /** Opening Meter readings and Dips, typed once per station before its first Shift. */
  GoLive: z.object({
    stationId: id,
    at: instant,
    readings: z.array(z.object({ nozzleId: id, reading: whole })),
    dips: z.array(z.object({ tankId: id, dip: whole, movementId: id })),
  }),
  CloseShift: z.object({
    shiftId: id,
    stationId: id,
    businessDate,
    shift: z.enum(["morning", "night"]),
    attendantNames: z.array(z.string().trim().min(1)).min(1),
    readings: z.array(
      z.object({ nozzleId: id, current: whole.nullable(), photoPath: z.string().nullable() }),
    ),
    dips: z.array(z.object({ tankId: id, dip: whole.nullable() })),
    takings: z.array(z.object({ methodId: id, amountHalalas: whole })),
  }),
} as const;

export type ShiftCommandType = keyof typeof shiftCommandPayloads;

const correctionChange = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("meter_reading"), nozzleId: id, current: whole }),
  z.object({ kind: z.literal("dip"), tankId: id, dip: whole }),
  z.object({ kind: z.literal("takings"), methodId: id, amountHalalas: whole }),
]);

const draft = z.object({
  attendantNames: z.array(z.string()),
  readings: z.array(
    z.object({ nozzleId: id, current: whole.nullable(), photoPath: z.string().nullable() }),
  ),
  dips: z.array(z.object({ tankId: id, dip: whole.nullable() })),
  takings: z.array(z.object({ methodId: id, amountHalalas: whole })),
});

/** Corrections, correction requests and open shift drafts. */
export const shiftFollowUpPayloads = {
  /** Management corrects a closed shift, with a reason (ADR 0006). */
  CorrectShift: z.object({
    correctionId: id,
    shiftId: id,
    change: correctionChange,
    reason: z.string().trim().min(1),
    correctionRequestId: id.optional(),
  }),
  /** A station asks Management to correct one of its closed shifts. */
  RequestCorrection: z.object({
    correctionRequestId: id,
    shiftId: id,
    note: z.string().trim().min(1),
  }),
  /** Save what the station has typed so far in an open shift. */
  SaveShiftDraft: z.object({
    stationId: id,
    businessDate,
    shift: z.enum(["morning", "night"]),
    draft,
  }),
} as const;

/**
 * The dispatcher's device makes a random Job link token and sends it once; the server keeps only its
 * hash and revokes earlier links for the job (ADR 0005).
 */
export const jobLinkPayloads = {
  IssueJobLink: z.object({ requestId: id, token: z.string().min(32).max(200) }),
} as const;
