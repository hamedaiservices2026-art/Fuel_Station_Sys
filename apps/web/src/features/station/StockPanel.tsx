import type { Catalog } from "../../backend/types";
import { useStock } from "../../app/backend-context";
import { fmtLitres, useT } from "../../app/i18n";

/** The station's tanks: stock (sum of movements, ADR 0002) against capacity. */
export function StockPanel({ stationId, catalog }: { stationId: string; catalog: Catalog }) {
  const t = useT();
  const stock = useStock(stationId);
  const tanks = catalog.tanks.filter((k) => k.stationId === stationId);
  return (
    <div className="card">
      <h3>{t("stock")}</h3>
      <div className="tanks">
        {tanks.map((k) => {
          const litres = stock.data?.find((s) => s.tankId === k.id)?.litres ?? 0;
          const product = catalog.products.find((p) => p.id === k.productId);
          const share = Math.max(0, Math.min(100, (litres / k.capacityLitres) * 100));
          return (
            <div className="tankc" key={k.id} data-testid={`tank-${k.code}`}>
              <div className="row">
                <b>
                  {t("tank")} {k.code} · {product?.code}
                </b>
                <span className="mut sm num">{Math.round(share)}%</span>
              </div>
              <div className="gauge">
                <i style={{ width: `${share}%` }} />
              </div>
              <div className="sm">
                <b className="num">{fmtLitres(litres)}</b>{" "}
                <span className="mut">
                  / <span className="num">{fmtLitres(k.capacityLitres)}</span> {t("litres")}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
