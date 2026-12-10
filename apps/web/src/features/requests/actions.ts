import { fuelRequest } from "@okten/domain";
import type { Profile, RequestRow } from "../../backend/types";

/** Commands that are not in the domain's ALLOWED_FROM table but act on an existing request. */
const LINKABLE = ["accepted", "in_transit"];

/**
 * The buttons a user sees on a request: the commands whose starting status matches and whose
 * actor rule the user plausibly meets. The gateway still decides; this only hides dead buttons.
 * A movement supervisor only sees requests of regions they own, so Take is not checked here.
 */
export function actionsFor(r: RequestRow, me: Profile): string[] {
  const from = (type: keyof typeof fuelRequest.ALLOWED_FROM) =>
    fuelRequest.ALLOWED_FROM[type].includes(r.status);
  const out: string[] = [];
  const add = (type: keyof typeof fuelRequest.ALLOWED_FROM, when: boolean) => {
    if (when && from(type)) out.push(type);
  };

  switch (me.role) {
    case "station_supervisor": {
      const mine = r.deliveryStationId === me.stationId;
      add("ConfirmReceipt", mine);
      add("SkipQr", mine);
      add("Cancel", r.status === "new" && r.stationId === me.stationId);
      break;
    }
    case "movement_supervisor":
    case "management": {
      const owner = me.role === "management" || r.ownerId === me.id;
      add("Take", me.role === "movement_supervisor");
      add("Approve", owner);
      add("Reject", owner);
      add("Book", owner);
      add("SwapCarrier", owner);
      add("Rebook", owner);
      add("CloseVariance", owner);
      add("RecordNotDelivered", owner);
      add("Cancel", owner);
      break;
    }
    case "dispatcher": {
      const ours = r.job?.carrierId === me.carrierId;
      add("CarrierAccept", ours);
      add("CarrierReject", ours);
      add("AssignDriver", ours);
      if (ours && LINKABLE.includes(r.status)) out.push("IssueJobLink");
      add("RecordNotDelivered", ours);
      break;
    }
  }
  return out;
}

/** Who has the next step: drives the "waiting for you" group. */
export function waitsFor(r: RequestRow, me: Profile): boolean {
  switch (me.role) {
    case "station_supervisor":
      return r.status === "delivered" && r.deliveryStationId === me.stationId;
    case "movement_supervisor":
      return (
        r.status === "new" ||
        (r.ownerId === me.id &&
          ["taken", "approved", "not_delivered", "variance"].includes(r.status))
      );
    case "management":
      return ["variance", "not_delivered"].includes(r.status);
    case "dispatcher":
      return r.status === "assigned" || r.status === "accepted";
    case "driver":
      return r.status === "accepted" || r.status === "in_transit";
  }
}

export const FINISHED = new Set(["completed", "rejected", "cancelled"]);
