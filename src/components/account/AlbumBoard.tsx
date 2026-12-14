"use client";

import "@excalidraw/excalidraw/index.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { Excalidraw, convertToExcalidrawElements } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { loadBoard, saveBoard, type BoardData } from "@/actions/collection-board";
import { cn } from "@/lib/cn";
import type { AlbumRow } from "@/components/account/AlbumTable";

type El = { id: string; type: string; isDeleted?: boolean; fileId?: string | null; customData?: { productId?: string; src?: string } } & Record<string, unknown>;
type Labels = { addProducts: string; sticky: string; fullscreen: string; exit: string; hint: string; saved: string; saving: string; failed: string };

const STICKY = ["#fff3a3", "#ffd6e0", "#cfeedd", "#cfe3ff"];

// self-hosted fonts for the drawing text
if (typeof window !== "undefined") (window as unknown as { EXCALIDRAW_ASSET_PATH: string }).EXCALIDRAW_ASSET_PATH = "/excalidraw-assets/";

const toDataUrl = async (src: string) => {
  const blob = await (await fetch(src)).blob();
  return new Promise<{ dataURL: string; mimeType: string }>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ dataURL: String(r.result), mimeType: blob.type || "image/jpeg" });
    r.onerror = () => reject(new Error("read"));
    r.readAsDataURL(blob);
  });
};
const sizeOf = (dataURL: string) =>
  new Promise<{ w: number; h: number }>((resolve) => {
    const i = new Image();
    i.onload = () => resolve({ w: i.naturalWidth || 1, h: i.naturalHeight || 1 });
    i.onerror = () => resolve({ w: 1, h: 1 });
    i.src = dataURL;
  });

/** Free-form creative board of a collection (Miro-like): product photos, notes, shapes, arrows, drawing, text. */
export default function AlbumBoard({
  collectionId,
  rows,
  readOnly,
  labels,
  fullscreen,
  onFullscreen,
}: {
  collectionId: string;
  rows: AlbumRow[];
  readOnly: boolean;
  labels: Labels;
  fullscreen: boolean;
  onFullscreen: (v: boolean) => void;
}) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [initial, setInitial] = useState<{ data: BoardData | null } | null>(null);
  const [status, setStatus] = useState<"saved" | "saving" | "failed">("saved");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<{ elements: readonly El[]; files: Record<string, { mimeType: string; dataURL: string; created: number }>; bg: string } | null>(null);

  useEffect(() => {
    let live = true;
    (readOnly ? Promise.resolve(null) : loadBoard(collectionId).catch(() => null)).then((d) => live && setInitial({ data: d }));
    return () => {
      live = false;
    };
  }, [collectionId, readOnly]);

  // product photos are not stored in the board: fetch them again by address
  useEffect(() => {
    if (!api || !initial?.data) return;
    const files = initial.data.files ?? {};
    const need = (initial.data.elements as El[]).filter((e) => e.type === "image" && !e.isDeleted && e.fileId && e.customData?.src && !files[e.fileId]);
    void (async () => {
      const loaded = await Promise.all(
        need.map(async (e) => {
          try {
            const f = await toDataUrl(e.customData!.src!);
            return { id: e.fileId as never, ...f, created: Date.now() };
          } catch {
            return null;
          }
        }),
      );
      const ok = loaded.filter((x): x is NonNullable<typeof x> => !!x);
      if (ok.length) api.addFiles(ok as never);
    })();
  }, [api, initial]);

  const flush = useCallback(async () => {
    const l = latest.current;
    if (!l || readOnly) return;
    const els = l.elements.filter((e) => !e.isDeleted);
    const files: BoardData["files"] = {};
    for (const e of els) {
      // only user-uploaded images keep their data; product photos are re-fetched from customData.src
      if (e.type === "image" && e.fileId && !e.customData?.src && l.files[e.fileId]) files[e.fileId] = l.files[e.fileId];
    }
    const res = await saveBoard(collectionId, { elements: els, files, background: l.bg }).catch(() => ({ ok: false }));
    setStatus(res.ok ? "saved" : "failed");
  }, [collectionId, readOnly]);

  const onChange = useCallback(
    (elements: readonly unknown[], appState: { viewBackgroundColor?: string }, files: Record<string, { mimeType: string; dataURL: string; created: number }>) => {
      latest.current = { elements: elements as readonly El[], files, bg: appState.viewBackgroundColor ?? "#ffffff" };
      if (readOnly) return;
      setStatus("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 1500);
    },
    [flush, readOnly],
  );
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        void flush();
      }
    },
    [flush],
  );

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onFullscreen(false);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [fullscreen, onFullscreen]);

  /** centre of what the user currently sees, in scene coordinates */
  const centre = () => {
    const s = api!.getAppState();
    return { x: -s.scrollX + s.width / 2 / s.zoom.value, y: -s.scrollY + s.height / 2 / s.zoom.value };
  };

  const addSticky = (colour: string) => {
    if (!api) return;
    const c = centre();
    const n = api.getSceneElements().length;
    const els = convertToExcalidrawElements([
      {
        type: "rectangle",
        x: c.x - 100 + (n % 7) * 24,
        y: c.y - 100 + (n % 7) * 24,
        width: 200,
        height: 200,
        backgroundColor: colour,
        fillStyle: "solid",
        strokeColor: "#d9c35c",
        roughness: 0,
        roundness: null,
        label: { text: "…", fontSize: 20, strokeColor: "#1b2a41" },
      },
    ]);
    api.updateScene({ elements: [...api.getSceneElements(), ...els] });
  };

  const addProducts = async () => {
    if (!api) return;
    const have = new Set((api.getSceneElements() as unknown as El[]).filter((e) => !e.isDeleted && e.customData?.productId).map((e) => e.customData!.productId));
    const todo = rows.filter((r) => r.image && !have.has(r.productId));
    if (!todo.length) return;
    const c = centre();
    const cols = Math.min(4, Math.ceil(Math.sqrt(todo.length)));
    const W = 240;
    const gap = 40;
    const made: unknown[] = [];
    const files: { id: string; dataURL: string; mimeType: string; created: number }[] = [];
    let i = 0;
    for (const r of todo) {
      let loaded: { dataURL: string; mimeType: string };
      try {
        loaded = await toDataUrl(r.image as string);
      } catch {
        continue;
      }
      const dim = await sizeOf(loaded.dataURL);
      const h = Math.min(W * 1.4, (W * dim.h) / dim.w);
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = c.x - (cols * (W + gap)) / 2 + col * (W + gap);
      const y = c.y - 200 + row * (W * 1.4 + 90);
      const fileId = `p-${r.productId}-${Date.now().toString(36)}`;
      files.push({ id: fileId, ...loaded, created: Date.now() });
      made.push({ type: "image", fileId, x, y, width: W, height: h, status: "saved", customData: { productId: r.productId, src: r.image } });
      made.push({ type: "text", x, y: y + h + 12, text: `${r.name}${r.brand ? `\n${r.brand}` : ""}`, fontSize: 16, fontFamily: 6, width: W, autoResize: false, strokeColor: "#1b2a41" });
      i += 1;
    }
    api.addFiles(files as never);
    const els = convertToExcalidrawElements(made as never).map((e) => e);
    // convertToExcalidrawElements drops customData on some builds: put it back by order
    const imgs = (made as { type: string; customData?: unknown }[]).filter((m) => m.type === "image");
    let k = 0;
    const patched = els.map((e) => (e.type === "image" ? { ...e, customData: (imgs[k++] as unknown as { customData: never }).customData } : e));
    api.updateScene({ elements: [...api.getSceneElements(), ...patched] });
    api.scrollToContent(patched as never, { fitToViewport: true, viewportZoomFactor: 0.9 });
  };

  const bar = "flex h-8 items-center gap-2 border border-dark bg-white px-3 text-[13px] font-medium text-black transition-colors hover:bg-dark hover:text-white";

  return (
    <div className={cn("flex w-full flex-col gap-3", fullscreen && "fixed inset-0 z-[200] bg-white p-3")}>
      <div className="flex flex-wrap items-center gap-2">
        {!readOnly && (
          <button type="button" className={bar} onClick={() => void addProducts()} disabled={!api}>
            {labels.addProducts}
          </button>
        )}
        <span className="flex items-center gap-1.5 text-[13px] text-secondary">
          {labels.sticky}
          {STICKY.map((c) => (
            <button key={c} type="button" aria-label={labels.sticky} onClick={() => addSticky(c)} className="size-6 border border-black/20 transition-transform hover:scale-110" style={{ background: c }} />
          ))}
        </span>
        <span className="ml-auto text-[12px] text-tertiary">{readOnly ? "" : status === "saved" ? labels.saved : status === "saving" ? labels.saving : labels.failed}</span>
        <button type="button" className={bar} onClick={() => onFullscreen(!fullscreen)}>
          {fullscreen ? labels.exit : labels.fullscreen}
        </button>
      </div>
      <div className={cn("relative w-full border border-[#ddd]", fullscreen ? "min-h-0 flex-1" : "h-[72vh] min-h-[480px]")}>
        {initial && (
          <Excalidraw
            excalidrawAPI={setApi}
            onChange={onChange as never}
            langCode="en"
            initialData={{
              elements: (initial.data?.elements ?? []) as never,
              files: (initial.data?.files ?? {}) as never,
              appState: { viewBackgroundColor: initial.data?.background ?? "#faf9f6", currentItemFontFamily: 6 } as never,
              scrollToContent: true,
            }}
            UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false, export: { saveFileToDisk: true } } }}
          />
        )}
      </div>
      <p className="text-[12px] text-tertiary">{labels.hint}</p>
    </div>
  );
}
