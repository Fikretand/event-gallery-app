import { describe, expect, it } from "vitest";

import {
  formatKm,
  isShopImageKey,
  marginPercent,
  parseMoney,
  parseQuantity,
  stockChangeForStatus,
  unitCost,
  unitMargin,
} from "@/lib/shop-shared";

const id = "3f2a9c1e-1111-4222-8333-944455556666";

describe("parseMoney", () => {
  it("reads the ways people type amounts", () => {
    expect(parseMoney("15,20")).toBe(15.2);
    expect(parseMoney("15.20")).toBe(15.2);
    expect(parseMoney("1.234,50")).toBe(1234.5);
    expect(parseMoney("1,234.50")).toBe(1234.5);
    expect(parseMoney("225,10 KM")).toBe(225.1);
    expect(parseMoney("7")).toBe(7);
  });

  it("refuses what is not an amount", () => {
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("-3")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("1,2,3")).toBeNull();
  });
});

describe("parseQuantity", () => {
  it("takes whole non-negative numbers only", () => {
    expect(parseQuantity("26")).toBe(26);
    expect(parseQuantity("0")).toBe(0);
    expect(parseQuantity("2.5")).toBeNull();
    expect(parseQuantity("-1")).toBeNull();
    expect(parseQuantity("")).toBeNull();
  });
});

describe("unit cost and margin", () => {
  // 2 packs of 26 card holders for 15,20 KM in total.
  const product = { total_paid: 15.2, purchased_quantity: 52, sale_price: 1.5 };

  it("splits the total over the pieces", () => {
    expect(unitCost(product)).toBe(0.29);
    expect(unitMargin(product)).toBe(1.21);
    expect(marginPercent(product)).toBe(81);
  });

  it("does not divide by zero", () => {
    expect(unitCost({ total_paid: 10, purchased_quantity: 0 })).toBe(0);
    expect(marginPercent({ total_paid: 10, purchased_quantity: 5, sale_price: 0 })).toBeNull();
  });
});

describe("stockChangeForStatus", () => {
  it("takes stock on confirm and gives it back on cancel", () => {
    expect(stockChangeForStatus({ quantity: 3, stock_reserved: false }, "confirmed")).toEqual({ delta: -3, reserved: true });
    expect(stockChangeForStatus({ quantity: 3, stock_reserved: true }, "delivered")).toEqual({ delta: 0, reserved: true });
    expect(stockChangeForStatus({ quantity: 3, stock_reserved: true }, "cancelled")).toEqual({ delta: 3, reserved: false });
    expect(stockChangeForStatus({ quantity: 3, stock_reserved: false }, "delivered")).toEqual({ delta: -3, reserved: true });
    expect(stockChangeForStatus({ quantity: 3, stock_reserved: false }, "cancelled")).toEqual({ delta: 0, reserved: false });
    expect(stockChangeForStatus({ quantity: 3, stock_reserved: true }, "new")).toEqual({ delta: 3, reserved: false });
  });
});

describe("isShopImageKey", () => {
  it("only accepts this product's own folder", () => {
    expect(isShopImageKey(`shop/${id}/a.webp`, id)).toBe(true);
    expect(isShopImageKey(`shop/${id}/../x.webp`, id)).toBe(false);
    expect(isShopImageKey(`partners/${id}/a.webp`, id)).toBe(false);
    expect(isShopImageKey(null, id)).toBe(false);
  });
});

describe("formatKm", () => {
  it("uses a decimal comma", () => {
    expect(formatKm(15.2)).toMatch(/^15,20\sKM$/);
  });
});
