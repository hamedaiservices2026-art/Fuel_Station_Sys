import { decide } from "./decide";
import { evolve } from "./evolve";
import {
  DEFAULT_REQUEST_LIMITS,
  type Actor,
  type FuelRequest,
  type RequestCommand,
  type RequestContext,
  type RequestEvent,
  type DriverFacts,
  type StationFacts,
} from "./types";
import type { RegionOwnerRow } from "../region-ownership";

export const NOW = new Date("2026-12-09T08:00:00+03:00");

export const stations: Record<string, StationFacts> = {
  "OKT-001": {
    id: "OKT-001",
    regionId: "eastern",
    qrCode: "QR-OKT-001",
    terminalId: "dammam",
    tanks: [
      { id: "t001-95a", productId: "95", capacityLitres: 40_000 },
      { id: "t001-95b", productId: "95", capacityLitres: 20_000 },
      { id: "t001-91", productId: "91", capacityLitres: 40_000 },
      { id: "t001-d", productId: "diesel", capacityLitres: 50_000 },
    ],
  },
  "OKT-002": {
    id: "OKT-002",
    regionId: "eastern",
    qrCode: "QR-OKT-002",
    terminalId: "dammam",
    tanks: [{ id: "t002-95", productId: "95", capacityLitres: 40_000 }],
  },
  "OKT-050": {
    id: "OKT-050",
    regionId: "western",
    qrCode: "QR-OKT-050",
    terminalId: "jeddah",
    tanks: [{ id: "t050-95", productId: "95", capacityLitres: 40_000 }],
  },
};

/** Driver accounts made by the carriers' dispatchers (release 2). */
export const drivers: Record<string, DriverFacts> = {
  "drv-saleh": {
    id: "drv-saleh",
    carrierId: "carrier-a",
    fullName: "Saleh",
    mobile: "0501111111",
    active: true,
  },
  "drv-fahad": {
    id: "drv-fahad",
    carrierId: "carrier-a",
    fullName: "Fahad",
    mobile: "0502222222",
    active: true,
  },
  "drv-old": {
    id: "drv-old",
    carrierId: "carrier-a",
    fullName: "Old",
    mobile: "0503333333",
    active: false,
  },
  "drv-b": {
    id: "drv-b",
    carrierId: "carrier-b",
    fullName: "Badr",
    mobile: "0504444444",
    active: true,
  },
};

export const regionOwners: RegionOwnerRow[] = [
  { regionId: "eastern", profileId: "ahmed", fromDate: "2026-01-01", toDate: null, isCover: false },
  { regionId: "western", profileId: "omar", fromDate: "2026-01-01", toDate: null, isCover: false },
];

export const actors = {
  station1: { kind: "station_supervisor", profileId: "sup-001", stationId: "OKT-001" },
  station2: { kind: "station_supervisor", profileId: "sup-002", stationId: "OKT-002" },
  ahmed: { kind: "movement_supervisor", profileId: "ahmed", canChangeDeliveryStation: true },
  omar: { kind: "movement_supervisor", profileId: "omar", canChangeDeliveryStation: false },
  admin: { kind: "management", profileId: "admin" },
  carrierA: { kind: "dispatcher", profileId: "disp-a", carrierId: "carrier-a" },
  carrierB: { kind: "dispatcher", profileId: "disp-b", carrierId: "carrier-b" },
  driverR1: { kind: "driver", via: "link", requestId: "r1" },
  driverOther: { kind: "driver", via: "link", requestId: "r-other" },
  saleh: { kind: "driver", via: "account", profileId: "drv-saleh", carrierId: "carrier-a" },
} satisfies Record<string, Actor>;

export function ctx(actor: Actor, now: Date = NOW): RequestContext {
  return {
    actor,
    now,
    limits: DEFAULT_REQUEST_LIMITS,
    station: (id) => stations[id],
    driver: (id) => drivers[id],
    regionOwners,
  };
}

/** Run a command and fold its events into the request; throws if refused (test setup only). */
export function apply(
  request: FuelRequest | null,
  command: RequestCommand,
  actor: Actor,
  now: Date = NOW,
): FuelRequest {
  const result = decide(request, command, ctx(actor, now));
  if (!result.ok)
    throw new Error(`${command.type} refused: ${result.error.code} ${result.error.message}`);
  return foldFor(request?.id ?? firstId(result.value), result.value, request);
}

const firstId = (events: RequestEvent[]) => events[0]?.requestId ?? "";

export function foldFor(
  requestId: string,
  events: RequestEvent[],
  start: FuelRequest | null = null,
) {
  let state = start;
  for (const event of events) if (event.requestId === requestId) state = evolve(state, event);
  if (!state) throw new Error(`no events for ${requestId}`);
  return state;
}

export const raiseOne: RequestCommand = {
  type: "RaiseRequests",
  stationId: "OKT-001",
  neededBy: null,
  notes: null,
  lines: [{ productId: "95", litresPerLoad: 32_000, currentBalance: 10_000, requestIds: ["r1"] }],
};

export const booking = { bookingNo: "B-1001", radNo: "R-77", bookedLitres: 32_000 };

/** The commands that drive request r1 at OKT-001 to each status, with the actor of each step. */
export const path: [RequestCommand, Actor][] = [
  [raiseOne, actors.station1],
  [{ type: "Take" }, actors.ahmed],
  [{ type: "Approve" }, actors.ahmed],
  [{ type: "Book", booking, carrierId: "carrier-a" }, actors.ahmed],
  [
    { type: "CarrierAccept", driverName: "Saleh", plate: "ABC 1234", driverMobile: "0500000000" },
    actors.carrierA,
  ],
  [{ type: "RecordLoaded", loadedLitres: 32_000 }, actors.driverR1],
  [{ type: "CheckQr", code: "QR-OKT-001" }, actors.driverR1],
  [
    { type: "RecordDelivered", deliveredLitres: 32_000, deliveryNotePath: "notes/r1.jpg" },
    actors.driverR1,
  ],
];

/** r1 after the first `steps` commands of `path`. */
export function requestAfter(steps: number): FuelRequest {
  let request: FuelRequest | null = null;
  for (const [command, actor] of path.slice(0, steps)) request = apply(request, command, actor);
  if (!request) throw new Error("no steps");
  return request;
}
