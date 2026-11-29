import { NextRequest, NextResponse } from "next/server";
import { currentStaff } from "@/lib/auth";
import { fallbackKannadaToEnglish } from "@/lib/extractor";

export async function POST(req: NextRequest) {
  const session = await currentStaff();
  if (!session || session.role !== "doctor") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const asrUrl = process.env.WHISPER_URL?.trim();
  if (!asrUrl) {
    return NextResponse.json({ configured: false, text: "", en: "" }, { status: 200 });
  }

  try {
    const audioBuffer = await req.arrayBuffer();
    const contentType = req.headers.get("content-type") || "audio/webm";
    const upstream = await fetch(`${asrUrl.replace(/\/$/, "")}/transcribe`, {
      method: "POST",
      headers: { "content-type": contentType },
      body: audioBuffer,
    });

    if (!upstream.ok) {
      return NextResponse.json({ configured: true, error: "ASR service error", text: "", en: "" }, { status: 502 });
    }

    const data = (await upstream.json()) as {
      text?: string;
      en?: string;
      silent?: boolean;
    };
    const knText = (data.text ?? "").trim();
    const enText = (data.en ?? "").trim() || (knText ? fallbackKannadaToEnglish(knText) : "");

    return NextResponse.json({
      configured: true,
      text: knText,
      en: enText,
      silent: Boolean(data.silent),
    });
  } catch {
    return NextResponse.json({ configured: true, error: "ASR service unreachable", text: "", en: "" }, { status: 502 });
  }
}
