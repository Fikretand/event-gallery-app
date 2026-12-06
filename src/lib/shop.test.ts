import { describe, expect, it } from "vitest";

import {
  cardPlacement,
  orderTotal,
  readDelivery,
  edgeColor,
  gallerySlides,
  withModelSlide,
  formatKm,
  isOrderCardKey,
  isShopImageKey,
  marginPercent,
  parseMoney,
  parseQuantity,
  stockChangeForStatus,
  unitCost,
  unitMargin,
} from "@/lib/shop-shared";
import { parsePrintSizeCm } from "@/lib/shop-print";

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
    expect(formatKm(15.2)).toBe("15,20 KM");
    expect(formatKm(1234.5)).toBe("1.234,50 KM");
    expect(formatKm(12)).toBe("12,00 KM");
  });
});

describe("cardPlacement", () => {
  it("keeps the card inside the photo", () => {
    expect(cardPlacement({ card_x: 25, card_y: 12, card_w: 50 })).toEqual({ left: 25, top: 12, width: 50, height: 70.73 });
    expect(cardPlacement({ card_x: 90, card_y: 5, card_w: 40 })).toEqual({ left: 60, top: 5, width: 40, height: 56.58 });
    expect(cardPlacement({ card_x: 30, card_y: 14, card_w: 44, card_h: 68 })).toEqual({ left: 30, top: 14, width: 44, height: 68 });
    expect(cardPlacement({ card_x: 30, card_y: 60, card_w: 44, card_h: 68 }).height).toBe(40);
  });
});

describe("isOrderCardKey", () => {
  it("only accepts the order's own folder", () => {
    expect(isOrderCardKey(`shop-orders/${id}/card.png`, id)).toBe(true);
    expect(isOrderCardKey(`shop-orders/${id}/card.png`, "other")).toBe(false);
    expect(isOrderCardKey(`shop/${id}/card.png`, id)).toBe(false);
  });
});

describe("parsePrintSizeCm", () => {
  it("reads sizes the way they are typed", () => {
    expect(parsePrintSizeCm("10 × 15 cm")).toEqual({ width: 10, height: 15 });
    expect(parsePrintSizeCm("15x10")).toEqual({ width: 10, height: 15 });
    expect(parsePrintSizeCm("10,5 x 14.8 cm")).toEqual({ width: 10.5, height: 14.8 });
    expect(parsePrintSizeCm("A6")).toEqual({ width: 10.5, height: 14.8 });
  });

  it("falls back for anything else", () => {
    expect(parsePrintSizeCm("velika")).toBeNull();
    expect(parsePrintSizeCm("1 x 1 cm")).toBeNull();
    expect(parsePrintSizeCm(null)).toBeNull();
  });
});

describe("gallerySlides", () => {
  it("puts the card photo second when there are extra photos", () => {
    expect(gallerySlides("main", ["design", "sizes"])).toEqual({ slides: ["design", "main", "sizes"], cardSlide: 1 });
    expect(gallerySlides("main", [])).toEqual({ slides: ["main"], cardSlide: 0 });
    expect(gallerySlides(null, ["a"])).toEqual({ slides: ["a"], cardSlide: -1 });
  });
});

describe("withModelSlide", () => {
  it("puts the 3D model second and keeps pointing at the card photo", () => {
    expect(withModelSlide(gallerySlides("main", ["design", "sizes"]), "3d")).toEqual({
      slides: ["design", "3d", "main", "sizes"],
      cardSlide: 2,
    });
    expect(withModelSlide(gallerySlides("main", []), "3d")).toEqual({ slides: ["main", "3d"], cardSlide: 0 });
    expect(withModelSlide({ slides: [], cardSlide: -1 }, "3d")).toEqual({ slides: ["3d"], cardSlide: -1 });
    expect(withModelSlide(gallerySlides("main", ["design"]), null)).toEqual({ slides: ["design", "main"], cardSlide: 1 });
  });
});

describe("edgeColor", () => {
  it("averages the border, not the middle", () => {
    const w = 20, h = 30, px = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const edge = x < 4 || y < 4 || x >= w - 4 || y >= h - 4;
      px.set(edge ? [0x2f, 0x4a, 0x3c, 255] : [255, 255, 255, 255], o);
    }
    expect(edgeColor(px, w, h)).toBe("#2f4a3c");
  });

  it("falls back to card paper when everything is transparent", () => {
    expect(edgeColor(new Uint8Array(4 * 4 * 4), 4, 4)).toBe("#f7f2ea");
  });
});

describe("orderTotal", () => {
  it("adds delivery to the pieces", () => {
    expect(orderTotal({ unit_price: 8, quantity: 3, shipping_fee: 12 })).toBe(36);
    expect(orderTotal({ unit_price: 1.5, quantity: 3 })).toBe(4.5);
  });
});

describe("readDelivery", () => {
  const ok = { name: "Amina Hodžić", phone: "061 123 456", address: "Ferhadija 12", city: "Sarajevo", postal: "71000" };
  it("accepts a full address and tidies spaces", () => {
    expect(readDelivery({ ...ok, name: "  Amina   Hodžić " }).value?.name).toBe("Amina Hodžić");
    expect(readDelivery({ ...ok, postal: "" }).value?.postal).toBe("");
  });
  it("names the first missing field", () => {
    expect(readDelivery({ ...ok, name: "" }).missing).toBe("name");
    expect(readDelivery({ ...ok, phone: "06" }).missing).toBe("phone");
    expect(readDelivery({ ...ok, address: "" }).missing).toBe("address");
    expect(readDelivery({ ...ok, city: " " }).missing).toBe("city");
  });
});
