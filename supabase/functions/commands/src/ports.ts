import type { fuelRequest, ledger, regionOwnership } from "@okten/domain";

type Actor = fuelRequest.Actor;

/** Who sent the command: a Supabase session, or a Driver's Job link token. */
export type Credentials = { kind: "session"; userId: string } | { kind: "job_link"; token: string };

export interface ResolvedActor {
  actor: Actor;
  orgId: string;
  /** The signed-in profile; null for a Driver on a Job link. */
  profileId: string | null;
}

export interface ActorResolver {
  /** Null when the session is unknown or inactive, or the link is unknown, revoked or its job closed. */
  resolve(credentials: Credentials): Promise<ResolvedActor | null>;
}

export interface Clock {
  now(): Date;
}

/** Who a notification goes to; the Store turns an audience into profiles. */
export type Audience =
  | { kind: "station"; stationId: string }
  | { kind: "carrier"; carrierId: string }
  | { kind: "profile"; profileId: string }
  | { kind: "region_owner"; stationId: string }
  | { kind: "management" };

export interface NotificationIntent {
  kind: string;
  requestId: string;
  audience: Audience;
}

export interface Accepted {
  status: "accepted";
  commandId: string;
  /** The ids of the requests the command changed or created. */
  requestIds: string[];
}

export interface Refused {
  status: "refused";
  commandId: string | null;
  code: string;
  message: string;
}

export type Outcome = Accepted | Refused;

export interface StoredRequest {
  request: fuelRequest.FuelRequest;
  /** Optimistic concurrency: the number of events the request had when loaded. */
  version: number;
}

/** Everything one command writes, in one transaction. */
export interface Write {
  orgId: string;
  commandId: string;
  type: string;
  actor: ResolvedActor;
  issuedAt: Date;
  deviceId: string | null;
  outcome: Outcome;
  requests: {
    before: StoredRequest | null;
    after: fuelRequest.FuelRequest;
    events: fuelRequest.RequestEvent[];
  }[];
  movements: (ledger.PostedMovement & {
    stationId: string;
    sourceTable: string;
    sourceId: string;
  })[];
  notifications: NotificationIntent[];
}

export interface Store {
  /** The first answer given to a command id, if it was seen before. */
  findOutcome(commandId: string): Promise<Outcome | null>;
  loadRequest(orgId: string, requestId: string): Promise<StoredRequest | null>;
  loadStation(orgId: string, stationId: string): Promise<fuelRequest.StationFacts | undefined>;
  /** The station a tank belongs to, for posting movements. */
  stationOfTank(orgId: string, tankId: string): Promise<string | undefined>;
  loadRegionOwners(orgId: string): Promise<regionOwnership.RegionOwnerRow[]>;
  loadRequestLimits(orgId: string): Promise<fuelRequest.RequestLimits>;
  loadDayCalendar(orgId: string, stationId: string): Promise<ledger.DayCalendar>;
  /**
   * Write everything or nothing. "conflict" when a request changed since it was loaded, or the
   * command id was taken by a concurrent call; nothing is written then.
   */
  commit(write: Write): Promise<"committed" | "conflict">;
  /** Record a refusal so a retry with the same command id gets the same answer. */
  recordRefusal(write: Omit<Write, "requests" | "movements" | "notifications">): Promise<void>;
}

export interface GatewayPorts {
  store: Store;
  actors: ActorResolver;
  clock: Clock;
}
