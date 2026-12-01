import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, FileEdit, FolderTree } from "lucide-react";
import { ActiveRecallModal } from "@/components/ActiveRecallModal";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { MarkdownNotesEditor } from "@/components/MarkdownNotesEditor";
import { PomodoroBar } from "@/components/PomodoroBar";
import { AddCourseDialog, AddTopicDialog } from "@/components/QuickAddDialogs";
import { TopicSidebar } from "@/components/TopicSidebar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStudy } from "@/lib/study-store";
import type { ExamTopic, Subtopic } from "@/lib/study-types";

export const Route = createFileRoute("/workspace/$courseId")({
  validateSearch: (search: Record<string, unknown>): { topic: string | undefined } => ({
    topic: typeof search["topic"] === "string" ? search["topic"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Study Workspace — AnchorStudy" },
      {
        name: "description",
        content: "Unified split-screen study workspace with collapsible exam topics, subtopics checklists, linked files, Markdown notes, and a pinned Pomodoro timer.",
      },
      { property: "og:title", content: "Study Workspace — AnchorStudy" },
      {
        property: "og:description",
        content: "Unified split-screen study workspace with collapsible exam topics, subtopics checklists, linked files, Markdown notes, and a pinned Pomodoro timer.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WorkspacePage,
});

function WorkspacePage() {
  const { courseId } = Route.useParams();
  const { topic: topicParam } = Route.useSearch();
  const navigate = useNavigate();
  const { mode, data, updateTopicNotes } = useStudy();

  const [mobilePane, setMobilePane] = useState<"topics" | "notes">("notes");
  const [addTopicOpen, setAddTopicOpen] = useState(false);
  const [addCourseOpen, setAddCourseOpen] = useState(false);
  const [recallTarget, setRecallTarget] = useState<{
    topic: ExamTopic;
    subtopic: Subtopic;
    reason: "pomodoro" | "checkoff";
  } | null>(null);

  const course = useMemo(
    () => data.courses.find((c) => c.id === courseId) ?? data.courses[0] ?? null,
    [data.courses, courseId],
  );

  const courseTopics = useMemo(
    () =>
      course
        ? data.topics
            .filter((t) => t.courseId === course.id)
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : [],
    [data.topics, course],
  );

  const activeTopic = useMemo(() => {
    if (topicParam) {
      const found = courseTopics.find((t) => t.id === topicParam);
      if (found) return found;
    }
    return courseTopics[0] ?? null;
  }, [courseTopics, topicParam]);

  const activeTopicSubtopics = useMemo(() => {
    if (!activeTopic) return [];
    return data.subtopics
      .filter((s) => s.topicId === activeTopic.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [activeTopic, data.subtopics]);

  const persistedSessionsCount = useMemo(
    () => data.pomodoroSessions.filter((s) => s.completed).length,
    [data.pomodoroSessions],
  );

  useEffect(() => {
    if (course && course.id !== courseId) {
      void navigate({
        to: "/workspace/$courseId",
        params: { courseId: course.id },
        search: { topic: courseTopics[0]?.id },
        replace: true,
      });
    }
  }, [course, courseId, courseTopics, navigate]);

  if (mode === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Opening study workspace...
      </div>
    );
  }

  if (mode === "signed-out") {
    return <AuthGate />;
  }

  if (!course) {
    return (
      <AppShell>
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <BookOpen className="mx-auto size-8 text-muted-foreground" />
          <h1 className="mt-3 font-display text-3xl font-medium">Create your first course</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Add a course to open its split-screen study workspace with exam topics, files, and Markdown notes.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button type="button" onClick={() => setAddCourseOpen(true)}>Add Course</Button>
            <Button asChild variant="outline">
              <Link to="/dashboard">Back to Dashboard</Link>
            </Button>
          </div>
        </div>
        <AddCourseDialog open={addCourseOpen} onOpenChange={setAddCourseOpen} />
      </AppShell>
    );
  }

  function handleSelectTopic(topicId: string) {
    if (!course) return;
    void navigate({
      to: "/workspace/$courseId",
      params: { courseId: course.id },
      search: { topic: topicId },
      replace: true,
    });
    setMobilePane("notes");
  }

  function handleFocusComplete(subtopicId: string | null) {
    if (!subtopicId || !activeTopic) return;
    const target = data.subtopics.find((s) => s.id === subtopicId);
    if (!target) return;
    setRecallTarget({ topic: activeTopic, subtopic: target, reason: "pomodoro" });
  }

  return (
    <AppShell>
      <div className="mx-auto flex h-[calc(100vh-3.5rem)] max-w-7xl flex-col px-0 md:px-6 md:py-4">
        <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-background px-4 py-2.5 md:hidden">
          <Link to="/dashboard" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <ArrowLeft className="size-3.5" />
            {course.code}
          </Link>
          <Tabs value={mobilePane} onValueChange={(v) => setMobilePane(v as "topics" | "notes")}>
            <TabsList className="h-8">
              <TabsTrigger value="topics" className="gap-1.5 text-xs">
                <FolderTree className="size-3.5" />
                Topics &amp; Files
              </TabsTrigger>
              <TabsTrigger value="notes" className="gap-1.5 text-xs">
                <FileEdit className="size-3.5" />
                Notes
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="grid flex-1 min-h-0 overflow-hidden md:grid-cols-[340px_1fr] md:rounded-2xl md:border md:border-border md:bg-card md:shadow-2xs lg:grid-cols-[370px_1fr]">
          <div className={mobilePane === "topics" ? "flex min-h-0 flex-col md:border-r md:border-border/80" : "hidden min-h-0 flex-col md:flex md:border-r md:border-border/80"}>
            <TopicSidebar
              course={course}
              allCourses={data.courses}
              topics={courseTopics}
              subtopics={data.subtopics}
              topicFiles={data.topicFiles}
              activeTopicId={activeTopic?.id ?? ""}
              onSelectTopic={handleSelectTopic}
              onAddTopicOpen={() => setAddTopicOpen(true)}
              onRequestActiveRecall={(topic, subtopic) =>
                setRecallTarget({ topic, subtopic, reason: "checkoff" })
              }
            />
          </div>

          <section className={mobilePane === "notes" ? "flex min-h-0 flex-col bg-card" : "hidden min-h-0 flex-col bg-card md:flex"}>
            <PomodoroBar
              topicTitle={activeTopic?.title ?? course.title}
              subtopics={activeTopicSubtopics}
              persistedCount={persistedSessionsCount}
              onFocusComplete={handleFocusComplete}
            />

            {activeTopic ? (
              <div className="flex flex-1 flex-col min-h-0">
                <div className="border-b border-border/70 px-5 py-3.5 sm:px-7">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {course.code} · {course.title}
                  </p>
                  <h1 className="mt-0.5 font-display text-2xl font-medium text-foreground">
                    {activeTopic.title}
                  </h1>
                </div>
                <MarkdownNotesEditor
                  topicId={activeTopic.id}
                  topicTitle={activeTopic.title}
                  initialValue={activeTopic.notesMarkdown}
                  onSave={(md) => updateTopicNotes(activeTopic.id, md)}
                />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <p className="font-display text-xl font-medium text-foreground">No exam topic selected</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Add an exam topic on the left to start writing Markdown study notes.
                </p>
                <Button type="button" size="sm" onClick={() => setAddTopicOpen(true)} className="mt-4">
                  Add Exam Topic
                </Button>
              </div>
            )}
          </section>
        </div>
      </div>

      <AddTopicDialog
        open={addTopicOpen}
        onOpenChange={setAddTopicOpen}
        courseId={course.id}
        onCreated={(id) => handleSelectTopic(id)}
      />
      <ActiveRecallModal
        open={recallTarget !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setRecallTarget(null);
        }}
        courseTitle={`${course.code} ${course.title}`}
        topic={recallTarget?.topic ?? null}
        subtopic={recallTarget?.subtopic ?? null}
        triggerReason={recallTarget?.reason ?? "checkoff"}
      />
    </AppShell>
  );
}