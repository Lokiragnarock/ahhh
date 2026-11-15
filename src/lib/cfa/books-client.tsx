"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { CFA_BOOKS } from "./books";

// Access to the student's own CFA PDFs, entirely in the browser. A folder
// handle (Chrome/Edge) is persisted in IndexedDB; the handle is just a
// permission token, not the file contents. Picked files (fallback) stay in
// memory for the session. No PDF byte is ever sent anywhere or stored.

type Phase = "loading" | "none" | "need-permission" | "ready";

interface DirHandle {
  kind: "directory";
  name: string;
  values(): AsyncIterable<DirHandle | FileHandle>;
  queryPermission(d: { mode: "read" }): Promise<PermissionState>;
  requestPermission(d: { mode: "read" }): Promise<PermissionState>;
}
interface FileHandle {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
}

export interface CfaBooks {
  phase: Phase;
  canPickFolder: boolean;
  folderName: string | null;
  connectFolder: () => Promise<void>;
  allowAccess: () => Promise<void>;
  pickFiles: (files: FileList | File[]) => void;
  getDoc: (book: string) => Promise<PDFDocumentProxy>;
  fileNameFor: (book: string) => string;
  // changes whenever the set of reachable books may have changed
  version: string;
}

const DB_NAME = "ahh-cfa";
const STORE = "handles";
const KEY = "folder";

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbGet(): Promise<DirHandle | null> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const r = db.transaction(STORE).objectStore(STORE).get(KEY);
    r.onsuccess = () => resolve((r.result as DirHandle) ?? null);
    r.onerror = () => reject(r.error);
  });
}
async function idbPut(h: DirHandle): Promise<void> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(h, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Picked PDFs are kept in this browser's IndexedDB (on this device only, never
// uploaded) so the student picks them once instead of on every visit.
async function idbPutFile(f: File): Promise<void> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(f, "file:" + f.name.toLowerCase());
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function idbAllFiles(): Promise<File[]> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const out: File[] = [];
    const r = db.transaction(STORE).objectStore(STORE).openCursor();
    r.onsuccess = () => {
      const c = r.result;
      if (!c) return resolve(out);
      if (String(c.key).startsWith("file:") && c.value instanceof Blob) out.push(c.value as File);
      c.continue();
    };
    r.onerror = () => reject(r.error);
  });
}

async function findFile(dir: DirHandle, lowerName: string): Promise<File | null> {
  const subdirs: DirHandle[] = [];
  for await (const entry of dir.values()) {
    if (entry.kind === "file") {
      if (entry.name.toLowerCase() === lowerName) return (entry as FileHandle).getFile();
    } else {
      subdirs.push(entry as DirHandle);
    }
  }
  for (const d of subdirs) {
    const f = await findFile(d, lowerName);
    if (f) return f;
  }
  return null;
}

const Ctx = createContext<CfaBooks | null>(null);

// Opened documents live for the page session, shared across every question.
const docCache = new Map<string, Promise<PDFDocumentProxy>>();

export function CfaBooksProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [folderName, setFolderName] = useState<string | null>(null);
  const dirRef = useRef<DirHandle | null>(null);
  const filesRef = useRef<Map<string, File>>(new Map());
  const localServeRef = useRef(false);
  const [fileCount, setFileCount] = useState(0);
  const canPickFolder = typeof window !== "undefined" && "showDirectoryPicker" in window;

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!("indexedDB" in window)) {
        if (alive) setPhase("none");
        return;
      }
      try {
        // On localhost the local server reads the books straight from disk: no picker.
        if (["localhost", "127.0.0.1"].includes(window.location.hostname)) {
          const first = Object.keys(CFA_BOOKS)[0];
          const r = await fetch(`/api/cfa-book/${first}`, { method: "HEAD" }).catch(() => null);
          if (!alive) return;
          if (r?.ok) {
            localServeRef.current = true;
            return setPhase("ready");
          }
        }
        const stored = await idbAllFiles();
        if (!alive) return;
        if (stored.length) {
          for (const f of stored) filesRef.current.set(f.name.toLowerCase(), f);
          setFileCount(filesRef.current.size);
          return setPhase("ready");
        }
        if (!("showDirectoryPicker" in window)) return setPhase("none");
        const h = await idbGet();
        if (!alive) return;
        if (!h) return setPhase("none");
        dirRef.current = h;
        setFolderName(h.name);
        setPhase((await h.queryPermission({ mode: "read" })) === "granted" ? "ready" : "need-permission");
      } catch {
        if (alive) setPhase("none");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const connectFolder = useCallback(async () => {
    try {
      const h = (await (window as unknown as { showDirectoryPicker: (o?: object) => Promise<DirHandle> }).showDirectoryPicker({
        mode: "read",
      })) as DirHandle;
      dirRef.current = h;
      docCache.clear();
      setFolderName(h.name);
      setPhase("ready");
      await idbPut(h).catch(() => {});
      // Keep a local copy of each book so later visits need no permission prompt.
      for (const name of Object.values(CFA_BOOKS)) {
        const f = await findFile(h, name.toLowerCase()).catch(() => null);
        if (f) {
          filesRef.current.set(f.name.toLowerCase(), f);
          await idbPutFile(f).catch(() => {});
        }
      }
      setFileCount(filesRef.current.size);
    } catch {
      // picker cancelled
    }
  }, []);

  const allowAccess = useCallback(async () => {
    const h = dirRef.current;
    if (!h) return;
    try {
      if ((await h.requestPermission({ mode: "read" })) === "granted") setPhase("ready");
    } catch {
      // denied
    }
  }, []);

  const pickFiles = useCallback((files: FileList | File[]) => {
    for (const f of Array.from(files)) {
      filesRef.current.set(f.name.toLowerCase(), f);
      idbPutFile(f).catch(() => {});
    }
    setFileCount(filesRef.current.size);
  }, []);

  const getDoc = useCallback(async (book: string) => {
    const name = CFA_BOOKS[book];
    if (!name) throw new Error(`Unknown book ${book}`);
    const cached = docCache.get(book);
    if (cached) return cached;
    // Cache the promise before any await, so every question on a page shares
    // one open document instead of each opening its own copy of the PDF.
    const p = (async () => {
      const lower = name.toLowerCase();
      let file: File | null = filesRef.current.get(lower) ?? null;
      if (!file && dirRef.current && phase === "ready") file = await findFile(dirRef.current, lower);
      if (!file && localServeRef.current) {
        const r = await fetch(`/api/cfa-book/${book}`);
        if (r.ok) file = new File([await r.blob()], name, { type: "application/pdf" });
      }
      if (!file) throw new Error(`Could not find ${name}`);
      const { openPdf } = await import("./pdf");
      return openPdf(file);
    })();
    docCache.set(book, p);
    p.catch(() => docCache.delete(book));
    return p;
  }, [phase]);

  const fileNameFor = useCallback((book: string) => CFA_BOOKS[book] ?? book, []);

  const effectivePhase: Phase = phase === "ready" || fileCount > 0 ? "ready" : phase;

  const value = useMemo<CfaBooks>(
    () => ({
      phase: effectivePhase,
      canPickFolder,
      folderName,
      connectFolder,
      allowAccess,
      pickFiles,
      version: `${effectivePhase}:${fileCount}:${folderName ?? ""}`,
      getDoc,
      fileNameFor,
    }),
    [effectivePhase, fileCount, canPickFolder, folderName, connectFolder, allowAccess, pickFiles, getDoc, fileNameFor]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCfaBooks(): CfaBooks {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCfaBooks needs <CfaBooksProvider>");
  return v;
}
