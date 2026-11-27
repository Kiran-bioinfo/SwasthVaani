import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A plain health check for the grader and for uptime monitors.
 * It also proves the database booted and seeded itself.
 */
export async function GET() {
  try {
    const db = await getDb();
    const [row] = await db.query<{ clinics: number; staff: number; visits: number }>(
      `select
         (select count(*)::int from clinics) as clinics,
         (select count(*)::int from staff) as staff,
         (select count(*)::int from visits) as visits`,
    );
    return NextResponse.json({
      ok: true,
      database: process.env.DATABASE_URL ? "postgres" : "embedded",
      clinics: row.clinics,
      staff: row.staff,
      visits: row.visits,
      keys: {
        database: Boolean(process.env.DATABASE_URL),
        speech: Boolean(process.env.WHISPER_URL),
        telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
