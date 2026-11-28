import { describe, expect, it } from "vitest";

import {
  CODE_PATTERN,
  DEFAULT_LEAD_SETTINGS,
  cleanUtm,
  daysLeft,
  dueLeadEmail,
  leadSchedule,
  newLeadCode,
  normalizeEmail,
  normalizeLeadCode,
  firstEmailKind,
  guideSchedule,
  parseEventMonth,
  offerTier,
  trialEndedWindow,
  trialOfferSchedule,
  validSettings,
  type LeadEmailKind,
} from "./lead-sequence";

const START = new Date("2026-11-17T09:00:00Z");
const day = (n: number) => new Date(START.getTime() + n * 86_400_000);
const lead = { status: "active" as const, offer_type: "lead" as const, unsubscribed_at: null, ...leadSchedule(DEFAULT_LEAD_SETTINGS, START) };
const sent = (...kinds: LeadEmailKind[]) => new Set<LeadEmailKind>(kinds);

describe("codes", () => {
  it("makes codes in the shape the database accepts, without look-alike characters", () => {
    for (let i = 0; i < 200; i += 1) {
      const code = newLeadCode();
      expect(code).toMatch(CODE_PATTERN);
      expect(code.slice(5)).not.toMatch(/[01OI]/);
    }
  });

  it("reads codes the way people type them", () => {
    expect(normalizeLeadCode("conf-abcd-2345")).toBe("CONF-ABCD-2345");
    expect(normalizeLeadCode(" CONF ABCD 2345 ")).toBe("CONF-ABCD-2345");
    expect(normalizeLeadCode("abcd2345")).toBe("CONF-ABCD-2345");
    expect(normalizeLeadCode("CONF-ABCD-234")).toBeNull();
    expect(normalizeLeadCode("CONF-ABCD-2340")).toBeNull();
    expect(normalizeLeadCode("")).toBeNull();
  });
});

describe("emails and campaign labels", () => {
  it("accepts real addresses and refuses the rest", () => {
    expect(normalizeEmail("  Ana.Hodzic@Gmail.com ")).toBe("ana.hodzic@gmail.com");
    expect(normalizeEmail("ana@gmail")).toBeNull();
    expect(normalizeEmail("ana gmail.com")).toBeNull();
    expect(normalizeEmail("<ana@gmail.com>")).toBeNull();
  });

  it("keeps UTM labels short and plain", () => {
    expect(cleanUtm("Instagram")).toBe("instagram");
    expect(cleanUtm("tiktok<script>")).toBe("tiktokscript");
    expect(cleanUtm("")).toBeNull();
    expect(cleanUtm(undefined)).toBeNull();
  });
});

describe("schedule", () => {
  it("puts the reminder on day 10, the last offer on day 27 and the expiry on day 30", () => {
    expect(lead.reminder_at).toBe(day(10).toISOString());
    expect(lead.final_at).toBe(day(27).toISOString());
    expect(lead.expires_at).toBe(day(30).toISOString());
  });

  it("refuses settings where the reminder would not come before the last offer", () => {
    expect(validSettings(DEFAULT_LEAD_SETTINGS)).toBeNull();
    expect(validSettings({ ...DEFAULT_LEAD_SETTINGS, reminder_day: 27 })).not.toBeNull();
    expect(validSettings({ ...DEFAULT_LEAD_SETTINGS, valid_days: 5 })).not.toBeNull();
    expect(validSettings({ ...DEFAULT_LEAD_SETTINGS, final_days_before: 0 })).not.toBeNull();
  });
});

describe("dueLeadEmail", () => {
  it("sends the welcome at once, then nothing until the reminder", () => {
    expect(dueLeadEmail(lead, sent(), START)).toBe("welcome");
    expect(dueLeadEmail(lead, sent("welcome"), day(5))).toBeNull();
    expect(dueLeadEmail(lead, sent("welcome"), day(10))).toBe("reminder");
    expect(dueLeadEmail(lead, sent("welcome", "reminder"), day(20))).toBeNull();
  });

  it("sends the last offer in its window, once", () => {
    expect(dueLeadEmail(lead, sent("welcome", "reminder"), day(27))).toBe("final");
    expect(dueLeadEmail(lead, sent("welcome", "reminder", "final"), day(28))).toBeNull();
  });

  it("skips a missed reminder once the last offer is due", () => {
    expect(dueLeadEmail(lead, sent("welcome"), day(28))).toBe("final");
  });

  it("sends nothing after a purchase, an unsubscribe or the expiry", () => {
    expect(dueLeadEmail({ ...lead, status: "redeemed" }, sent("welcome"), day(10))).toBeNull();
    expect(dueLeadEmail({ ...lead, unsubscribed_at: day(1).toISOString() }, sent("welcome"), day(10))).toBeNull();
    expect(dueLeadEmail(lead, sent("welcome", "reminder"), day(30))).toBeNull();
  });
});

describe("offerTier and daysLeft", () => {
  it("prices the code by the window it is in", () => {
    expect(offerTier(lead, day(0))).toBe("offer");
    expect(offerTier(lead, day(26.9))).toBe("offer");
    expect(offerTier(lead, day(27))).toBe("final");
    expect(offerTier(lead, day(30))).toBeNull();
  });

  it("counts the days left upwards", () => {
    expect(daysLeft(lead.expires_at, day(10))).toBe(20);
    expect(daysLeft(lead.expires_at, day(27.5))).toBe(3);
    expect(daysLeft(lead.expires_at, day(31))).toBe(0);
  });
});

describe("after-trial offer", () => {
  const trial = { status: "active" as const, offer_type: "trial" as const, unsubscribed_at: null, ...trialOfferSchedule(5, START) };

  it("sends its one email once and nothing else", () => {
    expect(firstEmailKind(trial)).toBe("trial");
    expect(firstEmailKind(lead)).toBe("welcome");
    expect(dueLeadEmail(trial, sent(), START)).toBe("trial");
    expect(dueLeadEmail(trial, sent("trial"), day(4.99))).toBeNull();
    expect(dueLeadEmail(trial, sent(), day(5))).toBeNull();
  });

  it("keeps one price until it expires after 5 days", () => {
    expect(trial.expires_at).toBe(day(5).toISOString());
    expect(offerTier(trial, day(4.9999))).toBe("offer");
    expect(offerTier(trial, day(5))).toBeNull();
  });

  it("keeps the row's date order the table checks", () => {
    expect(trial.reminder_at < trial.final_at && trial.final_at < trial.expires_at).toBe(true);
  });

  it("picks accounts whose 7-day trial ended in the last 3 days", () => {
    const w = trialEndedWindow(7, 3, START);
    expect(w.createdTo).toBe(day(-7).toISOString());
    expect(w.createdFrom).toBe(day(-10).toISOString());
  });

  it("refuses an after-trial window outside 2 to 14 days", () => {
    expect(validSettings({ ...DEFAULT_LEAD_SETTINGS, trial_valid_days: 1 })).not.toBeNull();
    expect(validSettings({ ...DEFAULT_LEAD_SETTINGS, trial_valid_days: 15 })).not.toBeNull();
  });
});

describe("guide leads", () => {
  const NOW = new Date("2026-11-28T09:00:00Z");
  const at = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
  const guideLead = (eventMonth: string | null, consent = true) => ({
    status: "active" as const,
    offer_type: "guide" as const,
    created_at: NOW.toISOString(),
    marketing_consent: consent,
    unsubscribed_at: null,
    ...guideSchedule(eventMonth, DEFAULT_LEAD_SETTINGS, NOW),
  });

  it("reads the form's month, refusing past months and far-off ones", () => {
    expect(parseEventMonth("2027-06", NOW)).toBe("2027-06-01");
    expect(parseEventMonth("2026-11", NOW)).toBe("2026-11-01");
    expect(parseEventMonth("2026-10", NOW)).toBeNull();
    expect(parseEventMonth("2030-01", NOW)).toBeNull();
    expect(parseEventMonth("2027-13", NOW)).toBeNull();
    expect(parseEventMonth("juni", NOW)).toBeNull();
    expect(parseEventMonth("", NOW)).toBeNull();
  });

  it("keeps the order the table requires for every kind of month", () => {
    for (const month of [null, "2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01", "2027-09-01", "2029-11-01"]) {
      const s = guideSchedule(month, DEFAULT_LEAD_SETTINGS, NOW);
      const [o, r, f, e] = [s.offer_at, s.reminder_at, s.final_at, s.expires_at].map((v) => new Date(v).getTime());
      expect(r).toBeLessThan(f);
      expect(f).toBeLessThan(e);
      expect(o).toBeLessThanOrEqual(r);
      expect(e).toBeGreaterThan(NOW.getTime());
    }
  });

  it("waits with the code until 60 days before a wedding far ahead, and lasts until the wedding", () => {
    const s = guideSchedule("2027-06-01", DEFAULT_LEAD_SETTINGS, NOW);
    expect(s.offer_at).toBe("2027-04-16T10:00:00.000Z");
    expect(s.final_at).toBe("2027-06-05T10:00:00.000Z");
    expect(s.expires_at).toBe("2027-06-16T10:00:00.000Z");
  });

  it("gives the code at once when the wedding is close", () => {
    expect(guideSchedule("2027-01-01", DEFAULT_LEAD_SETTINGS, NOW).offer_at).toBe(NOW.toISOString());
    const soon = guideSchedule("2026-12-01", DEFAULT_LEAD_SETTINGS, NOW);
    expect(soon.offer_at).toBe(NOW.toISOString());
    expect(soon.expires_at).toBe("2026-12-16T10:00:00.000Z");
  });

  it("sends the guide first, then tips, then the code when its time comes", () => {
    const l = guideLead("2027-06-01");
    expect(dueLeadEmail(l, sent(), NOW)).toBe("guide");
    expect(dueLeadEmail(l, sent("guide"), at(1))).toBeNull();
    expect(dueLeadEmail(l, sent("guide"), at(2))).toBe("nurture1");
    expect(dueLeadEmail(l, sent("guide", "nurture1"), at(6))).toBe("nurture2");
    expect(dueLeadEmail(l, sent("guide", "nurture1", "nurture2"), at(60))).toBeNull();
    expect(dueLeadEmail(l, sent("guide", "nurture1", "nurture2"), new Date("2027-04-16T10:00:00Z"))).toBe("welcome");
    expect(dueLeadEmail(l, sent("guide", "nurture1", "nurture2", "welcome"), new Date("2027-05-17T10:00:00Z"))).toBe("reminder");
  });

  it("skips the tips when the offer comes first", () => {
    const l = guideLead("2027-01-01");
    expect(dueLeadEmail(l, sent("guide"), NOW)).toBe("welcome");
    expect(dueLeadEmail(l, sent("guide", "welcome"), at(2))).toBeNull();
  });

  it("sends nothing but the guide without the marketing consent", () => {
    const l = guideLead("2027-06-01", false);
    expect(dueLeadEmail(l, sent(), NOW)).toBe("guide");
    for (const n of [2, 6, 140, 160, 190]) expect(dueLeadEmail(l, sent("guide"), at(n))).toBeNull();
  });

  it("gives a week of tips before the usual schedule when no month is known", () => {
    const l = guideLead(null);
    expect(dueLeadEmail(l, sent("guide"), at(2))).toBe("nurture1");
    expect(dueLeadEmail(l, sent("guide", "nurture1"), at(6))).toBe("nurture2");
    expect(dueLeadEmail(l, sent("guide", "nurture1", "nurture2"), at(7))).toBe("welcome");
    expect(new Date(l.expires_at).getTime()).toBe(at(37).getTime());
  });
});
