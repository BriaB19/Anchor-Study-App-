import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, BookOpen, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { AddCourseDialog } from "@/components/QuickAddDialogs";
import { SyllabusUploader } from "@/components/SyllabusUploader";
import { Button } from "@/components/ui/button";
import { useStudy } from "@/lib/study-store";
import type { AccentTone } from "@/lib/study-types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/courses")({
  head: () => ({
    meta: [
      { title: "Courses & Syllabus Schedule — AnchorStudy" },
      {
        name: "description",
        content: "Manage your courses and upload a PDF or text syllabus to extract assignments, grade weights, and backward exam review blocks.",
      },
      { property: "og:title", content: "Courses & Syllabus Schedule — AnchorStudy" },
      {
        property: "og:description",
        content: "Manage your courses and upload a PDF or text syllabus to extract assignments, grade weights, and backward exam review blocks.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CoursesPage,
});

const TONE_DOT: Record<AccentTone, string> = {
  cobalt: "bg-tone-cobalt",
  sage: "bg-tone-sage",
  amber: "bg-tone-amber",
  plum: "bg-tone-plum",
};

function CoursesPage() {
  const { mode, data } = useStudy();
  const [addCourseOpen, setAddCourseOpen] = useState(false);

  if (mode === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading your courses...
      </div>
    );
  }

  if (mode === "signed-out") {
    return <AuthGate />;
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        <section className="flex flex-col gap-4 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
              Course roster &amp; syllabus import
            </p>
            <h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              Courses
            </h1>
          </div>
          <Button type="button" onClick={() => setAddCourseOpen(true)} className="gap-1.5 self-start sm:self-auto">
            <Plus className="size-4" />
            Add Course
          </Button>
        </section>

        <SyllabusUploader courses={data.courses} />

        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl font-medium text-foreground">Active Courses</h2>
            <p className="text-sm text-muted-foreground">
              Open any course to study its exam topics, subtopics, and Markdown notes.
            </p>
          </div>

          {data.courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
              <BookOpen className="mx-auto size-6 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium text-foreground">No courses added yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Add a course first so you can upload its syllabus and build your exam schedule.
              </p>
              <Button type="button" size="sm" onClick={() => setAddCourseOpen(true)} className="mt-4">
                Add your first course
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {data.courses.map((course) => {
                const courseTopics = data.topics
                  .filter((t) => t.courseId === course.id)
                  .sort((a, b) => a.sortOrder - b.sortOrder);
                const topicIds = new Set(courseTopics.map((t) => t.id));
                const courseSubs = data.subtopics.filter((s) => topicIds.has(s.topicId));
                const masteredSubs = courseSubs.filter((s) => s.isCompleted).length;
                const pct = courseSubs.length > 0 ? Math.round((masteredSubs / courseSubs.length) * 100) : 0;
                const openAssignments = data.deadlines.filter((d) => d.courseId === course.id && !d.isCompleted).length;

                return (
                  <article
                    key={course.id}
                    className="flex flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/45"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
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

                    <div className="mt-4 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>Subtopic mastery · {openAssignments} open deadlines</span>
                        <span className="font-mono">{masteredSubs}/{courseSubs.length} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <div className="mt-4 space-y-1 border-t border-border/70 pt-3">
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
      </main>

      <AddCourseDialog open={addCourseOpen} onOpenChange={setAddCourseOpen} />
    </AppShell>
  );
}