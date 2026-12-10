import { render } from "@testing-library/react-native";
import { QueryClient } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { createDemoBackend } from "@okten/client/demo";
import type { Backend } from "@okten/client";
import { Home } from "./features/Home";
import { Providers } from "./lib/providers";
import "./lib/polyfills";

export const S1 = "00000000-0000-0000-0003-000000000001";
export const P95 = "00000000-0000-0000-0005-000000000095";
export const CARRIER_A = "00000000-0000-0000-0004-000000000001";
export const DRV_A1 = "00000000-0000-0000-0007-000000000009";
export const R1 = "10000000-0000-4000-8000-000000000001";

/** Run office steps on the demo as other people, then sign out, ready for the phone's user. */
export async function demoWith(steps: [string, string, object][]): Promise<Backend> {
  const backend = createDemoBackend();
  for (const [code, type, payload] of steps) {
    await backend.signIn(code, "okten-demo");
    const outcome = await backend.send(type, payload);
    if (outcome.status !== "accepted") throw new Error(`${type}: ${JSON.stringify(outcome)}`);
    await backend.signOut();
  }
  return backend;
}

export const raised: [string, string, object] = [
  "ST-001",
  "RaiseRequests",
  {
    stationId: S1,
    neededBy: null,
    notes: null,
    lines: [{ productId: P95, litresPerLoad: 10_000, currentBalance: 1_000, requestIds: [R1] }],
  },
];

/** R1 from OKT-001, booked onto carrier A and accepted with the driver DRV-A1. */
export const acceptedForSaleh: [string, string, object][] = [
  raised,
  ["MS-EAST", "Take", { requestId: R1 }],
  ["MS-EAST", "Approve", { requestId: R1 }],
  [
    "MS-EAST",
    "Book",
    { requestId: R1, booking: { bookingNo: "B-7", bookedLitres: 10_000 }, carrierId: CARRIER_A },
  ],
  ["CAR-A", "CarrierAccept", { requestId: R1, plate: "ABC 123", driverId: DRV_A1 }],
];

export async function renderApp(backend: Backend) {
  const client = new QueryClient({
    // No garbage-collection timers, so jest can exit when the tests end.
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <Providers backend={backend} client={client} appVersion="test" lang="en">
        <Home />
      </Providers>
    </SafeAreaProvider>,
  );
}

/** R1 delivered to OKT-001 by DRV-A1: waiting for the station's receipt. */
export const deliveredToStation: [string, string, object][] = [
  ...acceptedForSaleh,
  ["DRV-A1", "RecordLoaded", { requestId: R1, loadedLitres: 10_000 }],
  ["DRV-A1", "CheckQr", { requestId: R1, code: "QR-OKT-001" }],
  [
    "DRV-A1",
    "RecordDelivered",
    { requestId: R1, deliveredLitres: 10_000, deliveryNotePath: "delivery-notes/n.jpg" },
  ],
];
