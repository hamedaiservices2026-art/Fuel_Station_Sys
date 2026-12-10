import { driverPayloads, type DriverCommandType } from "@okten/contracts";
import type { CommandBase, Outcome, ResolvedActor, Store } from "./ports";
import { refused } from "./outcome";
import { emailOf, type NewProfile, type UserStore } from "./user-commands";

type Envelope = { commandId: string; type: string; payload: unknown };
type Base = Omit<CommandBase, "outcome">;
type Refuse = (code: string, message: string, details?: unknown) => Promise<Outcome>;

export const driverCommandTypes = new Set(Object.keys(driverPayloads));

/**
 * CreateDriver, ResetDriverPassword and RetireDriver: a Carrier's dispatcher keeps its own
 * driver accounts (grilling decision 4, release 2). A driver belongs to the dispatcher's carrier.
 */
export async function handleDriverCommand(
  envelope: Envelope,
  resolved: ResolvedActor,
  base: Base,
  refuse: Refuse,
  ports: { store: Store; users: UserStore },
): Promise<Outcome> {
  const { users } = ports;
  const actor = resolved.actor;
  if (actor.kind !== "dispatcher")
    return refuse("not_permitted", "Only a carrier's dispatcher manages its drivers");
  const accepted: Outcome = { status: "accepted", commandId: envelope.commandId };
  const type = envelope.type as DriverCommandType;

  const conflict = async () =>
    (await ports.store.findOutcome(envelope.commandId)) ??
    refused(envelope.commandId, "conflict", "Someone else saved this at the same time; reload");

  if (type === "CreateDriver") {
    const parsed = driverPayloads.CreateDriver.safeParse(envelope.payload);
    if (!parsed.success) return refuse("invalid_payload", parsed.error.message);
    const input = parsed.data;
    const code = input.code.toUpperCase();
    if (await users.codeTaken(resolved.orgId, code))
      return refuse("code_taken", "Another user has this code");
    const userId = await users.createAccount(emailOf(code), input.password);
    if (!userId) return refuse("code_taken", "An account with this code exists already");
    const outcome: Outcome = { ...accepted, profileId: userId };
    const profile: NewProfile = {
      id: userId,
      code,
      fullName: input.fullName,
      role: "driver",
      stationId: null,
      carrierId: actor.carrierId,
      phone: input.mobile,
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
    return conflict();
  }

  const schema = driverPayloads[type];
  const parsed = schema.safeParse(envelope.payload);
  if (!parsed.success) return refuse("invalid_payload", parsed.error.message);
  const { profileId } = parsed.data;
  const driver = await users.driverOf(resolved.orgId, profileId);
  if (!driver || driver.carrierId !== actor.carrierId)
    return refuse("not_found", "No such driver of your carrier");

  if (type === "ResetDriverPassword") {
    await users.setPassword(profileId, (parsed.data as unknown as { password: string }).password);
    const result = await users.logCommand({ ...base, outcome: accepted });
    return result === "committed" ? accepted : conflict();
  }

  if (await users.hasOpenJob(resolved.orgId, profileId))
    return refuse(
      "driver_has_open_job",
      "This driver has an open job; give it to another driver first",
    );
  const result = await users.retire({ ...base, outcome: accepted, profileId });
  return result === "committed" ? accepted : conflict();
}
