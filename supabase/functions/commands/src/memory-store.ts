import { fuelRequest, type ledger, type regionOwnership } from "@okten/domain";
import type { Outcome, Store, StoredRequest, Write } from "./ports";

/** The in-memory Store adapter: the gateway tests' stand-in for Postgres. */
export class MemoryStore implements Store {
  outcomes = new Map<string, Outcome>();
  requests = new Map<string, StoredRequest>();
  events: fuelRequest.RequestEvent[] = [];
  movements: Write["movements"] = [];
  notifications: Write["notifications"] = [];
  commits = 0;

  constructor(
    private readonly setup: {
      stations: fuelRequest.StationFacts[];
      regionOwners: regionOwnership.RegionOwnerRow[];
      limits?: fuelRequest.RequestLimits;
      calendar?: ledger.DayCalendar;
      drivers?: fuelRequest.DriverFacts[];
    },
  ) {}

  async findOutcome(commandId: string) {
    return this.outcomes.get(commandId) ?? null;
  }
  async loadRequest(_orgId: string, requestId: string) {
    const found = this.requests.get(requestId);
    return found ? structuredClone(found) : null;
  }
  async loadStation(_orgId: string, stationId: string) {
    return this.setup.stations.find((s) => s.id === stationId);
  }
  async loadDriver(_orgId: string, profileId: string) {
    return this.setup.drivers?.find((d) => d.id === profileId);
  }
  async stationOfTank(_orgId: string, tankId: string) {
    return this.setup.stations.find((s) => s.tanks.some((t) => t.id === tankId))?.id;
  }
  async loadRegionOwners() {
    return this.setup.regionOwners;
  }
  async loadRequestLimits() {
    return this.setup.limits ?? fuelRequest.DEFAULT_REQUEST_LIMITS;
  }
  async loadDayCalendar() {
    return this.setup.calendar ?? { morningStart: "06:00", lockedDays: new Set<string>() };
  }

  async commit(write: Write): Promise<"committed" | "conflict"> {
    if (this.outcomes.has(write.commandId)) return "conflict";
    for (const { before, after } of write.requests) {
      const current = this.requests.get(after.id);
      if ((current?.version ?? null) !== (before?.version ?? null)) return "conflict";
    }
    for (const { before, after, events } of write.requests) {
      this.requests.set(after.id, {
        request: structuredClone(after),
        version: (before?.version ?? 0) + events.length,
      });
      this.events.push(...events);
    }
    this.movements.push(...write.movements);
    this.notifications.push(...write.notifications);
    this.outcomes.set(write.commandId, write.outcome);
    this.commits++;
    return "committed";
  }

  async recordRefusal(write: Omit<Write, "requests" | "movements" | "notifications">) {
    if (!this.outcomes.has(write.commandId)) this.outcomes.set(write.commandId, write.outcome);
  }
}
