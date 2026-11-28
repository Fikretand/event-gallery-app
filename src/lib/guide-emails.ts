import { BRAND_HEX } from "@/lib/brand-colors";
import type { Locale } from "@/lib/i18n/index";

/**
 * The emails of the wedding guide (/vodic/vjencanje), apart from the code
 * emails it shares with /popust (lead-emails.ts):
 *
 * - "guide":    the PDF and the web version, at once, to everyone who asked
 * - "nurture1": day 2, a guest-list method the guide does not have, no button
 * - "nurture2": day 6, five moments the photographer misses, then a free trial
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

export type GuideEmail = { subject: string; preheader: string; paragraphs: string[]; cta: string | null; ctaUrl: string | null; html: string; text: string };

type Copy = {
  subject: string;
  preheader: string;
  heading: string;
  paragraphs: string[];
  list?: string[];
  /** Between the list and the button. */
  afterList?: string[];
  /** A tip that only gives something has no button. */
  cta?: string;
  ctaUrl?: string;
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
          after: i.marketing ? ["Over the next few days two short tips follow, and before the wedding a gift from Confetti."] : [],
          footer,
        };
  }

  // The tips bring something the guide does not have: she already read it,
  // so sending her back to the PDF would be no value at all.
  if (kind === "nurture1") {
    return bs
      ? {
          subject: "Lista gostiju bez svađe: metoda A, B, C",
          preheader: "Kako doći do broja gostiju koji odgovara i budžetu i porodici",
          heading: "Lista gostiju bez svađe",
          paragraphs: [
            "Broj gostiju je najveća stavka budžeta, a lista je najčešći razlog prve svađe. Ovo je metoda s kojom lista prođe mirno:",
          ],
          list: [
            "A lista: oni bez kojih svadbe nema – porodica, kumovi, najbliži prijatelji. Pišete je zajedno, i to prvu.",
            "B lista: oni koje biste voljeli vidjeti – dalja rodbina, kolege, prijatelji roditelja. Ulaze ako budžet dozvoli.",
            "C lista: oni koje zovete iz obaveze. Ako ih je više nego na B listi, vrijeme je za razgovor s roditeljima.",
            "Pratnja: dobijaju je parovi i oni koji na svadbi ne poznaju nikoga drugog.",
            "Djeca: odlučite jednom, za sve, i napišite to u pozivnici.",
          ],
          afterList: [
            "Kad imate A i B listu, pomnožite broj s cijenom po osobi iz vodiča i odmah vidite gdje vam je granica.",
            "Za par dana: pet trenutaka sa svadbe koje vaš fotograf neće uhvatiti.",
          ],
          footer,
        }
      : {
          subject: "A guest list without a fight: the A, B, C method",
          preheader: "How to reach a number that fits both the budget and the family",
          heading: "A guest list without a fight",
          paragraphs: ["The guest count is the biggest line in the budget, and the list is the most common first fight. This method keeps it calm:"],
          list: [
            "List A: the people there is no wedding without – family, witnesses, closest friends. Write it together, first.",
            "List B: people you would love to see – extended family, colleagues, your parents' friends. They come if the budget allows.",
            "List C: people you invite out of obligation. If it is longer than list B, it is time to talk to your parents.",
            "Plus-ones: couples, and guests who know nobody else there.",
            "Children: decide once, for everyone, and say so on the invitation.",
          ],
          afterList: [
            "Once you have lists A and B, multiply by the price per guest from the guide and you see your limit at once.",
            "In a few days: five wedding moments your photographer will not catch.",
          ],
          footer,
        };
  }

  return bs
    ? {
        subject: "5 trenutaka koje vaš fotograf neće uhvatiti",
        preheader: "I kako ih ipak sačuvati, u punoj kvaliteti",
        heading: "Pet trenutaka koje fotograf neće uhvatiti",
        paragraphs: ["Fotograf je jedan, a svadba se dešava na dvadeset mjesta odjednom. Ovo su trenuci koji mu najčešće promaknu:"],
        list: [
          "pripreme kod mladoženje, dok je fotograf kod mlade",
          "nana koja plače za stolom dok svi gledaju prvi ples",
          "djeca koja se igraju ispod stolova",
          "kasni sati na podiju, kad je oprema već spakovana",
          "smiješni snimci koje gosti prave jedni drugima",
        ],
        afterList: [
          "Svi ti trenuci postoje, ali na telefonima gostiju. Kad završe u Viber grupi, stignu smanjeni i mutni, a pola ih nikad ne stigne.",
          "Confetti to rješava jednim QR kodom na stolovima: gosti šalju slike i videe bez aplikacije, u originalnoj kvaliteti, a vi ih vidite još iste večeri. Probu možete napraviti odmah, besplatno i bez kartice.",
        ],
        cta: "Isprobaj besplatno",
        ctaUrl: i.trialUrl,
        after: ["A pred vaše vjenčanje stiže vam i poklon od nas: kod za popust."],
        footer,
      }
    : {
        subject: "5 moments your photographer will not catch",
        preheader: "And how to keep them anyway, at full quality",
        heading: "Five moments the photographer will miss",
        paragraphs: ["There is one photographer and the wedding happens in twenty places at once. These are the moments that usually slip by:"],
        list: [
          "the groom getting ready while the photographer is with the bride",
          "grandma in tears at her table during the first dance",
          "children playing under the tables",
          "the late hours on the dance floor, after the gear is packed",
          "the silly clips guests film of each other",
        ],
        afterList: [
          "All of it exists, on your guests' phones. Sent to a group chat it arrives shrunk and blurry, and half of it never arrives.",
          "Confetti solves it with one QR code on the tables: guests send photos and videos without an app, at original quality, and you see them the same evening. You can try it now, free and without a card.",
        ],
        cta: "Try it free",
        ctaUrl: i.trialUrl,
        after: ["And before your wedding, a gift from us arrives: a discount code."],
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
  const button =
    c.cta && c.ctaUrl
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 16px;"><tr><td style="border-radius:999px;background:${h.accentStrong};">
<a href="${escapeHtml(c.ctaUrl)}" style="display:inline-block;padding:14px 26px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px;">${escapeHtml(c.cta)}</a>
</td></tr></table>`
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
${(c.afterList ?? []).map(p).join("\n")}
${button}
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
    ...(c.afterList?.length ? ["", ...c.afterList] : []),
    ...(c.cta && c.ctaUrl ? ["", `${c.cta}: ${c.ctaUrl}`] : []),
    ...(c.secondary ? [`${c.secondary.label}: ${c.secondary.url}`] : []),
    ...(c.after?.length ? ["", ...c.after] : []),
    "",
    replyNote,
    "",
    "--",
    c.footer,
    `${unsubscribe}: ${input.unsubscribeUrl}`,
  ].join("\n");

  return { subject: c.subject, preheader: c.preheader, paragraphs: c.paragraphs, cta: c.cta ?? null, ctaUrl: c.ctaUrl ?? null, html, text };
}
