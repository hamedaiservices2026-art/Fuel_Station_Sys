import { err, ok, type Result } from "../shared/result";
import type {
  FuelRequest,
  Refusal,
  RequestCommand,
  RequestContext,
  RequestEvent,
  StationFacts,
} from "./types";

type Refused = Result<never, Refusal>;
const refuse = (code: Refusal["code"], message: string): Refused => err({ code, message });

const isWholePositive = (n: number) => Number.isInteger(n) && n > 0;
const isWholeNonNegative = (n: number) => Number.isInteger(n) && n >= 0;

/** Free space check for one load of a product at a station, summed across its Tanks. */
function checkCapacity(
  station: StationFacts,
  productId: string,
  balance: number,
  litres: number,
  ctx: RequestContext,
): Refused | null {
  const tanks = station.tanks.filter((t) => t.productId === productId);
  if (tanks.length === 0) {
    return refuse(
      "no_tank_for_product",
      `Station ${station.id} has no tank for product ${productId}`,
    );
  }
  const capacity = tanks.reduce((sum, t) => sum + t.capacityLitres, 0);
  if (balance + litres > capacity + ctx.limits.capacityToleranceLitres) {
    return refuse(
      "over_capacity",
      `${balance} L in stock + ${litres} L requested exceeds ${capacity} L capacity of product ${productId}`,
    );
  }
  return null;
}

function raise(
  request: FuelRequest | null,
  command: Extract<RequestCommand, { type: "RaiseRequests" }>,
  ctx: RequestContext,
): Result<RequestEvent[], Refusal> {
  const { actor, now } = ctx;
  if (request) return refuse("already_exists", `Request ${request.id} already exists`);
  if (actor.kind !== "station_supervisor" || actor.stationId !== command.stationId) {
    return refuse("not_permitted", "Only the station's supervisor raises its requests");
  }
  const station = ctx.station(command.stationId);
  if (!station) return refuse("not_found", `Unknown station ${command.stationId}`);

  const ids = command.lines.flatMap((line) => line.requestIds);
  if (ids.length === 0) return refuse("invalid_input", "The form asks for no loads");
  if (new Set(ids).size !== ids.length)
    return refuse("invalid_input", "Each load needs its own request id");

  const events: RequestEvent[] = [];
  for (const line of command.lines) {
    if (!isWholePositive(line.litresPerLoad) || !isWholeNonNegative(line.currentBalance)) {
      return refuse(
        "invalid_input",
        "Litres are whole numbers: a load above zero, a balance of zero or more",
      );
    }
    const refused = checkCapacity(
      station,
      line.productId,
      line.currentBalance,
      line.litresPerLoad,
      ctx,
    );
    if (refused) return refused;
    for (const requestId of line.requestIds) {
      events.push({
        type: "Raised",
        requestId,
        at: now,
        by: actor,
        stationId: command.stationId,
        productId: line.productId,
        litres: line.litresPerLoad,
        neededBy: command.neededBy,
        notes: command.notes,
      });
    }
  }
  return ok(events);
}

/** Decide what a command does to a request: the events to append, or why it is refused. */
export function decide(
  request: FuelRequest | null,
  command: RequestCommand,
  ctx: RequestContext,
): Result<RequestEvent[], Refusal> {
  switch (command.type) {
    case "RaiseRequests":
      return raise(request, command, ctx);
    default:
      return refuse("not_allowed_in_status", `${command.type} is not built yet`);
  }
}
