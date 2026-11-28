import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { GuideForm } from "@/components/lead/guide-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { CheckIcon } from "@/components/ui/check-icon";
import { CHAPTERS, GUIDE, GUIDE_CLOSING, type GuideBlock } from "@/lib/guide/vjencanje";
import type { Locale } from "@/lib/i18n/index";
import { siteUrl } from "@/lib/seo";

/**
 * The wedding guide, as a page people can read and share, and the form that
 * sends the PDF. Bosnian only: the guide is about weddings in BiH, so /en/…
 * redirects here and the page declares no language alternates.
 */

const PATH = "/bs/vodic/vjencanje";

export function generateMetadata(): Metadata {
  const url = `${siteUrl()}${PATH}`;
  return {
    title: GUIDE.seoTitle,
    description: GUIDE.seoDescription,
    alternates: { canonical: url },
    openGraph: { title: GUIDE.title, description: GUIDE.seoDescription, url, type: "article", locale: "bs_BA", images: [{ url: `${siteUrl()}${GUIDE.heroPhoto.src}` }] },
  };
}

const MONTHS_BS = ["januar", "februar", "mart", "april", "maj", "juni", "juli", "august", "septembar", "oktobar", "novembar", "decembar"];

/** This month and the next 23, as the form's choices. */
function monthOptions(now = new Date()) {
  return Array.from({ length: 24 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    return { value: `${y}-${String(m + 1).padStart(2, "0")}`, label: `${MONTHS_BS[m]} ${y}.` };
  });
}

function Block({ block }: { block: GuideBlock }) {
  switch (block.kind) {
    case "lead":
      return <p className="lead text-ink">{block.text}</p>;
    case "p":
      return <p className="text-ink-2">{block.text}</p>;
    case "h3":
      return <h3 className="title pt-[var(--space-sm)] text-ink">{block.text}</h3>;
    case "list":
      return (
        <ul className="list-disc space-y-1.5 pl-5 text-ink-2">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    case "checklist":
      return (
        <ul className="grid gap-2 sm:grid-cols-2">
          {block.items.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-ink-2">
              <CheckIcon />
              {item}
            </li>
          ))}
        </ul>
      );
    case "table":
      return (
        <figure className="overflow-x-auto">
          <table className="w-full min-w-[20rem] border-collapse text-left">
            <caption className="title pb-[var(--space-sm)] text-left text-ink">{block.caption}</caption>
            <thead>
              <tr className="border-b border-ink">
                {block.head.map((h, i) => (
                  <th key={i} scope="col" className={`pb-2 text-sm font-semibold text-ink-2 ${i > 0 ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row[0]} className="border-b border-rule">
                  {row.map((cell, i) => (
                    <td key={i} className={`py-2.5 align-top ${i > 0 ? "text-right tabular-nums text-ink" : "text-ink-2"}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
              {block.total ? (
                <tr className="border-b border-ink font-semibold text-ink">
                  {block.total.map((cell, i) => (
                    <td key={i} className={`py-2.5 ${i > 0 ? "text-right tabular-nums" : ""}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ) : null}
            </tbody>
          </table>
          {block.note ? <figcaption className="meta mt-2">{block.note}</figcaption> : null}
        </figure>
      );
    case "tip":
      return (
        <aside className="well">
          <p className="font-semibold text-ink">Confetti savjet</p>
          <p className="mt-1.5 text-ink-2">{block.text}</p>
        </aside>
      );
    case "questions":
      return (
        <div className={`grid gap-[var(--space-lg)] ${block.groups.length > 1 ? "md:grid-cols-2" : ""}`}>
          {block.groups.map((g) => (
            <div key={g.title}>
              <p className="border-b border-ink pb-2 font-semibold text-ink">{g.title}</p>
              <ol
                className={`mt-3 list-decimal space-y-2 pl-5 text-ink-2 marker:text-accent ${block.fade ? "[mask-image:linear-gradient(to_bottom,black_45%,transparent)]" : ""}`}
              >
                {g.items.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      );
    case "timeline":
      return (
        <ol className="space-y-[var(--space-lg)] border-l border-ink pl-[var(--space-lg)]">
          {block.steps.map((s) => (
            <li key={s.when} className="relative">
              <span aria-hidden="true" className="absolute top-2 -left-[calc(var(--space-lg)+5px)] size-2.5 rounded-full bg-accent" />
              <p className="font-display text-xl font-semibold text-ink">{s.when}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
                {s.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      );
    case "locked":
      return (
        <aside className="card p-[var(--space-lg)]">
          <p className="title text-ink">{block.title}</p>
          <ul className="mt-3 space-y-2">
            {block.items.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-ink-2">
                <CheckIcon />
                {item}
              </li>
            ))}
          </ul>
          <a href="#preuzmi" className="btn btn-primary mt-[var(--space-md)]">
            Pošalji mi vodič besplatno
          </a>
        </aside>
      );
    case "cols":
      return (
        <div className={`grid gap-[var(--space-md)] ${block.items.length === 3 ? "md:grid-cols-3" : "sm:grid-cols-2"}`}>
          {block.items.map((c) => (
            <div key={c.title} className="border-t border-ink pt-3">
              <p className="font-semibold text-ink">{c.title}</p>
              <p className="mt-1 text-ink-2">{c.text}</p>
            </div>
          ))}
        </div>
      );
    case "photo":
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={block.src}
          alt={block.alt}
          loading="lazy"
          className={`w-full rounded-[var(--radius-image)] bg-paper-3 object-cover ${block.ratio === "tall" ? "mx-auto aspect-[4/5] max-w-md" : block.ratio === "square" ? "mx-auto aspect-square max-w-md" : "aspect-[16/9]"}`}
        />
      );
    case "locations":
      return (
        <div className={`grid gap-3 ${block.items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {block.items.map((l) => (
            <figure key={l.name}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.src} alt={l.name} loading="lazy" className="aspect-[4/3] w-full rounded-[var(--radius-image)] bg-paper-3 object-cover" />
              <figcaption className="meta mt-1.5">{l.name}</figcaption>
            </figure>
          ))}
        </div>
      );
  }
}

export default async function WeddingGuidePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (locale !== "bs") redirect(PATH);
  const query = await searchParams;
  const utmValue = (key: string) => {
    const value = query[key];
    return (Array.isArray(value) ? value[0] : value)?.slice(0, 100) ?? "";
  };
  const utm = { utm_source: utmValue("utm_source"), utm_medium: utmValue("utm_medium"), utm_campaign: utmValue("utm_campaign") };
  const months = monthOptions();
  const formProps = { locale: locale as Locale, months, utm, pdfHref: GUIDE.pdfPath, privacyHref: "/bs/privacy" };

  return (
    <main>
      <SiteNav />

      <section id="preuzmi" className="shell grid gap-y-[var(--space-2xl)] py-[var(--space-2xl)] lg:grid-cols-12 lg:items-center lg:gap-x-[var(--gap-columns)]">
        <div className="settle lg:col-span-7">
          <h1 className="max-w-[16ch] font-display text-[clamp(2.4rem,3.6vw+1rem,4.25rem)] font-semibold leading-[1.05] text-ink">{GUIDE.title}</h1>
          <p className="lead mt-[var(--space-lg)] max-w-[52ch]">{GUIDE.subtitle}. Besplatan PDF od {GUIDE.pdfPages} stranice, za čitanje na mobitelu ili štampu.</p>
          <GuideForm {...formProps} />
        </div>
        <div className="lg:col-span-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={GUIDE.heroPhoto.src}
            alt={GUIDE.heroPhoto.alt}
            width={1400}
            height={2100}
            fetchPriority="high"
            className="aspect-[4/5] h-auto w-full rounded-[var(--radius-image)] bg-paper-3 object-cover"
          />
        </div>
      </section>

      <section className="band">
        <div className="shell grid gap-[var(--space-xl)] py-[var(--space-2xl)] lg:grid-cols-12 lg:gap-x-[var(--gap-columns)]">
          <div className="lg:col-span-5">
            <h2 className="section-head text-ink">Šta je unutra</h2>
            <p className="mt-[var(--space-md)] max-w-[52ch] text-ink-2">{GUIDE.intro}</p>
          </div>
          <nav aria-label="Poglavlja" className="lg:col-span-7">
            <ol className="grid gap-x-[var(--space-lg)] sm:grid-cols-2">
              {CHAPTERS.map((c) => (
                <li key={c.id} className="border-b border-rule">
                  <a href={`#${c.id}`} className="flex min-h-14 items-baseline gap-3 py-3 hover:text-accent">
                    <span className="text-sm font-semibold text-accent tabular-nums">{c.number}</span>
                    <span>
                      <span className="block font-semibold text-ink">{c.title}</span>
                      <span className="block text-sm text-muted">{c.summary}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </div>
      </section>

      {CHAPTERS.map((chapter) => (
        <section key={chapter.id} id={chapter.id} className="shell scroll-mt-[calc(var(--nav-height)+16px)] border-t border-rule py-[var(--space-2xl)]">
          <div className="grid gap-y-[var(--space-lg)] lg:grid-cols-12 lg:gap-x-[var(--gap-columns)]">
            <div className="lg:col-span-4">
              <h2 className="section-head text-ink">{chapter.title}</h2>
              <p className="mt-2 text-muted">{chapter.summary}</p>
              {chapter.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={chapter.photo.src}
                  alt={chapter.photo.alt}
                  loading="lazy"
                  className="mt-[var(--space-lg)] hidden aspect-[4/5] w-full rounded-[var(--radius-image)] bg-paper-3 object-cover lg:block"
                />
              ) : null}
            </div>
            <div className="space-y-[var(--space-md)] lg:col-span-8 lg:max-w-[46rem]">
              {chapter.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={chapter.photo.src}
                  alt={chapter.photo.alt}
                  loading="lazy"
                  className="aspect-[16/10] w-full rounded-[var(--radius-image)] bg-paper-3 object-cover lg:hidden"
                />
              ) : null}
              {chapter.blocks.map((block, i) => (
                <Block key={i} block={block} />
              ))}
            </div>
          </div>
        </section>
      ))}

      <section className="bg-night text-paper">
        <div className="shell grid gap-y-[var(--space-xl)] py-[var(--space-3xl)] lg:grid-cols-12 lg:items-center lg:gap-x-[var(--gap-columns)]">
          <div className="lg:col-span-7">
            <h2 className="section-head text-paper">{GUIDE_CLOSING.title}</h2>
            <p className="mt-[var(--space-md)] max-w-[56ch] text-paper/85">{GUIDE_CLOSING.text}</p>
            <p className="mt-[var(--space-xl)] font-semibold text-paper">Želite vodič u PDF-u, s checklistom i planom dana za štampu?</p>
            <GuideForm {...formProps} tone="ink" />
          </div>
          <div className="lg:col-span-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={GUIDE_CLOSING.photo.src} alt={GUIDE_CLOSING.photo.alt} loading="lazy" className="aspect-[4/5] w-full rounded-[var(--radius-image)] object-cover" />
          </div>
        </div>
      </section>

      <SiteFooter locale={locale as Locale} />
    </main>
  );
}
