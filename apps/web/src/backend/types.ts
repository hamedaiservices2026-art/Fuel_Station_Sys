import type { fuelRequest, shiftClose } from "@okten/domain";
import type { Outcome } from "@okten/gateway";

export type Role = "management" | "movement_supervisor" | "station_supervisor" | "dispatcher";

export interface Profile {
  id: string;
  code: string;
  fullName: string;
  role: Role;
  stationId: string | null;
  carrierId: string | null;
}

export interface Named {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface Station extends Named {
  regionId: string;
  qrCode: string;
  terminalId: string;
  /** Shift start times, Riyadh wall clock "HH:MM". */
  morningStart: string;
  nightStart: string;
}

export interface Tank {
  id: string;
  stationId: string;
  productId: string;
  code: string;
  capacityLitres: number;
}

export interface Nozzle {
  id: string;
  stationId: string;
  tankId: string;
  pumpNo: number;
  nozzleNo: number;
}

export interface Product extends Named {
  defaultLoadLitres: number;
}

/** Settings rows every screen needs: what the signed-in user may see of them. */
export interface Catalog {
  stations: Station[];
  products: Product[];
  carriers: Named[];
  terminals: Named[];
  tanks: Tank[];
  nozzles: Nozzle[];
  paymentMethods: Named[];
}

/** A fuel request as the screens show it: the domain's shape plus its short number. */
export type RequestRow = fuelRequest.FuelRequest & { no: number };

/** What the open shift starts from, so the screen can preview the close with the domain. */
export interface OpenShift {
  businessDate: string;
  shift: shiftClose.ShiftKind;
  context: shiftClose.ShiftContext;
  /** What the station saved so far, if anything. */
  draft: shiftClose.ShiftDraft | null;
}

/** What a Driver's Job link shows: the one job, without an account. */
export interface JobView {
  requestId: string;
  no: number;
  status: fuelRequest.RequestStatus;
  productCode: string;
  requestedLitres: number;
  station: { code: string; nameAr: string; nameEn: string } | null;
  customerName: string | null;
  bookingNo: string | null;
  bookedLitres: number | null;
  driverName: string | null;
  plate: string | null;
  loadedLitres: number | null;
  deliveredLitres: number | null;
  qr: "checked" | "skipped" | null;
}

export interface TankStock {
  tankId: string;
  litres: number;
}

/**
 * Everything the web app reads and writes. Reads go to views under row-level security; every
 * write is a command to the Command gateway (ADR 0009, ADR 0012). Two adapters: Supabase, and
 * an in-browser demo that runs the same gateway and domain code over in-memory data.
 */
export interface Backend {
  readonly mode: "supabase" | "demo";
  signIn(code: string, password: string): Promise<Profile | null>;
  signOut(): Promise<void>;
  me(): Promise<Profile | null>;
  catalog(): Promise<Catalog>;
  /** The requests the signed-in user may see, newest first. */
  requests(): Promise<RequestRow[]>;
  stock(stationId: string): Promise<TankStock[]>;
  /** The station's next shift to close. */
  openShift(stationId: string): Promise<OpenShift>;
  /** The one request a Job link opens; null if the link is unknown, replaced or the job ended. */
  jobForLink(token: string): Promise<JobView | null>;
  /** Upload a photo (meter, delivery note) and return its storage path. */
  uploadPhoto(folder: string, file: File): Promise<string>;
  send(type: string, payload: unknown, jobLink?: string): Promise<Outcome>;
}
