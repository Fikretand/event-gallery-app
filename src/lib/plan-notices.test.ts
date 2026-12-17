import { describe, expect, it } from "vitest";

import { coupleNoticesDue, photographerNoticesDue, renderNotice } from "@/lib/plan-notices";

const DAY = 24 * 60 * 60 * 1000;

describe("photographer notices after a paid plan ends", () => {
  const owner = {
    account_type: "photographer",
    role: "photographer",
    subscription_status: "canceled",
    subscription_external_id: "mem_1",
    subscription_event_at: "2026-03-01T00:00:00.000Z",
  };
  const day = (n: number) => new Date(Date.parse(owner.subscription_event_at) + n * DAY);
  const kinds = (n: number) => photographerNoticesDue(owner, day(n)).map((notice) => notice.kind);

  it("says the plan ended, then warns a week before closing and a week before deletion", () => {
    expect(kinds(1)).toEqual(["plan_ended"]);
    expect(kinds(24)).toEqual(["plan_ended", "galleries_closing"]);
    expect(kinds(40)).toEqual([]);
    expect(kinds(84)).toEqual(["files_deleting"]);
    expect(kinds(91)).toEqual([]);
  });

  it("sends nothing to someone still paying", () => {
    expect(photographerNoticesDue({ ...owner, subscription_status: "active" }, day(84))).toEqual([]);
  });
});

describe("One Event notices", () => {
  const event = { id: "e1", title: "Ana & Marko", accessEndsAt: "2026-08-12T00:00:00.000Z" };
  const at = (offsetDays: number) => new Date(Date.parse(event.accessEndsAt) + offsetDays * DAY);

  it("warns a week before the gallery closes and a week before its files go", () => {
    expect(coupleNoticesDue(event, at(-10))).toEqual([]);
    expect(coupleNoticesDue(event, at(-5)).map((n) => n.kind)).toEqual(["event_closing"]);
    expect(coupleNoticesDue(event, at(10))).toEqual([]);
    expect(coupleNoticesDue(event, at(25)).map((n) => n.kind)).toEqual(["event_deleting"]);
    expect(coupleNoticesDue(event, at(31))).toEqual([]);
  });

  it("renders the event's name into the Bosnian email", () => {
    const [notice] = coupleNoticesDue(event, at(-5));
    expect(renderNotice(notice, "bs").subject).toContain("Ana & Marko");
    expect(renderNotice(notice, "bs").html).toContain("Ana &amp; Marko");
  });
});
