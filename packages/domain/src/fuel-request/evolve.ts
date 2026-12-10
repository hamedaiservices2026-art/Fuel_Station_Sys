import type { FuelRequest, RequestEvent } from "./types";

const blank = (requestId: string): FuelRequest => ({
  id: requestId,
  kind: "station",
  stationId: null,
  deliveryStationId: null,
  customerName: null,
  productId: "",
  requestedLitres: 0,
  neededBy: null,
  notes: null,
  status: "new",
  ownerId: null,
  booking: null,
  job: null,
  assignedAt: null,
  dueAt: null,
  deliveredAt: null,
  receipt: null,
  reason: null,
  reviewNote: null,
});

const newJob = (carrierId: string) => ({
  carrierId,
  driverId: null,
  driverName: null,
  plate: null,
  driverMobile: null,
  loadedLitres: null,
  deliveredLitres: null,
  deliveryNotePath: null,
  qr: null,
  notDeliveredReason: null,
  notDeliveredNote: null,
});

/** Fold one event into a request. The request row is this projection of its events (ADR 0010). */
export function evolve(request: FuelRequest | null, event: RequestEvent): FuelRequest {
  const r = request ?? blank(event.requestId);
  const job = r.job;
  switch (event.type) {
    case "Raised":
      return {
        ...r,
        stationId: event.stationId,
        deliveryStationId: event.stationId,
        productId: event.productId,
        requestedLitres: event.litres,
        neededBy: event.neededBy,
        notes: event.notes,
        status: "new",
      };
    case "CreatedForStation":
      return {
        ...r,
        stationId: event.stationId,
        deliveryStationId: event.stationId,
        productId: event.productId,
        requestedLitres: event.litres,
        neededBy: event.neededBy,
        notes: event.notes,
        ownerId: event.ownerId,
        status: "approved",
      };
    case "Taken":
      return { ...r, ownerId: event.ownerId, status: "taken" };
    case "Approved":
      return { ...r, status: "approved" };
    case "Rejected":
      return { ...r, reason: event.reason, status: "rejected" };
    case "Cancelled":
      return { ...r, reason: event.reason, status: "cancelled" };
    case "Booked":
      return {
        ...r,
        booking: event.booking,
        job: newJob(event.carrierId),
        deliveryStationId: event.deliveryStationId ?? r.deliveryStationId,
        stationId: event.deliveryStationId ?? r.stationId,
        assignedAt: event.at,
        dueAt: event.dueAt,
        status: "assigned",
      };
    case "CarrierSwapped":
      return {
        ...r,
        job: newJob(event.carrierId),
        assignedAt: event.at,
        dueAt: event.dueAt,
        status: "assigned",
      };
    case "CarrierAccepted":
      return {
        ...r,
        job: job && {
          ...job,
          driverId: event.driverId ?? null,
          driverName: event.driverName,
          plate: event.plate,
          driverMobile: event.driverMobile,
        },
        status: "accepted",
      };
    case "DriverAssigned":
      return {
        ...r,
        job: job && {
          ...job,
          driverId: event.driverId,
          driverName: event.driverName,
          plate: event.plate,
          driverMobile: event.driverMobile,
        },
      };
    case "CarrierRejected":
      return {
        ...r,
        job: null,
        assignedAt: null,
        dueAt: null,
        reason: event.reason,
        status: "approved",
      };
    case "Loaded":
      return {
        ...r,
        job: job && { ...job, loadedLitres: event.loadedLitres },
        status: "in_transit",
      };
    case "QrChecked":
      return { ...r, job: job && { ...job, qr: "checked" } };
    case "QrSkipped":
      return { ...r, job: job && { ...job, qr: "skipped" } };
    case "Delivered":
      return {
        ...r,
        job: job && {
          ...job,
          deliveredLitres: event.deliveredLitres,
          deliveryNotePath: event.deliveryNotePath,
        },
        deliveredAt: event.at,
        status: "delivered",
      };
    case "NotDelivered":
      return {
        ...r,
        job: job && { ...job, notDeliveredReason: event.reason, notDeliveredNote: event.note },
        status: "not_delivered",
      };
    case "Rebooked":
      return { ...r, booking: null, job: null, assignedAt: null, dueAt: null, status: "approved" };
    case "ReceiptConfirmed":
      return { ...r, receipt: event.receipt, status: event.status };
    case "VarianceClosed":
      return { ...r, reviewNote: event.reviewNote };
    case "ExternalDeliveryBooked":
      return {
        ...r,
        kind: "external",
        customerName: event.customerName,
        productId: event.productId,
        requestedLitres: event.booking.bookedLitres,
        ownerId: event.ownerId,
        booking: event.booking,
        job: newJob(event.carrierId),
        assignedAt: event.at,
        dueAt: event.dueAt,
        status: "assigned",
      };
  }
}
