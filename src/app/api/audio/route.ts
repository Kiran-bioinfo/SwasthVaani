import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { currentStaff } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { assertWithinRoot, isValidUuid, resolveSafeAudioRelativePath } from "@/lib/audio-path";

export const runtime = "nodejs";

function storageRoot() {
  return process.env.DATA_DIR
    ? path.join(process.env.DATA_DIR, "storage")
    : path.join(process.cwd(), "storage");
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
  if (staff.role !== "doctor" || !staff.clinic_id) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const visitId = request.nextUrl.searchParams.get("visit");
  if (!isValidUuid(visitId)) {
    return NextResponse.json({ error: "invalid visit" }, { status: 400 });
  }

  const db = await getDb();
  const [visit] = await db.query<{ id: string }>(
    `select id from visits where id = $1 and doctor_id = $2 and clinic_id = $3`,
    [visitId, staff.id, staff.clinic_id],
  );
  if (!visit) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const buffer = Buffer.from(await request.arrayBuffer());
  if (buffer.length === 0) return NextResponse.json({ error: "empty body" }, { status: 400 });
  if (buffer.length > 25 * 1024 * 1024) return NextResponse.json({ error: "too large" }, { status: 413 });

  const ext = (request.headers.get("content-type") || "").includes("ogg") ? ".ogg" : ".webm";
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const safe = resolveSafeAudioRelativePath(`audio/${visitId}/${name}`);
  if (!safe) return NextResponse.json({ error: "bad path" }, { status: 400 });

  const target = assertWithinRoot(path.join(storageRoot(), "audio"), `${safe.visitId}/${safe.filename}`);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, buffer);

  return NextResponse.json({ path: safe.relativePath });
}

export async function GET(request: NextRequest) {
  const staff = await currentStaff();
  if (!staff) return new NextResponse("not signed in", { status: 401 });
  if (staff.role !== "doctor" || !staff.clinic_id) {
    return new NextResponse("forbidden", { status: 403 });
  }

  const raw = request.nextUrl.searchParams.get("path");
  const safe = resolveSafeAudioRelativePath(raw);
  if (!safe) return new NextResponse("bad path", { status: 400 });

  const db = await getDb();
  const [visit] = await db.query<{ id: string }>(
    `select id from visits where id = $1 and doctor_id = $2 and clinic_id = $3`,
    [safe.visitId, staff.id, staff.clinic_id],
  );
  if (!visit) return new NextResponse("forbidden", { status: 403 });

  try {
    const target = assertWithinRoot(path.join(storageRoot(), "audio"), `${safe.visitId}/${safe.filename}`);
    const file = await fs.readFile(target);
    const type = TYPES[path.extname(safe.filename).toLowerCase()] || "application/octet-stream";
    return new NextResponse(file, {
      headers: {
        "content-type": type,
        "cache-control": "private, max-age=3600",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("not found", { status: 404 });
  }
}
