import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { checkCriterionCoverage, parseRubricCriteria } from "@/lib/study-logic";
import { useStudy } from "@/lib/study-store";
import type { RubricCriterion } from "@/lib/study-types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/preflight")({
  validateSearch: (search: Record<string, unknown>): { deadline: string | undefined } => ({
    deadline: typeof search["deadline"] === "string" ? search["deadline"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Assignment Pre-Flight — AnchorStudy" },
      {
        name: "description",
        content: "Upload assignment drafts and grading rubrics to verify every criterion before submitting.",
      },
      { property: "og:title", content: "Assignment Pre-Flight — AnchorStudy" },
      {
        property: "og:description",
        content: "Upload assignment drafts and grading rubrics to verify every criterion before submitting.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PreflightPage,
});

function PreflightPage() {
  const { deadline: deadlineParam } = Route.useSearch();
  const { mode, data, dataReady, upsertPreflight, uploadPreflightFile } = useStudy();

  const [selectedId, setSelectedId] = useState<string>("new");
  const [mobileTab, setMobileTab] = useState<"uploads" | "checklist">("uploads");
  const [assignmentTitle, setAssignmentTitle] = useState("");
  const [courseId, setCourseId] = useState<string>("none");
  const [draftFileName, setDraftFileName] = useState<string | null>(null);
  const [draftStoragePath, setDraftStoragePath] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [rubricFileName, setRubricFileName] = useState<string | null>(null);
  const [rubricStoragePath, setRubricStoragePath] = useState<string | null>(null);
  const [rubricText, setRubricText] = useState("");
  const [checklist, setChecklist] = useState<RubricCriterion[]>([]);
  const [customCriterion, setCustomCriterion] = useState("");
  const [saving, setSaving] = useState(false);

  const draftInputRef = useRef<HTMLInputElement | null>(null);
  const rubricInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (hydratedRef.current) return;
    if (!dataReady || (mode !== "auth" && mode !== "demo")) return;
    hydratedRef.current = true;

    const byDeadline = deadlineParam
      ? data.preflights.find((p) => p.deadlineId === deadlineParam)
      : undefined;
    const initial = byDeadline ?? data.preflights[0];

    if (initial) {
      setSelectedId(initial.id);
      setAssignmentTitle(initial.assignmentTitle);
      setCourseId(initial.courseId ?? "none");
      setDraftFileName(initial.draftFileName);
      setDraftStoragePath(initial.draftStoragePath);
      setDraftText(initial.draftText);
      setRubricFileName(initial.rubricFileName);
      setRubricStoragePath(initial.rubricStoragePath);
      setRubricText(initial.rubricText);
      setChecklist(initial.checklist);
      return;
    }

    if (deadlineParam) {
      const dl = data.deadlines.find((d) => d.id === deadlineParam);
      if (dl) {
        setAssignmentTitle(dl.title);
        setCourseId(dl.courseId);
      }
    }
  }, [mode, dataReady, deadlineParam, data.preflights, data.deadlines]);

  const checkedCount = checklist.filter((c) => c.checked).length;
  const readinessPct = checklist.length > 0 ? Math.round((checkedCount / checklist.length) * 100) : 0;
  const draftWords = useMemo(() => {
    const trimmed = draftText.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [draftText]);

  if (mode === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading Pre-Flight view...
      </div>
    );
  }

  if (mode === "signed-out") {
    return <AuthGate />;
  }

  function loadSubmission(id: string) {
    setSelectedId(id);
    if (id === "new") {
      setAssignmentTitle("");
      setCourseId(data.courses[0]?.id ?? "none");
      setDraftFileName(null);
      setDraftStoragePath(null);
      setDraftText("");
      setRubricFileName(null);
      setRubricStoragePath(null);
      setRubricText("");
      setChecklist([]);
      return;
    }
    const found = data.preflights.find((p) => p.id === id);
    if (!found) return;
    setAssignmentTitle(found.assignmentTitle);
    setCourseId(found.courseId ?? "none");
    setDraftFileName(found.draftFileName);
    setDraftStoragePath(found.draftStoragePath);
    setDraftText(found.draftText);
    setRubricFileName(found.rubricFileName);
    setRubricStoragePath(found.rubricStoragePath);
    setRubricText(found.rubricText);
    setChecklist(found.checklist);
  }

  async function handleDraftUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const res = await uploadPreflightFile(file, "draft");
    setDraftFileName(res.fileName);
    setDraftStoragePath(res.storagePath);
    if (res.extractedText) setDraftText(res.extractedText);
    if (!assignmentTitle.trim()) setAssignmentTitle(file.name.replace(/\.[^.]+$/, ""));
    toast.success(`Attached draft: ${res.fileName}`);
  }

  async function handleRubricUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const res = await uploadPreflightFile(file, "rubric");
    setRubricFileName(res.fileName);
    setRubricStoragePath(res.storagePath);
    if (res.extractedText) {
      setRubricText(res.extractedText);
      const parsed = parseRubricCriteria(res.extractedText);
      if (parsed.length > 0) setChecklist(parsed);
    }
    toast.success(`Attached rubric: ${res.fileName}`);
  }

  function handleExtractCriteria() {
    const parsed = parseRubricCriteria(rubricText);
    if (parsed.length === 0) {
      toast.error("Paste or upload rubric lines first to build a checklist.");
      return;
    }
    setChecklist(parsed);
    setMobileTab("checklist");
    toast.success(`Extracted ${parsed.length} rubric criteria.`);
  }

  function handleAddCustomCriterion(e: React.FormEvent) {
    e.preventDefault();
    const clean = customCriterion.trim();
    if (!clean) return;
    setChecklist((prev) => [
      ...prev,
      { id: `crit-${Date.now()}`, criterion: clean, weight: "", checked: false, note: "" },
    ]);
    setCustomCriterion("");
  }

  async function handleSave() {
    const title = assignmentTitle.trim();
    if (!title) {
      toast.error("Give this assignment a title before saving.");
      return;
    }
    setSaving(true);
    try {
      const saved = await upsertPreflight({
        ...(selectedId !== "new" ? { id: selectedId } : {}),
        courseId: courseId === "none" ? null : courseId,
        deadlineId: deadlineParam ?? null,
        assignmentTitle: title,
        draftFileName,
        draftStoragePath,
        draftText,
        rubricFileName,
        rubricStoragePath,
        rubricText,
        checklist,
      });
      if (saved) {
        setSelectedId(saved.id);
        toast.success("Pre-flight check saved.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <section className="flex flex-col gap-4 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
              Pre-submission audit
            </p>
            <h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              Assignment Pre-Flight
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selectedId} onValueChange={loadSubmission}>
              <SelectTrigger className="h-9 w-56 bg-card text-sm" aria-label="Select pre-flight check">
                <SelectValue placeholder="Choose pre-flight" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="new">+ New Pre-Flight Check</SelectItem>
                {data.preflights.map((pf) => (
                  <SelectItem key={pf.id} value={pf.id}>
                    {pf.assignmentTitle}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" onClick={() => void handleSave()} disabled={saving}>
              {saving ? "Saving..." : "Save Check"}
            </Button>
          </div>
        </section>

        <div className="md:hidden">
          <Tabs value={mobileTab} onValueChange={(v) => setMobileTab(v as "uploads" | "checklist")}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="uploads">Draft &amp; Rubric</TabsTrigger>
              <TabsTrigger value="checklist">Rubric Check ({checkedCount}/{checklist.length})</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section className={cn("space-y-5", mobileTab !== "uploads" && "hidden md:block")}>
            <div className="grid gap-3 rounded-2xl border border-border bg-card p-5 sm:grid-cols-[1fr_200px]">
              <div className="space-y-1.5">
                <Label htmlFor="pf-title">Assignment title</Label>
                <Input
                  id="pf-title"
                  value={assignmentTitle}
                  onChange={(e) => setAssignmentTitle(e.target.value)}
                  placeholder="e.g. Primary Source Essay: Marshall Plan"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-course">Course</Label>
                <Select value={courseId} onValueChange={setCourseId}>
                  <SelectTrigger id="pf-course"><SelectValue placeholder="Select course" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">General</SelectItem>
                    {data.courses.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.code}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <input
                ref={draftInputRef}
                type="file"
                className="hidden"
                accept=".txt,.md,.pdf,.doc,.docx"
                onChange={handleDraftUpload}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="size-4 text-primary" />
                  <h2 className="font-display text-lg font-medium">Assignment Draft</h2>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => draftInputRef.current?.click()} className="gap-1.5">
                  <Upload className="size-3.5" />
                  Upload Draft
                </Button>
              </div>
              {draftFileName && (
                <p className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
                  <FileCheck2 className="size-3.5" />
                  {draftFileName}
                </p>
              )}
              <Textarea
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Upload a .md/.txt/.pdf/.docx draft or paste your draft text here to cross-check against rubric keywords..."
                className="min-h-44 text-sm leading-relaxed"
              />
              <p className="text-right font-mono text-[11px] text-muted-foreground">{draftWords} words</p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <input
                ref={rubricInputRef}
                type="file"
                className="hidden"
                accept=".txt,.md,.pdf,.doc,.docx"
                onChange={handleRubricUpload}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="size-4 text-primary" />
                  <h2 className="font-display text-lg font-medium">Grading Rubric</h2>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => rubricInputRef.current?.click()} className="gap-1.5">
                    <Upload className="size-3.5" />
                    Upload Rubric
                  </Button>
                  <Button type="button" size="sm" onClick={handleExtractCriteria} className="gap-1.5">
                    <Sparkles className="size-3.5" />
                    Build Checklist
                  </Button>
                </div>
              </div>
              {rubricFileName && (
                <p className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
                  <FileCheck2 className="size-3.5" />
                  {rubricFileName}
                </p>
              )}
              <Textarea
                value={rubricText}
                onChange={(e) => setRubricText(e.target.value)}
                placeholder="Upload or paste grading rubric criteria (one per line, e.g. '1. Clear thesis statement (25 pts)')..."
                className="min-h-36 font-mono text-xs leading-relaxed"
              />
            </div>
          </section>

          <section className={cn("rounded-2xl border border-border bg-card p-5 sm:p-6 flex flex-col", mobileTab !== "checklist" && "hidden md:flex")}>
            <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-4">
              <div>
                <h2 className="font-display text-xl font-medium text-foreground">Pre-Flight Readiness</h2>
                <p className="text-xs text-muted-foreground">
                  Verify every grading rubric requirement before submitting.
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full px-3 py-1 font-mono text-xs font-medium",
                  readinessPct === 100 && checklist.length > 0
                    ? "bg-success-soft text-success"
                    : "bg-secondary text-secondary-foreground",
                )}
              >
                {readinessPct}% ready
              </span>
            </div>

            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full transition-all", readinessPct === 100 && checklist.length > 0 ? "bg-success" : "bg-primary")}
                style={{ width: `${readinessPct}%` }}
              />
            </div>

            <div className="mt-5 flex-1 space-y-2.5">
              {checklist.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                  Upload or paste a grading rubric and click <strong>Build Checklist</strong>, or add criteria below.
                </div>
              ) : (
                checklist.map((item) => {
                  const coverage = checkCriterionCoverage(item.criterion, draftText);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-border/80 bg-background/60 p-3.5 space-y-2"
                    >
                      <div className="flex items-start gap-2.5">
                        <Checkbox
                          id={`crit-${item.id}`}
                          checked={item.checked}
                          onCheckedChange={() =>
                            setChecklist((prev) =>
                              prev.map((c) => (c.id === item.id ? { ...c, checked: !c.checked } : c)),
                            )
                          }
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <label
                            htmlFor={`crit-${item.id}`}
                            className={cn(
                              "block cursor-pointer text-sm leading-snug",
                              item.checked ? "line-through text-muted-foreground" : "text-foreground",
                            )}
                          >
                            {item.criterion}
                          </label>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            {item.weight && (
                              <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-secondary-foreground">
                                {item.weight}
                              </span>
                            )}
                            {draftText.trim() && (
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium",
                                  coverage === "matched"
                                    ? "bg-success-soft text-success"
                                    : "bg-urgency-soon-soft text-urgency-soon",
                                )}
                              >
                                {coverage === "matched" ? (
                                  <>
                                    <CheckCircle2 className="size-3" />
                                    Terms found in draft
                                  </>
                                ) : (
                                  "Double-check in draft"
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setChecklist((prev) => prev.filter((c) => c.id !== item.id))}
                          aria-label={`Remove criterion ${item.criterion}`}
                          className="rounded p-1 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                      <Input
                        value={item.note}
                        onChange={(e) =>
                          setChecklist((prev) =>
                            prev.map((c) => (c.id === item.id ? { ...c, note: e.target.value } : c)),
                          )
                        }
                        placeholder="Optional verification note..."
                        className="h-8 bg-card text-xs"
                      />
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleAddCustomCriterion} className="mt-4 flex items-center gap-2 border-t border-border/70 pt-4">
              <Input
                value={customCriterion}
                onChange={(e) => setCustomCriterion(e.target.value)}
                placeholder="Add a custom pre-flight check..."
                className="h-9 text-sm"
              />
              <Button type="submit" size="sm" variant="outline" className="h-9 shrink-0 gap-1">
                <Plus className="size-3.5" />
                Add
              </Button>
            </form>
          </section>
        </div>
      </main>
    </AppShell>
  );
}