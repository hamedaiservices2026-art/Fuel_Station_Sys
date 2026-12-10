import { userPayloads, type UserCommandType } from "@okten/contracts";
import type { CommandBase, Outcome, ResolvedActor, Store } from "./ports";
import { refused } from "./outcome";

type Envelope = { commandId: string; type: string; payload: unknown };
type Base = Omit<CommandBase, "outcome">;
type Refuse = (code: string, message: string, details?: unknown) => Promise<Outcome>;

/** Sign-in accounts live in Supabase Auth as `<code>@okten.local` (grilling 16). */
export const emailOf = (code: string) => `${code.trim().toLowerCase()}@okten.local`;

export interface NewProfile {
  id: string;
  code: string;
  fullName: string;
  role: "management" | "movement_supervisor" | "station_supervisor" | "dispatcher" | "driver";
  stationId: string | null;
  carrierId: string | null;
  phone: string | null;
}

/** Accounts and profiles; Supabase Auth's admin API plus the profiles table. */
export interface UserStore {
  codeTaken(orgId: string, code: string): Promise<boolean>;
  stationExists(orgId: string, stationId: string): Promise<boolean>;
  carrierExists(orgId: string, carrierId: string): Promise<boolean>;
  profileExists(orgId: string, profileId: string): Promise<boolean>;
  /** The new account's user id, or null when the email is already registered. */
  createAccount(email: string, password: string): Promise<string | null>;
  /** Undo createAccount when the profile could not be written. */
  deleteAccount(userId: string): Promise<void>;
  setPassword(userId: string, password: string): Promise<void>;
  commitProfile(write: CommandBase & { profile: NewProfile }): Promise<"committed" | "conflict">;
  logCommand(write: CommandBase): Promise<"committed" | "conflict">;
  /** A driver account's carrier and state; null when the profile is not a driver. */
  driverOf(
    orgId: string,
    profileId: string,
  ): Promise<{ carrierId: string; active: boolean } | null>;
  /** Whether a driver has a carrier job that has not ended. */
  hasOpenJob(orgId: string, profileId: string): Promise<boolean>;
  /** Switch a profile off (its sign-in stops working) and log the command. */
  retire(write: CommandBase & { profileId: string }): Promise<"committed" | "conflict">;
}

export const userCommandTypes = new Set(Object.keys(userPayloads));

/** CreateUser and ResetPassword: Management makes accounts and resets their passwords. */
export async function handleUserCommand(
  envelope: Envelope,
  resolved: ResolvedActor,
  base: Base,
  refuse: Refuse,
  ports: { store: Store; users: UserStore },
): Promise<Outcome> {
  const { users } = ports;
  if (resolved.actor.kind !== "management")
    return refuse("not_permitted", "Only Management manages accounts");
  const accepted: Outcome = { status: "accepted", commandId: envelope.commandId };
  const type = envelope.type as UserCommandType;

  if (type === "ResetPassword") {
    const parsed = userPayloads.ResetPassword.safeParse(envelope.payload);
    if (!parsed.success) return refuse("invalid_payload", parsed.error.message);
    if (!(await users.profileExists(resolved.orgId, parsed.data.profileId)))
      return refuse("not_found", "No such user");
    await users.setPassword(parsed.data.profileId, parsed.data.password);
    await users.logCommand({ ...base, outcome: accepted });
    return accepted;
  }

  const parsed = userPayloads.CreateUser.safeParse(envelope.payload);
  if (!parsed.success) return refuse("invalid_payload", parsed.error.message);
  const input = parsed.data;
  const code = input.code.toUpperCase();
  if (input.role === "station_supervisor" && !input.stationId)
    return refuse("station_required", "A station supervisor needs a station");
  if (input.role === "dispatcher" && !input.carrierId)
    return refuse("carrier_required", "A dispatcher needs a carrier");
  const stationId = input.role === "station_supervisor" ? input.stationId : null;
  const carrierId = input.role === "dispatcher" ? input.carrierId : null;
  if ((input.stationId && !stationId) || (input.carrierId && !carrierId))
    return refuse(
      "invalid_payload",
      "Only station supervisors have a station, and dispatchers a carrier",
    );
  if (stationId && !(await users.stationExists(resolved.orgId, stationId)))
    return refuse("not_found", "No such station");
  if (carrierId && !(await users.carrierExists(resolved.orgId, carrierId)))
    return refuse("not_found", "No such carrier");
  if (await users.codeTaken(resolved.orgId, code))
    return refuse("code_taken", "Another user has this code");

  const userId = await users.createAccount(emailOf(code), input.password);
  if (!userId) return refuse("code_taken", "An account with this code exists already");
  const outcome: Outcome = { ...accepted, profileId: userId };
  const profile: NewProfile = {
    id: userId,
    code,
    fullName: input.fullName,
    role: input.role,
    stationId,
    carrierId,
    phone: input.phone || null,
  };
  let result: "committed" | "conflict";
  try {
    result = await users.commitProfile({ ...base, outcome, profile });
  } catch (error) {
    await users.deleteAccount(userId);
    throw error;
  }
  if (result === "committed") return outcome;
  await users.deleteAccount(userId);
  return (
    (await ports.store.findOutcome(envelope.commandId)) ??
    refused(envelope.commandId, "conflict", "Someone else saved this at the same time; reload")
  );
}

type SeedProfile = { id: string; code: string; role?: string; carrierId?: string | null };

/** In-memory accounts for tests and the demo. */
export class MemoryUserStore implements UserStore {
  profiles: (NewProfile | SeedProfile)[];
  accounts = new Map<string, string>();
  passwords = new Map<string, string>();
  retired = new Set<string>();
  logged = new Set<string>();

  constructor(
    private readonly setup: {
      stations: string[];
      carriers: string[];
      profiles: SeedProfile[];
    },
    private readonly outcomes?: Map<string, Outcome>,
    /** Open carrier jobs are read from here, when given. */
    private readonly requests?: {
      requests: Map<
        string,
        { request: { status: string; job: { driverId: string | null } | null } }
      >;
    },
  ) {
    this.profiles = [...setup.profiles];
  }

  async driverOf(_orgId: string, profileId: string) {
    const p = this.profiles.find((x) => x.id === profileId);
    if (!p || p.role !== "driver" || !p.carrierId) return null;
    return { carrierId: p.carrierId, active: !this.retired.has(profileId) };
  }
  async hasOpenJob(_orgId: string, profileId: string) {
    const ended = ["completed", "variance", "cancelled", "rejected", "not_delivered", "delivered"];
    return [...(this.requests?.requests.values() ?? [])].some(
      ({ request }) => request.job?.driverId === profileId && !ended.includes(request.status),
    );
  }
  async retire(write: CommandBase & { profileId: string }) {
    const result = await this.logCommand(write);
    if (result === "committed") this.retired.add(write.profileId);
    return result;
  }

  async codeTaken(_orgId: string, code: string) {
    return this.profiles.some((p) => p.code.toUpperCase() === code.toUpperCase());
  }
  async stationExists(_orgId: string, id: string) {
    return this.setup.stations.includes(id);
  }
  async carrierExists(_orgId: string, id: string) {
    return this.setup.carriers.includes(id);
  }
  async profileExists(_orgId: string, id: string) {
    return this.profiles.some((p) => p.id === id);
  }
  async createAccount(email: string, password: string) {
    if (this.accounts.has(email)) return null;
    this.accounts.set(email, password);
    return crypto.randomUUID();
  }
  async deleteAccount() {}
  async setPassword(userId: string, password: string) {
    this.passwords.set(userId, password);
  }
  async commitProfile(write: CommandBase & { profile: NewProfile }) {
    if (this.logged.has(write.commandId)) return "conflict" as const;
    this.logged.add(write.commandId);
    this.profiles.push(write.profile);
    this.outcomes?.set(write.commandId, write.outcome);
    return "committed" as const;
  }
  async logCommand(write: CommandBase) {
    if (this.logged.has(write.commandId)) return "conflict" as const;
    this.logged.add(write.commandId);
    this.outcomes?.set(write.commandId, write.outcome);
    return "committed" as const;
  }
}
