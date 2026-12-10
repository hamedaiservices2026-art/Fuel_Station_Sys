import { z } from "zod";
import { instant } from "./envelope";

const litres = z.number().int().positive();
// Any 8-4-4-4-12 hex id: seeded rows use readable ids that are not RFC 4122 versions.
const id = z.guid();
const text = z.string().trim().min(1);

const booking = z.object({
  bookingNo: text,
  radNo: z.string().trim().nullable().optional(),
  slotAt: instant.nullable().optional(),
  bookedLitres: litres,
  proofPath: z.string().nullable().optional(),
});

/** Payload schemas of the fuel-request commands, keyed by command type. Existing-request commands carry `requestId`. */
export const requestCommandPayloads = {
  RaiseRequests: z.object({
    stationId: id,
    neededBy: instant.nullable(),
    notes: z.string().nullable(),
    lines: z
      .array(
        z.object({
          productId: id,
          litresPerLoad: litres,
          currentBalance: z.number().int().nonnegative(),
          requestIds: z.array(id).min(1),
        }),
      )
      .min(1),
  }),
  CreateForStation: z.object({
    requestId: id,
    stationId: id,
    productId: id,
    litres,
    neededBy: instant.nullable(),
    notes: z.string().nullable(),
  }),
  BookExternalDelivery: z.object({
    requestId: id,
    customerName: text,
    productId: id,
    terminalId: id,
    booking,
    carrierId: id,
  }),
  Take: z.object({ requestId: id }),
  Approve: z.object({ requestId: id }),
  Reject: z.object({ requestId: id, reason: text }),
  Cancel: z.object({ requestId: id, reason: z.string().nullable() }),
  Book: z.object({ requestId: id, booking, carrierId: id, deliveryStationId: id.optional() }),
  SwapCarrier: z.object({ requestId: id, carrierId: id }),
  /** With a driver account (release 2) name and mobile come from it; otherwise they are typed. */
  CarrierAccept: z
    .object({
      requestId: id,
      plate: text,
      driverId: id.nullable().optional(),
      driverName: z.string().trim().optional(),
      driverMobile: z.string().trim().optional(),
    })
    .refine((p) => !!p.driverId || (!!p.driverName && !!p.driverMobile), {
      message: "Pick a driver, or type the driver's name and mobile",
    }),
  AssignDriver: z.object({ requestId: id, driverId: id, plate: text }),
  CarrierReject: z.object({ requestId: id, reason: text }),
  RecordLoaded: z.object({ requestId: id, loadedLitres: litres }),
  CheckQr: z.object({ requestId: id, code: text }),
  SkipQr: z.object({ requestId: id, plate: text }),
  RecordDelivered: z.object({ requestId: id, deliveredLitres: litres, deliveryNotePath: text }),
  RecordNotDelivered: z.object({
    requestId: id,
    reason: z.enum([
      "station_closed",
      "no_tank_capacity",
      "truck_breakdown",
      "aramco_loading_delay",
      "station_refused",
      "other",
    ]),
    note: z.string().nullable(),
  }),
  Rebook: z.object({ requestId: id }),
  ConfirmReceipt: z.object({
    requestId: id,
    tanks: z
      .array(
        z.object({
          tankId: id,
          dipBefore: z.number().int().nonnegative(),
          dipAfter: z.number().int().nonnegative(),
        }),
      )
      .min(1),
    dipAfterAt: instant,
    movementIds: z.array(id).min(1),
  }),
  CloseVariance: z.object({ requestId: id, reviewNote: text }),
} as const;

export type RequestCommandType = keyof typeof requestCommandPayloads;
export const requestCommandTypes = Object.keys(requestCommandPayloads) as RequestCommandType[];
