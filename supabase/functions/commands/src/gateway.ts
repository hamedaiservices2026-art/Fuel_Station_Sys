import {
  commandEnvelope,
  jobLinkPayloads,
  requestCommandPayloads,
  shiftFollowUpPayloads,
  shiftCommandPayloads,
  type RequestCommandType,
} from "@okten/contracts";
import { fuelRequest, ledger } from "@okten/domain";
import type {
  Credentials,
  GatewayPorts,
  NotificationIntent,
  Outcome,
  ResolvedActor,
  StoredRequest,
  Write,
} from "./ports";
import { refused } from "./outcome";
import { handleShiftCommand } from "./shift-commands";
import { handleFollowUpCommand, handleJobLinkCommand } from "./follow-up-commands";
import { handleUserCommand, userCommandTypes } from "./user-commands";
import { driverCommandTypes, handleDriverCommand } from "./driver-commands";

type RequestEvent = fuelRequest.RequestEvent;
type FuelRequest = fuelRequest.FuelRequest;

const CREATION_TYPES = new Set(["RaiseRequests", "CreateForStation", "BookExternalDelivery"]);

/**
 * The Command gateway: the only write path for operational data (ADR 0009). In order: check the
 * envelope, answer a repeated command id with its first answer, resolve the actor, load the state,
 * run the domain's decide, and write rows, events, movements and notifications in one commit.
 */
export function createGateway({ store, shifts, jobLinks, users, actors, clock }: GatewayPorts) {
  return async function handle(raw: unknown, credentials: Credentials): Promise<Outcome> {
    const parsedEnvelope = commandEnvelope.safeParse(raw);
    if (!parsedEnvelope.success)
      return refused(null, "invalid_envelope", parsedEnvelope.error.message);
    const envelope = parsedEnvelope.data;

    const previous = await store.findOutcome(envelope.commandId);
    if (previous) return previous;

    const resolved = await actors.resolve(credentials);
    if (!resolved)
      return refused(
        envelope.commandId,
        "unauthenticated",
        "Sign in again, or ask for a new job link",
      );

    const base = {
      orgId: resolved.orgId,
      commandId: envelope.commandId,
      type: envelope.type,
      actor: resolved,
      issuedAt: envelope.issuedAt,
      deviceId: envelope.deviceId,
    };
    const refuse = async (code: string, message: string, details?: unknown) => {
      const outcome = refused(envelope.commandId, code, message, details);
      await store.recordRefusal({ ...base, outcome });
      return outcome;
    };

    if (envelope.type in shiftCommandPayloads) {
      if (!shifts) return refuse("unknown_command", `Unknown command ${envelope.type}`);
      return handleShiftCommand(envelope, resolved, base, refuse, { store, shifts, clock });
    }
    if (envelope.type in shiftFollowUpPayloads) {
      if (!shifts) return refuse("unknown_command", `Unknown command ${envelope.type}`);
      return handleFollowUpCommand(envelope, resolved, base, refuse, { store, shifts, clock });
    }
    if (envelope.type in jobLinkPayloads) {
      if (!jobLinks) return refuse("unknown_command", `Unknown command ${envelope.type}`);
      return handleJobLinkCommand(envelope, resolved, base, refuse, { store, jobLinks });
    }
    if (userCommandTypes.has(envelope.type)) {
      if (!users) return refuse("unknown_command", `Unknown command ${envelope.type}`);
      return handleUserCommand(envelope, resolved, base, refuse, { store, users });
    }
    if (driverCommandTypes.has(envelope.type)) {
      if (!users) return refuse("unknown_command", `Unknown command ${envelope.type}`);
      return handleDriverCommand(envelope, resolved, base, refuse, { store, users });
    }
    if (!(envelope.type in requestCommandPayloads)) {
      return refuse("unknown_command", `Unknown command ${envelope.type}`);
    }
    const schema = requestCommandPayloads[envelope.type as RequestCommandType];
    const parsedPayload = schema.safeParse(envelope.payload);
    if (!parsedPayload.success) return refuse("invalid_payload", parsedPayload.error.message);
    const { requestId, ...rest } = parsedPayload.data as { requestId?: string };
    const command = (
      CREATION_TYPES.has(envelope.type) ? parsedPayload.data : rest
    ) as fuelRequest.RequestCommand;
    command.type = envelope.type as fuelRequest.RequestCommandType;

    let stored: StoredRequest | null = null;
    if (!CREATION_TYPES.has(envelope.type)) {
      stored = await store.loadRequest(resolved.orgId, requestId as string);
      if (!stored) return refuse("not_found", "No such request");
    }

    const stations = new Map<string, fuelRequest.StationFacts>();
    for (const stationId of stationIdsFor(command, stored?.request ?? null)) {
      const facts = await store.loadStation(resolved.orgId, stationId);
      if (facts) stations.set(stationId, facts);
    }
    const driverId = "driverId" in command ? command.driverId : null;
    const driver = driverId ? await store.loadDriver(resolved.orgId, driverId) : undefined;
    const now = clock.now();
    const ctx: fuelRequest.RequestContext = {
      actor: resolved.actor,
      now,
      limits: await store.loadRequestLimits(resolved.orgId),
      station: (id) => stations.get(id),
      driver: (id) => (driver?.id === id ? driver : undefined),
      regionOwners: await store.loadRegionOwners(resolved.orgId),
    };

    const decision = fuelRequest.decide(stored?.request ?? null, command, ctx);
    if (!decision.ok) return refuse(decision.error.code, decision.error.message);

    const requests = foldByRequest(decision.value, stored);
    const movements: Write["movements"] = [];
    for (const event of decision.value) {
      if (event.type !== "ReceiptConfirmed") continue;
      const stationId = requests.find((r) => r.after.id === event.requestId)?.after
        .deliveryStationId as string;
      const calendar = await store.loadDayCalendar(resolved.orgId, stationId);
      for (const posted of ledger.post(event.movements, calendar)) {
        movements.push({
          ...posted,
          stationId,
          sourceTable: "receipts",
          sourceId: event.requestId,
        });
      }
    }

    const outcome: Outcome = {
      status: "accepted",
      commandId: envelope.commandId,
      requestIds: requests.map((r) => r.after.id),
    };
    const result = await store.commit({
      ...base,
      outcome,
      requests,
      movements,
      notifications: requests.flatMap((r) => notificationsFor(r.events, r.after, resolved)),
    });
    if (result === "conflict") {
      const first = await store.findOutcome(envelope.commandId);
      if (first) return first;
      return refused(
        envelope.commandId,
        "conflict",
        "Someone else changed this request first; reload and try again",
      );
    }
    return outcome;
  };
}

/** The stations a command needs facts for: the request's, and any station the command names. */
function stationIdsFor(command: fuelRequest.RequestCommand, request: FuelRequest | null): string[] {
  const ids = new Set<string>();
  if (request?.stationId) ids.add(request.stationId);
  if (request?.deliveryStationId) ids.add(request.deliveryStationId);
  if ("stationId" in command) ids.add(command.stationId);
  if (command.type === "Book" && command.deliveryStationId) ids.add(command.deliveryStationId);
  return [...ids];
}

function foldByRequest(events: RequestEvent[], stored: StoredRequest | null): Write["requests"] {
  const byId = new Map<string, Write["requests"][number]>();
  for (const event of events) {
    let entry = byId.get(event.requestId);
    if (!entry) {
      const before = stored && stored.request.id === event.requestId ? stored : null;
      entry = { before, after: before?.request as FuelRequest, events: [] };
      byId.set(event.requestId, entry);
    }
    entry.after = fuelRequest.evolve(entry.after ?? null, event);
    entry.events.push(event);
  }
  return [...byId.values()];
}

/** Who hears about each step (brief: notifications). */
function notificationsFor(
  events: RequestEvent[],
  request: FuelRequest,
  by: ResolvedActor,
): NotificationIntent[] {
  const out: NotificationIntent[] = [];
  const to = (kind: string, audience: NotificationIntent["audience"]) =>
    out.push({ kind, ref: request.id, audience });
  const station = request.deliveryStationId;
  const owner = request.ownerId;
  for (const event of events) {
    switch (event.type) {
      case "Raised":
        to("request_raised", { kind: "region_owner", stationId: event.stationId });
        break;
      case "CreatedForStation":
        to("request_created_for_station", { kind: "station", stationId: event.stationId });
        break;
      case "Rejected":
        if (station) to("request_rejected", { kind: "station", stationId: station });
        break;
      case "Cancelled":
        if (station && by.actor.kind !== "station_supervisor")
          to("request_cancelled", { kind: "station", stationId: station });
        break;
      case "Booked":
        to("job_assigned", { kind: "carrier", carrierId: event.carrierId });
        break;
      case "ExternalDeliveryBooked":
        to("job_assigned", { kind: "carrier", carrierId: event.carrierId });
        break;
      case "CarrierSwapped":
        to("job_assigned", { kind: "carrier", carrierId: event.carrierId });
        break;
      case "CarrierAccepted":
        if (event.driverId)
          to("job_given_to_driver", { kind: "profile", profileId: event.driverId });
        break;
      case "DriverAssigned":
        to("job_given_to_driver", { kind: "profile", profileId: event.driverId });
        break;
      case "CarrierRejected":
        if (owner) to("carrier_rejected", { kind: "profile", profileId: owner });
        break;
      case "Delivered":
        if (station) to("delivery_waiting_receipt", { kind: "station", stationId: station });
        break;
      case "NotDelivered":
        if (owner) to("not_delivered", { kind: "profile", profileId: owner });
        break;
      case "ReceiptConfirmed":
        if (event.status === "variance") {
          if (owner) to("delivery_variance", { kind: "profile", profileId: owner });
          to("delivery_variance", { kind: "management" });
        }
        break;
      default:
        break;
    }
  }
  return out;
}
