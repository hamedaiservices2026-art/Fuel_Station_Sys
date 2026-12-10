import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createDemoBackend } from "../backend/demo/demo-backend";
import { App } from "./App";
import { BackendProvider } from "./backend-context";
import { LangProvider } from "./i18n";

function renderApp() {
  const backend = createDemoBackend({ now: () => new Date("2026-12-10T08:00:00+03:00") });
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

describe("web app on the demo backend", () => {
  it("signs a station supervisor in, refuses a load over tank space, then raises a request", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole("button", { name: /^ST-001 ·/ }));
    await user.type(await screen.findByLabelText("عدد الحمولات 95"), "1");
    await user.click(screen.getByRole("button", { name: "إرسال الطلب" }));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringContaining("المساحة الفارغة"),
    );

    const row = screen.getByLabelText("عدد الحمولات 95").closest("tr") as HTMLElement;
    const balance = within(row).getAllByRole("textbox")[2] as HTMLElement;
    await user.clear(balance);
    await user.type(balance, "20000");
    // Two loads each fit on their own, but not together: a warning, not a refusal.
    const loads = screen.getByLabelText("عدد الحمولات 95");
    await user.clear(loads);
    await user.type(loads, "2");
    expect(screen.getByText(/الحمولات معًا أكبر من المساحة الفارغة/)).toBeTruthy();
    await user.clear(loads);
    await user.type(loads, "1");
    await user.click(screen.getByRole("button", { name: "إرسال الطلب" }));
    const card = await screen.findByTestId("request-1001");
    expect(within(card).getByText("جديد")).toBeTruthy();
    // The station may cancel its own request while it is New.
    expect(within(card).getByRole("button", { name: "إلغاء الطلب" })).toBeTruthy();
  });

  it("shows a replaced or unknown Job link as not valid", async () => {
    location.hash = "/j/unknown-token";
    renderApp();
    expect(await screen.findByText(/الرابط غير صالح/)).toBeTruthy();
    location.hash = "";
  });

  it("speaks Urdu, right to left, when chosen", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.selectOptions(await screen.findByRole("combobox", { name: "اللغة" }), "ur");
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("ur");
    expect(await screen.findByRole("button", { name: "سائن اِن" })).toBeTruthy();
    await user.selectOptions(screen.getByRole("combobox", { name: "زبان" }), "ar");
  });

  it("gives Management a settings screen that adds a carrier", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole("button", { name: /^ADM-1 ·/ }));
    await user.click(await screen.findByRole("button", { name: "الإعدادات" }));
    await user.click(await screen.findByRole("tab", { name: "شركات النقل" }));
    const editor = await screen.findByTestId("editor-carrier");
    await user.click(within(editor).getByRole("button", { name: "إضافة" }));
    await user.type(within(editor).getByLabelText("الرمز"), "CAR-C");
    await user.type(within(editor).getByLabelText("الاسم بالعربية"), "شركة النقل ج");
    await user.type(within(editor).getByLabelText("الاسم بالإنجليزية"), "Carrier C");
    await user.click(within(editor).getByRole("button", { name: "حفظ" }));
    expect(await within(editor).findByText("CAR-C")).toBeTruthy();
  });

  it("opens Management on the dashboard, and shows the daily sheet and the period report", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole("button", { name: /^ADM-1 ·/ }));
    expect(await screen.findByRole("heading", { name: "لوحة المتابعة" })).toBeTruthy();
    expect(await screen.findByText("المخزون في المحطات")).toBeTruthy();
    expect(screen.getByTestId("kpi-open").textContent).toBe("0");
    await user.click(screen.getByRole("button", { name: "التقارير" }));
    expect(await screen.findByTestId("daily-sheet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "طباعة" })).toHaveProperty("disabled", true);
    await user.click(screen.getByRole("tab", { name: "تقرير فترة" }));
    expect(await screen.findByText("لا توجد بيانات في هذه الفترة")).toBeTruthy();
  });

  it("lets a movement supervisor create a request for a station and book an external delivery", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole("button", { name: /^MS-EAST ·/ }));
    await user.click(await screen.findByRole("button", { name: "طلب لمحطة" }));
    const create = await screen.findByTestId("create-for-station");
    await user.selectOptions(
      within(create).getByLabelText("المحطة"),
      "00000000-0000-0000-0003-000000000001",
    );
    await user.selectOptions(
      within(create).getByLabelText("المنتج"),
      "00000000-0000-0000-0005-000000000095",
    );
    await user.type(within(create).getByLabelText("الكمية المطلوبة"), "3000");
    await user.click(within(create).getByRole("button", { name: "طلب لمحطة" }));
    expect(await screen.findByTestId("request-1001")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "تسليم لعميل خارجي" }));
    const ext = await screen.findByTestId("external-delivery");
    await user.type(within(ext).getByLabelText("اسم العميل"), "Al Bayan Contracting");
    await user.selectOptions(
      within(ext).getByLabelText("المنتج"),
      "00000000-0000-0000-0005-000000000099",
    );
    await user.selectOptions(
      within(ext).getByLabelText("معمل أرامكو"),
      "00000000-0000-0000-0002-000000000001",
    );
    await user.type(within(ext).getByLabelText("رقم حجز أرامكو"), "BK-77");
    await user.type(within(ext).getByLabelText("الكمية المحجوزة"), "36000");
    await user.selectOptions(
      within(ext).getByLabelText("شركة النقل"),
      "00000000-0000-0000-0004-000000000001",
    );
    await user.click(within(ext).getByRole("button", { name: "تسليم لعميل خارجي" }));
    const card = await screen.findByTestId("request-1002");
    expect(within(card).getByText(/Al Bayan Contracting/)).toBeTruthy();
  });
});
