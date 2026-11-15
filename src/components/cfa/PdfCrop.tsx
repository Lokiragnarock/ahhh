"use client";

import { useEffect, useRef, useState } from "react";
import type { PdfRef } from "@/lib/question-types";
import { useCfaBooks } from "@/lib/cfa/books-client";

type Box = PdfRef["boxes"][number];

// Draws only the y0..y1 slice of each box's page into a canvas, at container
// width x devicePixelRatio, boxes stacked vertically. Rendered from the
// student's local PDF; see books-client.tsx.
export function PdfCrop({ book, boxes, label }: { book: string; boxes: Box[]; label?: string }) {
  const books = useCfaBooks();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const [width, setWidth] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [visible, setVisible] = useState(false);
  const boxKey = JSON.stringify(boxes);
  const ready = books.phase === "ready" && visible;

  // Render only once the question nears the viewport, so a long test does not
  // rasterise every page at once.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || visible) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    setWidth(Math.floor(el.clientWidth));
    const ro = new ResizeObserver(() => {
      const w = Math.floor(el.clientWidth);
      setWidth((prev) => (Math.abs(prev - w) > 2 ? w : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!ready || width <= 0) return;
    let cancelled = false;
    const tasks: { cancel: () => void }[] = [];
    setError(null);
    setBusy(true);
    (async () => {
      try {
        const doc = await books.getDoc(book);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        for (let i = 0; i < boxes.length; i++) {
          const b = boxes[i];
          const page = await doc.getPage(b.page);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const scale = (width * dpr) / base.width;
          const vp = page.getViewport({ scale });
          const canvas = canvases.current[i];
          if (!canvas) continue;
          const sliceH = Math.max(1, Math.round((b.y1 - b.y0) * vp.height));
          canvas.width = Math.round(vp.width);
          canvas.height = sliceH;
          canvas.style.height = `${(sliceH / vp.width) * width}px`;
          const ctx = canvas.getContext("2d");
          if (!ctx) continue;
          const task = page.render({
            canvasContext: ctx,
            viewport: vp,
            transform: [1, 0, 0, 1, 0, -b.y0 * vp.height],
          });
          tasks.push(task);
          await task.promise;
        }
        if (!cancelled) setBusy(false);
      } catch (e) {
        if (cancelled || (e as { name?: string })?.name === "RenderingCancelledException") return;
        setError(e instanceof Error ? e.message : "Could not render this page");
        setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
      tasks.forEach((t) => t.cancel());
    };
    // books.version covers the folder/files changing; getDoc is stable per phase.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, width, book, boxKey, books.version]);

  return (
    <div ref={wrapRef} className="w-full" aria-label={label}>
      {boxes.map((_, i) => (
        <canvas
          key={i}
          ref={(el) => {
            canvases.current[i] = el;
          }}
          className="block w-full border border-[color:var(--sp-line)] bg-white"
          style={{ display: ready && !error ? "block" : "none", marginTop: i ? -1 : 0 }}
        />
      ))}
      {ready && busy && !error && <p className="sp-label">Rendering…</p>}
      {error && <p className="text-[12.5px] text-[#e03e3e]">{error}. Check the folder you connected has {books.fileNameFor(book)}.</p>}
    </div>
  );
}

// Compact prompt shown in place of the crop until a folder/file is connected.
export function ConnectPrompt() {
  const books = useCfaBooks();
  const inputRef = useRef<HTMLInputElement>(null);
  if (books.phase === "loading") return <p className="sp-label">Checking your CFA folder…</p>;
  return (
    <div className="sp-reveal-box !mt-0">
      <div className="sp-label">CFA PDF</div>
      <p className="sp-body-text mb-3">
        Connect your CFA folder to see this question. The PDF stays on this device and is never uploaded.
      </p>
      <div className="flex flex-wrap gap-2">
        {books.phase === "need-permission" ? (
          <button type="button" className="sp-btn sp-btn-sm" onClick={books.allowAccess}>
            Allow access to {books.folderName ?? "CFA folder"}
          </button>
        ) : books.canPickFolder ? (
          <button type="button" className="sp-btn sp-btn-sm" onClick={books.connectFolder}>
            Connect CFA folder
          </button>
        ) : null}
        <button type="button" className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => inputRef.current?.click()}>
          Pick PDF file
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) books.pickFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
