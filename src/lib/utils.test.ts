import { describe, expect, it } from "vitest";

import { slugify } from "./utils";

describe("slugify", () => {
  it("transliterates Bosnian letters the way people type them", () => {
    expect(slugify("Vjenčanje Amina & Tarik")).toBe("vjencanje-amina-tarik");
    expect(slugify("Rođendan Đurđe")).toBe("rodjendan-djurdje");
    expect(slugify("ŠĆEPAN ŽIVKOVIĆ")).toBe("scepan-zivkovic");
    expect(slugify("Džemal i Ćamila")).toBe("dzemal-i-camila");
  });

  it("drops other accents and keeps plain addresses as they were", () => {
    expect(slugify("Café Zürich 2027")).toBe("cafe-zurich-2027");
    expect(slugify("  Maturalna večer – 4b  ")).toBe("maturalna-vecer-4b");
    expect(slugify("plain-slug")).toBe("plain-slug");
  });

  it("stays within 48 characters and never starts or ends with a dash", () => {
    const slug = slugify("č".repeat(80));
    expect(slug).toBe("c".repeat(48));
    expect(slugify("--- !!! ---")).toBe("");
  });
});
