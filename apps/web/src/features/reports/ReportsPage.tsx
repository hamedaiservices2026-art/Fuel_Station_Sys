import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import writeXlsxFile from "write-excel-file/browser";
import { useBackend } from "../../app/backend-context";
import { fmtLitres, fmtSar, useLang, useName, useT } from "../../app/i18n";
import { Field, Num } from "../../app/ui";
import type { Catalog, Profile } from "../../backend/types";
import { ShiftFigures } from "../shifts/ShiftFigures";
import { todayBusinessDay, useClosedShifts } from "../shifts/ShiftsPage";
import { reportTable, type Cell, type ReportTable } from "./table";

/** Closed shifts of several stations over a range, as one list. */
export function useClosedShiftsOf(stationIds: readonly string[], from: string, to: string) {
  const backend = useBackend();
  const results = useQueries({
    queries: stationIds.map((stationId) => ({
      queryKey: ["closedShifts", stationId, from, to],
      queryFn: () => backend.closedShifts(stationId, from, to),
    })),
  });
  const loading = results.some((r) => r.isLoading);
  const records = results.flatMap((r) => r.data ?? []);
  return { loading, records };
}

/** The daily print sheet of one station, and the period report of one or all stations. */
export function ReportsPage({ me, catalog }: { me: Profile; catalog: Catalog }) {
  const t = useT();
  const [view, setView] = useState<"dailySheet" | "rangeReport">("dailySheet");
  return (
    <>
      <div className="acts noprint" role="tablist">
        {(["dailySheet", "rangeReport"] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            className={`btn ${view === v ? "" : "gh"}`}
            onClick={() => setView(v)}
          >
            {t(v)}
          </button>
        ))}
      </div>
      {view === "dailySheet" ? (
        <DailySheet me={me} catalog={catalog} />
      ) : (
        <RangeReport me={me} catalog={catalog} />
      )}
    </>
  );
}

function StationSelect({
  value,
  onChange,
  catalog,
  allowAll,
}: {
  value: string;
  onChange: (id: string) => void;
  catalog: Catalog;
  allowAll: boolean;
}) {
  const t = useT();
  const name = useName();
  return (
    <Field label={t("station")}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {allowAll && <option value="">{t("allStations")}</option>}
        {catalog.stations.map((s) => (
          <option key={s.id} value={s.id}>
            {s.code} · {name(s)}
          </option>
        ))}
      </select>
    </Field>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (d: string) => void;
}) {
  return (
    <Field label={label}>
      <input
        type="date"
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
    </Field>
  );
}

/** Both shifts of a station's Business day and the day's totals, laid out for printing. */
function DailySheet({ me, catalog }: { me: Profile; catalog: Catalog }) {
  const t = useT();
  const name = useName();
  const [stationId, setStationId] = useState(me.stationId ?? catalog.stations[0]?.id ?? "");
  const [date, setDate] = useState(todayBusinessDay());
  const shifts = useClosedShifts(stationId, date, date);
  const station = catalog.stations.find((s) => s.id === stationId);
  const records = shifts.data ?? [];
  return (
    <>
      <div className="card noprint">
        <div className="form">
          {!me.stationId && (
            <StationSelect
              value={stationId}
              onChange={setStationId}
              catalog={catalog}
              allowAll={false}
            />
          )}
          <DateField label={t("businessDay")} value={date} onChange={setDate} />
        </div>
        <div className="acts">
          <button className="btn" onClick={() => window.print()} disabled={records.length === 0}>
            {t("print")}
          </button>
        </div>
      </div>
      <div className="sheet" data-testid="daily-sheet">
        <h3>
          <span>
            {t("dailySheet")} · {station?.code} {name(station)} · <Num>{date}</Num>
          </span>
        </h3>
        {!shifts.data ? (
          <p className="mut">{t("loading")}</p>
        ) : records.length === 0 ? (
          <p className="mut">{t("noClosedShifts")}</p>
        ) : (
          <>
            {records.map((record) => (
              <div className="card" key={record.id}>
                <h3>
                  {t("shift")} {t(record.shift)}
                </h3>
                {record.draft.attendantNames.length > 0 && (
                  <p className="mut sm">
                    {t("attendantsLabel")}: {record.draft.attendantNames.join("، ")}
                  </p>
                )}
                <ShiftFigures record={record} catalog={catalog} />
              </div>
            ))}
            <div className="card">
              <h3>{t("dayTotals")}</h3>
              <ReportGrid table={reportTable(records, catalog, t)} showRows={false} />
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** Per station and day over a period, with totals and an Excel export. */
function RangeReport({ me, catalog }: { me: Profile; catalog: Catalog }) {
  const t = useT();
  const { lang } = useLang();
  const today = todayBusinessDay();
  const [stationId, setStationId] = useState(me.stationId ?? "");
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const ids = stationId ? [stationId] : catalog.stations.map((s) => s.id);
  const { loading, records } = useClosedShiftsOf(ids, from, to);
  const table = reportTable(records, catalog, t);
  return (
    <>
      <div className="card noprint">
        <div className="form">
          {!me.stationId && (
            <StationSelect value={stationId} onChange={setStationId} catalog={catalog} allowAll />
          )}
          <DateField label={t("fromDate")} value={from} onChange={setFrom} />
          <DateField label={t("toDate")} value={to} onChange={setTo} />
        </div>
        <div className="acts">
          <button
            className="btn"
            disabled={records.length === 0}
            onClick={() =>
              void exportExcel(table, lang !== "en", `okten-report-${from}-${to}.xlsx`)
            }
          >
            {t("exportExcel")}
          </button>
          <button className="btn gh" onClick={() => window.print()} disabled={records.length === 0}>
            {t("print")}
          </button>
        </div>
      </div>
      <div className="card sheet">
        <h3>
          <span>
            {t("rangeReport")} ·{" "}
            <bdi dir="ltr" className="num">
              {from} – {to}
            </bdi>
          </span>
        </h3>
        {loading ? (
          <p className="mut">{t("loading")}</p>
        ) : records.length === 0 ? (
          <p className="mut">{t("noData")}</p>
        ) : (
          <ReportGrid table={table} showRows />
        )}
      </div>
    </>
  );
}

function shown(header: string, cell: Cell, t: (k: string) => string): string {
  if (cell === null) return "—";
  if (typeof cell === "string") return cell;
  const money = [t("nozzleSales"), t("vat"), t("takings"), t("cashGap")].includes(header);
  return money ? fmtSar(Math.round(cell * 100)) : fmtLitres(cell);
}

export function ReportGrid({ table, showRows }: { table: ReportTable; showRows: boolean }) {
  const t = useT();
  const firstNumber = 2;
  const cols = table.headers
    .map((h, i) => ({ h, i }))
    .filter(({ i }) => showRows || i >= firstNumber);
  return (
    <div className="tw">
      <table className="t rep">
        <thead>
          <tr>
            {cols.map(({ h, i }) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {showRows &&
            table.rows.map((row, r) => (
              <tr key={r}>
                {cols.map(({ h, i }) => (
                  <td key={i} className={i >= firstNumber ? "num" : ""}>
                    {shown(h, row[i] ?? null, t)}
                  </td>
                ))}
              </tr>
            ))}
          <tr className="tot">
            {cols.map(({ h, i }) => (
              <td key={i} className={i >= firstNumber ? "num" : ""}>
                <b>{shown(h, table.total[i] ?? null, t)}</b>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Writes the report as an .xlsx file: the same rows as the screen, right to left in ar and ur. */
export async function exportExcel(table: ReportTable, rightToLeft: boolean, fileName: string) {
  const bold = (value: Cell) =>
    typeof value === "number"
      ? { value, fontWeight: "bold" as const }
      : { value: value ?? "", fontWeight: "bold" as const };
  const data = [table.headers.map(bold), ...table.rows, table.total.map(bold)];
  await writeXlsxFile(data, { rightToLeft }).toFile(fileName);
}
