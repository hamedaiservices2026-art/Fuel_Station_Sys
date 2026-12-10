import { useQueries } from "@tanstack/react-query";
import { useBackend } from "../../app/backend-context";
import { fmtLitres, useName, useT } from "../../app/i18n";
import { Num } from "../../app/ui";
import type { Catalog, RequestRow } from "../../backend/types";
import { todayBusinessDay } from "../shifts/ShiftsPage";
import { ReportGrid, useClosedShiftsOf } from "./ReportsPage";
import { reportTable } from "./table";

/** Below this share of capacity a tank shows as low stock. */
export const LOW_STOCK_SHARE = 0.25;

const CLOSED_STATUSES = new Set([
  "completed",
  "rejected",
  "cancelled",
  "variance",
  "not_delivered",
]);

const dayBefore = (day: string) =>
  new Date(new Date(`${day}T00:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10);

/** Management's overview: stock against capacity, requests by status, and yesterday's figures. */
export function Dashboard({ catalog, requests }: { catalog: Catalog; requests: RequestRow[] }) {
  const t = useT();
  const name = useName();
  const backend = useBackend();
  const stations = catalog.stations;
  const stock = useQueries({
    queries: stations.map((s) => ({
      queryKey: ["stock", s.id],
      queryFn: () => backend.stock(s.id),
    })),
  });
  const yesterday = dayBefore(todayBusinessDay());
  const closed = useClosedShiftsOf(
    stations.map((s) => s.id),
    yesterday,
    yesterday,
  );
  const byStatus = new Map<string, number>();
  for (const r of requests) byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1);
  const open = requests.filter((r) => !CLOSED_STATUSES.has(r.status)).length;
  const table = reportTable(closed.records, catalog, t);

  return (
    <>
      <div className="kpis">
        <div className="card kpi">
          <span className="mut sm">{t("openRequests")}</span>
          <b className="num" data-testid="kpi-open">
            {open}
          </b>
        </div>
        <div className="card kpi">
          <span className="mut sm">{t("lowStock")}</span>
          <b className="num" data-testid="kpi-low">
            {
              catalog.tanks.filter((k) => {
                const i = stations.findIndex((s) => s.id === k.stationId);
                const litres = stock[i]?.data?.find((x) => x.tankId === k.id)?.litres ?? 0;
                return litres < k.capacityLitres * LOW_STOCK_SHARE;
              }).length
            }
          </b>
        </div>
      </div>
      <div className="card">
        <h3>{t("stockByStation")}</h3>
        <div className="tw">
          <table className="t">
            <thead>
              <tr>
                <th>{t("station")}</th>
                <th>{t("tank")}</th>
                <th>{t("product")}</th>
                <th>{t("stock")}</th>
                <th>{t("capacity")}</th>
                <th>%</th>
              </tr>
            </thead>
            <tbody>
              {stations.flatMap((s, i) =>
                catalog.tanks
                  .filter((k) => k.stationId === s.id)
                  .map((k) => {
                    const litres = stock[i]?.data?.find((x) => x.tankId === k.id)?.litres ?? 0;
                    const share = k.capacityLitres > 0 ? litres / k.capacityLitres : 0;
                    return (
                      <tr key={k.id}>
                        <td>
                          {s.code} · {name(s)}
                        </td>
                        <td>{k.code}</td>
                        <td>{catalog.products.find((p) => p.id === k.productId)?.code}</td>
                        <td className="num">{fmtLitres(litres)}</td>
                        <td className="num">{fmtLitres(k.capacityLitres)}</td>
                        <td>
                          <span className={`pill ${share < LOW_STOCK_SHARE ? "bad" : "ok"}`}>
                            <Num>{Math.round(share * 100)}%</Num>
                          </span>
                        </td>
                      </tr>
                    );
                  }),
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <h3>{t("requestsByStatus")}</h3>
        {byStatus.size === 0 && <p className="mut">—</p>}
        <div className="tw">
          <table className="t">
            <tbody>
              {[...byStatus.entries()].map(([status, count]) => (
                <tr key={status}>
                  <td>{t(status)}</td>
                  <td className="num" data-testid={`status-${status}`}>
                    {count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <h3>
          <span>
            {t("yesterday")} · <Num>{yesterday}</Num>
          </span>
        </h3>
        {closed.loading ? (
          <p className="mut">{t("loading")}</p>
        ) : closed.records.length === 0 ? (
          <p className="mut">{t("noClosedShifts")}</p>
        ) : (
          <ReportGrid table={table} showRows />
        )}
      </div>
    </>
  );
}
