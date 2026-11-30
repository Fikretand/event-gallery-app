"use client";

import { useState, useTransition } from "react";

import { deleteShopProductAction, setShopOrderStatusAction, setShopProductActiveAction } from "@/lib/shop-actions";
import { ORDER_STATUSES, ORDER_STATUS_LABELS, type ShopOrderStatus } from "@/lib/shop-shared";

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
