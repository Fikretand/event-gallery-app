"use client";

import Link from "next/link";
import { useActionState, useEffect, useId } from "react";

import { track } from "@/lib/analytics";
import type { Locale } from "@/lib/i18n/index";
import { captureGuideAction, type GuideCaptureState } from "@/lib/lead-actions";

/** The wording of the marketing box is stored with the lead, so keep it here, in one place. */
export const GUIDE_MARKETING_CONSENT =
  "Želim i dva kratka savjeta za vjenčanje i, pred vjenčanje, kod za popust na Confetti galeriju. Najviše šest mailova, odjava jednim klikom u svakom.";

/**
 * The guide form: an email (needed to send the guide), the wedding month
 * (optional, it times the offer) and a separate, unticked marketing box.
 * Without the box the person gets the guide and nothing else.
 */
export function GuideForm({
  locale,
  months,
  utm,
  pdfHref,
  privacyHref,
  tone = "paper",
}: {
  locale: Locale;
  months: { value: string; label: string }[];
  utm: Record<"utm_source" | "utm_medium" | "utm_campaign", string>;
  pdfHref: string;
  privacyHref: string;
  tone?: "paper" | "ink";
}) {
  const [state, action, pending] = useActionState(captureGuideAction.bind(null, locale), { status: "idle" } as GuideCaptureState);
  const id = useId();
  const onInk = tone === "ink";
  const soft = onInk ? "text-paper/80" : "text-ink-2";

  useEffect(() => {
    if (state.status === "sent") track("generate_lead", { source: utm.utm_source || "vodic" });
  }, [state.status, utm.utm_source]);

  if (state.status === "sent" || state.status === "existing") {
    return (
      <div role="status" className={onInk ? "mt-[var(--space-lg)] max-w-xl" : "card mt-[var(--space-lg)] max-w-xl p-[var(--space-lg)]"}>
        <p className={`title ${onInk ? "text-paper" : "text-ink"}`}>Vodič je na putu</p>
        <p className={`mt-2 ${soft}`}>
          {state.email ? `Poslali smo ga na ${state.email}. ` : ""}
          Ako ga ne vidite za par minuta, pogledajte Promocije ili Spam.
          {state.marketing ? " Uskoro stižu i dva kratka savjeta, a pred vjenčanje poklon." : ""}
        </p>
        <a href={pdfHref} className={`btn ${onInk ? "btn-ink" : "btn-secondary"} mt-[var(--space-md)]`} download>
          Preuzmi PDF odmah
        </a>
      </div>
    );
  }

  const error =
    state.status === "error"
      ? {
          email: "Upišite ispravnu email adresu.",
          month: "Izaberite mjesec s liste.",
          rate: "Previše pokušaja s ove adrese. Pokušajte za sat vremena.",
          generic: "Nešto nije u redu na našoj strani. Pokušajte ponovo za minutu.",
        }[state.error]
      : null;
  const label = `field-label ${onInk ? "text-paper" : ""}`;

  return (
    <form action={action} className="mt-[var(--space-lg)] max-w-xl space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-email`} className={label}>
            Email adresa
          </label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder="vasa@adresa.ba"
            aria-invalid={state.status === "error" && state.error === "email"}
            className="field min-w-0"
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-month`} className={label}>
            Mjesec vjenčanja
          </label>
          <select
            id={`${id}-month`}
            name="month"
            defaultValue=""
            aria-invalid={state.status === "error" && state.error === "month"}
            className="field min-w-0"
          >
            <option value="">Još ne znamo</option>
            {months.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className={onInk ? "flex items-start gap-3 py-1" : "check-row items-start"}>
        <input type="checkbox" name="marketing" className="mt-1 size-4 shrink-0" />
        <span className={`text-sm ${soft}`}>{GUIDE_MARKETING_CONSENT}</span>
      </label>
      <input type="hidden" name="consentText" value={GUIDE_MARKETING_CONSENT} />
      {Object.entries(utm).map(([key, value]) => (value ? <input key={key} type="hidden" name={key} value={value} /> : null))}
      {/* Left empty by people, filled by bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <button type="submit" disabled={pending} aria-busy={pending} className={`btn ${onInk ? "btn-ink" : "btn-primary"} w-full sm:w-auto`}>
        {pending ? "Šaljem…" : "Pošalji mi vodič"}
      </button>
      {error ? (
        <p role="alert" className={`text-sm font-medium ${onInk ? "text-paper" : "text-error"}`}>
          {error}
        </p>
      ) : null}
      <p className={`meta ${onInk ? "text-paper/70" : ""}`}>
        Adresu koristimo samo za ovo što ste izabrali.{" "}
        <Link href={privacyHref} className="underline underline-offset-2">
          Privatnost
        </Link>
      </p>
    </form>
  );
}
