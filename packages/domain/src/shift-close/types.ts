import type { StockMovement } from "../ledger";
import type { PriceRow } from "../pricing";
import type { Halalas, Instant, Litres } from "../shared/units";

/** What the station supervisor types while the Shift is open. Missing values are null. */
export interface ShiftDraft {
  attendantNames: string[];
  readings: { nozzleId: string; current: Litres | null; photoPath: string | null }[];
  dips: { tankId: string; dip: Litres | null }[];
  takings: { methodId: string; amountHalalas: Halalas }[];
}

export interface ShiftLimits {
  /** Stock variance is red beyond this share of Dispensed litres (0.5% = 50) ... */
  tankVarianceBasisPoints: number;
  /** ... and when the litre gap is also above this (50 L). */
  tankVarianceMinLitres: Litres;
  /** A nozzle dispensing more than this in one shift is flagged as unusual (20,000 L). */
  unusualReadingLitres: Litres;
}

export const DEFAULT_SHIFT_LIMITS: ShiftLimits = {
  tankVarianceBasisPoints: 50,
  tankVarianceMinLitres: 50,
  unusualReadingLitres: 20_000,
};

/** Everything the shift needs from elsewhere, loaded by the caller. */
export interface ShiftContext {
  shiftId: string;
  /** The shift's hours, from the station's shift times. */
  start: Instant;
  end: Instant;
  alreadyClosed: boolean;
  /** Each active Nozzle, its Tank, and the Meter reading the last shift handed over. */
  nozzles: { id: string; tankId: string; previous: Litres }[];
  /** Each Tank with its opening Dip (the last shift's closing dip). */
  tanks: { id: string; productId: string; capacityLitres: Litres; opening: Litres }[];
  /** Confirmed receipts per tank, with the time of the Dip after unloading. Only those inside the shift's hours count. */
  receipts: { tankId: string; litres: Litres; at: Instant }[];
  prices: readonly PriceRow[];
  limits: ShiftLimits;
}

export interface NozzleFigures {
  nozzleId: string;
  tankId: string;
  previous: Litres;
  current: Litres | null;
  /** Null until a valid current reading is typed. */
  dispensed: Litres | null;
  priceHalalas: Halalas | null;
  salesHalalas: Halalas | null;
  unusual: boolean;
}

export interface TankFigures {
  tankId: string;
  productId: string;
  opening: Litres;
  received: Litres;
  dispensed: Litres;
  book: Litres;
  dip: Litres | null;
  /** Dip − Book balance; null until the dip is typed. */
  stockVariance: Litres | null;
  /** Stock variance as basis points of Dispensed litres; null when nothing was dispensed or no dip yet. */
  varianceBasisPoints: number | null;
  /** Red: beyond the % limit and the litre minimum. */
  red: boolean;
}

export interface MoneyFigures {
  nozzleSalesHalalas: Halalas;
  netHalalas: Halalas;
  vatHalalas: Halalas;
  takingsHalalas: Halalas;
  /** Takings − Nozzle sales: negative is a shortage, positive a surplus. */
  cashGapHalalas: Halalas;
}

export type BlockerCode =
  | "already_closed"
  | "already_live"
  | "missing_reading"
  | "invalid_reading"
  | "missing_photo"
  | "reading_below_previous"
  | "missing_dip"
  | "invalid_dip"
  | "dip_above_capacity"
  | "no_price"
  | "invalid_takings";

export interface Blocker {
  code: BlockerCode;
  /** The nozzle, tank, product or payment method the blocker is about, if any. */
  ref: string | null;
}

export interface ShiftEvaluation {
  nozzles: NozzleFigures[];
  tanks: TankFigures[];
  money: MoneyFigures;
  blockers: Blocker[];
}

export interface ClosedShift extends ShiftEvaluation {
  /** One sale per tank that dispensed, one adjustment per tank with a Stock variance. */
  movements: StockMovement[];
}
