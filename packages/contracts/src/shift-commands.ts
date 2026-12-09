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
