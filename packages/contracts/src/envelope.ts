import { z } from "zod";

/** An instant sent as ISO 8601 text with an offset, read as a Date. */
export const instant = z.iso.datetime({ offset: true }).transform((text) => new Date(text));

/**
 * Every operational write is one command sent to the Command gateway (ADR 0009). The device
 * chooses `commandId`; a repeated id returns the first answer, so a retry never writes twice.
 */
export const commandEnvelope = z.object({
  commandId: z.uuid(),
  type: z.string().min(1),
  payload: z.unknown(),
  issuedAt: instant,
  deviceId: z.string().max(200).nullable().default(null),
});
export type CommandEnvelope = z.infer<typeof commandEnvelope>;
export type CommandEnvelopeInput = z.input<typeof commandEnvelope>;
