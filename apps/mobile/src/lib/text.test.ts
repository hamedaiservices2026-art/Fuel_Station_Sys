import { base64FromText, textFromBase64 } from "./text";
import { clone } from "./polyfills";

describe("text as base64", () => {
  it.each(["", "a", "ab", "abc", "Sign in", "تسجيل الدخول", "سائن اِن", "⛽ 95"])(
    "round-trips %p",
    (text) => {
      expect(textFromBase64(base64FromText(text))).toBe(text);
    },
  );

  it("matches standard base64", () => {
    expect(base64FromText("Okten")).toBe("T2t0ZW4=");
    expect(base64FromText("é")).toBe("w6k=");
  });
});

describe("clone", () => {
  it("copies Dates, Sets and Maps deeply", () => {
    const at = new Date("2026-12-10T08:00:00Z");
    const value = { at, ids: new Set(["a"]), m: new Map([["k", [1]]]) };
    const copy = clone(value);
    expect(copy).toEqual(value);
    expect(copy.at).not.toBe(at);
    expect(copy.m.get("k")).not.toBe(value.m.get("k"));
  });
});
