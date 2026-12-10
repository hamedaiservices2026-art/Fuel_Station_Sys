import { afterEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createDemoBackend } from "../backend/demo/demo-backend";
import { catalog, DEMO_PASSWORD } from "../backend/demo/seed";
import type { Backend } from "../backend/types";
import { App } from "../app/App";
import { BackendProvider } from "../app/backend-context";
import { LangProvider } from "../app/i18n";
import { createOutbox, MemoryOutboxStore } from "./outbox";

const NOW = new Date("2026-12-10T08:00:00+03:00");
const S1 = "00000000-0000-0000-0003-000000000001";
const P95 = "00000000-0000-0000-0005-000000000095";
const CARRIER_A = "00000000-0000-0000-0004-000000000001";
const SALEH = "00000000-0000-0000-0007-000000000009";
const R1 = "10000000-0000-4000-8000-000000000001";

afterEach(() => localStorage.setItem("okten.lang", "ar"));

function need<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("missing");
  return value;
}

/** Two station phones close the same shift without a signal; the first to arrive wins (default 60). */
describe("two phones on one shift", () => {
  it("accepts the first close to reach the gateway and shows the second its refusal", async () => {
    const backend = createDemoBackend({ now: () => NOW });
    await backend.signIn("ST-002", DEMO_PASSWORD);
    const stationId = need(catalog.stations[1]).id;
    const open = await backend.openShift(stationId);
    const payload = (dipOffset: number) => ({
      shiftId: open.context.shiftId,
      stationId,
      businessDate: open.businessDate,
      shift: open.shift,
      attendantNames: ["Yousef"],
      readings: open.context.nozzles.map((n) => ({
        nozzleId: n.id,
        current: n.previous + 100,
        photoPath: "demo/p.jpg",
      })),
      dips: open.context.tanks.map((t) => ({ tankId: t.id, dip: t.opening - dipOffset })),
      takings: [],
    });
    const phone = () =>
      createOutbox(
        new MemoryOutboxStore(),
        { send: (e, l) => backend.submit(e, l), upload: (p, f) => backend.putPhoto(p, f) },
        () => backend.currentProfileId(),
      );
    const [a, b] = [phone(), phone()];
    need(backend.demoNetwork).online = false;
    const envelope = (p: object) => ({
      commandId: crypto.randomUUID(),
      type: "CloseShift",
      payload: p,
      issuedAt: NOW.toISOString(),
    });
    const scope = `shift:${stationId}`;
    expect(await a.submit({ envelope: envelope(payload(200)), scope })).toEqual({
      status: "queued",
    });
    expect(await b.submit({ envelope: envelope(payload(250)), scope })).toEqual({
      status: "queued",
    });
    need(backend.demoNetwork).online = true;
    await a.flush();
    await b.flush();
    expect(await a.items()).toEqual([]);
    const [refused] = await b.items();
    expect(refused?.refusal).toMatchObject({ status: "refused" });
    const stock = await backend.stock(stationId);
    expect(stock.map((s) => s.litres)).toEqual(open.context.tanks.map((t) => t.opening - 200));
  });
});

async function acceptedForSaleh(): Promise<Backend> {
  localStorage.setItem("okten.lang", "en");
  const backend = createDemoBackend({ now: () => NOW });
  const steps: [string, string, object][] = [
    [
      "ST-001",
      "RaiseRequests",
      {
        stationId: S1,
        neededBy: null,
        notes: null,
        lines: [{ productId: P95, litresPerLoad: 10_000, currentBalance: 1_000, requestIds: [R1] }],
      },
    ],
    ["MS-EAST", "Take", { requestId: R1 }],
    ["MS-EAST", "Approve", { requestId: R1 }],
    [
      "MS-EAST",
      "Book",
      { requestId: R1, booking: { bookingNo: "B", bookedLitres: 10_000 }, carrierId: CARRIER_A },
    ],
    ["CAR-A", "CarrierAccept", { requestId: R1, driverId: SALEH, plate: "P 1" }],
  ];
  for (const [code, type, payload] of steps) {
    await backend.signIn(code, DEMO_PASSWORD);
    const outcome = await backend.send(type, payload);
    if (outcome.status !== "accepted") throw new Error(`${type} ${JSON.stringify(outcome)}`);
  }
  await backend.signOut();
  return backend;
}

describe("a driver without a signal", () => {
  it("records loading on the phone, sees it at once as waiting, and it is sent when the signal is back", async () => {
    const user = userEvent.setup();
    const backend = await acceptedForSaleh();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LangProvider>
        <BackendProvider backend={backend}>
          <QueryClientProvider client={client}>
            <App />
          </QueryClientProvider>
        </BackendProvider>
      </LangProvider>,
    );
    await user.click(await screen.findByRole("button", { name: /^DRV-A1 ·/ }));
    const job = await screen.findByTestId("job-1001");
    await user.click(screen.getByLabelText("Pretend there is no signal"));
    expect(screen.getByText("No signal")).toBeTruthy();

    await user.type(within(job).getByLabelText("Loaded litres"), "10000");
    await user.click(within(job).getByRole("button", { name: "Record loading" }));
    expect(await screen.findByText(/Saved on this phone/)).toBeTruthy();
    expect(within(screen.getByTestId("outbox")).getByText(/Waiting to send/)).toBeTruthy();
    // The next step shows at once, from the domain run on the phone.
    expect(
      await within(screen.getByTestId("job-1001")).findByLabelText("Station QR code"),
    ).toBeTruthy();
    await backend.signIn("CAR-A", DEMO_PASSWORD);
    expect((await backend.requests())[0]?.status).toBe("accepted");
    await backend.signIn("DRV-A1", DEMO_PASSWORD);

    await user.click(screen.getByLabelText("Pretend there is no signal"));
    await screen.findByTestId("outbox");
    await expect.poll(async () => (await backend.requests())[0]?.status).toBe("in_transit");
    expect(within(screen.getByTestId("outbox")).queryByText(/Waiting to send/)).toBeNull();
  });

  it("lets a dispatcher change the driver offline, shown on the card as waiting", async () => {
    const user = userEvent.setup();
    const backend = await acceptedForSaleh();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LangProvider>
        <BackendProvider backend={backend}>
          <QueryClientProvider client={client}>
            <App />
          </QueryClientProvider>
        </BackendProvider>
      </LangProvider>,
    );
    await user.click(await screen.findByRole("button", { name: /^CAR-A ·/ }));
    const card = await screen.findByTestId("request-1001");
    await user.click(screen.getByLabelText("Pretend there is no signal"));
    await user.click(within(card).getByRole("button", { name: "Change driver" }));
    await user.type(within(card).getByLabelText("Plate"), "X 1");
    const form = within(card).getByLabelText("Plate").closest("form") as HTMLElement;
    await user.click(within(form).getByRole("button", { name: "Change driver" }));
    expect(await within(card).findByText(/Waiting to send/)).toBeTruthy();
    expect(within(card).getByText(/X 1/)).toBeTruthy();
  });
});
