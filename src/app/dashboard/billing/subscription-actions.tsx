"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";

export type SubscriptionActionStrings = {
  cancel: string;
  cancelTitle: string;
  cancelBody: string;
  cancelConfirm: string;
  keep: string;
  resume: string;
  canceled: string;
  resumed: string;
  failed: string;
  working: string;
};

/**
 * Cancel at period end, or resume, without leaving confetti.ba
 * (POST /api/billing/cancel). The page re-reads Whop afterwards.
 */
export function SubscriptionActions({ canceling, strings }: { canceling: boolean; strings: SubscriptionActionStrings }) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function send(resume: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume }),
      });
      if (!response.ok) throw new Error(String(response.status));
      setMessage({ tone: "ok", text: resume ? strings.resumed : strings.canceled });
      router.refresh();
    } catch {
      setMessage({ tone: "error", text: strings.failed });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 grid gap-2">
      <div>
        {canceling ? (
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} aria-busy={busy} onClick={() => send(true)}>
            {busy ? strings.working : strings.resume}
          </button>
        ) : (
          <button type="button" className="btn btn-danger-quiet btn-sm" disabled={busy} aria-busy={busy} onClick={() => setConfirmOpen(true)}>
            {busy ? strings.working : strings.cancel}
          </button>
        )}
      </div>
      {message ? (
        <p role={message.tone === "error" ? "alert" : "status"} className={`notice ${message.tone === "error" ? "notice-error" : "notice-success"}`}>
          {message.text}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirmOpen}
        title={strings.cancelTitle}
        body={strings.cancelBody}
        confirmLabel={strings.cancelConfirm}
        cancelLabel={strings.keep}
        onConfirm={() => {
          setConfirmOpen(false);
          void send(false);
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
