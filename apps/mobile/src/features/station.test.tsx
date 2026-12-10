import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { deliveredToStation, demoWith, renderApp } from "../test-utils";

function first<T>(list: T[]): T {
  const [item] = list;
  if (item === undefined) throw new Error("none found");
  return item;
}

async function signInAsStation() {
  await fireEvent.press(await screen.findByRole("button", { name: /^ST-001 ·/ }));
  await screen.findByText("Stock");
}

describe("the station supervisor's phone", () => {
  it("shows the station's tanks", async () => {
    await renderApp(await demoWith([]));
    await signInAsStation();
    expect(screen.getAllByTestId(/^tank-/).length).toBeGreaterThan(0);
  });

  it("raises a request without a signal and sends it when the signal is back", async () => {
    const backend = await demoWith([]);
    await renderApp(backend);
    await signInAsStation();
    await fireEvent(screen.getByLabelText("Pretend there is no signal"), "valueChange", true);
    await fireEvent.changeText(first(screen.getAllByLabelText(/^Loads /)), "1");
    await fireEvent.changeText(first(screen.getAllByLabelText(/^Current balance /)), "1000");
    await fireEvent.press(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByText("Waiting to send: 1")).toBeTruthy();

    await fireEvent(screen.getByLabelText("Pretend there is no signal"), "valueChange", false);
    await waitFor(() => expect(screen.queryByText("Waiting to send: 1")).toBeNull());
    await backend.signIn("MS-EAST", "okten-demo");
    expect((await backend.requests()).length).toBe(1);
  });

  it("confirms the receipt of a delivered load", async () => {
    const backend = await demoWith(deliveredToStation);
    await renderApp(backend);
    await signInAsStation();
    const load = await screen.findByTestId(/^req-/);
    await fireEvent.press(within(load).getByRole("button", { name: "Confirm receipt" }));
    await fireEvent.changeText(
      first(within(load).getAllByLabelText(/Dip before unloading/)),
      "1000",
    );
    await fireEvent.changeText(
      first(within(load).getAllByLabelText(/Dip after unloading/)),
      "11000",
    );
    await fireEvent.press(within(load).getByRole("button", { name: "Confirm receipt" }));
    await waitFor(() => expect(screen.queryByTestId(/^req-/)).toBeNull());
    await backend.signIn("MS-EAST", "okten-demo");
    expect((await backend.requests())[0]?.status).toBe("completed");
  });

  it("keeps a shift draft on the phone without a signal", async () => {
    await renderApp(await demoWith([]));
    await signInAsStation();
    await fireEvent.press(screen.getByRole("tab", { name: "Shift close" }));
    await fireEvent(screen.getByLabelText("Pretend there is no signal"), "valueChange", true);
    await fireEvent.press(await screen.findByRole("button", { name: "Save draft" }));
    expect(await screen.findByText(/Saved on this phone/)).toBeTruthy();
    expect(screen.getByText("Waiting to send: 1")).toBeTruthy();
  });

  it("speaks Arabic and Urdu", async () => {
    await renderApp(await demoWith([]));
    await fireEvent.press(await screen.findByRole("button", { name: "العربية" }));
    expect(await screen.findAllByText("تسجيل الدخول")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "اردو" }));
    expect(screen.queryAllByText("تسجيل الدخول")).toHaveLength(0);
  });
});
