"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ErrorState } from "@/components/ui/states";
import { MEETING_TYPES, TEAM_MEMBERS } from "@/lib/types";
import {
  Sparkles,
  Loader2,
  CheckCircle2,
  ArrowRight,
  Upload,
  FileAudio,
  ClipboardPaste,
  Calendar,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Result {
  meeting_id: string;
  title: string;
  /** True when this transcript was folded into an existing same-day meeting. */
  merged: boolean;
  actions_created: number;
  actions_updated: number;
}

// The two recurring meeting schedules
const SCHEDULED = [
  {
    type: "All Hands" as const,
    label: "All Hands",
    schedule: "Every Monday · 9:30 AM",
    day: 1, // Mon
  },
  {
    type: "Delivery Update" as const,
    label: "Delivery Update",
    schedule: "Tue & Thu · 6:30 PM",
    day: null, // Tue or Thu
  },
];

/** Return the most recent occurrence of a given weekday (0=Sun … 6=Sat). */
function lastWeekday(targetDay: number): string {
  const d = new Date();
  const diff = (d.getDay() - targetDay + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d.toISOString().slice(0, 10);
}

/** Last Tuesday or Thursday, whichever was more recent. */
function lastTueThu(): string {
  const tueLast = lastWeekday(2);
  const thuLast = lastWeekday(4);
  return tueLast > thuLast ? tueLast : thuLast;
}

type Tab = "paste" | "upload";

export default function AddMeetingPage() {
  const router = useRouter();

  const [tab, setTab] = useState<Tab>("paste");
  const [text, setText] = useState("");
  const [type, setType] = useState("");
  const [date, setDate] = useState("");
  const [attendees, setAttendees] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  // Upload tab state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function presetMeeting(schedule: (typeof SCHEDULED)[number]) {
    setType(schedule.type);
    setDate(schedule.day === 1 ? lastWeekday(1) : lastTueThu());
    setError("");
    setResult(null);
  }

  // ---------- file handling ----------

  const handleFile = useCallback(async (file: File) => {
    setUploadFile(file);
    setError("");
    setTranscribing(true);
    setText("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/transcribe", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Transcription failed.");
      setText(data.transcript ?? "");
    } catch (e: any) {
      setError(e.message);
      setUploadFile(null);
    } finally {
      setTranscribing(false);
    }
  }, []);

  function onFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  }

  // ---------- extraction ----------

  async function process() {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/process-meeting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          meeting_type: type || undefined,
          meeting_date: date || undefined,
          attendees: attendees.length > 0 ? attendees : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Processing failed.");
      setResult(data);
      router.refresh();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const canExtract = text.trim().length >= 20 && !loading && !transcribing;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Add meeting"
        subtitle="Paste notes, or upload a recording / transcript — English, हिंदी, Hinglish all work."
      />

      {/* ── Scheduled meeting quick-start ── */}
      <div className="mb-6 grid grid-cols-2 gap-3">
        {SCHEDULED.map((s) => (
          <button
            key={s.type}
            onClick={() => presetMeeting(s)}
            className={cn(
              "flex items-center gap-3 rounded-xl border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md",
              type === s.type && "border-primary ring-1 ring-primary"
            )}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Calendar className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">{s.label}</p>
              <p className="text-xs text-muted-foreground">{s.schedule}</p>
            </div>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">

          {/* ── Tab switcher ── */}
          <div className="flex rounded-lg border bg-muted/40 p-1 w-fit gap-1">
            {(["paste", "upload"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => { setTab(t); setError(""); }}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
                  tab === t ? "bg-white shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t === "paste" ? <ClipboardPaste className="size-3.5" /> : <FileAudio className="size-3.5" />}
                {t === "paste" ? "Paste notes" : "Upload recording"}
              </button>
            ))}
          </div>

          <Card>
            <CardContent className="space-y-4 pt-5">

              {/* ── Paste tab ── */}
              {tab === "paste" && (
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Meeting notes / transcript</label>
                  <Textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    rows={14}
                    placeholder={`Paste here. Example:\n\nWeekly delivery sync, 28 May.\nRahul ne bola API integration complete kar dega Friday tak.\nPriya is blocked on client sign-off.\nDecision: ship v2 next sprint.`}
                    className="font-mono text-[13px] leading-relaxed"
                  />
                  <p className="mt-1.5 text-xs text-muted-foreground">{text.trim().length} characters</p>
                </div>
              )}

              {/* ── Upload tab ── */}
              {tab === "upload" && (
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Recording or transcript file</label>

                  {/* Drop zone */}
                  <div
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={onDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed py-10 transition-colors",
                      dragOver ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/30"
                    )}
                  >
                    {transcribing ? (
                      <>
                        <Loader2 className="size-8 animate-spin text-primary" />
                        <p className="text-sm font-medium">Transcribing with Whisper…</p>
                        <p className="text-xs text-muted-foreground">This takes 20–60 s for a full meeting</p>
                      </>
                    ) : uploadFile ? (
                      <>
                        <CheckCircle2 className="size-8 text-emerald-500" />
                        <p className="text-sm font-medium">{uploadFile.name}</p>
                        <p className="text-xs text-muted-foreground">Transcript ready — click Extract below</p>
                      </>
                    ) : (
                      <>
                        <Upload className="size-8 text-muted-foreground/50" />
                        <div className="text-center">
                          <p className="text-sm font-medium">Drop file or click to browse</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Audio: .mp3 .m4a .wav (max 24 MB) · Transcript: .vtt .txt
                          </p>
                        </div>
                      </>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".mp3,.m4a,.wav,.ogg,.mp4,.vtt,.txt"
                      className="hidden"
                      onChange={onFileInput}
                    />
                  </div>

                  {/* Hint about large files */}
                  <p className="mt-2 text-xs text-muted-foreground">
                    <strong>File too large?</strong> Export audio-only at 32 kbps MP3 (VLC › Convert, or Audacity).
                    Have a Teams .vtt transcript? Upload that instead — it's free and instant.
                  </p>

                  {/* Transcript preview */}
                  {text && !transcribing && (
                    <div className="mt-3">
                      <label className="mb-1.5 block text-sm font-medium">Transcript preview</label>
                      <Textarea
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        rows={8}
                        className="font-mono text-[13px] leading-relaxed"
                      />
                      <p className="mt-1 text-xs text-muted-foreground">{text.trim().length} characters · you can edit before extracting</p>
                    </div>
                  )}
                </div>
              )}

              {/* ── Shared: type + date + extract ── */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium">
                    Meeting type <span className="text-muted-foreground">(optional)</span>
                  </label>
                  <Select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    options={[
                      { value: "", label: "Auto-detect" },
                      ...MEETING_TYPES.map((t) => ({ value: t, label: t })),
                    ]}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">
                    Meeting date <span className="text-muted-foreground">(optional)</span>
                  </label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
              </div>

              {/* ── Attendees ── */}
              <div>
                <label className="mb-2 flex items-center gap-1.5 text-sm font-medium">
                  <Users className="size-3.5 text-muted-foreground" />
                  Who attended? <span className="text-muted-foreground">(optional — AI will also detect from notes)</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {TEAM_MEMBERS.map((member) => {
                    const checked = attendees.includes(member);
                    return (
                      <button
                        key={member}
                        type="button"
                        onClick={() =>
                          setAttendees((prev) =>
                            checked ? prev.filter((m) => m !== member) : [...prev, member]
                          )
                        }
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                          checked
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
                        )}
                      >
                        {member}
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && <ErrorState message={error} />}

              <Button
                variant="accent"
                onClick={process}
                disabled={!canExtract}
                className="w-full"
              >
                {loading
                  ? <><Loader2 className="animate-spin" /> Analyzing…</>
                  : <><Sparkles /> Extract actions & summary</>}
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* ── Sidebar: result / how-it-works ── */}
        <div className="space-y-4">
          {result ? (
            <Card className="border-emerald-200 bg-emerald-50/50">
              <CardContent className="space-y-3 pt-5">
                <div className="flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="size-5" />
                  <p className="font-semibold">{result.merged ? "Merged" : "Processed"}</p>
                </div>
                <p className="text-sm font-medium">{result.title}</p>
                {result.merged && (
                  <p className="text-xs text-emerald-800/80">
                    A meeting of this type already existed on this date — the notes and any new
                    action items were added to it instead of creating a second meeting.
                  </p>
                )}
                <div className="flex gap-3 text-sm">
                  <span className="rounded-md bg-white px-2.5 py-1.5 ring-1 ring-emerald-200">
                    <b className="nums">{result.actions_created}</b> new
                  </span>
                  <span className="rounded-md bg-white px-2.5 py-1.5 ring-1 ring-emerald-200">
                    <b className="nums">{result.actions_updated}</b> updated
                  </span>
                </div>
                <Link href={`/meetings/${result.meeting_id}`}>
                  <Button variant="outline" className="w-full">
                    View meeting <ArrowRight />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ) : (
            <Card className="bg-muted/30">
              <CardContent className="space-y-3 pt-5 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">Recording workflow</p>
                <ol className="list-inside list-decimal space-y-1.5">
                  <li>Record meeting in Teams (saves to OneDrive).</li>
                  <li>Upload the .mp3/.m4a or the .vtt transcript file here.</li>
                  <li>Whisper transcribes audio automatically.</li>
                  <li>AI extracts actions, decisions, blockers & risks.</li>
                  <li>Existing tasks are matched — no duplicates.</li>
                </ol>
                <p className="pt-1 text-xs">
                  <strong>Tip:</strong> Teams sometimes saves a .vtt caption file alongside
                  the recording in OneDrive — upload that for instant, free transcription.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
