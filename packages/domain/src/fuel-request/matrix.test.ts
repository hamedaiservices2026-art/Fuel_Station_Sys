/**
 * The brief's definition of done for the state machine: every status × command, allowed or
 * refused, and for each allowed move, which actors may make it.
 */
import { describe, expect, it } from "vitest";
import { decide } from "./decide";
import { actors, apply, ctx, requestAfter } from "./fixtures";
import type { Actor, FuelRequest, RequestCommand, RequestStatus } from "./types";

const statuses: Record<RequestStatus, () => FuelRequest> = {
  new: () => requestAfter(1),
  taken: () => requestAfter(2),
  approved: () => requestAfter(3),
  rejected: () => apply(requestAfter(2), { type: "Reject", reason: "enough stock" }, actors.ahmed),
  assigned: () => requestAfter(4),
  accepted: () => requestAfter(5),
  in_transit: () => requestAfter(7), // loaded and QR checked
  delivered: () => requestAfter(8),
  not_delivered: () =>
    apply(
      requestAfter(6),
      { type: "RecordNotDelivered", reason: "truck_breakdown", note: null },
      actors.driverR1,
    ),
  completed: () => apply(requestAfter(8), receipt(32_000), actors.station1),
  variance: () => apply(requestAfter(8), receipt(31_000), actors.station1),
  cancelled: () => apply(requestAfter(1), { type: "Cancel", reason: null }, actors.station1),
};

function receipt(litres: number): RequestCommand {
  return {
    type: "ConfirmReceipt",
    tanks: [{ tankId: "t001-95a", dipBefore: 1_000, dipAfter: 1_000 + litres }],
    dipAfterAt: new Date("2026-12-09T07:00:00+03:00"),
    movementIds: ["mv1"],
  };
}

/** A valid command of each type, and the actor who would make it. */
const moves: Record<string, [RequestCommand, Actor]> = {
  Take: [{ type: "Take" }, actors.ahmed],
  Approve: [{ type: "Approve" }, actors.ahmed],
  Reject: [{ type: "Reject", reason: "enough stock" }, actors.ahmed],
  Cancel: [{ type: "Cancel", reason: "not needed" }, actors.admin],
  Book: [
    { type: "Book", booking: { bookingNo: "B-2", bookedLitres: 32_000 }, carrierId: "carrier-a" },
    actors.ahmed,
  ],
  SwapCarrier: [{ type: "SwapCarrier", carrierId: "carrier-b" }, actors.ahmed],
  CarrierAccept: [
    { type: "CarrierAccept", driverName: "Saleh", plate: "ABC 1234", driverMobile: "05" },
    actors.carrierA,
  ],
  CarrierReject: [{ type: "CarrierReject", reason: "no truck" }, actors.carrierA],
  AssignDriver: [{ type: "AssignDriver", driverId: "drv-fahad", plate: "XYZ 9" }, actors.carrierA],
  RecordLoaded: [{ type: "RecordLoaded", loadedLitres: 32_000 }, actors.carrierA],
  CheckQr: [{ type: "CheckQr", code: "QR-OKT-001" }, actors.carrierA],
  SkipQr: [{ type: "SkipQr", plate: "ABC 1234" }, actors.station1],
  RecordDelivered: [
    { type: "RecordDelivered", deliveredLitres: 32_000, deliveryNotePath: "n.jpg" },
    actors.carrierA,
  ],
  RecordNotDelivered: [
    { type: "RecordNotDelivered", reason: "truck_breakdown", note: null },
    actors.carrierA,
  ],
  Rebook: [{ type: "Rebook" }, actors.ahmed],
  ConfirmReceipt: [receipt(32_000), actors.station1],
  CloseVariance: [{ type: "CloseVariance", reviewNote: "checked" }, actors.ahmed],
};

/** Expected allowed moves per status, written out from the brief, not derived from the code. */
const allowed: Record<RequestStatus, string[]> = {
  new: ["Take", "Cancel"],
  taken: ["Approve", "Reject", "Cancel"],
  approved: ["Book", "Cancel"],
  rejected: [],
  assigned: ["Cancel", "SwapCarrier", "CarrierAccept", "CarrierReject"],
  accepted: ["Cancel", "SwapCarrier", "AssignDriver", "RecordLoaded", "RecordNotDelivered"],
  in_transit: ["CheckQr", "SkipQr", "RecordDelivered", "RecordNotDelivered"],
  delivered: ["ConfirmReceipt"],
  not_delivered: ["Rebook", "Cancel"],
  completed: [],
  variance: ["CloseVariance"],
  cancelled: [],
};

describe("status × command", () => {
  for (const status of Object.keys(statuses) as RequestStatus[]) {
    for (const [name, [command, actor]] of Object.entries(moves)) {
      const expected = allowed[status].includes(name);
      it(`${status} × ${name}: ${expected ? "allowed" : "refused"}`, () => {
        const request = statuses[status]();
        expect(request.status).toBe(status);
        const result = decide(request, command, ctx(actor));
        if (expected) expect(result.ok).toBe(true);
        else expect(result).toMatchObject({ ok: false, error: { code: "not_allowed_in_status" } });
      });
    }
  }
});

/** For each move, at its first allowed status, the actors who may make it. */
const permitted: Record<string, [RequestStatus, (keyof typeof actors)[]]> = {
  Take: ["new", ["ahmed"]],
  Approve: ["taken", ["ahmed", "admin"]],
  Reject: ["taken", ["ahmed", "admin"]],
  Cancel: ["approved", ["ahmed", "admin"]],
  Book: ["approved", ["ahmed", "admin"]],
  SwapCarrier: ["assigned", ["ahmed", "admin"]],
  CarrierAccept: ["assigned", ["carrierA"]],
  CarrierReject: ["assigned", ["carrierA"]],
  AssignDriver: ["accepted", ["carrierA"]],
  RecordLoaded: ["accepted", ["carrierA", "driverR1"]],
  CheckQr: ["in_transit", ["carrierA", "driverR1"]],
  SkipQr: ["in_transit", ["station1"]],
  RecordDelivered: ["in_transit", ["carrierA", "driverR1"]],
  RecordNotDelivered: ["in_transit", ["carrierA", "driverR1", "ahmed", "admin"]],
  Rebook: ["not_delivered", ["ahmed", "admin"]],
  ConfirmReceipt: ["delivered", ["station1"]],
  CloseVariance: ["variance", ["ahmed", "admin"]],
};

describe("command × actor", () => {
  for (const [name, [status, who]] of Object.entries(permitted)) {
    const entry = moves[name];
    if (!entry) throw new Error(name);
    for (const actorName of Object.keys(actors) as (keyof typeof actors)[]) {
      const expected = who.includes(actorName);
      it(`${name} at ${status} by ${actorName}: ${expected ? "allowed" : "refused"}`, () => {
        const result = decide(statuses[status](), entry[0], ctx(actors[actorName]));
        if (expected) expect(result.ok).toBe(true);
        else expect(result).toMatchObject({ ok: false, error: { code: "not_permitted" } });
      });
    }
  }

  it("lets only the station cancel while New (plus Management)", () => {
    const cancel: RequestCommand = { type: "Cancel", reason: null };
    expect(decide(statuses.new(), cancel, ctx(actors.station1)).ok).toBe(true);
    expect(decide(statuses.new(), cancel, ctx(actors.station2))).toMatchObject({
      ok: false,
      error: { code: "not_permitted" },
    });
    expect(decide(statuses.new(), cancel, ctx(actors.ahmed))).toMatchObject({
      ok: false,
      error: { code: "not_permitted" },
    });
  });
});
