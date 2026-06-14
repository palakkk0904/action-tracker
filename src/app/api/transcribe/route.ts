import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import fs from "fs";
import path from "path";
import os from "os";

export const maxDuration = 120;

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Whisper's hard limit is 25 MB
const MAX_BYTES = 24 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "No file uploaded." }, { status: 400 });

    const ext = path.extname(file.name).toLowerCase();

    // --- .vtt (Teams caption/transcript file) — parse directly, free ---
    if (ext === ".vtt") {
      const text = await file.text();
      return NextResponse.json({ transcript: parseVtt(text) });
    }

    // --- .txt — use as-is ---
    if (ext === ".txt") {
      return NextResponse.json({ transcript: await file.text() });
    }

    // --- Audio / video → Whisper ---
    if (file.size > MAX_BYTES) {
      const mb = (file.size / 1024 / 1024).toFixed(0);
      return NextResponse.json(
        {
          error: `File is ${mb} MB — Whisper's limit is 25 MB. ` +
            `Convert to MP3 at 32 kbps first (use Audacity, VLC, or an online converter) then re-upload.`,
        },
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const tmpPath = path.join(os.tmpdir(), `rec-${Date.now()}${ext}`);
    fs.writeFileSync(tmpPath, buffer);

    try {
      const response = await openai.audio.transcriptions.create({
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        file: (require("fs") as typeof fs).createReadStream(tmpPath) as Parameters<typeof openai.audio.transcriptions.create>[0]["file"],
        model: "whisper-1",
        response_format: "text",
      });
      return NextResponse.json({ transcript: response });
    } finally {
      try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
    }
  } catch (e: any) {
    console.error("[POST /api/transcribe]", e);
    return NextResponse.json({ error: e?.message || "Transcription failed." }, { status: 500 });
  }
}

// Strip WEBVTT headers, timestamps, and inline HTML tags → plain text
function parseVtt(raw: string): string {
  const lines: string[] = [];
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    if (t === "WEBVTT") continue;
    if (/^\d{2}:\d{2}/.test(t)) continue;   // timestamp
    if (/^(NOTE|STYLE|REGION)\b/.test(t)) continue;
    lines.push(t.replace(/<[^>]+>/g, ""));
  }
  return lines.join("\n");
}
