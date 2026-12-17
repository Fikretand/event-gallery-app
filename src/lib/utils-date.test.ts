import { describe, expect, it } from "vitest";

import { formatDate } from "@/lib/utils";

describe("formatDate in Bosnian", () => {
  it("writes day. month. year. without relying on bs locale data", () => {
    expect(formatDate("2026-12-17", "bs")).toBe("17. 12. 2026.");
  });

  it("adds Sarajevo time when the value has one", () => {
    expect(formatDate("2027-03-18T00:59:00.000Z", "bs")).toBe("18. 03. 2027. u 01:59");
  });
});
