import { afterEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createDemoBackend } from "../../backend/demo/demo-backend";
import type { Backend } from "../../backend/types";
import { App } from "../../app/App";
import { BackendProvider } from "../../app/backend-context";
import { LangProvider } from "../../app/i18n";

const S1 = "00000000-0000-0000-0003-000000000001";
const P95 = "00000000-0000-0000-0005-000000000095";
const CARRIER_A = "00000000-0000-0000-0004-000000000001";
const R1 = "10000000-0000-4000-8000-000000000001";

/** A demo with one request of OKT-001 booked onto carrier A, signed out, in English. */
async function bookedDemo(): Promise<Backend> {
  localStorage.setItem("okten.lang", "en");
  const backend = createDemoBackend({ now: () => new Date("2026-12-10T08:00:00+03:00") });
  const as = async (code: string, steps: [string, object][]) => {
    await backend.signIn(code, "okten-demo");
    for (const [type, payload] of steps) {
      const outcome = await backend.send(type, payload);
      if (outcome.status !== "accepted") throw new Error(`${type}: ${JSON.stringify(outcome)}`);
    }
    await backend.signOut();
  };
  await as("ST-001", [
    [
      "RaiseRequests",
      {
        stationId: S1,
        neededBy: null,
        notes: null,
        lines: [{ productId: P95, litresPerLoad: 10_000, currentBalance: 1_000, requestIds: [R1] }],
      },
    ],
  ]);
  await as("MS-EAST", [
    ["Take", { requestId: R1 }],
    ["Approve", { requestId: R1 }],
    [
      "Book",
      { requestId: R1, booking: { bookingNo: "B-7", bookedLitres: 10_000 }, carrierId: CARRIER_A },
    ],
  ]);
  return backend;
}

function renderApp(backend: Backend) {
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
}

afterEach(() => localStorage.setItem("okten.lang", "ar"));

describe("driver accounts", () => {
  it("lets a dispatcher add a driver and see their carrier's drivers only", async () => {
    const user = userEvent.setup();
    renderApp(await bookedDemo());
    await user.click(await screen.findByRole("button", { name: /^CAR-A ·/ }));
    await user.click(await screen.findByRole("button", { name: "Drivers" }));
    const panel = await screen.findByTestId("drivers-panel");
    expect(within(panel).getByText("Saleh (Carrier A)")).toBeTruthy();
    expect(within(panel).queryByText("Badr (Carrier B)")).toBeNull();
    await user.click(within(panel).getByRole("button", { name: "Add driver" }));
    await user.type(within(panel).getByLabelText("Full name"), "Nasser");
    await user.type(within(panel).getByLabelText("Mobile"), "0509999999");
    await user.type(within(panel).getByLabelText("Password"), "long-enough");
    expect(within(panel).getByLabelText<HTMLInputElement>("User code").value).toBe("0509999999");
    await user.click(within(panel).getByRole("button", { name: "Save" }));
    expect(await within(panel).findByText("Nasser")).toBeTruthy();
  });

  it("accepts a job for a driver account, who then signs in and records loading", async () => {
    const user = userEvent.setup();
    renderApp(await bookedDemo());
    await user.click(await screen.findByRole("button", { name: /^CAR-A ·/ }));
    const card = await screen.findByTestId("request-1001");
    await user.click(within(card).getByRole("button", { name: "Accept job" }));
    await user.selectOptions(within(card).getByLabelText("Driver"), "Saleh (Carrier A)");
    await user.type(within(card).getByLabelText("Plate"), "ABC 1234");
    const form = within(card).getByLabelText("Plate").closest("form") as HTMLElement;
    await user.click(within(form).getByRole("button", { name: "Accept job" }));
    expect(await within(card).findByText(/Saleh \(Carrier A\)/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await user.click(await screen.findByRole("button", { name: /^DRV-A1 ·/ }));
    expect(await screen.findByRole("heading", { name: "My jobs" })).toBeTruthy();
    const job = await screen.findByTestId("job-1001");
    await user.type(within(job).getByLabelText("Loaded litres"), "10000");
    await user.click(within(job).getByRole("button", { name: "Record loading" }));
    expect(await within(job).findByLabelText("Station QR code")).toBeTruthy();
  });

  it("shows another driver of the same carrier nothing", async () => {
    const user = userEvent.setup();
    const backend = await bookedDemo();
    await backend.signIn("CAR-A", "okten-demo");
    await backend.send("CarrierAccept", {
      requestId: R1,
      driverId: "00000000-0000-0000-0007-000000000009",
      plate: "ABC 1",
    });
    await backend.signOut();
    renderApp(backend);
    await user.click(await screen.findByRole("button", { name: /^DRV-A2 ·/ }));
    expect(await screen.findByText("No open jobs")).toBeTruthy();
  });
});
