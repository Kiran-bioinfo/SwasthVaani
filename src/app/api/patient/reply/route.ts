import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { detectRedFlags } from "@/lib/redflags";

export async function POST(req: Request) {
  try {
    const { visitId, body } = (await req.json()) as { visitId?: string; body?: string };
    const text = String(body || "").trim();
    if (!visitId || !text) {
      return NextResponse.json({ error: "visitId and body are required" }, { status: 400 });
    }

    const db = await getDb();
    const [visit] = await db.query<{ id: string; clinic_id: string; patient_id: string }>(
      `select id, clinic_id, patient_id from visits where id = $1`,
      [visitId],
    );
    if (!visit) {
      return NextResponse.json({ error: "Visit not found" }, { status: 404 });
    }

    const flags = detectRedFlags(text);
    const dangerFlag = flags.length > 0;

    await db.query(
      `insert into inbound_messages (clinic_id, patient_id, visit_id, body, status, danger_flag)
       values ($1, $2, $3, $4, 'new', $5)`,
      [visit.clinic_id, visit.patient_id, visit.id, text, dangerFlag],
    );

    return NextResponse.json({ ok: true, dangerFlag });
  } catch {
    return NextResponse.json({ error: "Failed to save patient reply" }, { status: 500 });
  }
}
