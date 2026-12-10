import { describe, expect, it } from "vitest";
import { decide } from "./decide";
import { actors, apply, booking, ctx, NOW, requestAfter } from "./fixtures";

const refused = (code: string) => ({ ok: false, error: { code } });

describe("Book", () => {
  it("records the Aramco booking, fills the terminal from the station and sets the Due time 14 hours on", () => {
    const booked = apply(
      requestAfter(3),
      { type: "Book", booking, carrierId: "carrier-a" },
      actors.ahmed,
    );
    expect(booked).toMatchObject({
      status: "assigned",
      booking: {
        bookingNo: "B-1001",
        radNo: "R-77",
        terminalId: "dammam",
        bookedLitres: 32_000,
        proofPath: null,
      },
      job: { carrierId: "carrier-a", driverName: null },
      assignedAt: NOW,
      dueAt: new Date("2026-12-09T22:00:00+03:00"),
    });
  });

  it("requires the booking number but not the booking PDF", () => {
    const noNumber = { ...booking, bookingNo: " " };
    expect(
      decide(
        requestAfter(3),
        { type: "Book", booking: noNumber, carrierId: "carrier-a" },
        ctx(actors.ahmed),
      ),
    ).toMatchObject(refused("invalid_input"));
  });

  it("lets an allowed user move the load to another Delivery station, which then owns the request", () => {
    const moved = apply(
      requestAfter(3),
      { type: "Book", booking, carrierId: "carrier-a", deliveryStationId: "OKT-002" },
      actors.ahmed,
    );
    expect(moved).toMatchObject({ deliveryStationId: "OKT-002", stationId: "OKT-002" });
  });

  it("refuses a delivery station change by a user who is not allowed", () => {
    const owner = { ...actors.ahmed, canChangeDeliveryStation: false };
    expect(
      decide(
        requestAfter(3),
        { type: "Book", booking, carrierId: "carrier-a", deliveryStationId: "OKT-002" },
        ctx(owner),
      ),
    ).toMatchObject(refused("not_permitted"));
  });
});

describe("Carrier accept and reject", () => {
  it("lets the dispatcher name the Driver, plate and mobile", () => {
    expect(requestAfter(5)).toMatchObject({
      status: "accepted",
      job: { driverName: "Saleh", plate: "ABC 1234", driverMobile: "0500000000" },
    });
  });

  it("refuses another carrier's dispatcher", () => {
    expect(
      decide(
        requestAfter(4),
        { type: "CarrierAccept", driverName: "x", plate: "x", driverMobile: "x" },
        ctx(actors.carrierB),
      ),
    ).toMatchObject(refused("not_permitted"));
  });

  it("sends a carrier rejection back to Approved with the reason", () => {
    const back = apply(
      requestAfter(4),
      { type: "CarrierReject", reason: "No truck free" },
      actors.carrierA,
    );
    expect(back).toMatchObject({ status: "approved", job: null, reason: "No truck free" });
  });

  it("lets the owner swap the carrier before In transit, resetting the job and Due time", () => {
    const later = new Date("2026-12-09T10:00:00+03:00");
    const swapped = apply(
      requestAfter(5),
      { type: "SwapCarrier", carrierId: "carrier-b" },
      actors.ahmed,
      later,
    );
    expect(swapped).toMatchObject({
      status: "assigned",
      job: { carrierId: "carrier-b", driverName: null },
      dueAt: new Date("2026-12-10T00:00:00+03:00"),
    });
  });

  it("refuses a swap to the same carrier, and any swap after loading", () => {
    expect(
      decide(requestAfter(4), { type: "SwapCarrier", carrierId: "carrier-a" }, ctx(actors.ahmed)),
    ).toMatchObject(refused("same_carrier"));
    expect(
      decide(requestAfter(6), { type: "SwapCarrier", carrierId: "carrier-b" }, ctx(actors.ahmed)),
    ).toMatchObject(refused("not_allowed_in_status"));
  });
});

describe("Job link steps", () => {
  it("lets the Driver with this job's link record loaded litres", () => {
    expect(requestAfter(6)).toMatchObject({ status: "in_transit", job: { loadedLitres: 32_000 } });
  });

  it("refuses a Job link for another job", () => {
    expect(
      decide(
        requestAfter(5),
        { type: "RecordLoaded", loadedLitres: 32_000 },
        ctx(actors.driverOther),
      ),
    ).toMatchObject(refused("not_permitted"));
  });

  it("refuses a Job link once the job has closed", () => {
    expect(
      decide(requestAfter(8), { type: "RecordLoaded", loadedLitres: 1 }, ctx(actors.driverR1)),
    ).toMatchObject(refused("not_allowed_in_status"));
  });

  it("says 'Do not unload here' for another station's QR code", () => {
    const result = decide(
      requestAfter(6),
      { type: "CheckQr", code: "QR-OKT-002" },
      ctx(actors.driverR1),
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "wrong_station", message: "Do not unload here" },
    });
  });

  it("refuses delivery before the QR check or plate confirmation", () => {
    expect(
      decide(
        requestAfter(6),
        { type: "RecordDelivered", deliveredLitres: 32_000, deliveryNotePath: "n.jpg" },
        ctx(actors.driverR1),
      ),
    ).toMatchObject(refused("qr_required"));
  });

  it("records delivery with the delivery note", () => {
    expect(requestAfter(8)).toMatchObject({
      status: "delivered",
      deliveredAt: NOW,
      job: { qr: "checked", deliveredLitres: 32_000, deliveryNotePath: "notes/r1.jpg" },
    });
  });

  it("refuses delivery without a delivery note", () => {
    const checked = requestAfter(7);
    expect(
      decide(
        checked,
        { type: "RecordDelivered", deliveredLitres: 32_000, deliveryNotePath: "" },
        ctx(actors.driverR1),
      ),
    ).toMatchObject(refused("invalid_input"));
  });
});

describe("QR skipped", () => {
  it("lets the station supervisor confirm the truck by plate, ignoring spaces and case", () => {
    const skipped = apply(requestAfter(6), { type: "SkipQr", plate: "abc1234" }, actors.station1);
    expect(skipped.job?.qr).toBe("skipped");
    const delivered = apply(
      skipped,
      { type: "RecordDelivered", deliveredLitres: 32_000, deliveryNotePath: "n.jpg" },
      actors.carrierA,
    );
    expect(delivered.status).toBe("delivered");
  });

  it("refuses a plate that is not the job's truck", () => {
    expect(
      decide(requestAfter(6), { type: "SkipQr", plate: "XYZ 9999" }, ctx(actors.station1)),
    ).toMatchObject(refused("plate_mismatch"));
  });

  it("refuses another station's supervisor", () => {
    expect(
      decide(requestAfter(6), { type: "SkipQr", plate: "ABC 1234" }, ctx(actors.station2)),
    ).toMatchObject(refused("not_permitted"));
  });
});

describe("Not delivered and re-book", () => {
  it("records Not delivered with a reason from the list", () => {
    const failed = apply(
      requestAfter(6),
      { type: "RecordNotDelivered", reason: "truck_breakdown", note: null },
      actors.driverR1,
    );
    expect(failed).toMatchObject({
      status: "not_delivered",
      job: { notDeliveredReason: "truck_breakdown" },
    });
  });

  it("allows Not delivered before loading, for an Aramco loading delay", () => {
    expect(
      apply(
        requestAfter(5),
        { type: "RecordNotDelivered", reason: "aramco_loading_delay", note: null },
        actors.carrierA,
      ).status,
    ).toBe("not_delivered");
  });

  it("needs a note when the reason is 'other'", () => {
    expect(
      decide(
        requestAfter(6),
        { type: "RecordNotDelivered", reason: "other", note: null },
        ctx(actors.driverR1),
      ),
    ).toMatchObject(refused("invalid_input"));
  });

  it("lets the owner re-book, returning to Approved with a fresh booking and job", () => {
    const failed = apply(
      requestAfter(6),
      { type: "RecordNotDelivered", reason: "no_tank_capacity", note: null },
      actors.driverR1,
    );
    const rebooked = apply(failed, { type: "Rebook" }, actors.ahmed);
    expect(rebooked).toMatchObject({ status: "approved", booking: null, job: null, dueAt: null });
  });

  it("lets the owner cancel after Not delivered", () => {
    const failed = apply(
      requestAfter(6),
      { type: "RecordNotDelivered", reason: "station_closed", note: null },
      actors.driverR1,
    );
    expect(apply(failed, { type: "Cancel", reason: "No longer needed" }, actors.ahmed).status).toBe(
      "cancelled",
    );
  });
});
