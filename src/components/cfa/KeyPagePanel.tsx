"use client";

import { useEffect, useState } from "react";
import { useCfaBooks } from "@/lib/cfa/books-client";
import { PdfCrop } from "./PdfCrop";

// Full answer-key page from the student's own PDF, with a next/prev control.
export function KeyPagePanel({ book, page: start, onClose }: { book: string; page: number; onClose: () => void }) {
  const books = useCfaBooks();
  const [page, setPage] = useState(start);
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    books.getDoc(book).then((d) => alive && setTotal(d.numPages)).catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, books.version]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center overflow-y-auto p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Answer key page"
    >
      <div className="sp-panel w-full max-w-[820px] bg-white" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="sp-label !mb-0">Answer key · page {page}</span>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" className="sp-btn sp-btn-ghost sp-btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Prev page
            </button>
            <button
              type="button"
              className="sp-btn sp-btn-ghost sp-btn-sm"
              disabled={total !== null && page >= total}
              onClick={() => setPage(page + 1)}
            >
              Next page
            </button>
            <button type="button" className="sp-btn sp-btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        <PdfCrop book={book} boxes={[{ page, y0: 0, y1: 1 }]} label={`Answer key page ${page}`} />
      </div>
    </div>
  );
}
