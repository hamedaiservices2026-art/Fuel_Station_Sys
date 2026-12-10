import { shiftCommandPayloads } from "@okten/contracts";
import { ledger, shiftClose } from "@okten/domain";
import { refused } from "./outcome";
import type { Clock, NotificationIntent, Outcome, ResolvedActor, ShiftStore, Store } from "./ports";

type Envelope = {
  commandId: string;
  type: string;
  payload: unknown;
  issuedAt: Date;
  deviceId: string | null;
};
type Base = {
  orgId: string;
  commandId: string;
  type: string;
  actor: ResolvedActor;
  issuedAt: Date;
  deviceId: string | null;
};
type Refuse = (code: string, message: string, details?: unknown) => Promise<Outcome>;

/** A stable UUID for a key such as "<shift id>/sale/<tank id>", so a retried close writes the same ids. */
export async function uuidFromKey(key: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)),
  );
  digest[6] = ((digest[6] ?? 0) & 0x0f) | 0x80; // version 8: custom
  digest[8] = ((digest[8] ?? 0) & 0x3f) | 0x80; // RFC 4122 variant
  const hex = [...digest.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** GoLive and CloseShift: the shift side of the Command gateway. */
export async function handleShiftCommand(
  envelope: Envelope,
  resolved: ResolvedActor,
  base: Base,
  refuse: Refuse,
  ports: { store: Store; shifts: ShiftStore; clock: Clock },
): Promise<Outcome> {
  const { actor } = resolved;
  const now = ports.clock.now();

  if (envelope.type === "GoLive") {
    const parsed = shiftCommandPayloads.GoLive.safeParse(envelope.payload);
    if (!parsed.success) return refuse("invalid_payload", parsed.error.message);
    const input = parsed.data;
    const allowed =
      actor.kind === "management" ||
      (actor.kind === "station_supervisor" && actor.stationId === input.stationId);
    if (!allowed)
      return refuse(
        "not_permitted",
        "Only Management or the station's supervisor sets its opening figures",
      );
    const setup = await ports.shifts.loadGoLiveSetup(resolved.orgId, input.stationId, input.at);
    if (!setup) return refuse("not_found", "Unknown station");
    const decided = shiftClose.goLive(input, setup.context);
    if (!decided.ok)
      return refuse("go_live_blocked", "Some opening figures are missing or wrong", decided.error);
    const movements = ledger.post(decided.value.movements, setup.calendar).map((m) => ({
      ...m,
      stationId: input.stationId,
      sourceTable: "station_go_live",
      sourceId: input.stationId,
    }));
    const outcome: Outcome = {
      status: "accepted",
      commandId: envelope.commandId,
      stationId: input.stationId,
    };
    const result = await ports.shifts.commitGoLive({
      ...base,
      outcome,
      stationId: input.stationId,
      at: input.at,
      input,
      movements,
    });
    return result === "committed" ? outcome : conflict(envelope.commandId, ports.store);
  }

  // CloseShift
  const parsed = shiftCommandPayloads.CloseShift.safeParse(envelope.payload);
  if (!parsed.success) return refuse("invalid_payload", parsed.error.message);
  const input = parsed.data;
  if (actor.kind !== "station_supervisor" || actor.stationId !== input.stationId) {
    return refuse("not_permitted", "Only the station's supervisor closes its shifts");
  }
  const setup = await ports.shifts.loadShiftSetup(
    resolved.orgId,
    input.stationId,
    input.businessDate,
    input.shift,
    input.shiftId,
  );
  if (!setup) return refuse("not_found", "Unknown station");
  if (!setup.goLiveAt)
    return refuse("not_live", "Type the station's opening readings and dips first");
  if (setup.context.start < setup.goLiveAt)
    return refuse("before_go_live", "This shift started before the station went live");
  if (setup.nozzlesWithoutOpening.length > 0) {
    return refuse(
      "missing_opening",
      "Some nozzles have no previous reading",
      setup.nozzlesWithoutOpening,
    );
  }
  if (setup.previousShiftOpen)
    return refuse("previous_shift_open", "Close the shift before this one first");
  if (now < shiftClose.closableFrom(setup.context.end)) {
    return refuse(
      "shift_not_ended",
      `A shift closes from ${shiftClose.EARLY_CLOSE_MINUTES} minutes before its end`,
    );
  }

  const draft: shiftClose.ShiftDraft = {
    attendantNames: input.attendantNames,
    readings: input.readings,
    dips: input.dips,
    takings: input.takings,
  };
  const closed = shiftClose.closeShift(draft, setup.context);
  if (!closed.ok)
    return refuse("shift_blocked", closed.error.map((b) => b.code).join(", "), closed.error);

  const withIds = await Promise.all(
    closed.value.movements.map(async (m) => ({ ...m, id: await uuidFromKey(m.id) })),
  );
  const movements = ledger.post(withIds, setup.calendar).map((m) => ({
    ...m,
    stationId: input.stationId,
    sourceTable: "shifts",
    sourceId: input.shiftId,
  }));

  const notifications: NotificationIntent[] = [];
  if (closed.value.tanks.some((t) => t.red)) {
    notifications.push({
      kind: "tank_variance",
      ref: input.shiftId,
      audience: { kind: "management" },
    });
    notifications.push({
      kind: "tank_variance",
      ref: input.shiftId,
      audience: { kind: "region_owner", stationId: input.stationId },
    });
  }
  if (closed.value.money.cashGapHalalas !== 0) {
    notifications.push({ kind: "cash_gap", ref: input.shiftId, audience: { kind: "management" } });
  }

  const outcome: Outcome = {
    status: "accepted",
    commandId: envelope.commandId,
    shiftId: input.shiftId,
  };
  const result = await ports.shifts.commitShift({
    ...base,
    outcome,
    stationId: input.stationId,
    businessDate: input.businessDate,
    shift: input.shift,
    draft,
    context: setup.context,
    closed: closed.value,
    movements,
    notifications,
  });
  return result === "committed" ? outcome : conflict(envelope.commandId, ports.store);
}

async function conflict(commandId: string, store: Store): Promise<Outcome> {
  return (
    (await store.findOutcome(commandId)) ??
    refused(commandId, "conflict", "This shift was closed at the same time; reload")
  );
}
