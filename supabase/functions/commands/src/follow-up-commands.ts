import { jobLinkPayloads, shiftFollowUpPayloads } from "@okten/contracts";
import { corrections, ledger, shiftClose } from "@okten/domain";
import { hashToken } from "./actor-resolver";
import { refused } from "./outcome";
import type {
  Clock,
  CorrectionWrite,
  JobLinkStore,
  Outcome,
  ResolvedActor,
  ShiftStore,
  Store,
} from "./ports";
import { uuidFromKey } from "./shift-commands";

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

/** A Job link can be issued while the driver still has work to do on the job. */
const LINKABLE = new Set(["accepted", "in_transit"]);

/** CorrectShift, RequestCorrection and SaveShiftDraft: what happens to a shift around its close. */
export async function handleFollowUpCommand(
  envelope: Envelope,
  resolved: ResolvedActor,
  base: Base,
  refuse: Refuse,
  ports: { store: Store; shifts: ShiftStore; clock: Clock },
): Promise<Outcome> {
  const { actor } = resolved;
  const { shifts } = ports;
  const accepted = (extra: { shiftId?: string; stationId?: string }): Outcome => ({
    status: "accepted",
    commandId: envelope.commandId,
    ...extra,
  });
  const finish = async (result: "committed" | "conflict", outcome: Outcome) =>
    result === "committed" ? outcome : conflict(envelope.commandId, ports.store);

  if (envelope.type === "SaveShiftDraft") {
    const parsed = shiftFollowUpPayloads.SaveShiftDraft.safeParse(envelope.payload);
    if (!parsed.success) return refuse("invalid_payload", parsed.error.message);
    const input = parsed.data;
    if (actor.kind !== "station_supervisor" || actor.stationId !== input.stationId) {
      return refuse("not_permitted", "Only the station's supervisor edits its open shift");
    }
    const closedId = await shifts.findClosedShiftId(
      resolved.orgId,
      input.stationId,
      input.businessDate,
      input.shift,
    );
    if (closedId)
      return refuse("already_closed", "This shift is closed; ask Management for a correction");
    const outcome = accepted({ stationId: input.stationId });
    return finish(await shifts.saveDraft({ ...base, outcome, ...input }), outcome);
  }

  if (envelope.type === "RequestCorrection") {
    const parsed = shiftFollowUpPayloads.RequestCorrection.safeParse(envelope.payload);
    if (!parsed.success) return refuse("invalid_payload", parsed.error.message);
    const input = parsed.data;
    const closed = await shifts.loadClosedShift(resolved.orgId, input.shiftId);
    if (!closed) return refuse("not_found", "No such closed shift");
    if (actor.kind !== "station_supervisor" || actor.stationId !== closed.stationId) {
      return refuse("not_permitted", "Only the station's supervisor asks to correct its shifts");
    }
    const outcome = accepted({ shiftId: input.shiftId });
    const result = await shifts.commitCorrectionRequest({
      ...base,
      outcome,
      ...input,
      notifications: [
        { kind: "correction_requested", ref: input.shiftId, audience: { kind: "management" } },
      ],
    });
    return finish(result, outcome);
  }

  // CorrectShift
  const parsed = shiftFollowUpPayloads.CorrectShift.safeParse(envelope.payload);
  if (!parsed.success) return refuse("invalid_payload", parsed.error.message);
  const input = parsed.data;
  if (actor.kind !== "management")
    return refuse("not_permitted", "Only Management corrects a closed shift");
  const shift = await shifts.loadClosedShift(resolved.orgId, input.shiftId);
  if (!shift) return refuse("not_found", "No such closed shift");
  const following = shiftClose.nextShift(shift.businessDate, shift.shift);
  const nextId = await shifts.findClosedShiftId(
    resolved.orgId,
    shift.stationId,
    following.businessDate,
    following.shift,
  );
  const next = nextId ? await shifts.loadClosedShift(resolved.orgId, nextId) : null;

  const decided = corrections.correct(input.change, {
    actor,
    now: ports.clock.now(),
    correctionId: input.correctionId,
    reason: input.reason,
    shift: shift.inputs,
    next: next?.inputs ?? null,
  });
  if (!decided.ok) return refuse(decided.error.code, decided.error.message);
  const record = decided.value;

  const withIds = await Promise.all(
    record.movements.map(async (m) => ({ ...m, id: await uuidFromKey(m.id) })),
  );
  const movements = ledger.post(withIds, shift.calendar).map((m) => ({
    ...m,
    stationId: shift.stationId,
    sourceTable: "corrections",
    sourceId: input.correctionId,
  }));

  const values: CorrectionWrite["values"] = [];
  const change = input.change;
  if (change.kind === "meter_reading") {
    values.push({
      shiftId: input.shiftId,
      kind: "current",
      refId: change.nozzleId,
      value: change.current,
    });
    if (next)
      values.push({
        shiftId: next.inputs.context.shiftId,
        kind: "previous",
        refId: change.nozzleId,
        value: change.current,
      });
  } else if (change.kind === "dip") {
    values.push({ shiftId: input.shiftId, kind: "dip", refId: change.tankId, value: change.dip });
    if (next)
      values.push({
        shiftId: next.inputs.context.shiftId,
        kind: "opening",
        refId: change.tankId,
        value: change.dip,
      });
  } else {
    values.push({
      shiftId: input.shiftId,
      kind: "takings",
      refId: change.methodId,
      value: change.amountHalalas,
    });
  }

  const outcome = accepted({ shiftId: input.shiftId });
  const result = await shifts.commitCorrection({
    ...base,
    outcome,
    stationId: shift.stationId,
    record,
    values,
    correctionRequestId: input.correctionRequestId ?? null,
    movements,
    notifications: [
      {
        kind: "shift_corrected",
        ref: input.shiftId,
        audience: { kind: "station", stationId: shift.stationId },
      },
    ],
  });
  return finish(result, outcome);
}

/**
 * IssueJobLink: the carrier's dispatcher sends a Driver a link for one open job. The token is made
 * on the dispatcher's device; only its hash is kept, and earlier links for the job stop working.
 */
export async function handleJobLinkCommand(
  envelope: Envelope,
  resolved: ResolvedActor,
  base: Base,
  refuse: Refuse,
  ports: { store: Store; jobLinks: JobLinkStore },
): Promise<Outcome> {
  const parsed = jobLinkPayloads.IssueJobLink.safeParse(envelope.payload);
  if (!parsed.success) return refuse("invalid_payload", parsed.error.message);
  const input = parsed.data;
  const { actor } = resolved;
  if (actor.kind !== "dispatcher")
    return refuse("not_permitted", "Only the carrier's dispatcher sends job links");
  const job = await ports.jobLinks.openJobOf(resolved.orgId, input.requestId);
  if (!job) return refuse("not_found", "This request has no open carrier job");
  if (job.carrierId !== actor.carrierId)
    return refuse("not_permitted", "This job belongs to another carrier");
  if (!LINKABLE.has(job.status))
    return refuse("not_allowed_in_status", "Accept the job before sending the driver a link");
  const outcome: Outcome = {
    status: "accepted",
    commandId: envelope.commandId,
    requestIds: [input.requestId],
  };
  const result = await ports.jobLinks.commitJobLink({
    ...base,
    outcome,
    carrierJobId: job.carrierJobId,
    tokenHash: await hashToken(input.token),
  });
  return result === "committed" ? outcome : conflict(envelope.commandId, ports.store);
}

async function conflict(commandId: string, store: Store): Promise<Outcome> {
  return (
    (await store.findOutcome(commandId)) ??
    refused(commandId, "conflict", "Someone else saved this at the same time; reload")
  );
}
