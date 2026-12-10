import type { Catalog, ClosedShiftRecord } from "../../backend/types";
import { summarize, type DaySummary } from "./summary";

export type Cell = string | number | null;

/** A report as plain rows: the screen shows it as a table and the Excel export writes it as is. */
export interface ReportTable {
  headers: string[];
  rows: Cell[][];
  total: Cell[];
}

const sar = (halalas: number | null) => (halalas === null ? null : halalas / 100);

/**
 * One row per station and Business day with closed shifts, then a total row. Litres sold get one
 * column per product; money columns only appear when the user may see money.
 */
export function reportTable(
  records: readonly ClosedShiftRecord[],
  catalog: Catalog,
  t: (key: string) => string,
): ReportTable {
  const money = records.length > 0 && records.every((r) => r.hasMoney);
  const products = catalog.products.filter((p) =>
    records.some((r) => r.context.tanks.some((k) => k.productId === p.id)),
  );
  const headers = [
    t("station"),
    t("businessDay"),
    t("shiftsCount"),
    ...products.map((p) => `${t("litresSold")} ${p.code}`),
    t("received"),
    t("stockVariance"),
    ...(money ? [t("nozzleSales"), t("vat"), t("takings"), t("cashGap")] : []),
  ];
  const line = (first: Cell, second: Cell, s: DaySummary): Cell[] => [
    first,
    second,
    s.shifts,
    ...products.map((p) => s.litresByProduct.get(p.id) ?? 0),
    s.receivedLitres,
    s.varianceLitres,
    ...(money
      ? [sar(s.salesHalalas), sar(s.vatHalalas), sar(s.takingsHalalas), sar(s.cashGapHalalas)]
      : []),
  ];
  const groups = new Map<string, ClosedShiftRecord[]>();
  for (const r of records) {
    const key = `${r.stationId}|${r.businessDate}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const code = (id: string) => catalog.stations.find((s) => s.id === id)?.code ?? id;
  const rows = [...groups.values()]
    .map((group) => {
      const first = group[0] as ClosedShiftRecord;
      return line(code(first.stationId), first.businessDate, summarize(group));
    })
    .sort(
      (a, b) =>
        String(a[1]).localeCompare(String(b[1])) || String(a[0]).localeCompare(String(b[0])),
    );
  return { headers, rows, total: line(t("total"), "", summarize(records)) };
}
