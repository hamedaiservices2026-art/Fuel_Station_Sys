import { fuelRequest } from "@okten/domain";
import type { Catalog, RequestRow } from "../../backend/types";
import { useStock } from "../../app/backend-context";
import { fmtLitres, useT } from "../../app/i18n";

/** Loads already on their way to the station that have not been received yet. */
const ON_THE_WAY = new Set(["approved", "assigned", "accepted", "in_transit", "delivered"]);

export function stationFacts(catalog: Catalog, stationId: string): fuelRequest.StationFacts {
  const station = catalog.stations.find((s) => s.id === stationId);
  return {
    id: stationId,
    regionId: station?.regionId ?? "",
    qrCode: station?.qrCode ?? "",
    terminalId: station?.terminalId ?? "",
    tanks: catalog.tanks
      .filter((k) => k.stationId === stationId)
      .map((k) => ({ id: k.id, productId: k.productId, capacityLitres: k.capacityLitres })),
  };
}

/**
 * For the movement supervisor before booking: does this load fit together with the station's
 * stock and every other load of the product still on its way?
 */
export function CapacityWarning({
  request: r,
  requests,
  catalog,
}: {
  request: RequestRow;
  requests: RequestRow[];
  catalog: Catalog;
}) {
  const t = useT();
  const stationId = r.deliveryStationId ?? "";
  const stock = useStock(stationId);
  if (!stock.data) return null;
  const tanks = catalog.tanks.filter(
    (k) => k.stationId === stationId && k.productId === r.productId,
  );
  const balance = tanks.reduce(
    (sum, k) => sum + (stock.data.find((s) => s.tankId === k.id)?.litres ?? 0),
    0,
  );
  const others = requests.filter(
    (x) =>
      x.id !== r.id &&
      x.deliveryStationId === stationId &&
      x.productId === r.productId &&
      ON_THE_WAY.has(x.status),
  );
  const loads = [r, ...others].map((x) => x.booking?.bookedLitres ?? x.requestedLitres);
  const check = fuelRequest.loadsFitTogether(
    stationFacts(catalog, stationId),
    r.productId,
    balance,
    loads,
    fuelRequest.DEFAULT_REQUEST_LIMITS,
  );
  if (check.fits) return null;
  return (
    <div className="note">
      {t("capacityWarning")}: <span className="num">{fmtLitres(balance)}</span> {t("inStock")} +{" "}
      <span className="num">{loads.length}</span> {t("loads")} ·{" "}
      <span className="num">{fmtLitres(check.overByLitres)}</span> {t("litres")} {t("overCapacity")}
    </div>
  );
}
