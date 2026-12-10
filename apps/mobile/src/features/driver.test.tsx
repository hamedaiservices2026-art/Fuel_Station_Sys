import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { acceptedForSaleh, demoWith, renderApp } from "../test-utils";

async function signInAs(label: RegExp) {
  await fireEvent.press(await screen.findByRole("button", { name: label }));
}

describe("the driver's phone", () => {
  it("lists only the phone roles' demo accounts", async () => {
    await renderApp(await demoWith([]));
    expect(await screen.findByRole("button", { name: /^DRV-A1 ·/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^ST-001 ·/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^MS-EAST ·/ })).toBeNull();
  });

  it("signs out from the account panel", async () => {
    await renderApp(await demoWith([]));
    await signInAs(/^DRV-A1 ·/);
    await screen.findByText("My jobs");
    await fireEvent.press(screen.getByRole("button", { name: "DRV-A1 · Driver" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(screen.queryByText("My jobs")).toBeNull());
    expect(screen.getByRole("button", { name: "DRV-A1 · Driver" })).toBeTruthy();
    expect(screen.getAllByText("Sign in").length).toBeGreaterThan(0);
  });

  it("records loading on a job given to them", async () => {
    await renderApp(await demoWith(acceptedForSaleh));
    await signInAs(/^DRV-A1 ·/);
    const job = await screen.findByTestId(/^job-/);
    await fireEvent.changeText(within(job).getByLabelText("Loaded litres"), "10,000");
    await fireEvent.press(within(job).getByRole("button", { name: "Record loading" }));
    expect(await within(job).findByLabelText("Station QR code")).toBeTruthy();
    expect(within(job).getByText("In transit")).toBeTruthy();
  });

  it("keeps a step without a signal and sends it when the signal is back", async () => {
    const backend = await demoWith(acceptedForSaleh);
    await renderApp(backend);
    await signInAs(/^DRV-A1 ·/);
    const job = await screen.findByTestId(/^job-/);
    await fireEvent(screen.getByLabelText("Pretend there is no signal"), "valueChange", true);
    await fireEvent.changeText(within(job).getByLabelText("Loaded litres"), "10000");
    await fireEvent.press(within(job).getByRole("button", { name: "Record loading" }));
    expect(await screen.findByText("Waiting to send: 1")).toBeTruthy();
    expect(within(job).getByText(/Saved on this phone/)).toBeTruthy();

    await fireEvent(screen.getByLabelText("Pretend there is no signal"), "valueChange", false);
    await waitFor(() => expect(screen.queryByText("Waiting to send: 1")).toBeNull());
    await backend.signIn("MS-EAST", "okten-demo");
    const rows = await backend.requests();
    expect(rows[0]?.status).toBe("in_transit");
  });

  it("does not keep a step the rules refuse, even offline", async () => {
    await renderApp(await demoWith(acceptedForSaleh));
    await signInAs(/^DRV-A1 ·/);
    const job = await screen.findByTestId(/^job-/);
    await fireEvent(screen.getByLabelText("Pretend there is no signal"), "valueChange", true);
    await fireEvent.changeText(within(job).getByLabelText("Loaded litres"), "0");
    await fireEvent.press(within(job).getByRole("button", { name: "Record loading" }));
    expect(await within(job).findByText(/Could not do that/)).toBeTruthy();
    expect(screen.queryByText(/Waiting to send/)).toBeNull();
  });
});
