import { err, ok, type Result } from "../shared/result";
import { ownerOf } from "../region-ownership";
import type { StockMovement } from "../ledger";
import {
  NOT_DELIVERED_REASONS,
  type Actor,
  type AramcoBooking,
  type BookingInput,
  type FuelRequest,
  type Refusal,
  type RequestCommand,
  type RequestContext,
  type RequestEvent,
  type RequestStatus,
  type StationFacts,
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

type Decision = Result<RequestEvent[], Refusal>;
type Cmd<T extends RequestCommand["type"]> = Extract<RequestCommand, { type: T }>;

const blank = (text: string | null | undefined) => !text || text.trim() === "";
const HOUR = 3_600_000;

/** The statuses each command on an existing request may start from. */
export const ALLOWED_FROM: Record<
  Exclude<RequestCommand["type"], CreationType>,
  readonly RequestStatus[]
> = {
  Take: ["new"],
  Approve: ["taken"],
  Reject: ["taken"],
  Cancel: ["new", "taken", "approved", "assigned", "accepted", "not_delivered"],
  Book: ["approved"],
  SwapCarrier: ["assigned", "accepted"],
  CarrierAccept: ["assigned"],
  CarrierReject: ["assigned"],
  AssignDriver: ["accepted"],
  RecordLoaded: ["accepted"],
  CheckQr: ["in_transit"],
  SkipQr: ["in_transit"],
  RecordDelivered: ["in_transit"],
  RecordNotDelivered: ["accepted", "in_transit"],
  Rebook: ["not_delivered"],
  ConfirmReceipt: ["delivered"],
  CloseVariance: ["variance"],
};

type CreationType = "RaiseRequests" | "CreateForStation" | "BookExternalDelivery";
const CREATION: readonly string[] = ["RaiseRequests", "CreateForStation", "BookExternalDelivery"];

const isMovementSupervisor = (actor: Actor) => actor.kind === "movement_supervisor";

/** The Request owner, or Management, who may do anything an owner may. */
const isOwner = (actor: Actor, r: FuelRequest) =>
  (actor.kind === "movement_supervisor" && actor.profileId === r.ownerId) ||
  actor.kind === "management";

/** The Dispatcher of the job's Carrier, or the job's Driver (by Job link or by account). */
const isCarrierSide = (actor: Actor, r: FuelRequest) =>
  (actor.kind === "dispatcher" && actor.carrierId === r.job?.carrierId) ||
  (actor.kind === "driver" &&
    (actor.via === "link"
      ? actor.requestId === r.id
      : actor.carrierId === r.job?.carrierId && actor.profileId === r.job.driverId));

const isJobDispatcher = (actor: Actor, r: FuelRequest) =>
  actor.kind === "dispatcher" && actor.carrierId === r.job?.carrierId;

/** An active driver account of the job's carrier. */
function availableDriver(r: FuelRequest, driverId: string, ctx: RequestContext) {
  const driver = ctx.driver(driverId);
  if (!driver || !driver.active || driver.carrierId !== r.job?.carrierId) return null;
  return driver;
}

const isStationOf = (actor: Actor, stationId: string | null) =>
  actor.kind === "station_supervisor" && stationId !== null && actor.stationId === stationId;

const ownsRegionOf = (actor: Actor, station: StationFacts, ctx: RequestContext) =>
  actor.kind === "movement_supervisor" &&
  ownerOf(station.regionId, ctx.now, ctx.regionOwners) === actor.profileId;

const normalisePlate = (plate: string) => plate.replace(/\s+/g, "").toUpperCase();

function checkBooking(input: BookingInput, terminalId: string): Result<AramcoBooking, Refusal> {
  if (blank(input.bookingNo)) return refuse("invalid_input", "The booking number is required");
  if (!isWholePositive(input.bookedLitres))
    return refuse("invalid_input", "Booked litres must be a whole number above zero");
  return ok({
    bookingNo: input.bookingNo.trim(),
    radNo: input.radNo ?? null,
    terminalId,
    slotAt: input.slotAt ?? null,
    bookedLitres: input.bookedLitres,
    proofPath: input.proofPath ?? null,
  });
}

/** Decide what a command does to a request: the events to append, or why it is refused. */
export function decide(
  request: FuelRequest | null,
  command: RequestCommand,
  ctx: RequestContext,
): Decision {
  if (CREATION.includes(command.type)) {
    if (request) return refuse("already_exists", `Request ${request.id} already exists`);
  } else {
    if (!request) return refuse("not_found", "No such request");
    const from = ALLOWED_FROM[command.type as keyof typeof ALLOWED_FROM];
    const finished = request.kind === "external" && request.status === "delivered";
    if (!from.includes(request.status) || finished) {
      return refuse(
        "not_allowed_in_status",
        `${command.type} is not allowed while the request is ${request.status}`,
      );
    }
  }

  const r = request as FuelRequest;
  switch (command.type) {
    case "RaiseRequests":
      return raise(null, command, ctx);
    case "CreateForStation":
      return createForStation(command, ctx);
    case "BookExternalDelivery":
      return bookExternal(command, ctx);
    case "Take":
      return take(r, ctx);
    case "Approve":
      if (!isOwner(ctx.actor, r)) return refuse("not_permitted", "Only the Request owner approves");
      return emit(r, ctx, { type: "Approved" });
    case "Reject":
      if (!isOwner(ctx.actor, r)) return refuse("not_permitted", "Only the Request owner rejects");
      if (blank(command.reason)) return refuse("invalid_input", "A rejection needs a reason");
      return emit(r, ctx, { type: "Rejected", reason: command.reason.trim() });
    case "Cancel":
      return cancel(r, command, ctx);
    case "Book":
      return book(r, command, ctx);
    case "SwapCarrier":
      if (!isOwner(ctx.actor, r))
        return refuse("not_permitted", "Only the Request owner swaps the carrier");
      if (command.carrierId === r.job?.carrierId)
        return refuse("same_carrier", "The job is already with this carrier");
      return emit(r, ctx, {
        type: "CarrierSwapped",
        carrierId: command.carrierId,
        dueAt: new Date(ctx.now.getTime() + ctx.limits.dueHours * HOUR),
      });
    case "CarrierAccept":
      return carrierAccept(r, command, ctx);
    case "AssignDriver": {
      if (!isJobDispatcher(ctx.actor, r))
        return refuse("not_permitted", "Only the job's dispatcher changes its driver");
      if (blank(command.plate)) return refuse("invalid_input", "The truck plate is required");
      const driver = availableDriver(r, command.driverId, ctx);
      if (!driver)
        return refuse("driver_unavailable", "Pick an active driver of this job's carrier");
      return emit(r, ctx, {
        type: "DriverAssigned",
        driverId: driver.id,
        driverName: driver.fullName,
        driverMobile: driver.mobile,
        plate: command.plate.trim(),
      });
    }
    case "CarrierReject":
      if (ctx.actor.kind !== "dispatcher" || !isCarrierSide(ctx.actor, r)) {
        return refuse("not_permitted", "Only the assigned carrier's dispatcher rejects");
      }
      if (blank(command.reason))
        return refuse("invalid_input", "A carrier rejection needs a reason");
      return emit(r, ctx, { type: "CarrierRejected", reason: command.reason.trim() });
    case "RecordLoaded":
      if (!isCarrierSide(ctx.actor, r))
        return refuse("not_permitted", "Only the carrier records loading");
      if (!isWholePositive(command.loadedLitres))
        return refuse("invalid_input", "Loaded litres must be a whole number above zero");
      return emit(r, ctx, { type: "Loaded", loadedLitres: command.loadedLitres });
    case "CheckQr":
      return checkQr(r, command, ctx);
    case "SkipQr":
      return skipQr(r, command, ctx);
    case "RecordDelivered":
      if (!isCarrierSide(ctx.actor, r))
        return refuse("not_permitted", "Only the carrier records delivery");
      if (r.kind === "station" && r.job?.qr === null) {
        return refuse(
          "qr_required",
          "Check the station QR code, or ask the station supervisor to confirm the plate",
        );
      }
      if (!isWholePositive(command.deliveredLitres)) {
        return refuse("invalid_input", "Delivered litres must be a whole number above zero");
      }
      if (blank(command.deliveryNotePath))
        return refuse("invalid_input", "A photo or PDF of the delivery note is required");
      return emit(r, ctx, {
        type: "Delivered",
        deliveredLitres: command.deliveredLitres,
        deliveryNotePath: command.deliveryNotePath,
      });
    case "RecordNotDelivered":
      if (!isCarrierSide(ctx.actor, r) && !isOwner(ctx.actor, r)) {
        return refuse(
          "not_permitted",
          "Only the carrier or the Request owner records Not delivered",
        );
      }
      if (!NOT_DELIVERED_REASONS.includes(command.reason))
        return refuse("invalid_input", "Pick a reason from the list");
      if (command.reason === "other" && blank(command.note))
        return refuse("invalid_input", "Say what happened");
      return emit(r, ctx, {
        type: "NotDelivered",
        reason: command.reason,
        note: command.note?.trim() || null,
      });
    case "Rebook":
      if (!isOwner(ctx.actor, r)) return refuse("not_permitted", "Only the Request owner re-books");
      return emit(r, ctx, { type: "Rebooked" });
    case "ConfirmReceipt":
      return confirmReceipt(r, command, ctx);
    case "CloseVariance":
      if (!isOwner(ctx.actor, r))
        return refuse("not_permitted", "Only the Request owner closes a variance");
      if (r.reviewNote !== null)
        return refuse("not_allowed_in_status", "This variance is already closed");
      if (blank(command.reviewNote)) return refuse("invalid_input", "A review note is required");
      return emit(r, ctx, { type: "VarianceClosed", reviewNote: command.reviewNote.trim() });
  }
}

type EventBody = RequestEvent extends infer E
  ? E extends RequestEvent
    ? Omit<E, "requestId" | "at" | "by">
    : never
  : never;

function emit(r: FuelRequest, ctx: RequestContext, body: EventBody): Decision {
  return ok([{ ...body, requestId: r.id, at: ctx.now, by: ctx.actor } as RequestEvent]);
}

function carrierAccept(
  r: FuelRequest,
  command: Cmd<"CarrierAccept">,
  ctx: RequestContext,
): Decision {
  if (!isJobDispatcher(ctx.actor, r))
    return refuse("not_permitted", "Only the assigned carrier's dispatcher accepts");
  if (blank(command.plate)) return refuse("invalid_input", "The truck plate is required");
  const plate = command.plate.trim();
  if (command.driverId) {
    const driver = availableDriver(r, command.driverId, ctx);
    if (!driver) return refuse("driver_unavailable", "Pick an active driver of this job's carrier");
    return emit(r, ctx, {
      type: "CarrierAccepted",
      driverId: driver.id,
      driverName: driver.fullName,
      driverMobile: driver.mobile,
      plate,
    });
  }
  if (blank(command.driverName) || blank(command.driverMobile))
    return refuse("invalid_input", "Driver name, plate and mobile are required");
  return emit(r, ctx, {
    type: "CarrierAccepted",
    driverId: null,
    driverName: (command.driverName as string).trim(),
    driverMobile: (command.driverMobile as string).trim(),
    plate,
  });
}

function take(r: FuelRequest, ctx: RequestContext): Decision {
  const station = r.stationId ? ctx.station(r.stationId) : undefined;
  if (!station) return refuse("not_found", "Unknown station");
  if (ctx.actor.kind !== "movement_supervisor" || !ownsRegionOf(ctx.actor, station, ctx)) {
    return refuse(
      "not_permitted",
      "Only the movement supervisor who owns the station's region takes it",
    );
  }
  return emit(r, ctx, { type: "Taken", ownerId: ctx.actor.profileId });
}

function cancel(r: FuelRequest, command: Cmd<"Cancel">, ctx: RequestContext): Decision {
  const byStation = r.status === "new" && isStationOf(ctx.actor, r.stationId);
  if (!byStation && !isOwner(ctx.actor, r)) {
    return refuse(
      "not_permitted",
      "The station cancels only while New; after that, ask the Request owner",
    );
  }
  if (!byStation && blank(command.reason))
    return refuse("invalid_input", "A cancellation needs a reason");
  return emit(r, ctx, { type: "Cancelled", reason: command.reason?.trim() || null });
}

function createForStation(command: Cmd<"CreateForStation">, ctx: RequestContext): Decision {
  const station = ctx.station(command.stationId);
  if (!station) return refuse("not_found", `Unknown station ${command.stationId}`);
  if (!isMovementSupervisor(ctx.actor) || !ownsRegionOf(ctx.actor, station, ctx)) {
    return refuse(
      "not_permitted",
      "Only the movement supervisor who owns the station's region creates for it",
    );
  }
  if (!isWholePositive(command.litres))
    return refuse("invalid_input", "Litres must be a whole number above zero");
  if (!station.tanks.some((t) => t.productId === command.productId)) {
    return refuse(
      "no_tank_for_product",
      `Station ${station.id} has no tank for product ${command.productId}`,
    );
  }
  const actor = ctx.actor as Extract<Actor, { kind: "movement_supervisor" }>;
  return ok([
    {
      type: "CreatedForStation",
      requestId: command.requestId,
      at: ctx.now,
      by: actor,
      stationId: station.id,
      productId: command.productId,
      litres: command.litres,
      neededBy: command.neededBy,
      notes: command.notes,
      ownerId: actor.profileId,
    },
  ]);
}

function book(r: FuelRequest, command: Cmd<"Book">, ctx: RequestContext): Decision {
  const { actor } = ctx;
  if (!isOwner(actor, r)) return refuse("not_permitted", "Only the Request owner books");
  let deliveryStationId: string | null = null;
  let station = r.deliveryStationId ? ctx.station(r.deliveryStationId) : undefined;
  if (command.deliveryStationId && command.deliveryStationId !== r.deliveryStationId) {
    const allowed =
      actor.kind === "management" ||
      (actor.kind === "movement_supervisor" && actor.canChangeDeliveryStation);
    if (!allowed)
      return refuse("not_permitted", "You are not allowed to change the delivery station");
    station = ctx.station(command.deliveryStationId);
    if (!station) return refuse("not_found", `Unknown station ${command.deliveryStationId}`);
    if (!station.tanks.some((t) => t.productId === r.productId)) {
      return refuse(
        "no_tank_for_product",
        `Station ${station.id} has no tank for product ${r.productId}`,
      );
    }
    deliveryStationId = station.id;
  }
  if (!station) return refuse("not_found", "Unknown delivery station");
  if (blank(command.carrierId)) return refuse("invalid_input", "Pick a carrier");
  const booking = checkBooking(command.booking, station.terminalId);
  if (!booking.ok) return booking;
  return emit(r, ctx, {
    type: "Booked",
    booking: booking.value,
    carrierId: command.carrierId,
    deliveryStationId,
    dueAt: new Date(ctx.now.getTime() + ctx.limits.dueHours * HOUR),
  });
}

function checkQr(r: FuelRequest, command: Cmd<"CheckQr">, ctx: RequestContext): Decision {
  if (!isCarrierSide(ctx.actor, r))
    return refuse("not_permitted", "Only the carrier checks the station QR code");
  if (r.kind === "external")
    return refuse("invalid_input", "An External delivery has no station QR code");
  const station = r.deliveryStationId ? ctx.station(r.deliveryStationId) : undefined;
  if (!station) return refuse("not_found", "Unknown delivery station");
  if (command.code.trim() !== station.qrCode) return refuse("wrong_station", "Do not unload here");
  return emit(r, ctx, { type: "QrChecked" });
}

function skipQr(r: FuelRequest, command: Cmd<"SkipQr">, ctx: RequestContext): Decision {
  if (r.kind === "external")
    return refuse("invalid_input", "An External delivery has no station QR code");
  if (!isStationOf(ctx.actor, r.deliveryStationId)) {
    return refuse(
      "not_permitted",
      "Only the delivery station's supervisor confirms the truck by plate",
    );
  }
  if (!r.job?.plate || normalisePlate(command.plate) !== normalisePlate(r.job.plate)) {
    return refuse("plate_mismatch", "This plate is not the truck on the job: do not unload");
  }
  return emit(r, ctx, { type: "QrSkipped", plate: r.job.plate });
}

function confirmReceipt(
  r: FuelRequest,
  command: Cmd<"ConfirmReceipt">,
  ctx: RequestContext,
): Decision {
  if (!isStationOf(ctx.actor, r.deliveryStationId)) {
    return refuse("not_permitted", "Only the delivery station's supervisor confirms the receipt");
  }
  const station = r.deliveryStationId ? ctx.station(r.deliveryStationId) : undefined;
  if (!station) return refuse("not_found", "Unknown delivery station");
  const delivered = r.job?.deliveredLitres ?? 0;

  if (command.tanks.length === 0)
    return refuse("invalid_input", "Name the tank(s) the load went into");
  if (
    command.movementIds.length !== command.tanks.length ||
    new Set(command.movementIds).size !== command.tanks.length
  ) {
    return refuse("invalid_input", "Each tank needs its own movement id");
  }
  if (new Set(command.tanks.map((t) => t.tankId)).size !== command.tanks.length) {
    return refuse("invalid_input", "Each tank appears once");
  }
  if (command.dipAfterAt.getTime() > ctx.now.getTime()) {
    return refuse("invalid_input", "The dip after unloading cannot be in the future");
  }
  for (const line of command.tanks) {
    const tank = station.tanks.find((t) => t.id === line.tankId);
    if (!tank || tank.productId !== r.productId) {
      return refuse(
        "invalid_input",
        `Tank ${line.tankId} is not a ${r.productId} tank at ${station.id}`,
      );
    }
    if (!isWholeNonNegative(line.dipBefore) || !isWholeNonNegative(line.dipAfter)) {
      return refuse("invalid_input", "Dips are whole numbers of litres");
    }
    if (line.dipAfter <= line.dipBefore) {
      return refuse(
        "invalid_input",
        `Tank ${tank.id}: the dip after unloading must be above the dip before`,
      );
    }
    if (line.dipAfter > tank.capacityLitres) {
      return refuse(
        "invalid_input",
        `The dip after unloading is above tank ${tank.id}'s ${tank.capacityLitres} L capacity`,
      );
    }
  }

  // Received litres per tank are the dips' difference, never typed (Hamed, 10 Dec 2026).
  const tanks = command.tanks.map((t) => ({
    tankId: t.tankId,
    dipBefore: t.dipBefore,
    dipAfter: t.dipAfter,
    receivedLitres: t.dipAfter - t.dipBefore,
  }));
  const receivedLitres = tanks.reduce((sum, t) => sum + t.receivedLitres, 0);
  const deliveryVariance = receivedLitres - delivered;
  const overLimit =
    Math.abs(deliveryVariance) * 10_000 > ctx.limits.deliveryVarianceBasisPoints * delivered;
  const movements: StockMovement[] = tanks.map((line, i) => ({
    id: command.movementIds[i] as string,
    tankId: line.tankId,
    type: "delivery_in",
    litres: line.receivedLitres,
    at: command.dipAfterAt,
  }));
  return emit(r, ctx, {
    type: "ReceiptConfirmed",
    receipt: {
      tanks,
      receivedLitres,
      dipAfterAt: command.dipAfterAt,
      deliveryVariance,
    },
    movements,
    status: overLimit ? "variance" : "completed",
  });
}

function bookExternal(command: Cmd<"BookExternalDelivery">, ctx: RequestContext): Decision {
  const { actor } = ctx;
  if (actor.kind !== "movement_supervisor") {
    return refuse("not_permitted", "Only a movement supervisor books an External delivery");
  }
  if (blank(command.customerName)) return refuse("invalid_input", "The customer name is required");
  if (blank(command.terminalId) || blank(command.carrierId) || blank(command.productId)) {
    return refuse("invalid_input", "Product, loading terminal and carrier are required");
  }
  const booking = checkBooking(command.booking, command.terminalId);
  if (!booking.ok) return booking;
  return ok([
    {
      type: "ExternalDeliveryBooked",
      requestId: command.requestId,
      at: ctx.now,
      by: actor,
      customerName: command.customerName.trim(),
      productId: command.productId,
      booking: booking.value,
      carrierId: command.carrierId,
      ownerId: actor.profileId,
      dueAt: new Date(ctx.now.getTime() + ctx.limits.dueHours * HOUR),
    },
  ]);
}
