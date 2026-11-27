import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { currentStaff } from "@/lib/auth";

export const runtime = "nodejs";

function storageRoot() {
  return process.env.DATA_DIR
    ? path.join(process.env.DATA_DIR, "storage")
    : path.join(process.cwd(), "storage");
}

function safePath(value: string) {
  const normalised = path.normalize(value).replace(/^([/\\])+/, "");
  if (normalised.includes("..")) return null;
  return normalised;
}

const TYPES: Record<string, string> = {
  ".webm": "audio/webm",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
};

export async function POST(request: NextRequest) {
  const staff = await currentStaff();
  if (!staff) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  const visitId = request.nextUrl.searchParams.get("visit");
  if (!visitId) return NextResponse.json({ error: "missing visit" }, { status: 400 });

  const buffer = Buffer.from(await request.arrayBuffer());
  if (buffer.length === 0) return NextResponse.json({ error: "empty body" }, { status: 400 });
  if (buffer.length > 25 * 1024 * 1024) return NextResponse.json({ error: "too large" }, { status: 413 });

  const ext = (request.headers.get("content-type") || "").includes("ogg") ? ".ogg" : ".webm";
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const relative = path.join("audio", visitId, name);

  const target = path.join(storageRoot(), relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, buffer);

  return NextResponse.json({ path: relative.split(path.sep).join("/") });
}

export async function GET(request: NextRequest) {
  const staff = await currentStaff();
  if (!staff) return new NextResponse("not signed in", { status: 401 });

  const raw = request.nextUrl.searchParams.get("path");
  if (!raw) return new NextResponse("missing path", { status: 400 });

  const relative = safePath(raw);
  if (!relative) return new NextResponse("bad path", { status: 400 });

  try {
    const file = await fs.readFile(path.join(storageRoot(), relative));
    const type = TYPES[path.extname(relative).toLowerCase()] || "application/octet-stream";
    return new NextResponse(file, {
      headers: { "content-type": type, "cache-control": "private, max-age=3600" },
    });
  } catch {
    return new NextResponse("not found", { status: 404 });
  }
}
