import { describe, expect, it } from "vitest";

import { pickCard, readSavedCard } from "@/lib/qr-card-editor/saved-card";

const server = { presetId: "wedding-arch", canvas: { objects: ["s"] }, savedAt: 2_000 };

describe("pickCard", () => {
  it("takes the newer copy", () => {
    expect(pickCard({ presetId: "a", canvas: { objects: ["l"] }, savedAt: 3_000 }, server)?.source).toBe("local");
    expect(pickCard({ presetId: "a", canvas: { objects: ["l"] }, savedAt: 1_000 }, server)?.source).toBe("server");
  });

  it("treats an old undated local draft as older than a saved card", () => {
    expect(pickCard({ presetId: "a", canvas: { objects: ["l"] } }, server)?.source).toBe("server");
  });

  it("uses whichever exists", () => {
    expect(pickCard(null, server)?.canvas).toEqual({ objects: ["s"] });
    expect(pickCard({ presetId: "a", canvas: { objects: ["l"] } }, null)?.source).toBe("local");
    expect(pickCard(null, null)).toBeNull();
  });
});

describe("readSavedCard", () => {
  it("reads a stored card and ignores junk", () => {
    expect(readSavedCard({ presetId: "x", canvas: { objects: [] } }, "2026-12-02T20:00:00Z")?.savedAt).toBe(Date.UTC(2026, 11, 2, 20));
    expect(readSavedCard({ presetId: "x" }, "2026-12-02T20:00:00Z")).toBeNull();
    expect(readSavedCard(null, null)).toBeNull();
    expect(readSavedCard({ canvas: { objects: [] } }, null)).toBeNull();
  });
});
