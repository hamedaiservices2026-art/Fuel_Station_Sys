import { requestCommandPayloads, type RequestCommandType } from "@okten/contracts";
import { fuelRequest } from "@okten/domain";
import type { Outcome } from "@okten/gateway";
import type { Catalog, DriverRow, JobView, Profile, RequestRow } from "../backend/types";

type Refused = Extract<Outcome, { status: "refused" }>;

/** The domain's actor for the person on this phone, or for a Job link. */
export function actorOf(me: Profile | null, jobLinkRequestId?: string): fuelRequest.Actor | null {
  if (jobLinkRequestId) return { kind: "driver", via: "link", requestId: jobLinkRequestId };
  if (!me) return null;
  switch (me.role) {
    case "management":
      return { kind: "management", profileId: me.id };
    case "movement_supervisor":
      // Whether they may move a load to another station is not known here; office work is online.
      return { kind: "movement_supervisor", profileId: me.id, canChangeDeliveryStation: false };
    case "station_supervisor":
      return { kind: "station_supervisor", profileId: me.id, stationId: me.stationId ?? "" };
    case "dispatcher":
      return { kind: "dispatcher", profileId: me.id, carrierId: me.carrierId ?? "" };
    case "driver":
      return { kind: "driver", via: "account", profileId: me.id, carrierId: me.carrierId ?? "" };
  }
}

export interface LocalFacts {
  actor: fuelRequest.Actor;
  catalog: Catalog;
  drivers: DriverRow[];
  carrierId: string | null;
  now: Date;
}

/**
 * Run a request command through the domain on the phone (ADR 0013): the rows as they would be
 * after it, marked waiting, or the refusal the gateway would give. Commands that are not request
 * commands, and requests this phone has not loaded, come back unchanged.
 */
export function applyLocally(
  rows: RequestRow[],
  type: string,
  payload: Record<string, unknown>,
  facts: LocalFacts,
): { ok: true; rows: RequestRow[] } | { ok: false; refusal: Refused } {
  if (!(type in requestCommandPayloads)) return { ok: true, rows };
  // The same schema the gateway reads the payload with (text instants become Dates).
  const parsed = requestCommandPayloads[type as RequestCommandType].safeParse(payload);
  if (!parsed.success)
    return {
      ok: false,
      refusal: {
        status: "refused",
        commandId: null,
        code: "invalid_payload",
        message: parsed.error.message,
      },
    };
  const data = parsed.data as Record<string, unknown>;
  const { requestId, ...rest } = data;
  const creation = ["RaiseRequests", "CreateForStation", "BookExternalDelivery"].includes(type);
  const command = { ...(creation ? data : rest), type } as fuelRequest.RequestCommand;
  const current = creation ? null : rows.find((r) => r.id === requestId);
  if (!creation && !current) return { ok: true, rows };
  const ctx: fuelRequest.RequestContext = {
    actor: facts.actor,
    now: facts.now,
    limits: fuelRequest.DEFAULT_REQUEST_LIMITS,
    station: (id) => {
      const s = facts.catalog.stations.find((x) => x.id === id);
      return (
        s && {
          id: s.id,
          regionId: s.regionId,
          qrCode: s.qrCode,
          terminalId: s.terminalId,
          tanks: facts.catalog.tanks
            .filter((t) => t.stationId === id)
            .map((t) => ({ id: t.id, productId: t.productId, capacityLitres: t.capacityLitres })),
        }
      );
    },
    driver: (id) => {
      const d = facts.drivers.find((x) => x.id === id);
      return d && facts.carrierId
        ? {
            id: d.id,
            carrierId: facts.carrierId,
            fullName: d.fullName,
            mobile: d.phone ?? "",
            active: d.active,
          }
        : undefined;
    },
    regionOwners: [],
  };
  const decision = fuelRequest.decide(current ?? null, command, ctx);
  if (!decision.ok)
    return {
      ok: false,
      refusal: {
        status: "refused",
        commandId: null,
        code: decision.error.code,
        message: decision.error.message,
      },
    };
  let next = [...rows];
  for (const event of decision.value) {
    const index = next.findIndex((r) => r.id === event.requestId);
    const before = index >= 0 ? next[index] : null;
    const after: RequestRow = {
      ...fuelRequest.evolve(before ?? null, event),
      no: before?.no ?? 0,
      waiting: true,
    };
    next = index >= 0 ? next.map((r, i) => (i === index ? after : r)) : [after, ...next];
  }
  return { ok: true, rows: next };
}

/** A Job link page's view after a queued driver step. */
export function patchJobView(
  view: JobView,
  type: string,
  payload: Record<string, unknown>,
): JobView {
  switch (type) {
    case "RecordLoaded":
      return { ...view, status: "in_transit", loadedLitres: Number(payload.loadedLitres) };
    case "CheckQr":
      return { ...view, qr: "checked" };
    case "RecordDelivered":
      return { ...view, status: "delivered", deliveredLitres: Number(payload.deliveredLitres) };
    case "RecordNotDelivered":
      return { ...view, status: "not_delivered" };
    default:
      return view;
  }
}
