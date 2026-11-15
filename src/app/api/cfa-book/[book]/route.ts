import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest } from "next/server";
import { CFA_BOOKS } from "@/lib/cfa/books";

// Local-only: serves Lokesh's own CFA PDFs from his disk to his own browser,
// so the quiz view needs no file picker on localhost. Never on a deployment:
// it refuses any non-localhost host, and the folder does not exist there.
const CFA_DIR = process.env.CFA_DIR ?? "D:\\Lokesh\\CFA\\CFA 2025";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { book: string } }) {
  const host = (req.headers.get("host") ?? "").split(":")[0];
  if (host !== "localhost" && host !== "127.0.0.1") return new Response("Not found", { status: 404 });
  const name = CFA_BOOKS[params.book];
  if (!name) return new Response("Unknown book", { status: 404 });
  try {
    const data = await fs.readFile(path.join(CFA_DIR, name));
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": "application/pdf", "Cache-Control": "private, max-age=86400" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
