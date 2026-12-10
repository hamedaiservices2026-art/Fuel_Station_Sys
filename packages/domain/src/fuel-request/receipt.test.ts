import { describe, expect, it } from "vitest";
import { decide } from "./decide";
import { actors, apply, booking, ctx, requestAfter } from "./fixtures";
import type { ReceiptDips, RequestCommand } from "./types";

const dipAfterAt = new Date("2026-12-09T07:40:00+03:00");
const confirm = (
  tanks: ReceiptDips[],
  movementIds = tanks.map((t) => `mv-${t.tankId}`),
): RequestCommand => ({
  type: "ConfirmReceipt",
  tanks,
  dipAfterAt,
  movementIds,
});
const into95a = (received: number): ReceiptDips => ({
  tankId: "t001-95a",
  dipBefore: 5_000,
  dipAfter: 5_000 + received,
});

describe("ConfirmReceipt", () => {
  it("completes a load received within the Delivery variance limit", () => {
    const done = apply(requestAfter(8), confirm([into95a(32_000)]), actors.station1);
    expect(done).toMatchObject({
      status: "completed",
      receipt: { receivedLitres: 32_000, deliveryVariance: 0, dipAfterAt },
    });
  });

  it("splits a load across two tanks of the product: one delivery_in per tank, at the after-unloading dip", () => {
    const result = decide(
      requestAfter(8),
      confirm([
        { tankId: "t001-95a", dipBefore: 18_000, dipAfter: 38_000 },
        { tankId: "t001-95b", dipBefore: 6_000, dipAfter: 18_000 },
      ]),
      ctx(actors.station1),
    );
    expect(result.ok && result.value[0]).toMatchObject({
      type: "ReceiptConfirmed",
      status: "completed",
      movements: [
        {
          id: "mv-t001-95a",
          tankId: "t001-95a",
          type: "delivery_in",
          litres: 20_000,
          at: dipAfterAt,
        },
        {
          id: "mv-t001-95b",
          tankId: "t001-95b",
          type: "delivery_in",
          litres: 12_000,
          at: dipAfterAt,
        },
      ],
    });
  });

  it("treats exactly 0.3% short as within the limit", () => {
    // 0.3% of 32,000 delivered = 96 L
    expect(apply(requestAfter(8), confirm([into95a(31_904)]), actors.station1)).toMatchObject({
      status: "completed",
      receipt: { deliveryVariance: -96 },
    });
  });

  it("marks a load beyond 0.3% as Variance, short or over", () => {
    expect(apply(requestAfter(8), confirm([into95a(31_903)]), actors.station1).status).toBe(
      "variance",
    );
    expect(apply(requestAfter(8), confirm([into95a(32_097)]), actors.station1).status).toBe(
      "variance",
    );
  });

  it("refuses a tank of another product or another station", () => {
    const wrong = { tankId: "t001-91", dipBefore: 0, dipAfter: 32_000 };
    expect(decide(requestAfter(8), confirm([wrong]), ctx(actors.station1))).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("refuses a dip after unloading above the tank's capacity", () => {
    const over = { tankId: "t001-95b", dipBefore: 0, dipAfter: 20_001 };
    expect(decide(requestAfter(8), confirm([over]), ctx(actors.station1))).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("refuses anyone but the Delivery station's supervisor", () => {
    for (const actor of [actors.station2, actors.ahmed, actors.carrierA, actors.driverR1]) {
      expect(decide(requestAfter(8), confirm([into95a(32_000)]), ctx(actor))).toMatchObject({
        ok: false,
        error: { code: "not_permitted" },
      });
    }
  });

  it("refuses a dip time in the future", () => {
    const command = {
      ...confirm([into95a(32_000)]),
      dipAfterAt: new Date("2026-12-09T09:00:00+03:00"),
    };
    expect(decide(requestAfter(8), command, ctx(actors.station1))).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });
});

describe("CloseVariance", () => {
  const variance = () => apply(requestAfter(8), confirm([into95a(31_000)]), actors.station1);

  it("lets the owner close a Variance with a review note; the status stays Variance", () => {
    const closed = apply(
      variance(),
      { type: "CloseVariance", reviewNote: "Carrier charged for 1,000 L" },
      actors.ahmed,
    );
    expect(closed).toMatchObject({ status: "variance", reviewNote: "Carrier charged for 1,000 L" });
  });

  it("refuses closing twice, and closing without a note", () => {
    const closed = apply(variance(), { type: "CloseVariance", reviewNote: "ok" }, actors.ahmed);
    expect(
      decide(closed, { type: "CloseVariance", reviewNote: "again" }, ctx(actors.ahmed)).ok,
    ).toBe(false);
    expect(
      decide(variance(), { type: "CloseVariance", reviewNote: "" }, ctx(actors.ahmed)),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });
});

describe("External delivery (ADR 0004)", () => {
  const bookExternal: RequestCommand = {
    type: "BookExternalDelivery",
    requestId: "x1",
    customerName: "Al Noor Contracting",
    productId: "diesel",
    terminalId: "dammam",
    booking: { ...booking, bookedLitres: 36_000 },
    carrierId: "carrier-a",
  };

  const delivered = () => {
    let r = apply(null, bookExternal, actors.ahmed);
    r = apply(
      r,
      { type: "CarrierAccept", driverName: "Ali", plate: "KSA 1", driverMobile: "0511111111" },
      actors.carrierA,
    );
    r = apply(r, { type: "RecordLoaded", loadedLitres: 36_000 }, actors.carrierA);
    return apply(
      r,
      { type: "RecordDelivered", deliveredLitres: 36_000, deliveryNotePath: "n.pdf" },
      actors.carrierA,
    );
  };

  it("starts Assigned with a customer name and no station", () => {
    expect(apply(null, bookExternal, actors.ahmed)).toMatchObject({
      kind: "external",
      status: "assigned",
      stationId: null,
      customerName: "Al Noor Contracting",
      ownerId: "ahmed",
    });
  });

  it("is delivered without a station QR check and closes at Delivered", () => {
    const done = delivered();
    expect(done.status).toBe("delivered");
    expect(decide(done, confirm([into95a(36_000)]), ctx(actors.station1))).toMatchObject({
      ok: false,
      error: { code: "not_allowed_in_status" },
    });
  });

  it("refuses station supervisors and carriers booking one", () => {
    expect(decide(null, bookExternal, ctx(actors.station1))).toMatchObject({
      ok: false,
      error: { code: "not_permitted" },
    });
  });
});

describe("ConfirmReceipt: received litres come from the dips", () => {
  it("works out each tank's received litres as dip after minus dip before", () => {
    const done = apply(
      requestAfter(8),
      confirm([
        { tankId: "t001-95a", dipBefore: 18_000, dipAfter: 38_000 },
        { tankId: "t001-95b", dipBefore: 6_000, dipAfter: 17_990 },
      ]),
      actors.station1,
    );
    expect(done.receipt).toMatchObject({
      receivedLitres: 31_990,
      deliveryVariance: -10,
      tanks: [
        { tankId: "t001-95a", receivedLitres: 20_000 },
        { tankId: "t001-95b", receivedLitres: 11_990 },
      ],
    });
  });

  it("refuses a tank whose dip after unloading is not above its dip before", () => {
    const result = decide(
      requestAfter(8),
      confirm([{ tankId: "t001-95a", dipBefore: 18_000, dipAfter: 18_000 }]),
      ctx(actors.station1),
    );
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_input" } });
  });
});
