"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useEventCard } from "@/components/use-event-card";
import type { Dict } from "@/lib/i18n/index";
import { VISIBLE_PRESETS } from "@/lib/qr-card-editor/presets";
import { downloadCardPdf, renderCardImage, triggerDownload, type CardContext } from "@/lib/qr-card-editor/render";
import type { SavedCard } from "@/lib/qr-card-editor/saved-card";

type Strings = Dict["dashboard"]["qrCard"]["page"];

/**
 * The card as it stands (this browser's draft or the card saved to the
 * account, whichever is newer, else the first template), with downloads, the
 * templates, the way into the editor, and, for paying accounts, the way to
 * see it on a stand.
 */
export function QrCardOverview({
  slug,
  card,
  savedCard,
  plainQrDataUrl,
  uploadUrl,
  editorHref,
  standsHref,
  strings: s,
  qrHint,
}: {
  slug: string;
  card: CardContext;
  savedCard: SavedCard | null;
  plainQrDataUrl: string;
  uploadUrl: string;
  editorHref: string;
  /** The stands page, when this account can order stands and some are for sale. */
  standsHref?: string | null;
  strings: Strings;
  qrHint: string;
}) {
  const router = useRouter();
  const { preview, source, failed: previewFailed, render } = useEventCard(slug, card, savedCard);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"pdf" | "png" | null>(null);
  const [failed, setFailed] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<string | null>(null);
  const edited = source === "local" || source === "server";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const preset of VISIBLE_PRESETS) {
        if (cancelled) return;
        try {
          const url = await renderCardImage({ preset }, card, 0.16);
          if (!cancelled) setThumbs((current) => ({ ...current, [preset.id]: url }));
        } catch {
          // The name alone still works as a choice.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  async function download(kind: "pdf" | "png") {
    setFailed(false);
    setBusy(kind);
    try {
      const full = await render(2);
      if (kind === "png") triggerDownload(full, `confetti-${slug}-kartica.png`);
      else await downloadCardPdf(full, `confetti-${slug}-kartica.pdf`);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }

  const goToTemplate = (id: string) => router.push(`${editorHref}?template=${encodeURIComponent(id)}`);

  function openTemplate(id: string) {
    if (edited) setPendingTemplate(id);
    else goToTemplate(id);
  }

  const secondary =
    "btn btn-sm btn-secondary";

  return (
    <>
      <section className="border-t border-rule pt-[var(--space-lg)] first:border-t-0 first:pt-0">
        <div className="grid gap-6 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)] md:items-start">
          <div className="mx-auto w-full max-w-[260px]">
            <div className="aspect-[1240/1754] overflow-hidden rounded-[var(--radius-inner)] border border-rule bg-paper-2">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt={s.yourCard} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted">{s.loading}</div>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <h2 className="app-section-title text-ink">{s.title}</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-ink-2">{s.body}</p>
            <p className="mt-4 rounded-[var(--radius-inner)] bg-paper-2/65 px-4 py-3 text-sm leading-6 text-ink-2">
              <span className="font-semibold text-ink">{s.yourCard}: </span>
              {source === "server" ? s.savedNote : edited ? s.draftNote : s.defaultNote}
            </p>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Link
                href={editorHref}
                className="btn btn-sm btn-primary"
              >
                {s.edit}
              </Link>
              <button type="button" onClick={() => void download("pdf")} disabled={busy !== null} className={secondary}>
                {busy === "pdf" ? s.preparing : s.downloadPdf}
              </button>
              <button type="button" onClick={() => void download("png")} disabled={busy !== null} className={secondary}>
                {busy === "png" ? s.preparing : s.downloadPng}
              </button>
            </div>
            {failed || previewFailed ? <p className="mt-3 text-sm text-error">{s.failed}</p> : null}
            {standsHref ? (
              <div className="well mt-5 flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-ink">{s.standsTitle}</p>
                  <p className="mt-0.5 text-sm text-ink-2">{s.standsBody}</p>
                </div>
                <Link href={standsHref} className="btn btn-primary shrink-0">
                  {s.standsCta}
                </Link>
              </div>
            ) : null}
            <p className="mt-4 text-sm leading-6 text-ink-2">{qrHint}</p>
          </div>
        </div>
      </section>

      <section className="border-t border-rule pt-[var(--space-lg)] first:border-t-0 first:pt-0">
        <h3 className="app-section-title text-ink">{s.templatesTitle}</h3>
        <p className="mt-1.5 text-sm leading-6 text-ink-2">{s.templatesBody}</p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {VISIBLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => openTemplate(preset.id)}
              className="group text-left"
            >
              <span className="block aspect-[1240/1754] overflow-hidden rounded-[var(--radius-inner)] border border-rule bg-paper-2 transition-colors duration-[var(--dur-micro)] group-hover:border-ink-2">
                {thumbs[preset.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbs[preset.id]} alt="" className="h-full w-full object-cover" />
                ) : null}
              </span>
              <span className="mt-1.5 block truncate text-sm font-medium text-ink-2">{preset.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="border-t border-rule pt-[var(--space-lg)] first:border-t-0 first:pt-0">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={plainQrDataUrl} alt="" className="h-28 w-28 shrink-0 rounded-[var(--radius-inner)] border border-rule bg-card p-1.5" />
          <div className="min-w-0">
            <h3 className="font-semibold text-ink">{s.plainQr}</h3>
            <p className="mt-1 text-sm leading-6 text-ink-2">{s.plainQrBody}</p>
            <p className="mt-1 truncate font-mono text-xs text-muted">{uploadUrl}</p>
            <button
              type="button"
              onClick={() => triggerDownload(plainQrDataUrl, `confetti-${slug}-qr.png`)}
              className={`${secondary} mt-3`}
            >
              {s.downloadPng}
            </button>
          </div>
        </div>
      </section>
      <ConfirmDialog
        open={pendingTemplate !== null}
        title={s.replaceTitle}
        body={s.replaceConfirm}
        confirmLabel={s.replaceGo}
        cancelLabel={s.replaceCancel}
        onCancel={() => setPendingTemplate(null)}
        onConfirm={() => {
          const id = pendingTemplate;
          setPendingTemplate(null);
          if (id) goToTemplate(id);
        }}
      />
    </>
  );
}
