import { BRAND_HEX } from "@/lib/brand-colors";
import type { Locale } from "@/lib/i18n/index";

/**
 * The emails of the wedding guide (/vodic/vjencanje), apart from the code
 * emails it shares with /popust (lead-emails.ts):
 *
 * - "guide":    the PDF and the web version, at once, to everyone who asked
 * - "nurture1": a tip from the "wedding day" chapter, day 2
 * - "nurture2": the group-chat problem and a free trial, day 6
 *
 * The two tips go only to people who ticked the separate marketing box. Pure
 * like lead-emails.ts, so a test reads exactly what a person gets.
 */

export type GuideEmailKind = "guide" | "nurture1" | "nurture2";

export type GuideEmailInput = {
  locale: Locale;
  /**
   * true: ticked the marketing box, tips and an offer follow. false: the guide
   * only. null: already on another list of ours (an earlier /popust signup),
   * so the email neither promises more nor says there will be none.
   */
  marketing: boolean | null;
  pdfUrl: string;
  guideUrl: string;
  /** Sign up for a one-event account (free trial). */
  trialUrl: string;
  unsubscribeUrl: string;
  siteUrl: string;
};

export type GuideEmail = { subject: string; preheader: string; paragraphs: string[]; cta: string; ctaUrl: string; html: string; text: string };

type Copy = {
  subject: string;
  preheader: string;
  heading: string;
  paragraphs: string[];
  list?: string[];
  cta: string;
  ctaUrl: string;
  secondary?: { label: string; url: string };
  /** Below the button. */
  after?: string[];
  footer: string;
};

function copyFor(kind: GuideEmailKind, i: GuideEmailInput): Copy {
  const bs = i.locale === "bs";
  const footer =
    i.marketing === null
      ? bs
        ? "Ovaj mail ste dobili jer ste na confetti.ba zatražili vodič."
        : "You are receiving this because you asked for the guide on confetti.ba."
      : i.marketing
    ? bs
      ? "Ovaj mail ste dobili jer ste na confetti.ba zatražili vodič i pristali na savjete i ponude za vjenčanje. Šaljemo ih najviše šest."
      : "You are receiving this because you asked for the guide on confetti.ba and agreed to wedding tips and offers. We send six at most."
    : bs
      ? "Ovaj mail ste dobili jer ste na confetti.ba zatražili vodič. Druge mailove vam nećemo slati."
      : "You are receiving this because you asked for the guide on confetti.ba. We will not send you anything else.";

  if (kind === "guide") {
    return bs
      ? {
          subject: "Vaš vodič za vjenčanje je stigao",
          preheader: "Realne cijene u BiH, pitanja za salu, plan dana i lokacije za slikanje",
          heading: "Evo vašeg vodiča",
          paragraphs: [
            "Hvala što ste preuzeli „Vodič za vjenčanje bez stresa“. Unutra je ono što biste voljeli da vam neko kaže prije nego što potpišete ugovor sa salom:",
          ],
          list: [
            "koliko stvari stvarno koštaju u BiH, s primjerom budžeta za 200 gostiju",
            "pitanja za salu, fotografa i muziku",
            "plan dana s rezervama u satnici i SOS torba",
            "lokacije za slikanje u Sarajevu i širom BiH",
            "checklista po mjesecima i plan dana za štampu",
          ],
          cta: "Preuzmi vodič (PDF)",
          ctaUrl: i.pdfUrl,
          secondary: { label: "Ili ga čitajte na webu", url: i.guideUrl },
          after: i.marketing
            ? ["U narednih nekoliko dana stižu vam još dva kratka savjeta, a pred vjenčanje i poklon od Confettija."]
            : [],
          footer,
        }
      : {
          subject: "Your wedding guide is here",
          preheader: "Real prices in Bosnia and Herzegovina, venue questions, a day plan and photo locations",
          heading: "Here is your guide",
          paragraphs: ["Thanks for downloading the wedding guide. Inside is what you would want to know before signing with a venue:"],
          list: [
            "what things really cost in Bosnia and Herzegovina, with a sample budget for 200 guests",
            "questions for the venue, the photographer and the band",
            "a day plan with buffers and an emergency bag",
            "photo locations in Sarajevo and across the country",
            "a month-by-month checklist and a printable day plan",
          ],
          cta: "Download the guide (PDF)",
          ctaUrl: i.pdfUrl,
          secondary: { label: "Or read it on the web", url: i.guideUrl },
          after: i.marketing ? ["Over the next few days two short tips follow, and before the wedding a gift from Confetti."] : [],
          footer,
        };
  }

  if (kind === "nurture1") {
    return bs
      ? {
          subject: "Zašto satnicu svadbe nikad ne planirati u minutu",
          preheader: "Tri mjesta gdje pola sata rezerve spašava cijeli dan",
          heading: "Pola sata rezerve",
          paragraphs: [
            "Kašnjenje od pola sata i više je normalno na svadbama kod nas. Plan koji računa na to opušta sve, a plan bez rezerve stvara stres od prvog sata.",
            "Ostavite po trideset minuta na tri mjesta:",
          ],
          list: [
            "ujutro, između šminke i oblačenja – haljina se veže duže nego što mislite",
            "prije polaska svatova – neko uvijek kasni, nešto se uvijek zaboravi",
            "između obreda i ulaska u salu – tada nastaju najbolje slike",
          ],
          cta: "Otvori plan dana u vodiču",
          ctaUrl: i.pdfUrl,
          footer,
        }
      : {
          subject: "Why a wedding schedule should never be planned to the minute",
          preheader: "Three places where half an hour of slack saves the day",
          heading: "Half an hour of slack",
          paragraphs: [
            "Running thirty minutes late is normal at weddings here. A plan that expects it calms everyone; a plan without slack is stressful from the first hour.",
            "Leave thirty minutes in three places:",
          ],
          list: [
            "in the morning, between make-up and the dress",
            "before the procession leaves",
            "between the ceremony and the venue – that is when the best photos happen",
          ],
          cta: "Open the day plan in the guide",
          ctaUrl: i.pdfUrl,
          footer,
        };
  }

  return bs
    ? {
        subject: "Kako Viber i WhatsApp kvare slike sa svadbe",
        preheader: "I kako sve slike gostiju skupiti na jedno mjesto, u punoj kvaliteti",
        heading: "Gdje nestanu najbolji trenuci",
        paragraphs: [
          "Poslije svadbe se obično desi ovo: neko napravi grupu na Viberu ili WhatsAppu, polovina ljudi pošalje nešto, slike stignu smanjene i mutne, a video se ne može ni otvoriti. Nakon sedmice niko više ne šalje ništa.",
          "Confetti to rješava jednim QR kodom na stolovima. Gosti ga skeniraju i šalju slike i videe sa svojih telefona, bez aplikacije i bez naloga, u originalnoj kvaliteti. Vi sve vidite na jednom mjestu još iste večeri, a ako sala ima TV, slike se vrte uživo.",
          "Probu možete napraviti odmah, besplatno i bez kartice. A pred vaše vjenčanje stiže vam i poklon: kod za popust.",
        ],
        cta: "Isprobaj besplatno",
        ctaUrl: i.trialUrl,
        footer,
      }
    : {
        subject: "How group chats ruin wedding photos",
        preheader: "And how to gather every guest photo in one place, at full quality",
        heading: "Where the best moments go",
        paragraphs: [
          "After a wedding this usually happens: someone starts a group chat, half the guests send something, the photos arrive shrunk and blurry, and the videos won't even open. A week later nobody sends anything.",
          "Confetti solves it with one QR code on the tables. Guests scan it and send photos and videos from their phones, no app and no account, at original quality. You see everything in one place the same evening, and if the venue has a TV the photos play live.",
          "You can try it now, free and without a card. And before your wedding a gift arrives too: a discount code.",
        ],
        cta: "Try it free",
        ctaUrl: i.trialUrl,
        footer,
      };
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function renderGuideEmail(kind: GuideEmailKind, input: GuideEmailInput): GuideEmail {
  const c = copyFor(kind, input);
  const bs = input.locale === "bs";
  const unsubscribe = bs ? "Odjava" : "Unsubscribe";
  const replyNote = bs ? "Pitanja? Odgovorite na ovaj mail." : "Questions? Just reply to this email.";
  const h = BRAND_HEX;
  const p = (text: string) =>
    `<p style="margin:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:${h.ink};">${escapeHtml(text)}</p>`;
  const list = c.list?.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
${c.list
  .map(
    (item) =>
      `<tr><td valign="top" style="padding:0 10px 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:${h.accentStrong};">&#8226;</td><td valign="top" style="padding:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:${h.ink};">${escapeHtml(item)}</td></tr>`,
  )
  .join("\n")}
</table>`
    : "";
  const secondary = c.secondary
    ? `<p style="margin:0 0 18px;font-family:Arial,Helvetica,sans-serif;font-size:15px;"><a href="${escapeHtml(c.secondary.url)}" style="color:${h.accentStrong};">${escapeHtml(c.secondary.label)}</a></p>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="${input.locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(c.subject)}</title></head>
<body style="margin:0;padding:0;background:${h.paper2};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(c.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${h.paper2};">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:${h.card};border-radius:16px;">
<tr><td style="padding:28px 28px 8px;">
<p style="margin:0 0 22px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:bold;color:${h.ink};">Confetti</p>
<h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25;font-weight:bold;color:${h.ink};">${escapeHtml(c.heading)}</h1>
${c.paragraphs.map(p).join("\n")}
${list}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 16px;"><tr><td style="border-radius:999px;background:${h.accentStrong};">
<a href="${escapeHtml(c.ctaUrl)}" style="display:inline-block;padding:14px 26px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px;">${escapeHtml(c.cta)}</a>
</td></tr></table>
${secondary}
${(c.after ?? []).map(p).join("\n")}
<p style="margin:0 0 24px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:${h.muted};">${replyNote}</p>
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid ${h.paper2};">
<p style="margin:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:${h.muted};">${escapeHtml(c.footer)}</p>
<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;"><a href="${escapeHtml(input.unsubscribeUrl)}" style="color:${h.muted};">${unsubscribe}</a> &nbsp; <a href="${escapeHtml(input.siteUrl)}" style="color:${h.muted};">confetti.ba</a></p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    c.heading,
    "",
    ...c.paragraphs,
    ...(c.list?.length ? ["", ...c.list.map((item) => `- ${item}`)] : []),
    "",
    `${c.cta}: ${c.ctaUrl}`,
    ...(c.secondary ? [`${c.secondary.label}: ${c.secondary.url}`] : []),
    ...(c.after?.length ? ["", ...c.after] : []),
    "",
    replyNote,
    "",
    "--",
    c.footer,
    `${unsubscribe}: ${input.unsubscribeUrl}`,
  ].join("\n");

  return { subject: c.subject, preheader: c.preheader, paragraphs: c.paragraphs, cta: c.cta, ctaUrl: c.ctaUrl, html, text };
}
