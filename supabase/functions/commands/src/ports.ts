import type { UserStore } from "./user-commands";
import type { corrections, fuelRequest, ledger, regionOwnership, shiftClose } from "@okten/domain";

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
  /** The request or shift the notification is about. */
  ref: string;
  audience: Audience;
}

export interface Accepted {
  status: "accepted";
  commandId: string;
  /** The ids of the requests the command changed or created. */
  requestIds: string[];
}

export interface ShiftAccepted {
  status: "accepted";
  commandId: string;
  shiftId?: string;
  stationId?: string;
  /** For CreateUser: the new account's profile id. */
  profileId?: string;
}

export interface Refused {
  status: "refused";
  commandId: string | null;
  code: string;
  message: string;
  /** For a blocked shift close: the blockers to show. */
  details?: unknown;
}

export type Outcome = Accepted | ShiftAccepted | Refused;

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
  /** A driver account of the organization (release 2). */
  loadDriver(orgId: string, profileId: string): Promise<fuelRequest.DriverFacts | undefined>;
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

/** What closing a shift needs, loaded by the store. */
export interface ShiftSetup {
  context: shiftClose.ShiftContext;
  /** When the station went live; null if it has no opening figures yet. */
  goLiveAt: Date | null;
  /** Nozzles that have neither an earlier closed shift nor an opening reading. */
  nozzlesWithoutOpening: string[];
  /** The shift handed over to this one is after go-live and not closed yet. */
  previousShiftOpen: boolean;
  regionId: string;
  calendar: ledger.DayCalendar;
}

export interface GoLiveSetup {
  context: shiftClose.GoLiveContext;
  calendar: ledger.DayCalendar;
}

type MovementRow = ledger.PostedMovement & {
  stationId: string;
  sourceTable: string;
  sourceId: string;
};

export interface ShiftWrite {
  orgId: string;
  commandId: string;
  type: string;
  actor: ResolvedActor;
  issuedAt: Date;
  deviceId: string | null;
  outcome: Outcome;
  stationId: string;
  businessDate: string;
  shift: shiftClose.ShiftKind;
  draft: shiftClose.ShiftDraft;
  context: shiftClose.ShiftContext;
  closed: shiftClose.ClosedShift;
  movements: MovementRow[];
  notifications: NotificationIntent[];
}

export interface GoLiveWrite {
  orgId: string;
  commandId: string;
  type: string;
  actor: ResolvedActor;
  issuedAt: Date;
  deviceId: string | null;
  outcome: Outcome;
  stationId: string;
  at: Date;
  input: shiftClose.GoLiveInput;
  movements: MovementRow[];
}

/** A closed shift as its effective figures stand now (corrections applied), ready to recompute. */
export interface ClosedShiftInputs {
  inputs: corrections.ShiftInputs;
  stationId: string;
  businessDate: string;
  shift: shiftClose.ShiftKind;
  calendar: ledger.DayCalendar;
}

/** What every write carries for the command log. */
export interface CommandBase {
  orgId: string;
  commandId: string;
  type: string;
  actor: ResolvedActor;
  issuedAt: Date;
  deviceId: string | null;
  outcome: Outcome;
}

export interface CorrectionWrite extends CommandBase {
  stationId: string;
  record: corrections.CorrectionRecord;
  /** The effective values the correction sets, per shift. */
  values: {
    shiftId: string;
    kind: "current" | "previous" | "dip" | "opening" | "takings";
    refId: string;
    value: number;
  }[];
  correctionRequestId: string | null;
  movements: MovementRow[];
  notifications: NotificationIntent[];
}

export interface CorrectionRequestWrite extends CommandBase {
  correctionRequestId: string;
  shiftId: string;
  note: string;
  notifications: NotificationIntent[];
}

export interface DraftWrite extends CommandBase {
  stationId: string;
  businessDate: string;
  shift: shiftClose.ShiftKind;
  draft: shiftClose.ShiftDraft;
}

/** The shift side of the store; a gateway without it refuses shift commands. */
export interface ShiftStore {
  loadClosedShift(orgId: string, shiftId: string): Promise<ClosedShiftInputs | null>;
  findClosedShiftId(
    orgId: string,
    stationId: string,
    businessDate: string,
    shift: shiftClose.ShiftKind,
  ): Promise<string | null>;
  commitCorrection(write: CorrectionWrite): Promise<"committed" | "conflict">;
  commitCorrectionRequest(write: CorrectionRequestWrite): Promise<"committed" | "conflict">;
  saveDraft(write: DraftWrite): Promise<"committed" | "conflict">;
  loadShiftSetup(
    orgId: string,
    stationId: string,
    businessDate: string,
    shift: shiftClose.ShiftKind,
    shiftId: string,
  ): Promise<ShiftSetup | null>;
  loadGoLiveSetup(orgId: string, stationId: string, at: Date): Promise<GoLiveSetup | null>;
  commitShift(write: ShiftWrite): Promise<"committed" | "conflict">;
  commitGoLive(write: GoLiveWrite): Promise<"committed" | "conflict">;
}

export interface OpenJob {
  carrierJobId: string;
  carrierId: string;
  status: fuelRequest.RequestStatus;
}

export interface JobLinkWrite extends CommandBase {
  carrierJobId: string;
  tokenHash: string;
}

/** Job links: one active link per open carrier job. */
export interface JobLinkStore {
  openJobOf(orgId: string, requestId: string): Promise<OpenJob | null>;
  commitJobLink(write: JobLinkWrite): Promise<"committed" | "conflict">;
}

export interface GatewayPorts {
  store: Store;
  shifts?: ShiftStore;
  jobLinks?: JobLinkStore;
  users?: UserStore;
  actors: ActorResolver;
  clock: Clock;
}
