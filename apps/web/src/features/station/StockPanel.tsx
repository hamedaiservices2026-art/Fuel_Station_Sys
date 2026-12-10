import type { Catalog } from "../../backend/types";
import { useStock } from "../../app/backend-context";
import { fmtLitres, useT } from "../../app/i18n";
import { TankGauge } from "../../app/brand";

/** The station's tanks: stock (sum of movements, ADR 0002) against capacity. */
export function StockPanel({ stationId, catalog }: { stationId: string; catalog: Catalog }) {
  const t = useT();
  const stock = useStock(stationId);
  const tanks = catalog.tanks.filter((k) => k.stationId === stationId);
  return (
    <div className="card sect">
      <h3>{t("stock")}</h3>
      <div className="tanks">
        {tanks.map((k) => {
          const litres = stock.data?.find((s) => s.tankId === k.id)?.litres ?? 0;
          const product = catalog.products.find((p) => p.id === k.productId);
          const share = Math.max(0, Math.min(100, (litres / k.capacityLitres) * 100));
          return (
            <div
              className={`tankc ${share < 25 ? "low" : ""}`}
              key={k.id}
              data-testid={`tank-${k.code}`}
            >
              <div className="tank-head">
                <span className="plate">{k.code}</span>
                <b>{product?.code}</b>
                {share < 25 && <span className="pill warn">{t("lowStock")}</span>}
              </div>
              <div className="tank-dial">
                <TankGauge share={share} />
                <span className="pct num">{Math.round(share)}%</span>
              </div>
              <div className="tank-fig">
                <span className="num">
                  <b>{fmtLitres(litres)}</b>
                  <span className="mut"> / {fmtLitres(k.capacityLitres)}</span>
                </span>{" "}
                <span className="mut">{t("litres")}</span>
              </div>
              <div className="mut sm">
                {t("room")}:{" "}
                <span className="num">{fmtLitres(Math.max(0, k.capacityLitres - litres))}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
