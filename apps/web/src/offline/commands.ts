/**
 * The steps that work without a signal (release 2 plan, default 57): the station's shift and
 * receipt work and requests, and every driver and dispatcher job step. Office work needs a signal.
 */
export const OFFLINE_TYPES = new Set([
  "SaveShiftDraft",
  "CloseShift",
  "ConfirmReceipt",
  "RaiseRequests",
  "CarrierAccept",
  "CarrierReject",
  "AssignDriver",
  "RecordLoaded",
  "CheckQr",
  "SkipQr",
  "RecordDelivered",
  "RecordNotDelivered",
]);

/** What a refusal holds back (default 59): the request, the shift, or the station's new requests. */
export function scopeOf(type: string, payload: unknown): string {
  const p = (payload ?? {}) as Record<string, unknown>;
  if (typeof p.requestId === "string") return `request:${p.requestId}`;
  if (typeof p.shiftId === "string" && type !== "CloseShift") return `shift:${p.shiftId}`;
  if (typeof p.stationId === "string" && typeof p.businessDate === "string")
    return `shift:${p.stationId}|${p.businessDate}|${String(p.shift)}`;
  if (typeof p.stationId === "string") return `station:${p.stationId}`;
  return type;
}
