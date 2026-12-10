import { describe, expect, it } from "vitest";
import { decide } from "./decide";
import { actors, apply, ctx, requestAfter } from "./fixtures";
import type { Actor, FuelRequest, RequestCommand } from "./types";

const refused = (code: string) => ({ ok: false, error: { code } });
const fahad: Actor = {
  kind: "driver",
  via: "account",
  profileId: "drv-fahad",
  carrierId: "carrier-a",
};

/** r1 accepted by carrier A's dispatcher with Saleh's account as the driver. */
const acceptedForSaleh = (): FuelRequest =>
  apply(
    requestAfter(4),
    { type: "CarrierAccept", driverId: "drv-saleh", plate: "ABC 1234" },
    actors.carrierA,
  );

describe("Carrier accept with a driver account", () => {
  it("takes the driver's name and mobile from the account and keeps the driver id", () => {
    expect(acceptedForSaleh()).toMatchObject({
      status: "accepted",
      job: {
        driverId: "drv-saleh",
        driverName: "Saleh",
        driverMobile: "0501111111",
        plate: "ABC 1234",
      },
    });
  });

  it("needs the plate even with an account", () => {
    expect(
      decide(
        requestAfter(4),
        { type: "CarrierAccept", driverId: "drv-saleh", plate: " " },
        ctx(actors.carrierA),
      ),
    ).toMatchObject(refused("invalid_input"));
  });

  it("refuses a driver of another carrier, a retired driver and an unknown one", () => {
    for (const driverId of ["drv-b", "drv-old", "nobody"]) {
      expect(
        decide(
          requestAfter(4),
          { type: "CarrierAccept", driverId, plate: "P 1" },
          ctx(actors.carrierA),
        ),
      ).toMatchObject(refused("driver_unavailable"));
    }
  });

  it("still lets the dispatcher type a driver without an account (Job link fallback)", () => {
    expect(requestAfter(5)).toMatchObject({ job: { driverId: null, driverName: "Saleh" } });
  });
});

describe("A driver signed in with an account", () => {
  const steps: [RequestCommand, number][] = [
    [{ type: "RecordLoaded", loadedLitres: 32_000 }, 0],
    [{ type: "CheckQr", code: "QR-OKT-001" }, 1],
    [{ type: "RecordDelivered", deliveredLitres: 32_000, deliveryNotePath: "n.jpg" }, 2],
  ];

  it("works their own job: loaded, QR, delivered", () => {
    let r = acceptedForSaleh();
    for (const [command] of steps) r = apply(r, command, actors.saleh);
    expect(r).toMatchObject({
      status: "delivered",
      job: { qr: "checked", deliveredLitres: 32_000 },
    });
  });

  it("may record Not delivered on their own job", () => {
    const r = apply(
      acceptedForSaleh(),
      { type: "RecordNotDelivered", reason: "truck_breakdown", note: null },
      actors.saleh,
    );
    expect(r.status).toBe("not_delivered");
  });

  it("cannot touch a job given to another driver of the same carrier", () => {
    expect(
      decide(acceptedForSaleh(), { type: "RecordLoaded", loadedLitres: 32_000 }, ctx(fahad)),
    ).toMatchObject(refused("not_permitted"));
  });

  it("cannot touch a job accepted without an account", () => {
    expect(
      decide(requestAfter(5), { type: "RecordLoaded", loadedLitres: 32_000 }, ctx(actors.saleh)),
    ).toMatchObject(refused("not_permitted"));
  });

  it("never accepts, rejects or reassigns jobs", () => {
    const commands: [RequestCommand, FuelRequest][] = [
      [{ type: "CarrierAccept", driverId: "drv-saleh", plate: "P" }, requestAfter(4)],
      [{ type: "CarrierReject", reason: "busy" }, requestAfter(4)],
      [{ type: "AssignDriver", driverId: "drv-saleh", plate: "P" }, acceptedForSaleh()],
    ];
    for (const [command, r] of commands)
      expect(decide(r, command, ctx(actors.saleh))).toMatchObject(refused("not_permitted"));
  });
});

describe("Assign driver", () => {
  it("lets the dispatcher give an accepted job to another driver and truck", () => {
    const r = apply(
      acceptedForSaleh(),
      { type: "AssignDriver", driverId: "drv-fahad", plate: "XYZ 9" },
      actors.carrierA,
    );
    expect(r).toMatchObject({
      status: "accepted",
      job: {
        driverId: "drv-fahad",
        driverName: "Fahad",
        driverMobile: "0502222222",
        plate: "XYZ 9",
      },
    });
    expect(decide(r, { type: "RecordLoaded", loadedLitres: 1 }, ctx(actors.saleh))).toMatchObject(
      refused("not_permitted"),
    );
    expect(decide(r, { type: "RecordLoaded", loadedLitres: 1 }, ctx(fahad)).ok).toBe(true);
  });

  it("works on a job that was accepted without an account", () => {
    const r = apply(
      requestAfter(5),
      { type: "AssignDriver", driverId: "drv-saleh", plate: "ABC 1234" },
      actors.carrierA,
    );
    expect(r.job).toMatchObject({ driverId: "drv-saleh", driverName: "Saleh" });
  });

  it("refuses an unavailable driver, a blank plate and another carrier's dispatcher", () => {
    expect(
      decide(
        acceptedForSaleh(),
        { type: "AssignDriver", driverId: "drv-old", plate: "P" },
        ctx(actors.carrierA),
      ),
    ).toMatchObject(refused("driver_unavailable"));
    expect(
      decide(
        acceptedForSaleh(),
        { type: "AssignDriver", driverId: "drv-fahad", plate: "" },
        ctx(actors.carrierA),
      ),
    ).toMatchObject(refused("invalid_input"));
    expect(
      decide(
        acceptedForSaleh(),
        { type: "AssignDriver", driverId: "drv-b", plate: "P" },
        ctx(actors.carrierB),
      ),
    ).toMatchObject(refused("not_permitted"));
  });

  it("is refused once the truck is loaded", () => {
    const loaded = apply(
      acceptedForSaleh(),
      { type: "RecordLoaded", loadedLitres: 32_000 },
      actors.saleh,
    );
    expect(
      decide(
        loaded,
        { type: "AssignDriver", driverId: "drv-fahad", plate: "P" },
        ctx(actors.carrierA),
      ),
    ).toMatchObject(refused("not_allowed_in_status"));
  });

  it("is cleared when the owner swaps the carrier", () => {
    const swapped = apply(
      acceptedForSaleh(),
      { type: "SwapCarrier", carrierId: "carrier-b" },
      actors.ahmed,
    );
    expect(swapped.job).toMatchObject({ carrierId: "carrier-b", driverId: null, driverName: null });
  });
});
