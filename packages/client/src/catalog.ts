import type { fuelRequest } from "@okten/domain";
import type { Catalog } from "./types";

/** What the domain needs to know about a station, read from the catalog the app loaded. */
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
