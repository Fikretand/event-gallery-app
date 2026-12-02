"use client";

import { useState, useTransition } from "react";

import {
  deleteShopOrderAction,
  deleteShopProductAction,
  setShopOrderStatusAction,
  setShopProductActiveAction,
  updateShopOrderAction,
} from "@/lib/shop-actions";
import { ORDER_STATUSES, ORDER_STATUS_LABELS, formatKm, roundMoney, type ShopOrderStatus } from "@/lib/shop-shared";

function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<void>) =>
    startTransition(async () => {
      setError(null);
      try {
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      }
    });
  return { pending, error, run };
}

export function ProductRowActions({ productId, active }: { productId: string; active: boolean }) {
  const { pending, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => setShopProductActiveAction(productId, !active))}
        className="btn btn-sm btn-secondary"
      >
        {active ? "Hide" : "Show"}
      </button>
      {confirming ? (
        <>
          <button type="button" disabled={pending} onClick={() => run(() => deleteShopProductAction(productId))} className="btn btn-sm btn-danger">
            Delete for good
          </button>
          <button type="button" disabled={pending} onClick={() => setConfirming(false)} className="btn btn-sm btn-quiet">
            Cancel
          </button>
        </>
      ) : (
        <button type="button" disabled={pending} onClick={() => setConfirming(true)} className="btn btn-sm btn-danger-quiet">
          Delete
        </button>
      )}
      {error ? <span role="alert" className="text-sm text-error">{error}</span> : null}
    </div>
  );
}

export function OrderStatusSelect({ orderId, status }: { orderId: string; status: ShopOrderStatus }) {
  const { pending, error, run } = useAction();

  return (
    <div className="flex flex-col gap-1">
      <select
        aria-label="Order status"
        value={status}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as ShopOrderStatus;
          run(() => setShopOrderStatusAction(orderId, next));
        }}
        className="field h-9 min-w-36 py-0 text-sm"
      >
        {ORDER_STATUSES.map((value) => (
          <option key={value} value={value}>
            {ORDER_STATUS_LABELS[value]}
          </option>
        ))}
      </select>
      {error ? <span role="alert" className="max-w-56 text-xs text-error">{error}</span> : null}
    </div>
  );
}

/** "15.2" → "15,20" for an amount field. */
function amountText(value: number) {
  return roundMoney(value).toFixed(2).replace(".", ",");
}

/**
 * Everything the admin does with one order: status, mark done, edit pieces /
 * price / note, delete. Deleting gives held pieces back to stock.
 */
export function OrderControls({
  order,
}: {
  order: { id: string; status: ShopOrderStatus; quantity: number; unit_price: number; note: string | null };
}) {
  const { pending, error, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [quantity, setQuantity] = useState(String(order.quantity));
  const [unitPrice, setUnitPrice] = useState(amountText(order.unit_price));
  const [note, setNote] = useState(order.note ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const done = order.status === "delivered" || order.status === "cancelled";

  const save = () =>
    run(async () => {
      setFormError(null);
      const result = await updateShopOrderAction(order.id, { quantity, unitPrice, note });
      if (result.error) setFormError(result.error);
      else setEditing(false);
    });

  return (
    <div className="flex flex-col gap-2 lg:items-end">
      <div className="flex flex-wrap items-center gap-2">
        {!done ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => setShopOrderStatusAction(order.id, "delivered"))}
            className="btn btn-sm btn-primary"
          >
            Mark done
          </button>
        ) : null}
        <OrderStatusSelect orderId={order.id} status={order.status} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => setEditing((open) => !open)} className="btn btn-sm btn-secondary">
          {editing ? "Close" : "Edit"}
        </button>
        {confirmingDelete ? (
          <>
            <button type="button" disabled={pending} onClick={() => run(() => deleteShopOrderAction(order.id))} className="btn btn-sm btn-danger">
              Delete for good
            </button>
            <button type="button" disabled={pending} onClick={() => setConfirmingDelete(false)} className="btn btn-sm btn-quiet">
              Cancel
            </button>
          </>
        ) : (
          <button type="button" disabled={pending} onClick={() => setConfirmingDelete(true)} className="btn btn-sm btn-danger-quiet">
            Delete
          </button>
        )}
      </div>
      {editing ? (
        <div className="well w-full max-w-sm space-y-3 p-4 text-left">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="field-label">Pieces</span>
              <input inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="field num" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="field-label">Price per piece (KM)</span>
              <input inputMode="decimal" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="field num" />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="field-label">Note</span>
            <textarea rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} className="field min-h-16 py-2.5" />
          </label>
          <p className="meta">
            Total {formatKm(Number(quantity) * Number(unitPrice.replace(",", ".")) || 0)}
          </p>
          {formError ? <p role="alert" className="text-sm text-error">{formError}</p> : null}
          <button type="button" disabled={pending} onClick={save} className="btn btn-sm btn-primary">
            {pending ? "Saving…" : "Save order"}
          </button>
        </div>
      ) : null}
      {error ? <span role="alert" className="max-w-64 text-sm text-error">{error}</span> : null}
    </div>
  );
}
