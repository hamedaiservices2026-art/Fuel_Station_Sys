import type { ClosedShiftRecord } from "../../backend/types";
import { evaluate } from "../shifts/ShiftFigures";

/** One station's Business day (or any set of shifts), added up. Money is null without access to it. */
export interface DaySummary {
  shifts: number;
  /** Litres sold per product id. */
  litresByProduct: Map<string, number>;
  receivedLitres: number;
  /** Sum of stock variances (Dip − Book); negative is a loss. */
  varianceLitres: number;
  salesHalalas: number | null;
  vatHalalas: number | null;
  takingsHalalas: number | null;
  /** Takings by payment method id. */
  takingsByMethod: Map<string, number>;
  cashGapHalalas: number | null;
}

export function summarize(records: readonly ClosedShiftRecord[]): DaySummary {
  const litresByProduct = new Map<string, number>();
  const takingsByMethod = new Map<string, number>();
  let receivedLitres = 0;
  let varianceLitres = 0;
  let sales = 0;
  let vat = 0;
  let takings = 0;
  let gap = 0;
  const money = records.length > 0 && records.every((r) => r.hasMoney);
  for (const record of records) {
    const e = evaluate(record);
    for (const tank of e.tanks) {
      litresByProduct.set(
        tank.productId,
        (litresByProduct.get(tank.productId) ?? 0) + tank.dispensed,
      );
      receivedLitres += tank.received;
      varianceLitres += tank.stockVariance ?? 0;
    }
    sales += e.money.nozzleSalesHalalas;
    vat += e.money.vatHalalas;
    takings += e.money.takingsHalalas;
    gap += e.money.cashGapHalalas;
    for (const t of record.draft.takings)
      takingsByMethod.set(t.methodId, (takingsByMethod.get(t.methodId) ?? 0) + t.amountHalalas);
  }
  return {
    shifts: records.length,
    litresByProduct,
    receivedLitres,
    varianceLitres,
    salesHalalas: money ? sales : null,
    vatHalalas: money ? vat : null,
    takingsHalalas: money ? takings : null,
    takingsByMethod,
    cashGapHalalas: money ? gap : null,
  };
}
