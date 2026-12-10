import type { Catalog, JobView, RequestRow } from "./types";

/** A request as the Job link page shows it, so both driver screens share one set of steps. */
export function jobViewOf(r: RequestRow, catalog: Catalog): JobView {
  const station = catalog.stations.find((s) => s.id === r.deliveryStationId);
  return {
    requestId: r.id,
    no: r.no,
    status: r.status,
    productCode: catalog.products.find((p) => p.id === r.productId)?.code ?? "",
    requestedLitres: r.requestedLitres,
    station: station
      ? { code: station.code, nameAr: station.nameAr, nameEn: station.nameEn }
      : null,
    customerName: r.customerName,
    bookingNo: r.booking?.bookingNo ?? null,
    bookedLitres: r.booking?.bookedLitres ?? null,
    driverName: r.job?.driverName ?? null,
    plate: r.job?.plate ?? null,
    loadedLitres: r.job?.loadedLitres ?? null,
    deliveredLitres: r.job?.deliveredLitres ?? null,
    qr: r.job?.qr ?? null,
  };
}

/** Jobs a signed-in driver still has steps on: accepted (load) or in transit (QR, deliver). */
export const OPEN_FOR_DRIVER: ReadonlySet<string> = new Set(["accepted", "in_transit"]);
