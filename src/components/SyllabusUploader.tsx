import { useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CalendarPlus, FileCheck2, FileUp, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { extractSyllabusScheduleFn } from "@/lib/gemini-ai.functions";
import {
  formatLocalDueDate,
  formatShortDayLabel,
  generateExamReviewBlocks,
  parseDemoSyllabusText,
} from "@/lib/study-logic";
import { useStudy } from "@/lib/study-store";
import type { Course, ExtractedSyllabusItem } from "@/lib/study-types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const SAMPLE_SYLLABUS = `Course Schedule & Grading Weights
- Problem Set 4: Regression & Instrumental Variables (10%) - Due Dec 6, 2026
- Lab Report: Synaptic Potentiation Assay (15%) - Due Dec 11, 2026
- Midterm Exam 2: Neural Plasticity & Signaling (25%) - Due Dec 15, 2026
- Final Comprehensive Exam (35%) - Due Dec 22, 2026`;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      const comma = res.indexOf(",");
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error("Could not read PDF file."));
    reader.readAsDataURL(file);
  });
}

export function SyllabusUploader({ courses }: { courses: Course[] }) {
  const { mode, importSyllabusSchedule } = useStudy();
  const extractSyllabus = useServerFn(extractSyllabusScheduleFn);

  const [courseId, setCourseId] = useState<string>(courses[0]?.id ?? "");
  const [fileName, setFileName] = useState<string | null>(null);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [syllabusText, setSyllabusText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState("");
  const [extracted, setExtracted] = useState<ExtractedSyllabusItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === courseId) ?? courses[0] ?? null,
    [courses, courseId],
  );

  const reviewBlocks = useMemo(() => {
    if (!selectedCourse) return [];
    const selectedExams = extracted
      .filter((it) => it.selected && it.isExam)
      .map((it) => ({ title: it.title, dueAtUtc: it.dueAtUtc, courseId: selectedCourse.id }));
    return generateExamReviewBlocks(selectedExams, selectedCourse.code);
  }, [extracted, selectedCourse]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      toast.error("Please upload a syllabus file under 7 MB.");
      return;
    }
    setFileName(file.name);
    setError(null);
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".pdf") || file.type === "application/pdf") {
      const b64 = await fileToBase64(file);
      setPdfBase64(b64);
      toast.success(`Loaded PDF syllabus: ${file.name}`);
    } else {
      const text = await file.text();
      setPdfBase64(null);
      setSyllabusText(text);
      toast.success(`Loaded syllabus text: ${file.name}`);
    }
  }

  async function handleExtract() {
    if (!selectedCourse) {
      toast.error("Create a course first before importing a syllabus.");
      return;
    }
    setExtracting(true);
    setError(null);

    if (mode === "demo") {
      const textToParse = syllabusText.trim() || SAMPLE_SYLLABUS;
      if (!syllabusText.trim()) setSyllabusText(SAMPLE_SYLLABUS);
      const items = parseDemoSyllabusText(textToParse);
      setExtracted(items);
      setSourceLabel("Demo Mode parser");
      setExtracting(false);
      toast.success(`Extracted ${items.length} syllabus dates and backward exam review blocks.`);
      return;
    }

    if (!pdfBase64 && !syllabusText.trim()) {
      setExtracting(false);
      toast.error("Upload a PDF/text syllabus or paste syllabus text first.");
      return;
    }

    try {
      const res = await extractSyllabus({
        data: {
          courseName: `${selectedCourse.code} ${selectedCourse.title}`,
          ...(syllabusText.trim() ? { syllabusText } : {}),
          ...(pdfBase64 ? { pdfBase64 } : {}),
          ...(fileName ? { fileName } : {}),
          referenceIsoDate: new Date().toISOString().slice(0, 10),
        },
      });
      if (!res.ok) {
        setError(res.error ?? "Could not extract schedule from syllabus.");
        return;
      }
      setExtracted(res.items);
      setSourceLabel(`Lovable AI · ${res.model.replace(/^google\//, "")}`);
      toast.success(`Extracted ${res.items.length} items from syllabus.`);
    } catch {
      setError("Could not reach the syllabus extractor. Please try again.");
    } finally {
      setExtracting(false);
    }
  }

  async function handleSaveSchedule() {
    if (!selectedCourse) return;
    const chosen = extracted.filter((i) => i.selected);
    if (chosen.length === 0) return;
    setSaving(true);
    try {
      const res = await importSyllabusSchedule({
        courseId: selectedCourse.id,
        items: chosen,
        reviewBlocks,
      });
      toast.success(
        `Added ${res.assignmentsAdded} syllabus items and ${res.reviewBlocksAdded} backward exam review blocks.`,
      );
      setExtracted([]);
      setFileName(null);
      setPdfBase64(null);
      setSyllabusText("");
    } finally {
      setSaving(false);
    }
  }

  const selectedCount = extracted.filter((i) => i.selected).length;

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept=".pdf,.txt,.md"
        onChange={(e) => void handleFileChange(e)}
      />

      <div className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            <h2 className="font-display text-xl font-medium text-foreground">
              Syllabus-to-Schedule Uploader
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Upload a PDF or text syllabus to extract assignments, due dates, grade weights, and auto-create 7-day, 3-day, and 1-day exam review blocks.
          </p>
        </div>
        {sourceLabel && (
          <span className="self-start rounded-full bg-secondary px-2.5 py-0.5 font-mono text-[11px] text-secondary-foreground sm:self-center">
            {sourceLabel}
          </span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="syl-course">Target course</Label>
              <Select
                value={selectedCourse?.id ?? ""}
                onValueChange={setCourseId}
                disabled={courses.length === 0}
              >
                <SelectTrigger id="syl-course" className="bg-background">
                  <SelectValue placeholder="Add a course first" />
                </SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              className="gap-1.5"
            >
              <FileUp className="size-4" />
              Upload PDF / Text
            </Button>
          </div>

          {fileName && (
            <p className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
              <FileCheck2 className="size-3.5" />
              {fileName} {pdfBase64 ? "(PDF ready for AI extraction)" : ""}
            </p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="syl-text">Or paste syllabus dates &amp; grading table</Label>
            <Textarea
              id="syl-text"
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              placeholder="Paste syllabus schedule lines (e.g. Midterm Exam 25% — Dec 15, Problem Set 4 10% — Dec 6)..."
              className="min-h-36 font-mono text-xs leading-relaxed"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              disabled={extracting || courses.length === 0}
              onClick={() => void handleExtract()}
              className="gap-1.5"
            >
              {extracting ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {extracting ? "Extracting schedule..." : "Extract Schedule"}
            </Button>
            {mode === "demo" && !syllabusText.trim() && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setSyllabusText(SAMPLE_SYLLABUS)}
              >
                Load sample syllabus
              </Button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-background/60 p-4 flex flex-col justify-between space-y-4">
          {extracted.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-8 text-center text-xs text-muted-foreground">
              <CalendarPlus className="size-6 mb-2 opacity-60" />
              <p className="font-medium text-foreground">Extracted items appear here</p>
              <p className="mt-1 max-w-xs">
                Every detected exam automatically gets backward review blocks scheduled 7 days, 3 days, and 1 day before exam day.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Assignments &amp; Exams ({selectedCount} selected)
                </p>
                {extracted.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-2.5 rounded-lg border border-border bg-card p-2.5"
                  >
                    <Checkbox
                      checked={item.selected}
                      onCheckedChange={() =>
                        setExtracted((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, selected: !x.selected } : x)),
                        )
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-foreground">{item.title}</span>
                        {item.isExam && (
                          <span className="rounded bg-urgency-critical-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-urgency-critical">
                            Exam
                          </span>
                        )}
                        {item.gradeWeight > 0 && (
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-secondary-foreground">
                            {item.gradeWeight}%
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {formatLocalDueDate(item.dueAtUtc)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setExtracted((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, isExam: !x.isExam } : x)),
                        )
                      }
                      className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                    >
                      {item.isExam ? "Mark Task" : "Mark Exam"}
                    </button>
                  </div>
                ))}

                {reviewBlocks.length > 0 && (
                  <div className="pt-2 space-y-1.5 border-t border-border/70">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Auto-created Backward Exam Review Blocks ({reviewBlocks.length})
                    </p>
                    {reviewBlocks.map((rb) => (
                      <div
                        key={rb.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-accent/60 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="truncate text-foreground">{rb.title}</span>
                        <span className="shrink-0 font-mono text-muted-foreground">
                          {formatShortDayLabel(rb.scheduledDate)} · {rb.estimatedMinutes}m
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Button
                type="button"
                disabled={saving || selectedCount === 0}
                onClick={() => void handleSaveSchedule()}
                className="w-full"
              >
                {saving
                  ? "Saving schedule..."
                  : `Save ${selectedCount} Items & ${reviewBlocks.length} Review Blocks`}
              </Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}