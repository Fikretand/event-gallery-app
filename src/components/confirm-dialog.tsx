"use client";

import { useEffect, useRef } from "react";

/**
 * A small in-page confirmation, in place of the browser's own confirm() box
 * (which shows the site's address and cannot be styled). Uses <dialog>, so
 * Escape closes it and focus stays inside while it is open.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onCancel();
      }}
      aria-labelledby="confirm-dialog-title"
      className="m-auto w-[min(92vw,28rem)] rounded-[var(--radius-card)] border border-rule bg-card p-0 text-ink shadow-[var(--shadow-overlay)] backdrop:bg-ink/40"
    >
      <div className="p-6">
        <h2 id="confirm-dialog-title" className="title text-ink">
          {title}
        </h2>
        <p className="mt-2 text-ink-2">{body}</p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onCancel} className="btn btn-secondary">
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm} className="btn btn-primary" autoFocus>
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
