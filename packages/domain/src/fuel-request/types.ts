import type { RegionOwnerRow } from "../region-ownership";
import type { StockMovement } from "../ledger";
import type { Instant, Litres } from "../shared/units";

export type RequestStatus =
  | "new"
  | "taken"
  | "approved"
  | "rejected"
  | "assigned"
  | "accepted"
  | "in_transit"
  | "delivered"
  | "not_delivered"
  | "completed"
  | "variance"
  | "cancelled";

/**
 * Who is acting. A Driver acts either through a Job link, which resolves to an actor for one
 * request, or (release 2) signed in with an account their carrier's dispatcher made.
 */
export type Actor =
  | { kind: "station_supervisor"; profileId: string; stationId: string }
  | { kind: "movement_supervisor"; profileId: string; canChangeDeliveryStation: boolean }
  | { kind: "management"; profileId: string }
  | { kind: "dispatcher"; profileId: string; carrierId: string }
  | { kind: "driver"; via: "link"; requestId: string }
  | { kind: "driver"; via: "account"; profileId: string; carrierId: string };

/** A driver account, as the gateway loads it for a command that names one. */
export interface DriverFacts {
  id: string;
  carrierId: string;
  fullName: string;
  mobile: string;
  active: boolean;
}

export const NOT_DELIVERED_REASONS = [
  "station_closed",
  "no_tank_capacity",
  "truck_breakdown",
  "aramco_loading_delay",
  "station_refused",
  "other",
] as const;
export type NotDeliveredReason = (typeof NOT_DELIVERED_REASONS)[number];

export interface AramcoBooking {
  bookingNo: string;
  radNo: string | null;
  terminalId: string;
  slotAt: Instant | null;
  bookedLitres: Litres;
  /** Storage path of the booking PDF; optional. */
  proofPath: string | null;
}

export interface CarrierJob {
  carrierId: string;
  /** The Driver's account, when the dispatcher picked one; null for a typed driver (Job link). */
  driverId: string | null;
  driverName: string | null;
  plate: string | null;
  driverMobile: string | null;
  loadedLitres: Litres | null;
  deliveredLitres: Litres | null;
  deliveryNotePath: string | null;
  qr: "checked" | "skipped" | null;
  notDeliveredReason: NotDeliveredReason | null;
  notDeliveredNote: string | null;
}

/** What the station types per tank: the dips around unloading. Received litres are worked out. */
export interface ReceiptDips {
  tankId: string;
  dipBefore: Litres;
  dipAfter: Litres;
}

export interface ReceiptTank {
  tankId: string;
  dipBefore: Litres;
  dipAfter: Litres;
  receivedLitres: Litres;
}

export interface Receipt {
  tanks: ReceiptTank[];
  receivedLitres: Litres;
  /** When the Dip after unloading was taken; the receipt counts in that Shift (ADR 0007). */
  dipAfterAt: Instant;
  /** Received − Delivered litres. */
  deliveryVariance: Litres;
}

export interface FuelRequest {
  id: string;
  kind: "station" | "external";
  /** The requesting Station; null for an External delivery. */
  stationId: string | null;
  /** The Delivery station; null for an External delivery. */
  deliveryStationId: string | null;
  customerName: string | null;
  productId: string;
  requestedLitres: Litres;
  neededBy: Instant | null;
  notes: string | null;
  status: RequestStatus;
  ownerId: string | null;
  booking: AramcoBooking | null;
  job: CarrierJob | null;
  assignedAt: Instant | null;
  dueAt: Instant | null;
  deliveredAt: Instant | null;
  receipt: Receipt | null;
  reason: string | null;
  reviewNote: string | null;
}

// ---- Commands ---------------------------------------------------------------------------

export interface RequestLine {
  productId: string;
  litresPerLoad: Litres;
  /** The station's current balance of this product, as typed on the form. */
  currentBalance: Litres;
  /** One new request id per load, chosen by the device (ADR 0012). Its length is the number of loads. */
  requestIds: string[];
}

export interface BookingInput {
  bookingNo: string;
  radNo?: string | null;
  slotAt?: Instant | null;
  bookedLitres: Litres;
  proofPath?: string | null;
}

export type RequestCommand =
  | {
      type: "RaiseRequests";
      stationId: string;
      neededBy: Instant | null;
      notes: string | null;
      lines: RequestLine[];
    }
  | {
      type: "CreateForStation";
      requestId: string;
      stationId: string;
      productId: string;
      litres: Litres;
      neededBy: Instant | null;
      notes: string | null;
    }
  | { type: "Take" }
  | { type: "Approve" }
  | { type: "Reject"; reason: string }
  | { type: "Cancel"; reason: string | null }
  | { type: "Book"; booking: BookingInput; carrierId: string; deliveryStationId?: string }
  | { type: "SwapCarrier"; carrierId: string }
  | {
      type: "CarrierAccept";
      plate: string;
      /** A driver account of the carrier; when given, name and mobile come from it. */
      driverId?: string | null;
      driverName?: string;
      driverMobile?: string;
    }
  | { type: "AssignDriver"; driverId: string; plate: string }
  | { type: "CarrierReject"; reason: string }
  | { type: "RecordLoaded"; loadedLitres: Litres }
  | { type: "CheckQr"; code: string }
  | { type: "SkipQr"; plate: string }
  | { type: "RecordDelivered"; deliveredLitres: Litres; deliveryNotePath: string }
  | { type: "RecordNotDelivered"; reason: NotDeliveredReason; note: string | null }
  | { type: "Rebook" }
  | { type: "ConfirmReceipt"; tanks: ReceiptDips[]; dipAfterAt: Instant; movementIds: string[] }
  | { type: "CloseVariance"; reviewNote: string }
  | {
      type: "BookExternalDelivery";
      requestId: string;
      customerName: string;
      productId: string;
      terminalId: string;
      booking: BookingInput;
      carrierId: string;
    };

export type RequestCommandType = RequestCommand["type"];

// ---- Context ----------------------------------------------------------------------------

export interface TankFacts {
  id: string;
  productId: string;
  capacityLitres: Litres;
}

export interface StationFacts {
  id: string;
  regionId: string;
  qrCode: string;
  terminalId: string;
  tanks: TankFacts[];
}

export interface RequestLimits {
  /** Litres a load may exceed free tank space by (loads arrive 10 to 100 L over nominal). */
  capacityToleranceLitres: Litres;
  /** Delivery variance limit in basis points of Delivered litres (0.3% = 30). */
  deliveryVarianceBasisPoints: number;
  /** Due time = assignment + this many hours (14). */
  dueHours: number;
}

export const DEFAULT_REQUEST_LIMITS: RequestLimits = {
  capacityToleranceLitres: 100,
  deliveryVarianceBasisPoints: 30,
  dueHours: 14,
};

export interface RequestContext {
  actor: Actor;
  now: Instant;
  limits: RequestLimits;
  /** Look up a station's facts; the gateway loads the ones a command names. */
  station: (stationId: string) => StationFacts | undefined;
  /** Look up a driver account; the gateway loads the one a command names. */
  driver: (profileId: string) => DriverFacts | undefined;
  regionOwners: readonly RegionOwnerRow[];
}

// ---- Events -----------------------------------------------------------------------------

interface EventBase {
  requestId: string;
  at: Instant;
  by: Actor;
}

export type RequestEvent = EventBase &
  (
    | {
        type: "Raised";
        stationId: string;
        productId: string;
        litres: Litres;
        neededBy: Instant | null;
        notes: string | null;
      }
    | {
        type: "CreatedForStation";
        stationId: string;
        productId: string;
        litres: Litres;
        neededBy: Instant | null;
        notes: string | null;
        ownerId: string;
      }
    | { type: "Taken"; ownerId: string }
    | { type: "Approved" }
    | { type: "Rejected"; reason: string }
    | { type: "Cancelled"; reason: string | null }
    | {
        type: "Booked";
        booking: AramcoBooking;
        carrierId: string;
        deliveryStationId: string | null;
        dueAt: Instant;
      }
    | { type: "CarrierSwapped"; carrierId: string; dueAt: Instant }
    | {
        type: "CarrierAccepted";
        driverId?: string | null;
        driverName: string;
        plate: string;
        driverMobile: string;
      }
    | {
        type: "DriverAssigned";
        driverId: string;
        driverName: string;
        plate: string;
        driverMobile: string;
      }
    | { type: "CarrierRejected"; reason: string }
    | { type: "Loaded"; loadedLitres: Litres }
    | { type: "QrChecked" }
    | { type: "QrSkipped"; plate: string }
    | { type: "Delivered"; deliveredLitres: Litres; deliveryNotePath: string }
    | { type: "NotDelivered"; reason: NotDeliveredReason; note: string | null }
    | { type: "Rebooked" }
    | {
        type: "ReceiptConfirmed";
        receipt: Receipt;
        movements: StockMovement[];
        status: "completed" | "variance";
      }
    | { type: "VarianceClosed"; reviewNote: string }
    | {
        type: "ExternalDeliveryBooked";
        customerName: string;
        productId: string;
        booking: AramcoBooking;
        carrierId: string;
        ownerId: string;
        dueAt: Instant;
      }
  );

export type RequestEventType = RequestEvent["type"];

// ---- Refusals ---------------------------------------------------------------------------

export type RefusalCode =
  | "not_allowed_in_status"
  | "not_permitted"
  | "not_found"
  | "already_exists"
  | "invalid_input"
  | "no_tank_for_product"
  | "over_capacity"
  | "wrong_station"
  | "plate_mismatch"
  | "qr_required"
  | "same_carrier"
  | "driver_unavailable";

export interface Refusal {
  code: RefusalCode;
  message: string;
}
