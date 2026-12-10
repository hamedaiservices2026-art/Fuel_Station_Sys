import { describe, expect, it } from "vitest";
import { isLang, isRtl, nameIn, strings, translate, urdu } from "./index";

describe("translate", () => {
  it("speaks Arabic, English and Urdu", () => {
    expect(translate("ar", "signIn")).toBe(strings.signIn[0]);
    expect(translate("en", "signIn")).toBe("Sign in");
    expect(translate("ur", "signIn")).toBe(urdu.signIn);
  });

  it("gives back a key it does not know, such as a server refusal code", () => {
    expect(translate("en", "some_new_code")).toBe("some_new_code");
  });

  it("has an Urdu word for every key", () => {
    for (const key of Object.keys(strings)) expect(urdu[key as keyof typeof urdu]).toBeTruthy();
  });
});

describe("languages", () => {
  it("knows which are right to left", () => {
    expect(isRtl("ar")).toBe(true);
    expect(isRtl("ur")).toBe(true);
    expect(isRtl("en")).toBe(false);
    expect(isLang("fr")).toBe(false);
  });

  it("names a catalog row in Arabic or English", () => {
    const row = { nameAr: "بنزين", nameEn: "Petrol" };
    expect(nameIn("ar", row)).toBe("بنزين");
    expect(nameIn("ur", row)).toBe("Petrol");
    expect(nameIn("en", null)).toBe("");
  });
});
