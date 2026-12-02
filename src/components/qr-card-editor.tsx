"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { ArrowLeftIcon } from "@/components/ui/icons";
import { CANVAS_BLACK, CANVAS_INK, CANVAS_PAPER, CANVAS_WHITE, GUIDE_COLOR, HANDLE_ACCENT, SWATCHES } from "@/lib/qr-card-editor/colors";
import type { Dict } from "@/lib/i18n/index";
import { CANVAS_HEIGHT, CANVAS_WIDTH, CARD_PRESETS, VISIBLE_PRESETS, type CardPreset } from "@/lib/qr-card-editor/presets";
import { pickCard, type SavedCard } from "@/lib/qr-card-editor/saved-card";
import { saveQrCardAction } from "@/lib/qr-card-actions";
import { computeSnap, snapAngle, type Box, type Guide } from "@/lib/qr-card-editor/snap";
import {
  buildPresetObject,
  clearDraft,
  downloadCardPdf,
  loadBrandFonts,
  loadFabric,
  readDraft,
  renderCardImage,
  triggerDownload,
  writeDraft,
  type CardContext,
  type FabricNs,
  type FO,
} from "@/lib/qr-card-editor/render";

const PRESET_COLORS = SWATCHES;

const FONT_OPTIONS = ["Playfair Display", "Jost", "Inter", "JetBrains Mono"] as const;

// Snapping distance on screen, in CSS pixels; converted to design pixels at
// the current zoom so it feels the same at 100% and at 400%.
const SNAP_SCREEN_PX = 7;
// Zoom is relative to "the whole card fits the screen" (1). The canvas keeps
// its full print-resolution backing store, so zooming only enlarges its CSS box
// inside a scrolling stage; export and object coordinates are untouched.
const ZOOM_MIN = 1;
const ZOOM_MAX = 4;
const ZOOM_STEP = 1.25;
const HISTORY_LIMIT = 60;
// A snapshot is the whole canvas serialized, and any image the user uploads
// lives inside it as a base64 data URL. Sixty snapshots taken after a 3 MB
// photo upload would retain hundreds of MB, so bound the stack by bytes too.
const HISTORY_MAX_BYTES = 24_000_000;

type Strings = Dict["dashboard"]["qrCard"]["editor"];

type Selected = {
  type: string;
  fill?: string;
  fontSize?: number;
  fontFamily?: string;
  fontStyle?: string;
  fontWeight?: number | string;
  text?: string;
  textAlign?: string;
};

/** One tool at a time on a phone, in a strip under the card — never over it. */
type Tool = "templates" | "shapes" | "text" | "color" | "font" | "size" | "align" | "layer";

export interface QrCardEditorProps {
  slug: string;
  eventTitle: string;
  eventDate: string | null;
  qrDataUrl: string;
  backHref: string;
  strings: Strings;
  /** Open with this template instead of the saved draft (chosen on the QR page). */
  initialTemplateId?: string;
  /** The card saved to the account ("Sačuvaj karticu"), if any. */
  savedCard?: SavedCard | null;
}

/** A rectangle or circle with neither a visible fill nor a visible outline. */
function isInvisibleShape(obj: FO) {
  if (obj.type !== "rect" && obj.type !== "circle") return false;
  const fill = obj.fill;
  const noFill = fill == null || fill === "" || fill === "transparent" || fill === "rgba(0,0,0,0)";
  const noStroke = !obj.stroke || !obj.strokeWidth;
  return noFill && noStroke;
}

function isTextbox(selected: Selected | null) {
  return selected?.type === "textbox";
}

export function QrCardEditor({
  slug,
  eventTitle,
  eventDate,
  qrDataUrl,
  backHref,
  strings: s,
  initialTemplateId,
  savedCard,
}: QrCardEditorProps) {
  const canvasElRef = useRef<HTMLCanvasElement>(null);
  const fabricRef = useRef<import("fabric").Canvas | null>(null);
  const fabricNsRef = useRef<FabricNs | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [status, setStatus] = useState<"loading" | "ready">("loading");
  const [activePresetId, setActivePresetId] = useState<string>(CARD_PRESETS[0].id);
  const activePresetIdRef = useRef<string>(CARD_PRESETS[0].id);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [busy, setBusy] = useState<"png" | "pdf" | null>(null);
  const [exportError, setExportError] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error" | "too_big">("idle");
  const [hist, setHist] = useState({ canUndo: false, canRedo: false });
  const [tool, setTool] = useState<Tool | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  // History + guide + autosave scratch state (refs so handlers stay stable).
  const historyRef = useRef<{ stack: string[]; index: number }>({ stack: [], index: -1 });
  const suspendHistoryRef = useRef(true); // suspended until the first paint settles
  // Smart guides for the drag in progress, the other objects' boxes (measured
  // once per drag), and the angle readout while rotating.
  const guidesRef = useRef<Guide[]>([]);
  const othersRef = useRef<{ target: FO; boxes: Box[] } | null>(null);
  const angleRef = useRef<{ angle: number; straight: boolean; box: Box } | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const textCommitTimerRef = useRef<number | null>(null);
  // CSS px per design px. The backing store is the full 1240×1754 design, shown
  // shrunk, so anything Fabric draws in design px — handles included — shrinks
  // with it. On a phone that made the handles about 3 px wide.
  const displayScaleRef = useRef(1);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  // The fitted CSS size of the card at zoom 1, and the function that applies
  // fit × zoom to the canvas; both are set up once Fabric has loaded.
  const fitSizeRef = useRef({ w: 0, h: 0 });
  const applySizeRef = useRef<(() => void) | null>(null);
  // Dragging an empty spot of a zoomed card moves the view instead of drawing a selection box.
  const panRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  // The event's name, date and QR code; fixed for the life of the editor.
  const ctxRef = useRef<CardContext>({ title: eventTitle, date: eventDate, qrDataUrl });

  function applyPresetId(id: string) {
    activePresetIdRef.current = id;
    setActivePresetId(id);
  }

  // ── Handles sized for the screen, not the print ────────────────────────────
  const styleControls = useCallback((obj: FO) => {
    const scale = displayScaleRef.current || 1;
    const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    obj.set({
      cornerSize: (coarse ? 15 : 11) / scale,
      touchCornerSize: 44 / scale,
      padding: (coarse ? 8 : 4) / scale,
      borderScaleFactor: 1.5 / scale,
      transparentCorners: false,
      cornerStyle: "circle",
      cornerColor: CANVAS_WHITE,
      cornerStrokeColor: HANDLE_ACCENT,
      borderColor: HANDLE_ACCENT,
    });
    const rotate = (obj as unknown as { controls?: Record<string, { offsetY?: number }> }).controls?.mtr;
    if (rotate) rotate.offsetY = -(coarse ? 36 : 28) / scale;
    // On a phone, text is changed in the text tool; tapping into the canvas
    // text would pop the keyboard and shove the whole layout around.
    if (obj.type === "textbox") (obj as unknown as { editable: boolean }).editable = !coarse;
    // The templates carry card-sized frames drawn with no fill and no line —
    // invisible, yet they caught every click on an "empty" spot, so dragging
    // there moved an invisible frame instead of deselecting. Shapes that draw
    // nothing cannot be picked (and are not alignment targets).
    if (isInvisibleShape(obj)) {
      obj.set({ selectable: false, evented: false });
    }
  }, []);

  const styleAll = useCallback(() => {
    fabricRef.current?.getObjects().forEach(styleControls);
    fabricRef.current?.requestRenderAll();
  }, [styleControls]);

  const loadPreset = useCallback(async (preset: CardPreset) => {
    const canvas = fabricRef.current;
    const fabric = fabricNsRef.current;
    if (!canvas || !fabric) return;

    // Building a preset fires many object:added events — keep them out of the
    // undo history; the caller lays down a single baseline snapshot after.
    suspendHistoryRef.current = true;
    canvas.clear();
    canvas.backgroundColor = preset.background;
    for (const obj of preset.objects) {
      const built = await buildPresetObject(fabric, obj, ctxRef.current);
      if (built) canvas.add(built);
    }
    canvas.renderAll();
    suspendHistoryRef.current = false;
  }, []);

  // ── Autosave + history helpers ─────────────────────────────────────────────
  const scheduleSave = useCallback(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      const saved = writeDraft(slug, { presetId: activePresetIdRef.current, canvas: canvas.toJSON() });
      setSaveState((state) => (state === "saved" ? "idle" : state));
      // Only claim a draft exists when one really does. A failed save leaves
      // any previously stored draft intact, so never flip this back to false.
      if (saved) setHasDraft(true);
    }, 500);
  }, [slug]);

  const syncHist = useCallback(() => {
    const h = historyRef.current;
    setHist({ canUndo: h.index > 0, canRedo: h.index < h.stack.length - 1 });
  }, []);

  const pushBaseline = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    historyRef.current = { stack: [JSON.stringify(canvas.toJSON())], index: 0 };
    syncHist();
  }, [syncHist]);

  const recordHistory = useCallback(() => {
    if (suspendHistoryRef.current) return;
    const canvas = fabricRef.current;
    if (!canvas) return;
    const json = JSON.stringify(canvas.toJSON());
    const h = historyRef.current;
    h.stack = h.stack.slice(0, h.index + 1);
    if (h.stack[h.index] === json) return; // nothing actually changed
    h.stack.push(json);
    // Trim by count *and* by total bytes — see HISTORY_MAX_BYTES.
    let bytes = h.stack.reduce((sum, entry) => sum + entry.length, 0);
    while (h.stack.length > 1 && (h.stack.length > HISTORY_LIMIT || bytes > HISTORY_MAX_BYTES)) {
      bytes -= h.stack[0].length;
      h.stack.shift();
    }
    h.index = h.stack.length - 1;
    syncHist();
    scheduleSave();
  }, [syncHist, scheduleSave]);

  const restoreFromJson = useCallback(async (json: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    suspendHistoryRef.current = true;
    await canvas.loadFromJSON(json);
    canvas.requestRenderAll();
    suspendHistoryRef.current = false;
  }, []);

  const undo = useCallback(async () => {
    const h = historyRef.current;
    if (h.index <= 0) return;
    h.index -= 1;
    await restoreFromJson(h.stack[h.index]);
    syncHist();
    scheduleSave();
  }, [restoreFromJson, syncHist, scheduleSave]);

  const redo = useCallback(async () => {
    const h = historyRef.current;
    if (h.index >= h.stack.length - 1) return;
    h.index += 1;
    await restoreFromJson(h.stack[h.index]);
    syncHist();
    scheduleSave();
  }, [restoreFromJson, syncHist, scheduleSave]);

  // ── Smart guides (Canva-style) ─────────────────────────────────────────────
  const boxOf = useCallback((o: FO): Box => {
    o.setCoords();
    const r = o.getBoundingRect();
    return { left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + r.height };
  }, []);

  /** Snap a dragged object to the card's centre and to other objects' edges and centres. */
  const snapObject = useCallback(
    (target: FO) => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      if (othersRef.current?.target !== target) {
        // A multi-selection moves as one; its members are not targets for themselves.
        const members = new Set<FO>([target, ...((target as unknown as { getObjects?: () => FO[] }).getObjects?.() ?? [])]);
        othersRef.current = {
          target,
          boxes: canvas
            .getObjects()
            .filter((o) => !members.has(o) && o.visible !== false && o.evented !== false)
            .map(boxOf),
        };
      }
      const threshold = Math.max(3, SNAP_SCREEN_PX / (displayScaleRef.current || 1));
      const { dx, dy, guides } = computeSnap(
        boxOf(target),
        othersRef.current.boxes,
        { width: CANVAS_WIDTH, height: CANVAS_HEIGHT },
        threshold,
      );
      if (dx || dy) {
        target.set({ left: (target.left ?? 0) + dx, top: (target.top ?? 0) + dy });
        target.setCoords();
      }
      guidesRef.current = guides;
    },
    [boxOf],
  );

  /** Rotation snaps to straight (every 45°) and shows the angle while turning. */
  const snapRotation = useCallback(
    (target: FO) => {
      const { angle, snapped } = snapAngle(target.angle ?? 0);
      if (snapped && angle !== target.angle) {
        target.rotate(angle); // keeps the centre where it is
        target.setCoords();
      }
      angleRef.current = { angle: Math.round(angle), straight: snapped, box: boxOf(target) };
    },
    [boxOf],
  );

  const drawGuides = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    // Drawn on the main context inside after:render, so guides are repainted
    // every frame, never stick, and never become objects (history, export).
    const context = (canvas as unknown as { contextContainer?: CanvasRenderingContext2D }).contextContainer;
    if (!context) return;
    const guides = guidesRef.current;
    const angle = angleRef.current;
    if (!guides.length && !angle) return;
    const scale = displayScaleRef.current || 1;
    context.save();
    context.strokeStyle = GUIDE_COLOR;
    context.fillStyle = GUIDE_COLOR;
    context.lineWidth = 1.25 / scale;

    for (const g of guides) {
      context.setLineDash(g.kind === "page" ? [6 / scale, 4 / scale] : []);
      context.beginPath();
      if (g.axis === "x") {
        context.moveTo(g.pos, g.from);
        context.lineTo(g.pos, g.to);
      } else {
        context.moveTo(g.from, g.pos);
        context.lineTo(g.to, g.pos);
      }
      context.stroke();
      if (g.kind === "object") {
        // Small end marks, so it reads as "these two line up".
        const r = 2.5 / scale;
        for (const end of [g.from, g.to]) {
          context.beginPath();
          if (g.axis === "x") context.arc(g.pos, end, r, 0, Math.PI * 2);
          else context.arc(end, g.pos, r, 0, Math.PI * 2);
          context.fill();
        }
      }
    }

    if (angle) {
      const { box } = angle;
      const cx = (box.left + box.right) / 2;
      const cy = (box.top + box.bottom) / 2;
      if (angle.straight && angle.angle % 90 === 0) {
        // "Straight": a level line through the object.
        context.setLineDash([6 / scale, 4 / scale]);
        context.beginPath();
        context.moveTo(box.left - 30 / scale, cy);
        context.lineTo(box.right + 30 / scale, cy);
        context.stroke();
      }
      // Angle readout below the object, clear of the rotation handle on top.
      const label = `${angle.angle}°`;
      const font = 12 / scale;
      context.setLineDash([]);
      context.font = `600 ${font}px Inter, system-ui, sans-serif`;
      const w = context.measureText(label).width + 14 / scale;
      const h = 22 / scale;
      const x = cx - w / 2;
      const below = box.bottom + 14 / scale;
      const y = below + h <= CANVAS_HEIGHT ? below : Math.max(4 / scale, box.top - h - 44 / scale);
      context.fillStyle = angle.straight ? GUIDE_COLOR : CANVAS_INK;
      context.beginPath();
      context.roundRect(x, y, w, h, h / 2);
      context.fill();
      context.fillStyle = CANVAS_WHITE;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(label, cx, y + h / 2 + 0.5 / scale);
    }
    context.restore();
  }, []);

  const clearGuides = useCallback(() => {
    othersRef.current = null;
    if (!guidesRef.current.length && !angleRef.current) return;
    guidesRef.current = [];
    angleRef.current = null;
    fabricRef.current?.requestRenderAll();
  }, []);

  /**
   * Set the zoom and keep a point of the card where it was on screen: the
   * point under `anchor` (a finger, the cursor), or the centre of the view.
   * `fraction` pins an exact spot of the card instead — a pinch uses it so the
   * card also follows the fingers as they move.
   */
  const zoomTo = useCallback(
    (next: number, anchor?: { x: number; y: number }, fraction?: { x: number; y: number }) => {
      const stage = stageRef.current;
      const canvas = fabricRef.current;
      if (!stage || !canvas || !applySizeRef.current) return;
      const clamped = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next)) * 100) / 100;
      const stageRect = stage.getBoundingClientRect();
      const ax = anchor ? anchor.x : stageRect.left + stageRect.width / 2;
      const ay = anchor ? anchor.y : stageRect.top + stageRect.height / 2;
      const before = canvas.upperCanvasEl.getBoundingClientRect();
      const fx = fraction?.x ?? (ax - before.left) / before.width;
      const fy = fraction?.y ?? (ay - before.top) / before.height;

      if (clamped !== zoomRef.current) {
        zoomRef.current = clamped;
        setZoom(clamped);
        applySizeRef.current();
      }
      // Reading the rect forces layout, so the new size is already in place.
      const after = canvas.upperCanvasEl.getBoundingClientRect();
      stage.scrollLeft += after.left + fx * after.width - ax;
      stage.scrollTop += after.top + fy * after.height - ay;
    },
    [],
  );

  // ── Mount: load fonts + Fabric, create canvas, restore draft or preset ─────
  useEffect(() => {
    let cancelled = false;
    let canvas: import("fabric").Canvas | null = null;

    (async () => {
      await loadBrandFonts();
      const fabric = await loadFabric();
      if (cancelled || !canvasElRef.current) return;
      fabricNsRef.current = fabric;

      canvas = new fabric.Canvas(canvasElRef.current, {
        width: CANVAS_WIDTH,
        height: CANVAS_HEIGHT,
        backgroundColor: CANVAS_PAPER,
        preserveObjectStacking: true,
        // We supersample manually (full-design-resolution backing store scaled
        // down via CSS in fitToStage), so keep the backing store at exactly
        // the size we ask for instead of also multiplying by dpr.
        enableRetinaScaling: false,
        // A finger on the card should drag the object, not scroll the page.
        allowTouchScrolling: false,
      });
      fabricRef.current = canvas;

      const updateSelection = () => {
        const active = canvas?.getActiveObject() as (FO & Selected) | undefined;
        if (!active) {
          setSelected(null);
          return;
        }
        setSelected({
          type: active.type ?? "object",
          // Every Fabric object has a default fill, images included, but a fill
          // does nothing to a photo or the QR code — so no colour tool for them.
          fill: active.type !== "image" && typeof active.fill === "string" ? active.fill : undefined,
          fontSize: active.fontSize,
          fontFamily: active.fontFamily,
          fontStyle: active.fontStyle,
          fontWeight: active.fontWeight,
          text: (active as { text?: string }).text,
          textAlign: (active as { textAlign?: string }).textAlign,
        });
      };
      canvas.on("selection:created", updateSelection);
      canvas.on("selection:updated", updateSelection);
      canvas.on("selection:cleared", () => setSelected(null));

      // History triggers — a completed move/resize, or an add/remove. Every
      // added object (preset, undo, draft) also gets screen-sized handles.
      canvas.on("object:added", (e) => {
        const t = (e as { target?: FO }).target;
        if (t) styleControls(t);
        recordHistory();
      });
      canvas.on("object:modified", recordHistory);
      canvas.on("object:removed", recordHistory);

      // Smart guides while moving, straightening while rotating.
      canvas.on("object:moving", (e) => {
        const t = (e as { target?: FO | null }).target;
        if (t) snapObject(t);
      });
      canvas.on("object:rotating", (e) => {
        const t = (e as { target?: FO | null }).target;
        if (t) snapRotation(t);
      });
      canvas.on("after:render", drawGuides);

      // Moving around a zoomed card: drag an empty spot.
      const clientPoint = (e: Event) => {
        const touch = (e as TouchEvent).touches?.[0] ?? (e as TouchEvent).changedTouches?.[0];
        const point = (touch ?? e) as { clientX: number; clientY: number };
        return { x: point.clientX, y: point.clientY };
      };
      canvas.on("mouse:down", (opt) => {
        const stage = stageRef.current;
        if (!stage || zoomRef.current <= ZOOM_MIN || opt.target) return;
        const p = clientPoint(opt.e);
        panRef.current = { x: p.x, y: p.y, left: stage.scrollLeft, top: stage.scrollTop };
      });
      canvas.on("mouse:move", (opt) => {
        const pan = panRef.current;
        const stage = stageRef.current;
        if (!pan || !stage) return;
        const p = clientPoint(opt.e);
        stage.scrollLeft = pan.left - (p.x - pan.x);
        stage.scrollTop = pan.top - (p.y - pan.y);
      });
      canvas.on("mouse:up", () => {
        panRef.current = null;
        clearGuides();
      });

      // Keep the backing store at full design resolution and only shrink the
      // CSS box to fit the stage, so text and the QR stay crisp on every DPR.
      const fitToStage = () => {
        if (!canvas || !stageRef.current) return;
        const stage = stageRef.current.getBoundingClientRect();
        const margin = stage.width < 640 ? 20 : 40;
        // The same breathing room as padding around the card, so at zoom 1 it
        // fits exactly and nothing scrolls.
        stageRef.current.style.setProperty("--card-pad", `${margin / 2}px`);
        const availW = Math.max(160, stage.width - margin);
        const availH = Math.max(160, stage.height - margin);
        const aspect = CANVAS_WIDTH / CANVAS_HEIGHT;
        let displayH = availH;
        let displayW = displayH * aspect;
        if (displayW > availW) {
          displayW = availW;
          displayH = displayW / aspect;
        }
        canvas.setDimensions({ width: CANVAS_WIDTH, height: CANVAS_HEIGHT }, { backstoreOnly: true });
        fitSizeRef.current = { w: displayW, h: displayH };
        applySize();
      };

      // Fitted size × zoom. Handles are restyled so they stay finger-sized on
      // screen at any zoom, and the selection box is off while zoomed because
      // dragging empty space then moves the view.
      const applySize = () => {
        if (!canvas) return;
        const { w, h } = fitSizeRef.current;
        const z = zoomRef.current;
        canvas.setDimensions(
          { width: `${Math.round(w * z)}px`, height: `${Math.round(h * z)}px` },
          { cssOnly: true },
        );
        canvas.setZoom(1);
        canvas.selection = z <= ZOOM_MIN;
        displayScaleRef.current = (w * z) / CANVAS_WIDTH;
        styleAll();
      };
      applySizeRef.current = applySize;

      // A template chosen on the QR page wins; then a saved draft; then the first preset.
      const chosen = CARD_PRESETS.find((p) => p.id === initialTemplateId);
      const draft = chosen ? null : pickCard(readDraft(slug), savedCard);
      if (chosen) {
        applyPresetId(chosen.id);
        await loadPreset(chosen);
      } else if (draft?.canvas) {
        applyPresetId(draft.presetId ?? CARD_PRESETS[0].id);
        suspendHistoryRef.current = true;
        await canvas.loadFromJSON(draft.canvas as Parameters<typeof canvas.loadFromJSON>[0]);
        suspendHistoryRef.current = false;
        setHasDraft(true);
      } else {
        await loadPreset(CARD_PRESETS[0]);
      }
      fitToStage();
      pushBaseline();
      if (chosen) scheduleSave();

      const ro = new ResizeObserver(fitToStage);
      if (stageRef.current) ro.observe(stageRef.current);
      (canvas as unknown as { __ro?: ResizeObserver }).__ro = ro;

      // Pinch with two fingers, and Ctrl + wheel (which is also what a
      // trackpad pinch sends). Listening in the capture phase on the stage
      // stops a two-finger gesture before Fabric reads it as dragging an object.
      const stageEl = stageRef.current;
      let pinch: { dist: number; zoom: number; fx: number; fy: number } | null = null;
      const touchInfo = (e: TouchEvent) => {
        const [a, b] = [e.touches[0], e.touches[1]];
        return {
          dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
          center: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
        };
      };
      const onTouchStart = (e: TouchEvent) => {
        if (e.touches.length !== 2 || !canvas) return;
        e.preventDefault();
        e.stopPropagation();
        panRef.current = null;
        const { dist, center } = touchInfo(e);
        const rect = canvas.upperCanvasEl.getBoundingClientRect();
        pinch = {
          dist,
          zoom: zoomRef.current,
          fx: (center.x - rect.left) / rect.width,
          fy: (center.y - rect.top) / rect.height,
        };
      };
      const onTouchMove = (e: TouchEvent) => {
        if (!pinch || e.touches.length !== 2) return;
        e.preventDefault();
        e.stopPropagation();
        const { dist, center } = touchInfo(e);
        zoomTo(pinch.zoom * (dist / Math.max(1, pinch.dist)), center, { x: pinch.fx, y: pinch.fy });
      };
      const onTouchEnd = (e: TouchEvent) => {
        if (e.touches.length < 2) pinch = null;
      };
      const onWheel = (e: WheelEvent) => {
        if (!e.ctrlKey && !e.metaKey) return; // a plain wheel scrolls the zoomed card
        e.preventDefault();
        zoomTo(zoomRef.current * Math.exp(-e.deltaY * 0.01), { x: e.clientX, y: e.clientY });
      };
      if (stageEl) {
        stageEl.addEventListener("touchstart", onTouchStart, { capture: true, passive: false });
        stageEl.addEventListener("touchmove", onTouchMove, { capture: true, passive: false });
        stageEl.addEventListener("touchend", onTouchEnd, { capture: true });
        stageEl.addEventListener("touchcancel", onTouchEnd, { capture: true });
        stageEl.addEventListener("wheel", onWheel, { passive: false });
        (canvas as unknown as { __unlisten?: () => void }).__unlisten = () => {
          stageEl.removeEventListener("touchstart", onTouchStart, { capture: true });
          stageEl.removeEventListener("touchmove", onTouchMove, { capture: true });
          stageEl.removeEventListener("touchend", onTouchEnd, { capture: true });
          stageEl.removeEventListener("touchcancel", onTouchEnd, { capture: true });
          stageEl.removeEventListener("wheel", onWheel);
        };
      }

      setStatus("ready");

      // Template thumbnails, one at a time after the editor is usable.
      for (const preset of VISIBLE_PRESETS) {
        if (cancelled) return;
        try {
          const url = await renderCardImage({ preset }, ctxRef.current, 0.16);
          if (!cancelled) setThumbs((current) => ({ ...current, [preset.id]: url }));
        } catch {
          // A missing thumbnail leaves the name; the template still works.
        }
      }
    })();

    return () => {
      cancelled = true;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (textCommitTimerRef.current) window.clearTimeout(textCommitTimerRef.current);
      (canvas as unknown as { __ro?: ResizeObserver })?.__ro?.disconnect();
      (canvas as unknown as { __unlisten?: () => void })?.__unlisten?.();
      canvas?.dispose();
      fabricRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A property tool with nothing selected has nothing to act on.
  useEffect(() => {
    if (!selected && tool && tool !== "templates" && tool !== "shapes") setTool(null);
  }, [selected, tool]);

  // ── Keyboard shortcuts — Delete/Backspace remove, Esc deselect, ⌘/Ctrl+D
  //    duplicate, ⌘/Ctrl+Z undo, ⌘/Ctrl+Shift+Z (or Ctrl+Y) redo. Guarded so
  //    keystrokes while editing text pass through. ──
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const canvas = fabricRef.current;
      if (!canvas) return;
      const active = canvas.getActiveObject() as (FO & { isEditing?: boolean }) | null;
      if (active?.isEditing) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT" || target.tagName === "SELECT")) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && (e.key === "z" || e.key === "Z")) {
        e.preventDefault();
        if (e.shiftKey) void redo();
        else void undo();
      } else if (mod && (e.key === "y" || e.key === "Y")) {
        e.preventDefault();
        void redo();
      } else if (mod && (e.key === "d" || e.key === "D")) {
        e.preventDefault();
        void duplicateSelected();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (active) {
          e.preventDefault();
          deleteSelected();
        }
      } else if (e.key === "Escape") {
        canvas.discardActiveObject();
        canvas.requestRenderAll();
      } else if (!mod && (e.key === "+" || e.key === "=")) {
        e.preventDefault();
        zoomTo(zoomRef.current * ZOOM_STEP);
      } else if (!mod && (e.key === "-" || e.key === "_")) {
        e.preventDefault();
        zoomTo(zoomRef.current / ZOOM_STEP);
      } else if (!mod && e.key === "0") {
        e.preventDefault();
        zoomTo(ZOOM_MIN);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, zoomTo]);

  // ── Actions ─────────────────────────────────────────────────────────────────
  function activeObject() {
    return fabricRef.current?.getActiveObject() as (FO & { set: (p: Record<string, unknown>) => void }) | undefined;
  }

  async function switchPreset(id: string) {
    const preset = CARD_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    applyPresetId(id);
    await loadPreset(preset);
    pushBaseline();
    scheduleSave();
  }

  /** "Sačuvaj karticu": keep this card on the account (and in this browser). */
  async function saveCard() {
    const canvas = fabricRef.current;
    if (!canvas) return;
    setSaveState("saving");
    const card = { presetId: activePresetIdRef.current, canvas: canvas.toJSON() };
    writeDraft(slug, card);
    try {
      const result = await saveQrCardAction(slug, JSON.stringify(card));
      setSaveState(result.ok ? "saved" : result.error === "too_big" ? "too_big" : "error");
      if (result.ok) setHasDraft(true);
    } catch {
      setSaveState("error");
    }
  }

  async function resetToTemplate() {
    const preset = CARD_PRESETS.find((p) => p.id === activePresetIdRef.current) ?? CARD_PRESETS[0];
    await loadPreset(preset);
    pushBaseline();
    clearDraft(slug);
    setHasDraft(false);
  }

  async function addText() {
    const fabric = fabricNsRef.current;
    const canvas = fabricRef.current;
    if (!fabric || !canvas) return;
    await loadBrandFonts();
    const tb = new fabric.Textbox(s.newText, {
      left: CANVAS_WIDTH / 2 - 300,
      top: CANVAS_HEIGHT / 2 - 40,
      width: 600,
      originX: "left",
      originY: "top",
      fontFamily: "Inter",
      fontSize: 64,
      fill: CANVAS_INK,
      textAlign: "center",
    });
    canvas.add(tb);
    canvas.setActiveObject(tb);
    canvas.renderAll();
    setTool("text");
  }

  /**
   * Shape primitives. A line is a thin Rect rather than fabric.Line — it keeps
   * a sane bounding box when dragged/resized and matches how the presets
   * already build their rules.
   */
  function addShape(kind: "rect" | "circle" | "line") {
    const fabric = fabricNsRef.current;
    const canvas = fabricRef.current;
    if (!fabric || !canvas) return;

    const common = { fill: CANVAS_INK, originX: "left" as const, originY: "top" as const };
    let shape: import("fabric").FabricObject;
    if (kind === "circle") {
      const radius = 140;
      shape = new fabric.Circle({ ...common, radius, left: CANVAS_WIDTH / 2 - radius, top: CANVAS_HEIGHT / 2 - radius });
    } else if (kind === "line") {
      const width = 480;
      const height = 6;
      shape = new fabric.Rect({
        ...common,
        width,
        height,
        left: CANVAS_WIDTH / 2 - width / 2,
        top: CANVAS_HEIGHT / 2 - height / 2,
        strokeWidth: 0,
      });
    } else {
      const width = 400;
      const height = 260;
      shape = new fabric.Rect({
        ...common,
        width,
        height,
        rx: 12,
        ry: 12,
        left: CANVAS_WIDTH / 2 - width / 2,
        top: CANVAS_HEIGHT / 2 - height / 2,
        strokeWidth: 0,
      });
    }
    canvas.add(shape);
    canvas.setActiveObject(shape);
    canvas.requestRenderAll();
    setTool("color");
  }

  async function addImageFromFile(file: File) {
    const fabric = fabricNsRef.current;
    const canvas = fabricRef.current;
    if (!fabric || !canvas) return;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const img = await fabric.FabricImage.fromURL(dataUrl);
    const scale = Math.min((CANVAS_WIDTH * 0.7) / (img.width ?? 1), (CANVAS_HEIGHT * 0.5) / (img.height ?? 1));
    img.set({
      left: CANVAS_WIDTH / 2 - ((img.width ?? 0) * scale) / 2,
      top: CANVAS_HEIGHT / 2 - ((img.height ?? 0) * scale) / 2,
      scaleX: scale,
      scaleY: scale,
      originX: "left",
      originY: "top",
    });
    canvas.add(img);
    canvas.setActiveObject(img);
    canvas.renderAll();
    setTool(null);
  }

  function deleteSelected() {
    const canvas = fabricRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !active) return;
    canvas.remove(active);
    canvas.discardActiveObject();
    canvas.renderAll();
  }

  async function duplicateSelected() {
    const canvas = fabricRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !active) return;
    const clone = await active.clone();
    clone.set({ left: (active.left ?? 0) + 40, top: (active.top ?? 0) + 40 });
    canvas.add(clone);
    canvas.setActiveObject(clone);
    canvas.requestRenderAll();
  }

  function deselect() {
    recordHistory(); // no-op unless a live edit (text, size) is still uncommitted
    const canvas = fabricRef.current;
    canvas?.discardActiveObject();
    canvas?.requestRenderAll();
    setTool(null);
  }

  function centerHorizontally() {
    const canvas = fabricRef.current;
    const active = activeObject();
    if (!canvas || !active) return;
    const c = active.getCenterPoint();
    active.set({ left: (active.left ?? 0) + (CANVAS_WIDTH / 2 - c.x) });
    active.setCoords();
    canvas.requestRenderAll();
    recordHistory();
  }

  function bringForward() {
    const canvas = fabricRef.current;
    const active = canvas?.getActiveObject();
    if (canvas && active) {
      canvas.bringObjectForward(active);
      canvas.renderAll();
      recordHistory();
    }
  }

  function sendBackward() {
    const canvas = fabricRef.current;
    const active = canvas?.getActiveObject();
    if (canvas && active) {
      canvas.sendObjectBackwards(active);
      canvas.renderAll();
      recordHistory();
    }
  }

  /** Set one property on the selection; `commit` false while a slider or field is still moving. */
  function setProp(props: Record<string, unknown>, patch: Partial<Selected>, commit = true) {
    const canvas = fabricRef.current;
    const active = activeObject();
    if (!canvas || !active) return;
    active.set(props);
    active.setCoords();
    canvas.requestRenderAll();
    setSelected((prev) => (prev ? { ...prev, ...patch } : prev));
    if (commit) recordHistory();
  }

  function toggleItalic() {
    const next = selected?.fontStyle === "italic" ? "normal" : "italic";
    setProp({ fontStyle: next }, { fontStyle: next });
  }

  function toggleBold() {
    const current = selected?.fontWeight ?? "normal";
    const isBold = current === "bold" || Number(current) >= 600;
    const next = isBold ? "normal" : "bold";
    setProp({ fontWeight: next }, { fontWeight: next });
  }

  // Render at full design resolution with any pan/zoom neutralised; the 2×
  // multiplier gives A4 at ~300 DPI (2480×3508).
  function captureFullResPng(): string | null {
    const canvas = fabricRef.current;
    if (!canvas) return null;
    const savedVpt = canvas.viewportTransform ? ([...canvas.viewportTransform] as typeof canvas.viewportTransform) : null;
    try {
      canvas.discardActiveObject();
      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      return canvas.toDataURL({ format: "png", multiplier: 2, quality: 1 });
    } finally {
      if (savedVpt) canvas.setViewportTransform(savedVpt);
      canvas.requestRenderAll();
    }
  }

  async function exportAs(kind: "png" | "pdf") {
    setDownloadOpen(false);
    setExportError(false);
    setBusy(kind);
    try {
      const dataUrl = captureFullResPng();
      if (!dataUrl) return;
      if (kind === "png") triggerDownload(dataUrl, `confetti-${slug}-kartica.png`);
      else await downloadCardPdf(dataUrl, `confetti-${slug}-kartica.pdf`);
    } catch {
      setExportError(true);
    } finally {
      setBusy(null);
    }
  }

  // ── Panel bodies (shared by desktop rails and the phone tool strip) ─────────
  const sectionLabel = (text: string) => (
    <p className="mb-2 text-sm font-semibold text-white/70">{text}</p>
  );

  const templatesBody = (compact: boolean) => (
    <div>
      <div className={compact ? "flex gap-2 overflow-x-auto pb-1" : "grid grid-cols-2 gap-2"}>
        {VISIBLE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => void switchPreset(p.id)}
            className={`shrink-0 overflow-hidden rounded-[var(--radius-inner)] border text-left transition ${
              compact ? "w-[92px]" : ""
            } ${
              activePresetId === p.id
                ? "border-[var(--color-accent)] ring-2 ring-[var(--color-accent)]/40"
                : "border-white/10 hover:border-white/30"
            }`}
          >
            <span className="block aspect-[1240/1754] w-full bg-white/5">
              {thumbs[p.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumbs[p.id]} alt="" className="h-full w-full object-cover" />
              ) : null}
            </span>
            <span className="block truncate px-1.5 py-1 text-xs font-medium text-white/75">{p.name}</span>
          </button>
        ))}
      </div>
      {hasDraft ? (
        <button
          type="button"
          onClick={() => void resetToTemplate()}
          className="mt-3 block w-full rounded-[var(--radius-inner)] border border-white/10 bg-white/5 px-3 py-2 text-left text-xs font-medium text-white/70 transition hover:bg-white/10"
        >
          ↺ {s.resetTemplate}
        </button>
      ) : null}
    </div>
  );

  const shapesBody = (
    <div className="grid grid-cols-3 gap-2">
      {([
        { kind: "rect", label: s.rect, icon: <rect x="3.5" y="5" width="17" height="14" rx="2.5" /> },
        { kind: "circle", label: s.circle, icon: <circle cx="12" cy="12" r="7.5" /> },
        { kind: "line", label: s.line, icon: <path d="M4 12h16" /> },
      ] as const).map((shape) => (
        <button
          key={shape.kind}
          type="button"
          onClick={() => addShape(shape.kind)}
          className="flex flex-col items-center gap-1.5 rounded-[var(--radius-inner)] border border-white/10 bg-white/5 px-2 py-3 text-xs font-medium text-white/75 transition hover:bg-white/10 hover:text-white"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            {shape.icon}
          </svg>
          {shape.label}
        </button>
      ))}
    </div>
  );

  const textBody = (
    <textarea
      value={selected?.text ?? ""}
      rows={2}
      onChange={(e) => {
        setProp({ text: e.target.value }, { text: e.target.value }, false);
        // Typing is one undo step, and reaches the draft even if the field never loses focus.
        if (textCommitTimerRef.current) window.clearTimeout(textCommitTimerRef.current);
        textCommitTimerRef.current = window.setTimeout(() => recordHistory(), 600);
      }}
      onBlur={() => recordHistory()}
      className="w-full resize-y rounded-[var(--radius-inner)] border border-white/15 bg-white/5 px-3 py-2 text-base text-white focus:border-white/40 focus:outline-none"
    />
  );

  const colorBody = (
    <div>
      <div className="flex flex-wrap gap-2">
        {PRESET_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setProp({ fill: c }, { fill: c })}
            aria-label={c}
            className={`h-9 w-9 rounded-full border-2 transition ${
              selected?.fill === c ? "border-white" : "border-white/20 hover:border-white/50"
            }`}
            style={{ background: c }}
          />
        ))}
        <label
          className="relative flex h-9 cursor-pointer items-center gap-2 rounded-full border border-white/20 px-3 text-xs font-medium text-white/75"
          title={s.customColor}
        >
          <span className="h-4 w-4 rounded-full border border-white/30" style={{ background: selected?.fill ?? CANVAS_BLACK }} />
          {s.customColor}
          <input
            type="color"
            value={selected?.fill && selected.fill.startsWith("#") ? selected.fill : CANVAS_BLACK}
            onChange={(e) => setProp({ fill: e.target.value }, { fill: e.target.value })}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );

  const toggleClass = (on: boolean) =>
    `flex-1 rounded-[var(--radius-inner)] border px-2 py-2 text-sm transition ${
      on ? "border-white/40 bg-white/15 text-white" : "border-white/15 bg-white/5 text-white/70 hover:bg-white/10"
    }`;

  const fontBody = (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {FONT_OPTIONS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setProp({ fontFamily: f }, { fontFamily: f })}
            style={{ fontFamily: f }}
            className={toggleClass(selected?.fontFamily === f)}
          >
            {f}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={toggleBold}
          title={s.bold}
          aria-label={s.bold}
          className={`${toggleClass(selected?.fontWeight === "bold" || Number(selected?.fontWeight) >= 600)} font-bold`}
        >
          B
        </button>
        <button
          type="button"
          onClick={toggleItalic}
          title={s.italic}
          aria-label={s.italic}
          className={`${toggleClass(selected?.fontStyle === "italic")} font-serif italic`}
        >
          I
        </button>
      </div>
    </div>
  );

  const sizeBody = (
    <div className="flex items-center gap-3">
      <input
        type="range"
        min={12}
        max={220}
        value={Math.round(selected?.fontSize ?? 48)}
        onChange={(e) => setProp({ fontSize: Number(e.target.value) }, { fontSize: Number(e.target.value) }, false)}
        onPointerUp={() => recordHistory()}
        onKeyUp={() => recordHistory()}
        className="h-8 flex-1 accent-[var(--color-accent)]"
      />
      <span className="w-10 text-right text-sm font-semibold tabular-nums text-white/85">
        {Math.round(selected?.fontSize ?? 0)}
      </span>
    </div>
  );

  const alignBody = (
    <div className="flex gap-2">
      {([
        ["left", s.alignLeft],
        ["center", s.alignCenter],
        ["right", s.alignRight],
      ] as const).map(([value, label]) => (
        <button
          key={value}
          type="button"
          onClick={() => setProp({ textAlign: value }, { textAlign: value })}
          className={toggleClass(selected?.textAlign === value)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  const layerBody = (
    <div className="flex gap-2">
      <button type="button" onClick={bringForward} className={toggleClass(false)}>
        {s.forward}
      </button>
      <button type="button" onClick={sendBackward} className={toggleClass(false)}>
        {s.backward}
      </button>
    </div>
  );

  const typeLabel = !selected
    ? ""
    : selected.type === "textbox"
      ? s.textType
      : selected.type === "image"
        ? s.imageType
        : s.shapeType;

  // Desktop right rail: every property of the selection, stacked.
  const propsRail = !selected ? (
    <p className="text-xs leading-5 text-white/45">{s.selectHint}</p>
  ) : (
    <div className="space-y-5">
      <p className="text-xs text-white/55">{typeLabel}</p>
      {isTextbox(selected) ? (
        <div>
          {sectionLabel(s.editText)}
          {textBody}
        </div>
      ) : null}
      {selected.fill !== undefined ? (
        <div>
          {sectionLabel(s.color)}
          {colorBody}
        </div>
      ) : null}
      {isTextbox(selected) ? (
        <>
          <div>
            {sectionLabel(s.font)}
            {fontBody}
          </div>
          <div>
            {sectionLabel(s.size)}
            {sizeBody}
          </div>
          <div>
            {sectionLabel(s.align)}
            {alignBody}
          </div>
        </>
      ) : null}
      <div>
        {sectionLabel(s.layer)}
        {layerBody}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={centerHorizontally} className={toggleClass(false)}>
          {s.center}
        </button>
        <button type="button" onClick={() => void duplicateSelected()} className={toggleClass(false)}>
          {s.duplicate}
        </button>
      </div>
      <button
        type="button"
        onClick={deleteSelected}
        className="block w-full rounded-[var(--radius-inner)] border border-red-400/30 bg-red-500/10 px-2 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/20"
      >
        {s.delete}
      </button>
    </div>
  );

  // Phone: the open tool's panel, shown between the card and the tool strip.
  const toolPanel: Record<Tool, { title: string; body: ReactNode }> = {
    templates: { title: s.templates, body: templatesBody(true) },
    shapes: { title: s.shapes, body: shapesBody },
    text: { title: s.editText, body: textBody },
    color: { title: s.color, body: colorBody },
    font: { title: s.font, body: fontBody },
    size: { title: s.size, body: sizeBody },
    align: { title: s.align, body: alignBody },
    layer: { title: s.layer, body: layerBody },
  };

  const toggleTool = (next: Tool) => setTool((current) => (current === next ? null : next));

  const phoneTools: { key: string; label: string; icon: ReactNode; onClick: () => void; active?: boolean; danger?: boolean }[] =
    selected
      ? [
          ...(isTextbox(selected)
            ? [{ key: "text", label: s.editText, icon: <path d="M5 6h14M12 6v13M9 19h6" />, onClick: () => toggleTool("text"), active: tool === "text" }]
            : []),
          ...(selected.fill !== undefined
            ? [{ key: "color", label: s.color, icon: <circle cx="12" cy="12" r="7" />, onClick: () => toggleTool("color"), active: tool === "color" }]
            : []),
          ...(isTextbox(selected)
            ? [
                { key: "font", label: s.font, icon: <path d="M6 19l6-14 6 14M8.5 13h7" />, onClick: () => toggleTool("font"), active: tool === "font" },
                { key: "size", label: s.size, icon: <path d="M4 18h16M7 14l5-9 5 9" />, onClick: () => toggleTool("size"), active: tool === "size" },
                { key: "align", label: s.align, icon: <path d="M5 7h14M8 12h8M5 17h14" />, onClick: () => toggleTool("align"), active: tool === "align" },
              ]
            : []),
          { key: "layer", label: s.layer, icon: <path d="M12 4l8 4-8 4-8-4 8-4zM4 12l8 4 8-4M4 16l8 4 8-4" />, onClick: () => toggleTool("layer"), active: tool === "layer" },
          { key: "center", label: s.center, icon: <path d="M12 3v18M7 8h10v8H7z" />, onClick: centerHorizontally },
          { key: "dup", label: s.duplicate, icon: <path d="M8 8h11v11H8zM5 16V5h11" />, onClick: () => void duplicateSelected() },
          { key: "del", label: s.delete, icon: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />, onClick: deleteSelected, danger: true },
          { key: "done", label: s.done, icon: <path d="M5 12.5l4.5 4.5L19 7.5" />, onClick: deselect },
        ]
      : [
          { key: "templates", label: s.templates, icon: <path d="M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z" />, onClick: () => toggleTool("templates"), active: tool === "templates" },
          { key: "text", label: s.text, icon: <path d="M5 6h14M12 6v13M9 19h6" />, onClick: () => void addText() },
          { key: "image", label: s.image, icon: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M3.5 16l5-5 4 4 3-3 5 5" /></>, onClick: () => imageInputRef.current?.click() },
          { key: "shapes", label: s.shapes, icon: <><rect x="4" y="4" width="8" height="8" rx="1.5" /><circle cx="16" cy="16" r="4" /></>, onClick: () => toggleTool("shapes"), active: tool === "shapes" },
        ];

  const headerButton =
    "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-sm font-semibold text-white/85 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30";

  return (
    <div className="flex h-dvh flex-col bg-night text-white">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void addImageFromFile(f);
          e.target.value = "";
        }}
      />

      {/* Top bar */}
      <header className="relative z-40 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-night-2 px-3 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link href={backHref} className={headerButton} aria-label={s.back}>
            <ArrowLeftIcon className="h-4 w-4" />
            <span className="hidden sm:inline">{s.back}</span>
          </Link>
          <div className="hidden min-w-0 truncate text-sm text-white/70 md:block">
            <span className="text-white/60">{s.title} / </span>
            <span className="font-semibold text-white">{eventTitle}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void saveCard()}
            disabled={status !== "ready" || saveState === "saving"}
            className="rounded-full border border-white/25 bg-white px-4 py-2 text-sm font-semibold text-night transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saveState === "saving" ? s.saving : saveState === "saved" ? `${s.saved} ✓` : s.saveCard}
          </button>
          <button type="button" onClick={() => void undo()} disabled={!hist.canUndo} title={s.undo} aria-label={s.undo} className={headerButton}>
            ↶
          </button>
          <button type="button" onClick={() => void redo()} disabled={!hist.canRedo} title={s.redo} aria-label={s.redo} className={headerButton}>
            ↷
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setDownloadOpen((open) => !open)}
              disabled={busy !== null || status !== "ready"}
              aria-expanded={downloadOpen}
              className="rounded-full bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? s.preparing : s.download}
            </button>
            {downloadOpen ? (
              <div className="absolute right-0 top-full mt-2 w-56 overflow-hidden rounded-[var(--radius-inner)] border border-white/10 bg-night-2 shadow-[var(--shadow-overlay)]">
                <button type="button" onClick={() => void exportAs("pdf")} className="block w-full px-4 py-3 text-left text-sm font-semibold hover:bg-white/10">
                  {s.downloadPdf}
                </button>
                <button type="button" onClick={() => void exportAs("png")} className="block w-full border-t border-white/10 px-4 py-3 text-left text-sm font-semibold hover:bg-white/10">
                  {s.downloadPng}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {saveState === "error" || saveState === "too_big" ? (
        <p role="alert" className="shrink-0 bg-red-500/15 px-4 py-2 text-center text-sm text-red-200">
          {saveState === "too_big" ? s.saveTooBig : s.saveFailed}
        </p>
      ) : null}

      {exportError ? (
        <p role="alert" className="shrink-0 bg-red-500/15 px-4 py-2 text-center text-sm text-red-200">
          {s.exportFailed}
        </p>
      ) : null}

      <div className="relative flex min-h-0 flex-1">
        {/* Left rail (desktop) */}
        <aside className="hidden w-64 shrink-0 overflow-y-auto border-r border-white/10 bg-night-2 p-4 lg:block">
          {sectionLabel(s.templates)}
          {templatesBody(false)}
          <div className="mt-6 space-y-2">
            <button
              type="button"
              onClick={() => void addText()}
              className="block w-full rounded-[var(--radius-inner)] border border-white/10 bg-white/5 px-3 py-2 text-left text-sm font-medium text-white/85 transition hover:bg-white/10"
            >
              + {s.text}
            </button>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="block w-full rounded-[var(--radius-inner)] border border-white/10 bg-white/5 px-3 py-2 text-left text-sm font-medium text-white/85 transition hover:bg-white/10"
            >
              + {s.image}
            </button>
            <div className="pt-1">{shapesBody}</div>
          </div>
          <p className="mt-6 text-xs leading-5 text-white/50">{s.desktopTip}</p>
        </aside>

        {/* Canvas stage — measured by the ResizeObserver so the card always
            fits, including when a phone tool panel opens below it. It scrolls
            when zoomed; `m-auto` centres the card without clipping its
            top-left edge once it is larger than the stage. */}
        <div className="relative min-h-0 min-w-0 flex-1">
          <main
            ref={stageRef}
            onClick={() => setDownloadOpen(false)}
            className="absolute inset-0 flex touch-none overflow-auto overscroll-contain bg-night"
          >
            {status === "loading" ? (
              <p className="absolute inset-0 z-10 flex items-center justify-center text-sm text-white/60">{s.loading}</p>
            ) : null}
            <div className="m-auto shrink-0 p-[var(--card-pad,10px)]">
              <div className="shadow-[var(--shadow-overlay)]">
                <canvas ref={canvasElRef} aria-label={s.title} />
              </div>
            </div>
          </main>

          {status === "ready" ? (
            <div className="absolute bottom-3 right-3 z-20 flex items-center gap-0.5 rounded-full border border-white/15 bg-night-2 p-1">
              <button
                type="button"
                onClick={() => zoomTo(zoomRef.current / ZOOM_STEP)}
                disabled={zoom <= ZOOM_MIN}
                title={s.zoomOut}
                aria-label={s.zoomOut}
                className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-semibold text-white/85 transition hover:bg-white/10 disabled:opacity-30"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => zoomTo(ZOOM_MIN)}
                title={s.zoomFit}
                aria-label={s.zoomFit}
                className="min-w-[3.5rem] rounded-full px-2 py-1.5 text-xs font-semibold tabular-nums text-white/85 transition hover:bg-white/10"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => zoomTo(zoomRef.current * ZOOM_STEP)}
                disabled={zoom >= ZOOM_MAX}
                title={s.zoomIn}
                aria-label={s.zoomIn}
                className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-semibold text-white/85 transition hover:bg-white/10 disabled:opacity-30"
              >
                +
              </button>
            </div>
          ) : null}
        </div>

        {/* Right rail (desktop) */}
        <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-white/10 bg-night-2 p-4 lg:block">
          {sectionLabel(s.selected)}
          {propsRail}
        </aside>
      </div>

      {/* Phone: the open tool, in the flow so the card shrinks instead of being covered */}
      {tool ? (
        <section className="max-h-[38dvh] shrink-0 overflow-y-auto border-t border-white/10 bg-night-2 px-4 pb-3 pt-3 lg:hidden">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-white/70">{toolPanel[tool].title}</p>
            <button type="button" onClick={() => setTool(null)} className="rounded-full px-2 py-1 text-xs font-semibold text-white/60">
              ✕
            </button>
          </div>
          {toolPanel[tool].body}
        </section>
      ) : !selected ? (
        <p className="shrink-0 bg-night-2 px-4 pt-2 text-center text-xs text-white/45 lg:hidden">{s.selectHint}</p>
      ) : null}

      {/* Phone: tool strip */}
      <nav className="shrink-0 border-t border-white/10 bg-night-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 lg:hidden">
        <div className="flex gap-1 overflow-x-auto px-2 [scrollbar-width:none]">
          {phoneTools.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className={`flex min-w-[76px] flex-1 flex-col items-center gap-1 whitespace-nowrap rounded-[var(--radius-inner)] px-2 py-2 text-xs font-semibold transition ${
                item.active
                  ? "bg-[var(--color-accent)]/20 text-white"
                  : item.danger
                    ? "text-red-300"
                    : "text-white/75 active:bg-white/10"
              }`}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                {item.icon}
              </svg>
              {item.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
