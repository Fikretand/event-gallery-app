import { describe, expect, it } from "vitest";

import {
  galleryEndsAt,
  guestUploadEndsAt,
  isGalleryClosed,
  ownerUploadEndsAt,
  parseGalleryDuration,
  subscriptionWindDown,
  windDownPhase,
} from "@/lib/plan-rules";

const DAY = 24 * 60 * 60 * 1000;

describe("upload windows", () => {
  const event = { created_at: "2026-01-01T10:00:00.000Z", event_date: "2026-06-13" };

  it("lets guests upload through the 30th day after the event", () => {
    expect(guestUploadEndsAt(event).toISOString()).toBe("2026-07-13T23:59:59.999Z");
  });

  it("lets the photographer add files through the 90th day after the event", () => {
    expect(ownerUploadEndsAt(event).toISOString()).toBe("2026-09-11T23:59:59.999Z");
  });

  it("counts from creation for an old event without a date", () => {
    expect(guestUploadEndsAt({ created_at: "2026-01-01T10:00:00.000Z", event_date: null }).toISOString()).toBe(
      "2026-01-31T23:59:59.999Z",
    );
  });
});

describe("gallery duration", () => {
  it("ends whole months after the event date", () => {
    expect(galleryEndsAt("2026-06-13", 3)).toBe("2026-09-13T23:59:59.999Z");
    expect(galleryEndsAt("2026-06-13", 12)).toBe("2027-06-13T23:59:59.999Z");
  });

  it("has no end date when the photographer chose none", () => {
    expect(galleryEndsAt("2026-06-13", "none")).toBeNull();
  });

  it("falls back to the default for anything it does not know", () => {
    expect(parseGalleryDuration("6")).toBe(6);
    expect(parseGalleryDuration("none")).toBe("none");
    expect(parseGalleryDuration("999")).toBe(3);
    expect(parseGalleryDuration(undefined)).toBe(3);
  });

  it("is closed once its end date has passed", () => {
    const now = new Date("2026-10-01T00:00:00Z");
    expect(isGalleryClosed({ expires_at: "2026-09-13T23:59:59.999Z" }, now)).toBe(true);
    expect(isGalleryClosed({ expires_at: "2026-12-13T23:59:59.999Z" }, now)).toBe(false);
    expect(isGalleryClosed({ expires_at: null }, now)).toBe(false);
  });
});

describe("after a paid plan ends", () => {
  const ended = {
    account_type: "photographer",
    role: "photographer",
    subscription_status: "canceled",
    subscription_external_id: "mem_1",
    subscription_event_at: "2026-03-01T00:00:00.000Z",
  };
  const at = (days: number) => new Date(new Date(ended.subscription_event_at).getTime() + days * DAY);

  it("keeps working for 30 days, closes, and deletes at 90", () => {
    const windDown = subscriptionWindDown(ended);
    expect(windDownPhase(windDown, at(10))).toBe("grace");
    expect(windDownPhase(windDown, at(30))).toBe("closed");
    expect(windDownPhase(windDown, at(89))).toBe("closed");
    expect(windDownPhase(windDown, at(90))).toBe("purge");
  });

  it("does not apply while paying, in Whop's retry period, or to someone who never paid", () => {
    expect(subscriptionWindDown({ ...ended, subscription_status: "active" })).toBeNull();
    expect(subscriptionWindDown({ ...ended, subscription_status: "past_due" })).toBeNull();
    expect(subscriptionWindDown({ ...ended, subscription_external_id: null })).toBeNull();
  });

  it("never applies to admins or One Event couples", () => {
    expect(subscriptionWindDown({ ...ended, role: "admin" })).toBeNull();
    expect(subscriptionWindDown({ ...ended, account_type: "couple" })).toBeNull();
  });
});
