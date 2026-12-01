import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CalendarSync,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  LifeBuoy,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { ImportCanvasModal } from "@/components/ImportCanvasModal";
import { AddCourseDialog, AddDeadlineDialog } from "@/components/QuickAddDialogs";
import { RescueWeekDialog } from "@/components/RescueWeekDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  formatCountdown,
  formatLocalDueDate,
  formatShortDayLabel,
  getUrgencyLevel,
  sortDeadlinesByUrgency,
  type UrgencyLevel,
} from "@/lib/study-logic";
import { useStudy } from "@/lib/study-store";
import type { AccentTone } from "@/lib/study-types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — AnchorStudy" },
      {
        name: "description",
        content: "Track urgency-sorted deadlines, manage your daily study checklist, and launch Rescue My Week.",
      },
      { property: "og:title", content: "Dashboard — AnchorStudy" },
      {
        property: "og:description",
        content: "Track urgency-sorted deadlines, manage your daily study checklist, and launch Rescue My Week.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});

const URGENCY_STYLES: Record<UrgencyLevel, string> = {
  overdue: "bg-urgency-critical-soft text-urgency-critical",
  critical: "bg-urgency-critical-soft text-urgency-critical",
  soon: "bg-urgency-soon-soft text-urgency-soon",
  upcoming: "bg-urgency-upcoming-soft text-urgency-upcoming",
  completed: "bg-success-soft text-success",
};

const TONE_DOT: Record<AccentTone, string> = {
  cobalt: "bg-tone-cobalt",
  sage: "bg-tone-sage",
  amber: "bg-tone-amber",
  plum: "bg-tone-plum",
};

function DashboardPage() {
  const {
    mode,
    data,
    loadingData,
    toggleDeadline,
    deleteDeadline,
    resyncSavedCanvasFeeds,
    dismissDeadlineChanges,
    addDailyTodo,
    toggleDailyTodo,
    deleteDailyTodo,
  } = useStudy();

  const [rescueOpen, setRescueOpen] = useState(false);
  const [canvasModalOpen, setCanvasModalOpen] = useState(false);
  const [resyncing, setResyncing] = useState(false);
  const [addCourseOpen, setAddCourseOpen] = useState(false);
  const [addDeadlineOpen, setAddDeadlineOpen] = useState(false);
  const [todoTitle, setTodoTitle] = useState("");
  const [todoMinutes, setTodoMinutes] = useState("25");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const sortedDeadlines = useMemo(() => sortDeadlinesByUrgency(data.deadlines, now), [data.deadlines, now]);
  const courseById = useMemo(() => new Map(data.courses.map((c) => [c.id, c])), [data.courses]);
  const hasSavedCanvasFeed = useMemo(() => data.courses.some((c) => Boolean(c.canvasIcsUrl)), [data.courses]);
  const changedDeadlines = useMemo(
    () => data.deadlines.filter((d) => d.dueDateChangedAt !== null),
    [data.deadlines],
  );

  const completedTodos = data.dailyTodos.filter((t) => t.isCompleted).length;
  const urgentCount = sortedDeadlines.filter((d) => {
    const lvl = getUrgencyLevel(d.dueAt, d.isCompleted, now);
    return lvl === "overdue" || lvl === "critical" || lvl === "soon";
  }).length;

  if (mode === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading your study desk...
      </div>
    );
  }

  if (mode === "signed-out") {
    return <AuthGate />;
  }

  async function handleAddTodo(e: React.FormEvent) {
    e.preventDefault();
    const clean = todoTitle.trim();
    const parsedMin = Number(todoMinutes);
    if (!clean) return;
    const validMin = Number.isFinite(parsedMin) && parsedMin >= 5 && parsedMin <= 240 ? Math.round(parsedMin) : 25;
    setTodoTitle("");
    await addDailyTodo({ title: clean, estimatedMinutes: validMin });
  }

  async function handleQuickResync() {
    setResyncing(true);
    try {
      const res = await resyncSavedCanvasFeeds();
      if (!res.ok) {
        toast.error(res.error ?? "Could not re-sync Canvas feed.");
        return;
      }
      if (res.changes.length > 0) {
        toast.warning(`Re-sync complete — ${res.changes.length} deadline change(s) detected.`);
      } else {
        toast.success(`Canvas feed up to date (${res.importedCount} new).`);
      }
    } finally {
      setResyncing(false);
    }
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        {changedDeadlines.length > 0 && (
          <section
            role="alert"
            className="rounded-2xl border border-urgency-soon/40 bg-urgency-soon-soft p-4 sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-urgency-soon" />
                <div className="min-w-0 space-y-2">
                  <div>
                    <h2 className="font-display text-lg font-medium text-foreground">
                      Deadline Changes Detected
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Canvas re-sync updated {changedDeadlines.length}{" "}
                      {changedDeadlines.length === 1 ? "assignment due date" : "assignment due dates"}:
                    </p>
                  </div>
                  <ul className="space-y-1">
                    {changedDeadlines.map((dl) => {
                      const course = courseById.get(dl.courseId);
                      return (
                        <li key={dl.id} className="text-xs text-foreground">
                          <span className="font-mono font-medium text-muted-foreground mr-1.5">
                            {course?.code ?? "Course"}
                          </span>
                          <span className="font-medium">{dl.title}</span>:{" "}
                          {dl.previousDueAtUtc && (
                            <span className="line-through text-muted-foreground mr-1.5">
                              {formatLocalDueDate(dl.previousDueAtUtc)}
                            </span>
                          )}
                          <span className="font-medium text-urgency-soon">
                            → {formatLocalDueDate(dl.dueAt)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void dismissDeadlineChanges()}
                aria-label="Dismiss deadline changes alert"
                className="shrink-0 gap-1 text-xs text-foreground hover:bg-background/60"
              >
                <X className="size-3.5" />
                Dismiss
              </Button>
            </div>
          </section>
        )}

        <section className="flex flex-col gap-4 border-b border-border/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
              Today&apos;s anchor
            </p>
            <h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              {urgentCount > 0
                ? `${urgentCount} upcoming ${urgentCount === 1 ? "deadline needs" : "deadlines need"} focus`
                : "Your week is steady and clear"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={() => setRescueOpen(true)} className="gap-2">
              <LifeBuoy className="size-4" />
              Rescue My Week
            </Button>
            <Button type="button" variant="outline" onClick={() => setCanvasModalOpen(true)} className="gap-1.5">
              <CalendarSync className="size-4" />
              Import Canvas Calendar
            </Button>
            {hasSavedCanvasFeed && (
              <Button type="button" variant="outline" disabled={resyncing} onClick={() => void handleQuickResync()} className="gap-1.5">
                <RefreshCw className={cn("size-3.5", resyncing && "animate-spin")} />
                Re-Sync
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => setAddDeadlineOpen(true)} disabled={data.courses.length === 0} className="gap-1.5">
              <Plus className="size-4" />
              Deadline
            </Button>
            <Button type="button" variant="outline" onClick={() => setAddCourseOpen(true)} className="gap-1.5">
              <Plus className="size-4" />
              Course
            </Button>
          </div>
        </section>

        {loadingData ? (
          <p className="text-sm text-muted-foreground">Syncing courses and deadlines...</p>
        ) : (
          <>
            <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
              <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-border/70">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="size-4 text-primary" />
                    <h2 className="font-display text-xl font-medium text-foreground">Upcoming Deadlines</h2>
                  </div>
                  <span className="text-xs text-muted-foreground">Sorted by urgency</span>
                </div>

                {sortedDeadlines.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted-foreground">
                    No deadlines tracked yet. Add a course and deadline to start prioritizing.
                  </div>
                ) : (
                  <ul className="divide-y divide-border/70">
                    {sortedDeadlines.map((dl) => {
                      const course = courseById.get(dl.courseId);
                      const urgency = getUrgencyLevel(dl.dueAt, dl.isCompleted, now);
                      const countdown = dl.isCompleted ? "Completed" : formatCountdown(dl.dueAt, now);
                      const localDue = formatLocalDueDate(dl.dueAt);

                      return (
                        <li key={dl.id} className="group flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-3 min-w-0">
                            <Checkbox
                              id={`dl-${dl.id}`}
                              checked={dl.isCompleted}
                              onCheckedChange={() => void toggleDeadline(dl.id)}
                              className="mt-1"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {course && (
                                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-muted-foreground">
                                    <span className={cn("size-2 rounded-full", TONE_DOT[course.accentTone])} />
                                    {course.code}
                                  </span>
                                )}
                                <span className={cn("rounded-full px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums", URGENCY_STYLES[urgency])}>
                                  {countdown}
                                </span>
                                <span className="text-[11px] capitalize text-muted-foreground">
                                  {dl.isExam ? "Exam" : dl.kind}
                                </span>
                                {dl.gradeWeight > 0 && (
                                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                    {dl.gradeWeight}%
                                  </span>
                                )}
                              </div>
                              <Link
                                to="/workspace/$courseId"
                                params={{ courseId: dl.courseId }}
                                search={{ topic: dl.topicId ?? undefined }}
                                className={cn(
                                  "mt-1 inline-flex items-center gap-1 text-sm font-medium hover:text-primary",
                                  dl.isCompleted ? "line-through text-muted-foreground" : "text-foreground",
                                )}
                              >
                                <span className="truncate">{dl.title}</span>
                                <ArrowUpRight className="size-3.5 shrink-0 opacity-60" />
                              </Link>
                              {localDue && (
                                <p className="mt-0.5 text-[11px] text-muted-foreground">{localDue}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pl-7 sm:pl-0 shrink-0">
                            {dl.kind === "assignment" && !dl.isCompleted && (
                              <Link
                                to="/preflight"
                                search={{ deadline: dl.id }}
                                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                              >
                                <ClipboardCheck className="size-3.5 text-primary" />
                                Pre-Flight
                              </Link>
                            )}
                            <Link
                              to="/workspace/$courseId"
                              params={{ courseId: dl.courseId }}
                              search={{ topic: dl.topicId ?? undefined }}
                              className="inline-flex items-center gap-1 rounded-lg bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                            >
                              Study
                            </Link>
                            <button
                              type="button"
                              onClick={() => void deleteDeadline(dl.id)}
                              aria-label={`Delete deadline ${dl.title}`}
                              className="rounded p-1 text-muted-foreground opacity-60 hover:text-destructive hover:opacity-100"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 flex flex-col">
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-border/70">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-primary" />
                    <h2 className="font-display text-xl font-medium text-foreground">Daily To-Do Checklist</h2>
                  </div>
                  <span className="font-mono text-xs text-muted-foreground">
                    {completedTodos}/{data.dailyTodos.length} done
                  </span>
                </div>

                <form onSubmit={handleAddTodo} className="mt-4 flex items-center gap-2">
                  <Input
                    value={todoTitle}
                    onChange={(e) => setTodoTitle(e.target.value)}
                    placeholder="Add a focused study task..."
                    className="h-9 text-sm"
                    aria-label="New daily task"
                  />
                  <Input
                    type="number"
                    min={5}
                    max={240}
                    value={todoMinutes}
                    onChange={(e) => setTodoMinutes(e.target.value)}
                    aria-label="Estimated minutes"
                    className="h-9 w-16 shrink-0 font-mono text-xs text-center"
                  />
                  <Button type="submit" size="sm" className="h-9 shrink-0">
                    Add
                  </Button>
                </form>

                <ul className="mt-4 flex-1 space-y-2">
                  {data.dailyTodos.length === 0 ? (
                    <li className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                      No tasks scheduled yet. Add one above or run Rescue My Week.
                    </li>
                  ) : (
                    data.dailyTodos.map((todo) => {
                      const course = todo.courseId ? courseById.get(todo.courseId) : undefined;
                      return (
                        <li
                          key={todo.id}
                          className="group flex items-start gap-2.5 rounded-xl border border-border/70 bg-background/60 px-3 py-2.5"
                        >
                          <Checkbox
                            id={`todo-${todo.id}`}
                            checked={todo.isCompleted}
                            onCheckedChange={() => void toggleDailyTodo(todo.id)}
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <label
                              htmlFor={`todo-${todo.id}`}
                              className={cn(
                                "block cursor-pointer text-sm leading-snug",
                                todo.isCompleted ? "line-through text-muted-foreground" : "text-foreground",
                              )}
                            >
                              {todo.title}
                            </label>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                              <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium text-secondary-foreground">
                                {formatShortDayLabel(todo.scheduledDate, now)}
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono">
                                <Clock className="size-3" />
                                {todo.estimatedMinutes}m
                              </span>
                              {course && <span className="font-mono">{course.code}</span>}
                              {todo.isRescued && (
                                <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">
                                  Rescued
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void deleteDailyTodo(todo.id)}
                            aria-label={`Delete task ${todo.title}`}
                            className="rounded p-1 text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              </section>
            </div>

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl font-medium text-foreground">Courses &amp; Exam Topics</h2>
                  <p className="text-sm text-muted-foreground">
                    Click any course or topic to open its unified split-screen Study Workspace.
                  </p>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link to="/courses">Syllabus Uploader &amp; All Courses</Link>
                </Button>
              </div>

              {data.courses.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
                  <BookOpen className="mx-auto size-6 text-muted-foreground" />
                  <p className="mt-2 text-sm font-medium text-foreground">No courses yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">Add your first course to unlock your split-screen study workspace.</p>
                  <Button type="button" size="sm" onClick={() => setAddCourseOpen(true)} className="mt-4">
                    Add your first course
                  </Button>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {data.courses.map((course) => {
                    const courseTopics = data.topics.filter((t) => t.courseId === course.id);
                    const courseTopicIds = new Set(courseTopics.map((t) => t.id));
                    const courseSubs = data.subtopics.filter((s) => courseTopicIds.has(s.topicId));
                    const doneSubs = courseSubs.filter((s) => s.isCompleted).length;
                    const pct = courseSubs.length > 0 ? Math.round((doneSubs / courseSubs.length) * 100) : 0;

                    return (
                      <article
                        key={course.id}
                        className="flex flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/45"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className={cn("size-2.5 rounded-full", TONE_DOT[course.accentTone])} />
                              <span className="font-mono text-xs font-medium text-muted-foreground">{course.code}</span>
                            </div>
                            <Link
                              to="/workspace/$courseId"
                              params={{ courseId: course.id }}
                              search={{ topic: courseTopics[0]?.id }}
                              className="mt-1 block font-display text-xl font-medium text-foreground hover:text-primary"
                            >
                              {course.title}
                            </Link>
                            {course.instructor && (
                              <p className="text-xs text-muted-foreground">{course.instructor}</p>
                            )}
                          </div>
                          <Link
                            to="/workspace/$courseId"
                            params={{ courseId: course.id }}
                            search={{ topic: courseTopics[0]?.id }}
                            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:border-primary/50 hover:text-primary"
                            aria-label={`Open ${course.code} workspace`}
                          >
                            <ArrowUpRight className="size-4" />
                          </Link>
                        </div>

                        <div className="mt-4">
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                            <span>Mastery checklist</span>
                            <span className="font-mono">{doneSubs}/{courseSubs.length} ({pct}%)</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>

                        <div className="mt-4 space-y-1.5 border-t border-border/70 pt-3">
                          {courseTopics.slice(0, 3).map((topic) => (
                            <Link
                              key={topic.id}
                              to="/workspace/$courseId"
                              params={{ courseId: course.id }}
                              search={{ topic: topic.id }}
                              className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs text-foreground transition-colors hover:bg-muted"
                            >
                              <span className="truncate">{topic.title}</span>
                              <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" />
                            </Link>
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <RescueWeekDialog open={rescueOpen} onOpenChange={setRescueOpen} />
      <ImportCanvasModal open={canvasModalOpen} onOpenChange={setCanvasModalOpen} />
      <AddCourseDialog open={addCourseOpen} onOpenChange={setAddCourseOpen} />
      <AddDeadlineDialog open={addDeadlineOpen} onOpenChange={setAddDeadlineOpen} courses={data.courses} />
    </AppShell>
  );
}