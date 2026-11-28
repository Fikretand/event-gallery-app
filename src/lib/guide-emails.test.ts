import { describe, expect, it } from "vitest";

import { renderGuideEmail, type GuideEmailInput } from "./guide-emails";

const base: GuideEmailInput = {
  locale: "bs",
  marketing: true,
  pdfUrl: "https://www.confetti.ba/vodic/confetti-vodic-za-vjencanje.pdf",
  guideUrl: "https://www.confetti.ba/bs/vodic/vjencanje",
  trialUrl: "https://www.confetti.ba/bs/signup?intent=couple",
  unsubscribeUrl: "https://www.confetti.ba/bs/popust/odjava?t=abc",
  siteUrl: "https://www.confetti.ba",
};

describe("guide emails", () => {
  it("delivers the PDF and an unsubscribe link, without the half-locked web page", () => {
    const e = renderGuideEmail("guide", base);
    expect(e.ctaUrl).toBe(base.pdfUrl);
    expect(e.html).not.toContain(base.guideUrl);
    expect(e.html).toContain(base.unsubscribeUrl);
    expect(e.text).toContain(base.pdfUrl);
  });

  it("promises more emails only to people who agreed to them", () => {
    expect(renderGuideEmail("guide", base).text).toContain("još dva kratka savjeta");
    const only = renderGuideEmail("guide", { ...base, marketing: false });
    expect(only.text).not.toContain("savjeta, a pred");
    expect(only.text).toContain("Druge mailove vam nećemo slati");
    const other = renderGuideEmail("guide", { ...base, marketing: null });
    expect(other.text).not.toContain("nećemo slati");
    expect(other.text).not.toContain("najviše šest");
  });

  it("gives new value in the tips instead of sending her back to the PDF", () => {
    const tip = renderGuideEmail("nurture1", base);
    expect(tip.ctaUrl).toBeNull();
    expect(tip.html).not.toContain(base.pdfUrl);
    expect(tip.text).toContain("A lista");
    expect(renderGuideEmail("nurture2", base).ctaUrl).toBe(base.trialUrl);
  });

  it("escapes what goes into the HTML", () => {
    const e = renderGuideEmail("guide", { ...base, pdfUrl: 'https://x.test/"><script>' });
    expect(e.html).not.toContain("<script>");
  });
});
