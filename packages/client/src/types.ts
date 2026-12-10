import type { fuelRequest, shiftClose } from "@okten/domain";
import type { Outcome } from "@okten/gateway";
import type { Envelope } from "./offline/outbox";

export type Role =
  "management" | "movement_supervisor" | "station_supervisor" | "dispatcher" | "driver";

/** A driver account of the dispatcher's carrier (release 2). */
export interface DriverRow {
  id: string;
  code: string;
  fullName: string;
  phone: string | null;
  active: boolean;
}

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
export type RequestRow = fuelRequest.FuelRequest & {
  no: number;
  /** Changed on this phone and not sent yet (ADR 0013). */
  waiting?: boolean;
};

/** What the open shift starts from, so the screen can preview the close with the domain. */
export interface OpenShift {
  businessDate: string;
  shift: shiftClose.ShiftKind;
  context: shiftClose.ShiftContext;
  /** What the station saved so far, if anything. */
  draft: shiftClose.ShiftDraft | null;
  /** Closed on this phone, waiting for a signal to send (ADR 0013). */
  closedWaiting?: boolean;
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
 * A closed shift as its effective figures stand now (corrections applied): what was typed and
 * what it was closed against, so the screens recompute it with the domain's evaluateShift.
 */
export interface ClosedShiftRecord {
  id: string;
  stationId: string;
  businessDate: string;
  shift: shiftClose.ShiftKind;
  closedAt: Date;
  draft: shiftClose.ShiftDraft;
  context: shiftClose.ShiftContext;
  /** False for station supervisors: a closed shift's SAR is office-only. */
  hasMoney: boolean;
}

export interface CorrectionRequestRow {
  id: string;
  shiftId: string;
  stationId: string;
  businessDate: string;
  shift: shiftClose.ShiftKind;
  note: string;
  requestedAt: Date;
  done: boolean;
}

/** A Business day Management locked by hand; a null station locks every station. */
export interface DayLockRow {
  stationId: string | null;
  businessDate: string;
}

/** Something that happened for this user, newest first. `ref` is the request or shift it is about. */
export interface Notice {
  id: string;
  kind: string;
  ref: string | null;
  createdAt: Date;
  readAt: Date | null;
}

/** One editable settings row per kind; a row without an id is new. Times are "HH:MM". */
export interface SettingRows {
  region: { code: string; nameAr: string; nameEn: string };
  terminal: { code: string; nameAr: string; nameEn: string; active: boolean };
  station: {
    code: string;
    nameAr: string;
    nameEn: string;
    regionId: string;
    terminalId: string;
    qrCode: string;
    city: string | null;
    morningStart: string;
    nightStart: string;
    active: boolean;
  };
  product: { code: string; nameAr: string; nameEn: string; defaultLoadLitres: number };
  /** A pump price (VAT-inclusive halalas per litre) in force from validFrom (ISO instant). */
  price: { productId: string; priceHalalas: number; validFrom: string };
  tank: {
    stationId: string;
    productId: string;
    code: string;
    capacityLitres: number;
    active: boolean;
  };
  nozzle: {
    stationId: string;
    tankId: string;
    pumpNo: number;
    nozzleNo: number;
    serialNo: string | null;
    active: boolean;
  };
  carrier: { code: string; nameAr: string; nameEn: string; phone: string | null; active: boolean };
  paymentMethod: { code: string; nameAr: string; nameEn: string; sort: number; active: boolean };
  /** Who owns a region's requests from a date; a cover has an end date (ADR on region ownership). */
  regionOwner: {
    regionId: string;
    profileId: string;
    fromDate: string;
    toDate: string | null;
    isCover: boolean;
  };
  /** Profile edits; new accounts are made with the CreateUser command. */
  user: {
    fullName: string;
    phone: string | null;
    active: boolean;
    canChangeDeliveryStation: boolean;
  };
}

export type SettingKind = keyof SettingRows;
export type Saved<K extends SettingKind> = SettingRows[K] & { id: string };

export interface UserRow extends Saved<"user"> {
  code: string;
  role: Role;
  stationId: string | null;
  carrierId: string | null;
}

/** Every settings row Management edits, inactive ones included. */
export type SettingsData = {
  [K in Exclude<SettingKind, "user"> as `${K}s`]: Saved<K>[];
} & { users: UserRow[] };

/**
 * Everything the web app reads and writes. Reads go to views under row-level security; every
 * operational write is a command to the Command gateway (ADR 0009, ADR 0012). Two adapters: Supabase, and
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
  /**
   * Send one envelope made on the phone (ids chosen there, ADR 0013). Throws OfflineError when the
   * gateway cannot be reached, so the outbox keeps it for later.
   */
  submit(envelope: Envelope, jobLink?: string): Promise<Outcome>;
  /** Upload a photo to a path chosen on the phone; an existing file there counts as done. */
  putPhoto(path: string, file: Blob | ArrayBuffer, jobLink?: string): Promise<void>;
  /** The signed-in profile's id as last seen, without a network call; null when signed out. */
  currentProfileId(): string | null;
  /** Demo only: pretend the phone has no signal, to try the offline mode. */
  demoNetwork?: { online: boolean };
  /** Management's settings, read in full. */
  settings(): Promise<SettingsData>;
  /**
   * Insert (no id) or update one settings row. Settings are plain table writes under row-level
   * security, not commands: the database lets only Management write them, and audits every change.
   */
  saveSetting<K extends SettingKind>(kind: K, row: SettingRows[K] & { id?: string }): Promise<void>;
  /** Closed shifts of a station between two Business days, inclusive, oldest first. */
  closedShifts(stationId: string, from: string, to: string): Promise<ClosedShiftRecord[]>;
  correctionRequests(): Promise<CorrectionRequestRow[]>;
  dayLocks(): Promise<DayLockRow[]>;
  /** Lock a Business day by hand (Management, under row-level security). */
  lockDay(lock: DayLockRow): Promise<void>;
  /** The signed-in user's notifications, newest first (the last 100). */
  notifications(): Promise<Notice[]>;
  /** Mark these of the user's notifications read. */
  markRead(ids: string[]): Promise<void>;
  /** When the station went live, or null before its opening figures are in. */
  goLiveAt(stationId: string): Promise<Date | null>;
  /** The signed-in dispatcher's drivers, retired ones included (row-level security). */
  drivers(): Promise<DriverRow[]>;
}
