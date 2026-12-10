import type { pricing, regionOwnership } from "@okten/domain";
import type { Catalog, Profile, Station } from "../types";

// The same organization as supabase/seed.sql, so the demo and a seeded database look alike.
const uid = (group: string, n: number | string) =>
  `00000000-0000-0000-${group}-${String(n).padStart(12, "0")}`;

export const DEMO_PASSWORD = "okten-demo";

const regions = { east: uid("0001", 1), central: uid("0001", 2) };
const terminal = uid("0002", 1);

const stations: Station[] = [
  ["OKT-001", "محطة الدمام 1", "Dammam 1", regions.east],
  ["OKT-002", "محطة الخبر", "Khobar", regions.east],
  ["OKT-003", "محطة الرياض", "Riyadh 1", regions.central],
].map(([code, nameAr, nameEn, regionId], i) => ({
  id: uid("0003", i + 1),
  code: code as string,
  nameAr: nameAr as string,
  nameEn: nameEn as string,
  regionId: regionId as string,
  qrCode: `QR-${code}`,
  terminalId: terminal,
  morningStart: "06:00",
  nightStart: "18:00",
}));

const products = [
  {
    id: uid("0005", 91),
    code: "91",
    nameAr: "بنزين 91",
    nameEn: "Gasoline 91",
    defaultLoadLitres: 32_000,
  },
  {
    id: uid("0005", 95),
    code: "95",
    nameAr: "بنزين 95",
    nameEn: "Gasoline 95",
    defaultLoadLitres: 32_000,
  },
  {
    id: uid("0005", 98),
    code: "98",
    nameAr: "بنزين 98",
    nameEn: "Gasoline 98",
    defaultLoadLitres: 32_000,
  },
  { id: uid("0005", 99), code: "DSL", nameAr: "ديزل", nameEn: "Diesel", defaultLoadLitres: 36_000 },
];
const [p91, p95, p98, dsl] = products.map((p) => p.id) as [string, string, string, string];
const [s1, s2, s3] = stations.map((s) => s.id) as [string, string, string];

const tanks = (
  [
    [11, s1, p91, "T1", 40_000],
    [12, s1, p95, "T2", 40_000],
    [13, s1, p95, "T3", 20_000],
    [14, s1, dsl, "T4", 50_000],
    [21, s2, p91, "T1", 40_000],
    [22, s2, p95, "T2", 40_000],
    [31, s3, p91, "T1", 40_000],
    [32, s3, p95, "T2", 40_000],
    [33, s3, p98, "T3", 30_000],
  ] as const
).map(([n, stationId, productId, code, capacityLitres]) => ({
  id: uid("0006", n),
  stationId,
  productId,
  code,
  capacityLitres,
}));

// Two nozzles per tank, numbered by pump within the station, as the seed does.
const nozzles = tanks.flatMap((tank) => {
  const pumpNo = tanks.filter((t) => t.stationId === tank.stationId).indexOf(tank) + 1;
  return [1, 2].map((nozzleNo) => ({
    id: uid("0008", `${tank.id.slice(-2)}${nozzleNo}`),
    stationId: tank.stationId,
    tankId: tank.id,
    pumpNo,
    nozzleNo,
  }));
});

export const regionRows = [
  { id: regions.east, code: "EAST", nameAr: "المنطقة الشرقية", nameEn: "Eastern" },
  { id: regions.central, code: "CENT", nameAr: "المنطقة الوسطى", nameEn: "Central" },
];

export const catalog: Catalog = {
  stations,
  products,
  carriers: [
    { id: uid("0004", 1), code: "CAR-A", nameAr: "شركة النقل أ", nameEn: "Carrier A" },
    { id: uid("0004", 2), code: "CAR-B", nameAr: "شركة النقل ب", nameEn: "Carrier B" },
  ],
  terminals: [{ id: terminal, code: "DMM", nameAr: "معمل الدمام", nameEn: "Dammam terminal" }],
  tanks,
  nozzles,
  paymentMethods: [
    { id: uid("0009", 1), code: "cash", nameAr: "نقدًا", nameEn: "Cash" },
    { id: uid("0009", 2), code: "pos", nameAr: "شبكة", nameEn: "POS" },
    { id: uid("0009", 3), code: "bank_transfer", nameAr: "تحويل بنكي", nameEn: "Bank transfer" },
    {
      id: uid("0009", 4),
      code: "fuel_card",
      nameAr: "بطاقة وقود الشركات",
      nameEn: "Company fuel card",
    },
  ],
};

export const prices: pricing.PriceRow[] = [
  [p91, 218],
  [p95, 233],
  [p98, 262],
  [dsl, 166],
].map(([productId, priceHalalas]) => ({
  productId: productId as string,
  priceHalalas: priceHalalas as number,
  validFrom: new Date("2026-01-01T00:00:00+03:00"),
}));

export const profiles: (Profile & { canChangeDeliveryStation: boolean })[] = [
  ["ADM-1", "Okten Admin", "management", null, null, true],
  ["MS-EAST", "Ahmed (East)", "movement_supervisor", null, null, true],
  ["MS-CENT", "Omar (Central)", "movement_supervisor", null, null, false],
  ["ST-001", "Supervisor OKT-001", "station_supervisor", s1, null, false],
  ["ST-002", "Supervisor OKT-002", "station_supervisor", s2, null, false],
  ["ST-003", "Supervisor OKT-003", "station_supervisor", s3, null, false],
  ["CAR-A", "Dispatcher Carrier A", "dispatcher", null, uid("0004", 1), false],
  ["CAR-B", "Dispatcher Carrier B", "dispatcher", null, uid("0004", 2), false],
  ["DRV-A1", "Saleh (Carrier A)", "driver", null, uid("0004", 1), false],
  ["DRV-A2", "Fahad (Carrier A)", "driver", null, uid("0004", 1), false],
  ["DRV-B1", "Badr (Carrier B)", "driver", null, uid("0004", 2), false],
].map(([code, fullName, role, stationId, carrierId, can], i) => ({
  id: uid("0007", i + 1),
  code: code as string,
  fullName: fullName as string,
  role: role as Profile["role"],
  stationId: stationId as string | null,
  carrierId: carrierId as string | null,
  canChangeDeliveryStation: can as boolean,
}));

/** Seeded drivers' mobile numbers, by code. */
export const driverPhones: Record<string, string> = {
  "DRV-A1": "0501111111",
  "DRV-A2": "0502222222",
  "DRV-B1": "0503333333",
};

export const regionOwners: regionOwnership.RegionOwnerRow[] = [
  {
    regionId: regions.east,
    profileId: uid("0007", 2),
    fromDate: "2026-01-01",
    toDate: null,
    isCover: false,
  },
  {
    regionId: regions.central,
    profileId: uid("0007", 3),
    fromDate: "2026-01-01",
    toDate: null,
    isCover: false,
  },
];

/** Opening figures at go-live, as the seed sets them. */
export const openingReading = (nozzle: { pumpNo: number; nozzleNo: number }) =>
  100_000 * nozzle.pumpNo + 10_000 * nozzle.nozzleNo;
export const openingDip = (tank: { capacityLitres: number }) => tank.capacityLitres / 2;
