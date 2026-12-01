import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { syncCanvasCalendarFn, type CanvasSyncResult, type SyncedDeadlineChange } from "./canvas-sync.functions";
import { createDemoStudyData } from "./demo-data";
import { createSampleCanvasIcs, matchCourseByHint, parseIcsEvents } from "./ics-parser";
import { reorderByIndex, toLocalDateString } from "./study-logic";
import type {
  AccentTone,
  AssignmentStatus,
  Course,
  DailyTodo,
  Deadline,
  DeadlineKind,
  ExamReviewBlock,
  ExamTopic,
  ExtractedSyllabusItem,
  PomodoroSession,
  PreflightSubmission,
  RescueBlock,
  RubricCriterion,
  StudyData,
  Subtopic,
  TopicFile,
  TopicFileType,
} from "./study-types";

const DEMO_KEY = "anchorstudy_demo_active_v1";
const DEMO_DATA_KEY = "anchorstudy_demo_data_v1";
const STORAGE_BUCKET = "assignment-files";

const EMPTY_DATA: StudyData = {
  courses: [],
  topics: [],
  subtopics: [],
  topicFiles: [],
  deadlines: [],
  dailyTodos: [],
  preflights: [],
  pomodoroSessions: [],
};

export type StudyMode = "loading" | "auth" | "demo" | "signed-out";

interface StudyContextValue {
  mode: StudyMode;
  user: User | null;
  data: StudyData;
  loadingData: boolean;
  dataReady: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  signOut: () => Promise<void>;
  addCourse: (input: { code: string; title: string; instructor: string; accentTone: AccentTone }) => Promise<Course | null>;
  addTopic: (input: { courseId: string; title: string; examDate?: string | null }) => Promise<ExamTopic | null>;
  reorderTopic: (courseId: string, topicId: string, direction: "up" | "down") => Promise<void>;
  updateTopicNotes: (topicId: string, notesMarkdown: string) => Promise<void>;
  addSubtopic: (topicId: string, title: string) => Promise<void>;
  reorderSubtopic: (topicId: string, subtopicId: string, direction: "up" | "down") => Promise<void>;
  toggleSubtopic: (subtopicId: string) => Promise<void>;
  setSubtopicMastery: (subtopicId: string, input: { mastered: boolean; nextReviewAtUtc: string | null }) => Promise<void>;
  deleteSubtopic: (subtopicId: string) => Promise<void>;
  addTopicFile: (input: { topicId: string; name: string; fileType: TopicFileType; file?: File; externalUrl?: string }) => Promise<void>;
  deleteTopicFile: (fileId: string) => Promise<void>;
  openTopicFile: (file: TopicFile) => Promise<void>;
  addDeadline: (input: {
    courseId: string;
    topicId?: string | null;
    title: string;
    kind: DeadlineKind;
    dueAt: string;
    gradeWeight?: number;
    isExam?: boolean;
    estimatedMinutes: number;
  }) => Promise<void>;
  toggleDeadline: (deadlineId: string) => Promise<void>;
  deleteDeadline: (deadlineId: string) => Promise<void>;
  syncCanvasCalendar: (input: { icsUrl: string; defaultCourseId?: string | null; demoShift?: boolean }) => Promise<CanvasSyncResult>;
  resyncSavedCanvasFeeds: () => Promise<CanvasSyncResult>;
  dismissDeadlineChanges: () => Promise<void>;
  logPomodoroSession: (input: { subtopicId: string | null; plannedMinutes: number; actualMinutes: number; microGoal: string; completed: boolean }) => Promise<void>;
  addDailyTodo: (input: { title: string; courseId?: string | null; estimatedMinutes?: number; scheduledDate?: string; isRescued?: boolean }) => Promise<void>;
  addBulkTodos: (items: Array<{ title: string; courseId?: string | null; estimatedMinutes: number; scheduledDate?: string; isRescued: boolean }>) => Promise<void>;
  applyRescuePlan: (blocks: RescueBlock[]) => Promise<number>;
  importSyllabusSchedule: (input: {
    courseId: string;
    items: ExtractedSyllabusItem[];
    reviewBlocks: ExamReviewBlock[];
  }) => Promise<{ assignmentsAdded: number; reviewBlocksAdded: number }>;
  toggleDailyTodo: (todoId: string) => Promise<void>;
  deleteDailyTodo: (todoId: string) => Promise<void>;
  upsertPreflight: (input: {
    id?: string;
    courseId: string | null;
    deadlineId: string | null;
    assignmentTitle: string;
    draftFileName: string | null;
    draftStoragePath: string | null;
    draftText: string;
    rubricFileName: string | null;
    rubricStoragePath: string | null;
    rubricText: string;
    checklist: RubricCriterion[];
  }) => Promise<PreflightSubmission | null>;
  uploadPreflightFile: (file: File, kind: "draft" | "rubric") => Promise<{ fileName: string; storagePath: string | null; extractedText: string }>;
}

const StudyContext = createContext<StudyContextValue | null>(null);

function parseChecklist(raw: Json): RubricCriterion[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is { [key: string]: Json | undefined } =>
        typeof item === "object" && item !== null && !Array.isArray(item),
    )
    .map((item, idx) => ({
      id: typeof item["id"] === "string" ? item["id"] : `crit-${idx + 1}`,
      criterion: typeof item["criterion"] === "string" ? item["criterion"] : "",
      weight: typeof item["weight"] === "string" ? item["weight"] : "",
      checked: Boolean(item["checked"]),
      note: typeof item["note"] === "string" ? item["note"] : "",
    }))
    .filter((item) => item.criterion.length > 0);
}

async function extractReadableText(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv") || file.type.startsWith("text/")) {
    return await file.text();
  }
  return "";
}

export function StudyProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const runCanvasSync = useServerFn(syncCanvasCalendarFn);
  const [mode, setMode] = useState<StudyMode>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<StudyData>(EMPTY_DATA);
  const [loadingData, setLoadingData] = useState(false);
  const [dataReady, setDataReady] = useState(false);

  const persistDemo = useCallback((next: StudyData) => {
    setData(next);
    try {
      window.sessionStorage.setItem(DEMO_DATA_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota issues in demo mode
    }
  }, []);

  const loadCloudData = useCallback(async () => {
    setLoadingData(true);
    setDataReady(false);
    try {
      const [coursesRes, topicsRes, notesRes, subsRes, filesRes, assignmentsRes, todosRes, preflightsRes, sessionsRes] =
        await Promise.all([
          supabase.from("courses").select("*").order("created_at", { ascending: true }).limit(50),
          supabase.from("topics").select("*").order("order_index", { ascending: true }).limit(200),
          supabase.from("notes").select("*").limit(200),
          supabase.from("subtopics").select("*").order("sort_order", { ascending: true }).limit(500),
          supabase.from("files").select("*").order("created_at", { ascending: false }).limit(200),
          supabase.from("assignments").select("*").order("due_at_utc", { ascending: true }).limit(200),
          supabase.from("daily_todos").select("*").order("scheduled_date", { ascending: true }).order("created_at", { ascending: true }).limit(200),
          supabase.from("preflight_submissions").select("*").order("updated_at", { ascending: false }).limit(50),
          supabase.from("pomodoro_sessions").select("*").order("created_at", { ascending: false }).limit(100),
        ]);

      const noteByTopic = new Map(
        (notesRes.data ?? []).map((n) => [n.topic_id, { markdown: n.content_markdown, updatedAt: n.updated_at }]),
      );

      setData({
        courses: (coursesRes.data ?? []).map((r) => ({
          id: r.id,
          code: r.code,
          title: r.name || r.title,
          instructor: r.instructor,
          accentTone: (["cobalt", "sage", "amber", "plum"].includes(r.color || r.accent_tone)
            ? r.color || r.accent_tone
            : "cobalt") as AccentTone,
          canvasIcsUrl: r.canvas_ics_url,
          createdAt: r.created_at,
        })),
        topics: (topicsRes.data ?? []).map((r) => {
          const note = noteByTopic.get(r.id);
          return {
            id: r.id,
            courseId: r.course_id,
            title: r.title,
            examDate: null,
            sortOrder: r.order_index,
            notesMarkdown: note?.markdown ?? "",
            updatedAt: note?.updatedAt ?? r.created_at,
          };
        }),
        subtopics: (subsRes.data ?? []).map((r) => ({
          id: r.id,
          topicId: r.topic_id,
          title: r.title,
          isCompleted: r.is_mastered || r.is_completed,
          nextReviewAtUtc: r.next_review_at_utc,
          sortOrder: r.sort_order,
        })),
        topicFiles: (filesRes.data ?? []).map((r) => {
          const isExternal = /^https?:\/\//i.test(r.storage_url);
          return {
            id: r.id,
            topicId: r.topic_id,
            assignmentId: r.assignment_id,
            name: r.file_name,
            fileType: (["pdf", "slides", "notes", "link", "file"].includes(r.file_type)
              ? r.file_type
              : "file") as TopicFileType,
            storagePath: isExternal ? null : r.storage_url || null,
            externalUrl: isExternal ? r.storage_url : null,
            fileSizeBytes: r.file_size_bytes,
            createdAt: r.created_at,
          };
        }),
        deadlines: (assignmentsRes.data ?? []).map((r) => ({
          id: r.id,
          courseId: r.course_id,
          topicId: null,
          title: r.title,
          kind: r.is_exam ? "exam" : "assignment",
          dueAt: r.due_at_utc,
          gradeWeight: Number(r.grade_weight ?? 0),
          status: (["todo", "in_progress", "completed"].includes(r.status) ? r.status : "todo") as AssignmentStatus,
          isExam: r.is_exam,
          externalUid: r.external_uid,
          previousDueAtUtc: r.previous_due_at_utc,
          dueDateChangedAt: r.due_date_changed_at,
          estimatedMinutes: r.estimated_minutes,
          isCompleted: r.status === "completed",
        })),
        dailyTodos: (todosRes.data ?? []).map((r) => ({
          id: r.id,
          courseId: r.course_id,
          title: r.title,
          estimatedMinutes: r.estimated_minutes,
          isCompleted: r.is_completed,
          scheduledDate: r.scheduled_date,
          isRescued: r.is_rescued,
        })),
        preflights: (preflightsRes.data ?? []).map((r) => ({
          id: r.id,
          courseId: r.course_id,
          deadlineId: r.deadline_id,
          assignmentTitle: r.assignment_title,
          draftFileName: r.draft_file_name,
          draftStoragePath: r.draft_storage_path,
          draftText: r.draft_text,
          rubricFileName: r.rubric_file_name,
          rubricStoragePath: r.rubric_storage_path,
          rubricText: r.rubric_text,
          checklist: parseChecklist(r.checklist),
          updatedAt: r.updated_at,
        })),
        pomodoroSessions: (sessionsRes.data ?? []).map((r) => ({
          id: r.id,
          subtopicId: r.subtopic_id,
          plannedMinutes: r.planned_minutes,
          actualMinutes: r.actual_minutes,
          microGoal: r.micro_goal,
          completed: r.completed,
          createdAt: r.created_at,
        })),
      });
    } catch {
      toast.error("Could not load your study workspace.");
    } finally {
      setLoadingData(false);
      setDataReady(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const { data: sessionRes } = await supabase.auth.getSession();
      if (!active) return;
      const currentUser = sessionRes.session?.user ?? null;
      if (currentUser) {
        setUser(currentUser);
        setMode("auth");
        void loadCloudData();
        return;
      }
      const isDemo = window.sessionStorage.getItem(DEMO_KEY) === "1";
      if (isDemo) {
        const saved = window.sessionStorage.getItem(DEMO_DATA_KEY);
        setMode("demo");
        if (saved) {
          try {
            setData(JSON.parse(saved) as StudyData);
          } catch {
            persistDemo(createDemoStudyData());
          }
        } else {
          persistDemo(createDemoStudyData());
        }
        setDataReady(true);
      } else {
        setMode("signed-out");
        setDataReady(true);
      }
    }
    void init();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      if (event === "SIGNED_OUT") {
        setUser(null);
        setData(EMPTY_DATA);
        setMode("signed-out");
        return;
      }
      if (session?.user) {
        window.sessionStorage.removeItem(DEMO_KEY);
        setUser(session.user);
        setMode("auth");
        queryClient.invalidateQueries();
        void loadCloudData();
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadCloudData, persistDemo, queryClient]);

  const enterDemoMode = useCallback(() => {
    window.sessionStorage.setItem(DEMO_KEY, "1");
    const fresh = createDemoStudyData();
    persistDemo(fresh);
    setMode("demo");
    setDataReady(true);
  }, [persistDemo]);

  const exitDemoMode = useCallback(() => {
    window.sessionStorage.removeItem(DEMO_KEY);
    window.sessionStorage.removeItem(DEMO_DATA_KEY);
    setData(EMPTY_DATA);
    setMode("signed-out");
  }, []);

  const signOut = useCallback(async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    setUser(null);
    setData(EMPTY_DATA);
    setMode("signed-out");
  }, [queryClient]);

  const addCourse: StudyContextValue["addCourse"] = useCallback(
    async (input) => {
      const code = input.code.trim();
      const title = input.title.trim();
      if (!code || !title) return null;
      if (mode === "demo") {
        const course: Course = {
          id: `c-${crypto.randomUUID().slice(0, 8)}`,
          code,
          title,
          instructor: input.instructor.trim(),
          accentTone: input.accentTone,
          canvasIcsUrl: null,
          createdAt: new Date().toISOString(),
        };
        const starterTopic: ExamTopic = {
          id: `t-${crypto.randomUUID().slice(0, 8)}`,
          courseId: course.id,
          title: "Unit 1 Foundations",
          examDate: null,
          sortOrder: 0,
          notesMarkdown: `# ${code} — Unit 1 Foundations\n\nStart capturing key concepts and recall questions here.`,
          updatedAt: new Date().toISOString(),
        };
        persistDemo({ ...data, courses: [...data.courses, course], topics: [...data.topics, starterTopic] });
        return course;
      }
      if (!user) return null;
      const { data: row, error } = await supabase
        .from("courses")
        .insert({
          user_id: user.id,
          code,
          title,
          name: title,
          instructor: input.instructor.trim(),
          accent_tone: input.accentTone,
          color: input.accentTone,
        })
        .select()
        .single();
      if (error || !row) {
        toast.error("Could not create course.");
        return null;
      }
      const course: Course = {
        id: row.id,
        code: row.code,
        title: row.name || row.title,
        instructor: row.instructor,
        accentTone: input.accentTone,
        canvasIcsUrl: row.canvas_ics_url,
        createdAt: row.created_at,
      };
      const starterMarkdown = `# ${code} — Unit 1 Foundations\n\nStart capturing key concepts and recall questions here.`;
      const { data: topicRow } = await supabase
        .from("topics")
        .insert({
          user_id: user.id,
          course_id: row.id,
          title: "Unit 1 Foundations",
          order_index: 0,
        })
        .select()
        .single();
      if (topicRow) {
        await supabase.from("notes").insert({
          user_id: user.id,
          topic_id: topicRow.id,
          content_markdown: starterMarkdown,
        });
      }
      setData((prev) => ({
        ...prev,
        courses: [...prev.courses, course],
        topics: topicRow
          ? [
              ...prev.topics,
              {
                id: topicRow.id,
                courseId: topicRow.course_id,
                title: topicRow.title,
                examDate: null,
                sortOrder: topicRow.order_index,
                notesMarkdown: starterMarkdown,
                updatedAt: topicRow.created_at,
              },
            ]
          : prev.topics,
      }));
      return course;
    },
    [data, mode, persistDemo, user],
  );

  const addTopic: StudyContextValue["addTopic"] = useCallback(
    async ({ courseId, title, examDate }) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return null;
      const sortOrder = data.topics.filter((t) => t.courseId === courseId).length;
      if (mode === "demo") {
        const topic: ExamTopic = {
          id: `t-${crypto.randomUUID().slice(0, 8)}`,
          courseId,
          title: cleanTitle,
          examDate: examDate ?? null,
          sortOrder,
          notesMarkdown: `# ${cleanTitle}\n\n`,
          updatedAt: new Date().toISOString(),
        };
        persistDemo({ ...data, topics: [...data.topics, topic] });
        return topic;
      }
      if (!user) return null;
      const initialMd = `# ${cleanTitle}\n\n`;
      const { data: row, error } = await supabase
        .from("topics")
        .insert({
          user_id: user.id,
          course_id: courseId,
          title: cleanTitle,
          order_index: sortOrder,
        })
        .select()
        .single();
      if (error || !row) {
        toast.error("Could not add exam topic.");
        return null;
      }
      await supabase.from("notes").insert({
        user_id: user.id,
        topic_id: row.id,
        content_markdown: initialMd,
      });
      const topic: ExamTopic = {
        id: row.id,
        courseId: row.course_id,
        title: row.title,
        examDate: examDate ?? null,
        sortOrder: row.order_index,
        notesMarkdown: initialMd,
        updatedAt: row.created_at,
      };
      setData((prev) => ({ ...prev, topics: [...prev.topics, topic] }));
      return topic;
    },
    [data, mode, persistDemo, user],
  );

  const reorderTopic: StudyContextValue["reorderTopic"] = useCallback(
    async (courseId, topicId, direction) => {
      const courseTopics = data.topics
        .filter((t) => t.courseId === courseId)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const reordered = reorderByIndex(courseTopics, topicId, direction).map((t, idx) => ({
        ...t,
        sortOrder: idx,
      }));
      if (reordered === courseTopics) return;
      const orderMap = new Map(reordered.map((t) => [t.id, t.sortOrder]));
      const nextTopics = data.topics
        .map((t) => (orderMap.has(t.id) ? { ...t, sortOrder: orderMap.get(t.id)! } : t))
        .sort((a, b) => a.sortOrder - b.sortOrder);

      if (mode === "demo") {
        persistDemo({ ...data, topics: nextTopics });
        return;
      }
      setData((prev) => ({
        ...prev,
        topics: prev.topics
          .map((t) => (orderMap.has(t.id) ? { ...t, sortOrder: orderMap.get(t.id)! } : t))
          .sort((a, b) => a.sortOrder - b.sortOrder),
      }));
      const updates = reordered.map((t) =>
        supabase.from("topics").update({ order_index: t.sortOrder }).eq("id", t.id),
      );
      const results = await Promise.all(updates);
      if (results.some((r) => r.error)) {
        toast.error("Could not save topic order.");
      }
    },
    [data, mode, persistDemo],
  );

  const updateTopicNotes = useCallback(
    async (topicId: string, notesMarkdown: string) => {
      const updatedAt = new Date().toISOString();
      if (mode === "demo") {
        persistDemo({
          ...data,
          topics: data.topics.map((t) => (t.id === topicId ? { ...t, notesMarkdown, updatedAt } : t)),
        });
        return;
      }
      if (!user) return;
      setData((prev) => ({
        ...prev,
        topics: prev.topics.map((t) => (t.id === topicId ? { ...t, notesMarkdown, updatedAt } : t)),
      }));
      const { error } = await supabase
        .from("notes")
        .upsert(
          { user_id: user.id, topic_id: topicId, content_markdown: notesMarkdown, updated_at: updatedAt },
          { onConflict: "topic_id" },
        );
      if (error) toast.error("Could not save notes.");
    },
    [data, mode, persistDemo, user],
  );

  const addSubtopic = useCallback(
    async (topicId: string, title: string) => {
      const clean = title.trim();
      if (!clean) return;
      const sortOrder = data.subtopics.filter((s) => s.topicId === topicId).length;
      if (mode === "demo") {
        const sub: Subtopic = {
          id: `s-${crypto.randomUUID().slice(0, 8)}`,
          topicId,
          title: clean,
          isCompleted: false,
          nextReviewAtUtc: null,
          sortOrder,
        };
        persistDemo({ ...data, subtopics: [...data.subtopics, sub] });
        return;
      }
      if (!user) return;
      const { data: row, error } = await supabase
        .from("subtopics")
        .insert({ user_id: user.id, topic_id: topicId, title: clean, is_mastered: false, sort_order: sortOrder })
        .select()
        .single();
      if (error || !row) {
        toast.error("Could not add subtopic.");
        return;
      }
      setData((prev) => ({
        ...prev,
        subtopics: [
          ...prev.subtopics,
          {
            id: row.id,
            topicId: row.topic_id,
            title: row.title,
            isCompleted: row.is_mastered || row.is_completed,
            nextReviewAtUtc: row.next_review_at_utc,
            sortOrder: row.sort_order,
          },
        ],
      }));
    },
    [data, mode, persistDemo, user],
  );

  const reorderSubtopic: StudyContextValue["reorderSubtopic"] = useCallback(
    async (topicId, subtopicId, direction) => {
      const topicSubs = data.subtopics
        .filter((s) => s.topicId === topicId)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const reordered = reorderByIndex(topicSubs, subtopicId, direction).map((s, idx) => ({
        ...s,
        sortOrder: idx,
      }));
      if (reordered === topicSubs) return;
      const orderMap = new Map(reordered.map((s) => [s.id, s.sortOrder]));
      const nextSubs = data.subtopics
        .map((s) => (orderMap.has(s.id) ? { ...s, sortOrder: orderMap.get(s.id)! } : s))
        .sort((a, b) => a.sortOrder - b.sortOrder);

      if (mode === "demo") {
        persistDemo({ ...data, subtopics: nextSubs });
        return;
      }
      setData((prev) => ({
        ...prev,
        subtopics: prev.subtopics
          .map((s) => (orderMap.has(s.id) ? { ...s, sortOrder: orderMap.get(s.id)! } : s))
          .sort((a, b) => a.sortOrder - b.sortOrder),
      }));
      const results = await Promise.all(
        reordered.map((s) => supabase.from("subtopics").update({ sort_order: s.sortOrder }).eq("id", s.id)),
      );
      if (results.some((r) => r.error)) {
        toast.error("Could not save subtopic order.");
      }
    },
    [data, mode, persistDemo],
  );

  const setSubtopicMastery: StudyContextValue["setSubtopicMastery"] = useCallback(
    async (subtopicId, { mastered, nextReviewAtUtc }) => {
      if (mode === "demo") {
        persistDemo({
          ...data,
          subtopics: data.subtopics.map((s) =>
            s.id === subtopicId ? { ...s, isCompleted: mastered, nextReviewAtUtc } : s,
          ),
        });
        return;
      }
      setData((prev) => ({
        ...prev,
        subtopics: prev.subtopics.map((s) =>
          s.id === subtopicId ? { ...s, isCompleted: mastered, nextReviewAtUtc } : s,
        ),
      }));
      const { error } = await supabase
        .from("subtopics")
        .update({
          is_completed: mastered,
          is_mastered: mastered,
          next_review_at_utc: nextReviewAtUtc,
        })
        .eq("id", subtopicId);
      if (error) toast.error("Could not update subtopic mastery.");
    },
    [data, mode, persistDemo],
  );

  const toggleSubtopic = useCallback(
    async (subtopicId: string) => {
      const target = data.subtopics.find((s) => s.id === subtopicId);
      if (!target) return;
      const nextVal = !target.isCompleted;
      const nextReview = nextVal ? new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString() : null;
      if (mode === "demo") {
        persistDemo({
          ...data,
          subtopics: data.subtopics.map((s) =>
            s.id === subtopicId ? { ...s, isCompleted: nextVal, nextReviewAtUtc: nextReview } : s,
          ),
        });
        return;
      }
      setData((prev) => ({
        ...prev,
        subtopics: prev.subtopics.map((s) =>
          s.id === subtopicId ? { ...s, isCompleted: nextVal, nextReviewAtUtc: nextReview } : s,
        ),
      }));
      const { error } = await supabase
        .from("subtopics")
        .update({ is_completed: nextVal, is_mastered: nextVal, next_review_at_utc: nextReview })
        .eq("id", subtopicId);
      if (error) toast.error("Could not update subtopic.");
    },
    [data, mode, persistDemo],
  );

  const deleteSubtopic = useCallback(
    async (subtopicId: string) => {
      if (mode === "demo") {
        persistDemo({ ...data, subtopics: data.subtopics.filter((s) => s.id !== subtopicId) });
        return;
      }
      setData((prev) => ({ ...prev, subtopics: prev.subtopics.filter((s) => s.id !== subtopicId) }));
      const { error } = await supabase.from("subtopics").delete().eq("id", subtopicId);
      if (error) toast.error("Could not remove subtopic.");
    },
    [data, mode, persistDemo],
  );

  const addTopicFile: StudyContextValue["addTopicFile"] = useCallback(
    async ({ topicId, name, fileType, file, externalUrl }) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      if (mode === "demo") {
        const entry: TopicFile = {
          id: `f-${crypto.randomUUID().slice(0, 8)}`,
          topicId,
          assignmentId: null,
          name: cleanName,
          fileType,
          storagePath: null,
          externalUrl: externalUrl?.trim() || null,
          fileSizeBytes: file ? file.size : null,
          createdAt: new Date().toISOString(),
        };
        persistDemo({ ...data, topicFiles: [entry, ...data.topicFiles] });
        toast.success(file ? `Attached ${cleanName} (demo session)` : `Linked ${cleanName}`);
        return;
      }
      if (!user) return;
      let storagePath: string | null = null;
      if (file) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${user.id}/topics/${topicId}/${Date.now()}-${safeName}`;
        const { error: uploadErr } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file);
        if (uploadErr) {
          toast.error("File upload failed.");
          return;
        }
        storagePath = path;
      }
      const storedUrl = storagePath ?? externalUrl?.trim() ?? "";
      const { data: row, error } = await supabase
        .from("files")
        .insert({
          user_id: user.id,
          topic_id: topicId,
          file_name: cleanName,
          file_type: fileType,
          storage_url: storedUrl,
          file_size_bytes: file ? file.size : null,
        })
        .select()
        .single();
      if (error || !row) {
        toast.error("Could not link file.");
        return;
      }
      setData((prev) => ({
        ...prev,
        topicFiles: [
          {
            id: row.id,
            topicId: row.topic_id,
            assignmentId: row.assignment_id,
            name: row.file_name,
            fileType,
            storagePath,
            externalUrl: storagePath ? null : externalUrl?.trim() || null,
            fileSizeBytes: row.file_size_bytes,
            createdAt: row.created_at,
          },
          ...prev.topicFiles,
        ],
      }));
      toast.success(`Added ${cleanName}`);
    },
    [data, mode, persistDemo, user],
  );

  const deleteTopicFile = useCallback(
    async (fileId: string) => {
      const target = data.topicFiles.find((f) => f.id === fileId);
      if (mode === "demo") {
        persistDemo({ ...data, topicFiles: data.topicFiles.filter((f) => f.id !== fileId) });
        return;
      }
      setData((prev) => ({ ...prev, topicFiles: prev.topicFiles.filter((f) => f.id !== fileId) }));
      if (target?.storagePath) {
        await supabase.storage.from(STORAGE_BUCKET).remove([target.storagePath]);
      }
      const { error } = await supabase.from("files").delete().eq("id", fileId);
      if (error) toast.error("Could not remove file.");
    },
    [data, mode, persistDemo],
  );

  const openTopicFile = useCallback(async (file: TopicFile) => {
    if (file.storagePath) {
      const { data: signed, error } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrl(file.storagePath, 300);
      if (error || !signed?.signedUrl) {
        toast.error("Could not open stored file.");
        return;
      }
      window.open(signed.signedUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (file.externalUrl) {
      window.open(file.externalUrl, "_blank", "noopener,noreferrer");
      return;
    }
    toast.info("Demo attachment preview is local only — sign in to store and download files.");
  }, []);

  const addDeadline: StudyContextValue["addDeadline"] = useCallback(
    async ({ courseId, topicId, title, kind, dueAt, gradeWeight = 10, isExam, estimatedMinutes }) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      const examFlag = isExam ?? kind === "exam";
      if (mode === "demo") {
        const entry: Deadline = {
          id: `d-${crypto.randomUUID().slice(0, 8)}`,
          courseId,
          topicId: topicId ?? null,
          title: cleanTitle,
          kind,
          dueAt,
          gradeWeight: Math.max(0, Math.min(100, gradeWeight)),
          status: "todo",
          isExam: examFlag,
          externalUid: null,
          previousDueAtUtc: null,
          dueDateChangedAt: null,
          estimatedMinutes: Math.max(10, estimatedMinutes),
          isCompleted: false,
        };
        persistDemo({ ...data, deadlines: [...data.deadlines, entry] });
        return;
      }
      if (!user) return;
      const { data: row, error } = await supabase
        .from("assignments")
        .insert({
          user_id: user.id,
          course_id: courseId,
          title: cleanTitle,
          due_at_utc: dueAt,
          grade_weight: Math.max(0, Math.min(100, gradeWeight)),
          status: "todo",
          is_exam: examFlag,
          estimated_minutes: Math.max(10, estimatedMinutes),
        })
        .select()
        .single();
      if (error || !row) {
        toast.error("Could not save deadline.");
        return;
      }
      setData((prev) => ({
        ...prev,
        deadlines: [
          ...prev.deadlines,
          {
            id: row.id,
            courseId: row.course_id,
            topicId: topicId ?? null,
            title: row.title,
            kind: row.is_exam ? "exam" : kind,
            dueAt: row.due_at_utc,
            gradeWeight: Number(row.grade_weight ?? 0),
            status: "todo",
            isExam: row.is_exam,
            externalUid: row.external_uid,
            previousDueAtUtc: row.previous_due_at_utc,
            dueDateChangedAt: row.due_date_changed_at,
            estimatedMinutes: row.estimated_minutes,
            isCompleted: false,
          },
        ],
      }));
    },
    [data, mode, persistDemo, user],
  );

  const toggleDeadline = useCallback(
    async (deadlineId: string) => {
      const target = data.deadlines.find((d) => d.id === deadlineId);
      if (!target) return;
      const nextVal = !target.isCompleted;
      const nextStatus: AssignmentStatus = nextVal ? "completed" : "todo";
      if (mode === "demo") {
        persistDemo({
          ...data,
          deadlines: data.deadlines.map((d) =>
            d.id === deadlineId ? { ...d, isCompleted: nextVal, status: nextStatus } : d,
          ),
        });
        return;
      }
      setData((prev) => ({
        ...prev,
        deadlines: prev.deadlines.map((d) =>
          d.id === deadlineId ? { ...d, isCompleted: nextVal, status: nextStatus } : d,
        ),
      }));
      const { error } = await supabase.from("assignments").update({ status: nextStatus }).eq("id", deadlineId);
      if (error) toast.error("Could not update deadline.");
    },
    [data, mode, persistDemo],
  );

  const deleteDeadline = useCallback(
    async (deadlineId: string) => {
      if (mode === "demo") {
        persistDemo({ ...data, deadlines: data.deadlines.filter((d) => d.id !== deadlineId) });
        return;
      }
      setData((prev) => ({ ...prev, deadlines: prev.deadlines.filter((d) => d.id !== deadlineId) }));
      const { error } = await supabase.from("assignments").delete().eq("id", deadlineId);
      if (error) toast.error("Could not delete deadline.");
    },
    [data, mode, persistDemo],
  );

  const syncCanvasCalendar: StudyContextValue["syncCanvasCalendar"] = useCallback(
    async ({ icsUrl, defaultCourseId, demoShift = false }) => {
      if (mode === "demo") {
        const sampleIcs = createSampleCanvasIcs(demoShift);
        const events = parseIcsEvents(sampleIcs);
        const nextCourses = [...data.courses];
        const nextDeadlines = [...data.deadlines];
        let importedCount = 0;
        let updatedCount = 0;
        const changes: SyncedDeadlineChange[] = [];
        const nowIso = new Date().toISOString();
        const savedUrl = icsUrl.trim() || "https://canvas.demo.edu/feeds/calendars/user_anchorstudy.ics";

        for (const ev of events) {
          let cid = matchCourseByHint(
            ev.courseHint,
            nextCourses.map((c) => ({ id: c.id, code: c.code, name: c.title })),
          );
          if (!cid) cid = defaultCourseId || nextCourses[0]?.id || null;
          if (!cid) continue;
          const courseIdx = nextCourses.findIndex((c) => c.id === cid);
          if (courseIdx >= 0 && nextCourses[courseIdx]) {
            nextCourses[courseIdx] = { ...nextCourses[courseIdx]!, canvasIcsUrl: savedUrl };
          }
          const existingIdx = nextDeadlines.findIndex(
            (d) => d.externalUid === ev.uid || (d.courseId === cid && d.title.toLowerCase() === ev.title.toLowerCase()),
          );
          if (existingIdx >= 0) {
            const existing = nextDeadlines[existingIdx]!;
            if (Math.abs(Date.parse(existing.dueAt) - Date.parse(ev.dueAtUtc)) > 60_000) {
              nextDeadlines[existingIdx] = {
                ...existing,
                previousDueAtUtc: existing.dueAt,
                dueAt: ev.dueAtUtc,
                dueDateChangedAt: nowIso,
                externalUid: ev.uid,
              };
              updatedCount += 1;
              changes.push({
                assignmentId: existing.id,
                title: existing.title,
                courseName: nextCourses[courseIdx]?.title ?? "Course",
                previousDueAtUtc: existing.dueAt,
                newDueAtUtc: ev.dueAtUtc,
              });
            }
          } else {
            nextDeadlines.push({
              id: `d-${crypto.randomUUID().slice(0, 8)}`,
              courseId: cid,
              topicId: data.topics.find((t) => t.courseId === cid)?.id ?? null,
              title: ev.title,
              kind: ev.isExam ? "exam" : "assignment",
              dueAt: ev.dueAtUtc,
              gradeWeight: ev.isExam ? 15 : 10,
              status: "todo",
              isExam: ev.isExam,
              externalUid: ev.uid,
              previousDueAtUtc: null,
              dueDateChangedAt: null,
              estimatedMinutes: ev.isExam ? 90 : 60,
              isCompleted: false,
            });
            importedCount += 1;
          }
        }
        persistDemo({ ...data, courses: nextCourses, deadlines: nextDeadlines });
        return { ok: true, importedCount, updatedCount, coursesCreated: 0, totalEvents: events.length, changes };
      }

      const res = await runCanvasSync({ data: { icsUrl, defaultCourseId: defaultCourseId ?? null } });
      if (res.ok) {
        await loadCloudData();
      }
      return res;
    },
    [data, loadCloudData, mode, persistDemo, runCanvasSync],
  );

  const resyncSavedCanvasFeeds = useCallback(async (): Promise<CanvasSyncResult> => {
    const feedUrls = Array.from(
      new Set(data.courses.map((c) => c.canvasIcsUrl).filter((u): u is string => Boolean(u))),
    );
    if (feedUrls.length === 0) {
      return { ok: false, error: "No Canvas calendar feed URL saved yet.", importedCount: 0, updatedCount: 0, coursesCreated: 0, totalEvents: 0, changes: [] };
    }
    if (mode === "demo") {
      return syncCanvasCalendar({ icsUrl: feedUrls[0]!, demoShift: true });
    }
    let importedCount = 0;
    let updatedCount = 0;
    let coursesCreated = 0;
    let totalEvents = 0;
    const changes: SyncedDeadlineChange[] = [];
    for (const url of feedUrls) {
      const res = await runCanvasSync({ data: { icsUrl: url } });
      if (!res.ok) return res;
      importedCount += res.importedCount;
      updatedCount += res.updatedCount;
      coursesCreated += res.coursesCreated;
      totalEvents += res.totalEvents;
      changes.push(...res.changes);
    }
    await loadCloudData();
    return { ok: true, importedCount, updatedCount, coursesCreated, totalEvents, changes };
  }, [data.courses, loadCloudData, mode, runCanvasSync, syncCanvasCalendar]);

  const dismissDeadlineChanges = useCallback(async () => {
    const changedIds = data.deadlines.filter((d) => d.dueDateChangedAt !== null).map((d) => d.id);
    if (changedIds.length === 0) return;
    if (mode === "demo") {
      persistDemo({
        ...data,
        deadlines: data.deadlines.map((d) => ({ ...d, dueDateChangedAt: null, previousDueAtUtc: null })),
      });
      return;
    }
    setData((prev) => ({
      ...prev,
      deadlines: prev.deadlines.map((d) => ({ ...d, dueDateChangedAt: null, previousDueAtUtc: null })),
    }));
    const { error } = await supabase
      .from("assignments")
      .update({ due_date_changed_at: null, previous_due_at_utc: null })
      .in("id", changedIds);
    if (error) toast.error("Could not dismiss alert.");
  }, [data, mode, persistDemo]);

  const logPomodoroSession: StudyContextValue["logPomodoroSession"] = useCallback(
    async ({ subtopicId, plannedMinutes, actualMinutes, microGoal, completed }) => {
      const cleanGoal = microGoal.trim();
      if (mode === "demo") {
        const entry: PomodoroSession = {
          id: `ps-${crypto.randomUUID().slice(0, 8)}`,
          subtopicId,
          plannedMinutes,
          actualMinutes,
          microGoal: cleanGoal,
          completed,
          createdAt: new Date().toISOString(),
        };
        persistDemo({ ...data, pomodoroSessions: [entry, ...data.pomodoroSessions] });
        return;
      }
      if (!user) return;
      const { data: row, error } = await supabase
        .from("pomodoro_sessions")
        .insert({
          user_id: user.id,
          subtopic_id: subtopicId,
          planned_minutes: plannedMinutes,
          actual_minutes: actualMinutes,
          micro_goal: cleanGoal,
          completed,
        })
        .select()
        .single();
      if (error || !row) return;
      setData((prev) => ({
        ...prev,
        pomodoroSessions: [
          {
            id: row.id,
            subtopicId: row.subtopic_id,
            plannedMinutes: row.planned_minutes,
            actualMinutes: row.actual_minutes,
            microGoal: row.micro_goal,
            completed: row.completed,
            createdAt: row.created_at,
          },
          ...prev.pomodoroSessions,
        ],
      }));
    },
    [data, mode, persistDemo, user],
  );

  const addDailyTodo: StudyContextValue["addDailyTodo"] = useCallback(
    async ({ title, courseId, estimatedMinutes = 25, scheduledDate, isRescued = false }) => {
      const clean = title.trim();
      if (!clean) return;
      const dateStr = scheduledDate || toLocalDateString(new Date());
      if (mode === "demo") {
        const item: DailyTodo = {
          id: `td-${crypto.randomUUID().slice(0, 8)}`,
          courseId: courseId ?? null,
          title: clean,
          estimatedMinutes: Math.max(5, estimatedMinutes),
          isCompleted: false,
          scheduledDate: dateStr,
          isRescued,
        };
        persistDemo({ ...data, dailyTodos: [...data.dailyTodos, item] });
        return;
      }
      if (!user) return;
      const { data: row, error } = await supabase
        .from("daily_todos")
        .insert({
          user_id: user.id,
          course_id: courseId ?? null,
          title: clean,
          estimated_minutes: Math.max(5, estimatedMinutes),
          scheduled_date: dateStr,
          is_rescued: isRescued,
        })
        .select()
        .single();
      if (error || !row) {
        toast.error("Could not add to-do.");
        return;
      }
      setData((prev) => ({
        ...prev,
        dailyTodos: [
          ...prev.dailyTodos,
          {
            id: row.id,
            courseId: row.course_id,
            title: row.title,
            estimatedMinutes: row.estimated_minutes,
            isCompleted: row.is_completed,
            scheduledDate: row.scheduled_date,
            isRescued: row.is_rescued,
          },
        ],
      }));
    },
    [data, mode, persistDemo, user],
  );

  const addBulkTodos: StudyContextValue["addBulkTodos"] = useCallback(
    async (items) => {
      if (items.length === 0) return;
      const today = toLocalDateString(new Date());
      if (mode === "demo") {
        const created: DailyTodo[] = items.map((it) => ({
          id: `td-${crypto.randomUUID().slice(0, 8)}`,
          courseId: it.courseId ?? null,
          title: it.title,
          estimatedMinutes: it.estimatedMinutes,
          isCompleted: false,
          scheduledDate: it.scheduledDate || today,
          isRescued: it.isRescued,
        }));
        persistDemo({ ...data, dailyTodos: [...created, ...data.dailyTodos] });
        return;
      }
      if (!user) return;
      const { data: rows, error } = await supabase
        .from("daily_todos")
        .insert(
          items.map((it) => ({
            user_id: user.id,
            course_id: it.courseId ?? null,
            title: it.title,
            estimated_minutes: it.estimatedMinutes,
            scheduled_date: it.scheduledDate || today,
            is_rescued: it.isRescued,
          })),
        )
        .select();
      if (error || !rows) {
        toast.error("Could not save rescue plan.");
        return;
      }
      const created: DailyTodo[] = rows.map((r) => ({
        id: r.id,
        courseId: r.course_id,
        title: r.title,
        estimatedMinutes: r.estimated_minutes,
        isCompleted: r.is_completed,
        scheduledDate: r.scheduled_date,
        isRescued: r.is_rescued,
      }));
      setData((prev) => ({ ...prev, dailyTodos: [...created, ...prev.dailyTodos] }));
    },
    [data, mode, persistDemo, user],
  );

  const applyRescuePlan: StudyContextValue["applyRescuePlan"] = useCallback(
    async (blocks) => {
      const selected = blocks.filter((b) => b.selected);
      if (selected.length === 0) return 0;

      const toReschedule = selected.filter((b) => Boolean(b.existingTodoId));
      const toInsert = selected.filter((b) => !b.existingTodoId);

      if (mode === "demo") {
        const rescheduleMap = new Map(toReschedule.map((b) => [b.existingTodoId!, b.scheduledDate]));
        const updatedExisting = data.dailyTodos.map((t) =>
          rescheduleMap.has(t.id)
            ? { ...t, scheduledDate: rescheduleMap.get(t.id)!, isRescued: true }
            : t,
        );
        const created: DailyTodo[] = toInsert.map((b) => ({
          id: `td-${crypto.randomUUID().slice(0, 8)}`,
          courseId: b.courseId,
          title: b.title,
          estimatedMinutes: b.estimatedMinutes,
          isCompleted: false,
          scheduledDate: b.scheduledDate,
          isRescued: true,
        }));
        persistDemo({
          ...data,
          dailyTodos: [...updatedExisting, ...created].sort((a, b) =>
            a.scheduledDate.localeCompare(b.scheduledDate),
          ),
        });
        return selected.length;
      }

      if (!user) return 0;
      if (toReschedule.length > 0) {
        await Promise.all(
          toReschedule.map((b) =>
            supabase
              .from("daily_todos")
              .update({ scheduled_date: b.scheduledDate, is_rescued: true })
              .eq("id", b.existingTodoId!),
          ),
        );
      }
      let created: DailyTodo[] = [];
      if (toInsert.length > 0) {
        const { data: rows, error } = await supabase
          .from("daily_todos")
          .insert(
            toInsert.map((b) => ({
              user_id: user.id,
              course_id: b.courseId,
              title: b.title,
              estimated_minutes: b.estimatedMinutes,
              scheduled_date: b.scheduledDate,
              is_rescued: true,
            })),
          )
          .select();
        if (error) {
          toast.error("Could not save all rescue blocks.");
          return 0;
        }
        created = (rows ?? []).map((r) => ({
          id: r.id,
          courseId: r.course_id,
          title: r.title,
          estimatedMinutes: r.estimated_minutes,
          isCompleted: r.is_completed,
          scheduledDate: r.scheduled_date,
          isRescued: r.is_rescued,
        }));
      }
      const rescheduleMap = new Map(toReschedule.map((b) => [b.existingTodoId!, b.scheduledDate]));
      setData((prev) => ({
        ...prev,
        dailyTodos: [
          ...prev.dailyTodos.map((t) =>
            rescheduleMap.has(t.id)
              ? { ...t, scheduledDate: rescheduleMap.get(t.id)!, isRescued: true }
              : t,
          ),
          ...created,
        ].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
      }));
      return selected.length;
    },
    [data, mode, persistDemo, user],
  );

  const importSyllabusSchedule: StudyContextValue["importSyllabusSchedule"] = useCallback(
    async ({ courseId, items, reviewBlocks }) => {
      const chosenItems = items.filter((i) => i.selected);
      if (chosenItems.length === 0) return { assignmentsAdded: 0, reviewBlocksAdded: 0 };

      if (mode === "demo") {
        const newDeadlines: Deadline[] = chosenItems.map((it) => ({
          id: `d-${crypto.randomUUID().slice(0, 8)}`,
          courseId,
          topicId: data.topics.find((t) => t.courseId === courseId)?.id ?? null,
          title: it.title,
          kind: it.isExam ? "exam" : "assignment",
          dueAt: it.dueAtUtc,
          gradeWeight: Math.max(0, Math.min(100, it.gradeWeight)),
          status: "todo",
          isExam: it.isExam,
          externalUid: null,
          previousDueAtUtc: null,
          dueDateChangedAt: null,
          estimatedMinutes: Math.max(15, it.estimatedMinutes),
          isCompleted: false,
        }));
        const newTodos: DailyTodo[] = reviewBlocks.map((rb) => ({
          id: `td-${crypto.randomUUID().slice(0, 8)}`,
          courseId: rb.courseId,
          title: rb.title,
          estimatedMinutes: rb.estimatedMinutes,
          isCompleted: false,
          scheduledDate: rb.scheduledDate,
          isRescued: false,
        }));
        persistDemo({
          ...data,
          deadlines: [...data.deadlines, ...newDeadlines],
          dailyTodos: [...data.dailyTodos, ...newTodos].sort((a, b) =>
            a.scheduledDate.localeCompare(b.scheduledDate),
          ),
        });
        return { assignmentsAdded: newDeadlines.length, reviewBlocksAdded: newTodos.length };
      }

      if (!user) return { assignmentsAdded: 0, reviewBlocksAdded: 0 };
      const { data: insertedAssignments, error: assignErr } = await supabase
        .from("assignments")
        .insert(
          chosenItems.map((it) => ({
            user_id: user.id,
            course_id: courseId,
            title: it.title,
            due_at_utc: it.dueAtUtc,
            grade_weight: Math.max(0, Math.min(100, it.gradeWeight)),
            status: "todo",
            is_exam: it.isExam,
            estimated_minutes: Math.max(15, it.estimatedMinutes),
          })),
        )
        .select();
      if (assignErr || !insertedAssignments) {
        toast.error("Could not save syllabus assignments.");
        return { assignmentsAdded: 0, reviewBlocksAdded: 0 };
      }

      let createdTodos: DailyTodo[] = [];
      if (reviewBlocks.length > 0) {
        const { data: todoRows } = await supabase
          .from("daily_todos")
          .insert(
            reviewBlocks.map((rb) => ({
              user_id: user.id,
              course_id: rb.courseId,
              title: rb.title,
              estimated_minutes: rb.estimatedMinutes,
              scheduled_date: rb.scheduledDate,
              is_rescued: false,
            })),
          )
          .select();
        createdTodos = (todoRows ?? []).map((r) => ({
          id: r.id,
          courseId: r.course_id,
          title: r.title,
          estimatedMinutes: r.estimated_minutes,
          isCompleted: r.is_completed,
          scheduledDate: r.scheduled_date,
          isRescued: r.is_rescued,
        }));
      }

      const newDeadlines: Deadline[] = insertedAssignments.map((r) => ({
        id: r.id,
        courseId: r.course_id,
        topicId: null,
        title: r.title,
        kind: r.is_exam ? "exam" : "assignment",
        dueAt: r.due_at_utc,
        gradeWeight: Number(r.grade_weight ?? 0),
        status: "todo",
        isExam: r.is_exam,
        externalUid: r.external_uid,
        previousDueAtUtc: r.previous_due_at_utc,
        dueDateChangedAt: r.due_date_changed_at,
        estimatedMinutes: r.estimated_minutes,
        isCompleted: false,
      }));

      setData((prev) => ({
        ...prev,
        deadlines: [...prev.deadlines, ...newDeadlines],
        dailyTodos: [...prev.dailyTodos, ...createdTodos].sort((a, b) =>
          a.scheduledDate.localeCompare(b.scheduledDate),
        ),
      }));
      return { assignmentsAdded: newDeadlines.length, reviewBlocksAdded: createdTodos.length };
    },
    [data, mode, persistDemo, user],
  );

  const toggleDailyTodo = useCallback(
    async (todoId: string) => {
      const target = data.dailyTodos.find((t) => t.id === todoId);
      if (!target) return;
      const nextVal = !target.isCompleted;
      if (mode === "demo") {
        persistDemo({
          ...data,
          dailyTodos: data.dailyTodos.map((t) => (t.id === todoId ? { ...t, isCompleted: nextVal } : t)),
        });
        return;
      }
      setData((prev) => ({
        ...prev,
        dailyTodos: prev.dailyTodos.map((t) => (t.id === todoId ? { ...t, isCompleted: nextVal } : t)),
      }));
      const { error } = await supabase.from("daily_todos").update({ is_completed: nextVal }).eq("id", todoId);
      if (error) toast.error("Could not update task.");
    },
    [data, mode, persistDemo],
  );

  const deleteDailyTodo = useCallback(
    async (todoId: string) => {
      if (mode === "demo") {
        persistDemo({ ...data, dailyTodos: data.dailyTodos.filter((t) => t.id !== todoId) });
        return;
      }
      setData((prev) => ({ ...prev, dailyTodos: prev.dailyTodos.filter((t) => t.id !== todoId) }));
      const { error } = await supabase.from("daily_todos").delete().eq("id", todoId);
      if (error) toast.error("Could not delete task.");
    },
    [data, mode, persistDemo],
  );

  const uploadPreflightFile: StudyContextValue["uploadPreflightFile"] = useCallback(
    async (file, kind) => {
      const extractedText = await extractReadableText(file);
      if (mode === "demo" || !user) {
        return { fileName: file.name, storagePath: null, extractedText };
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${user.id}/preflight/${kind}-${Date.now()}-${safeName}`;
      const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file);
      if (error) {
        toast.error("File upload failed.");
        return { fileName: file.name, storagePath: null, extractedText };
      }
      return { fileName: file.name, storagePath: path, extractedText };
    },
    [mode, user],
  );

  const upsertPreflight: StudyContextValue["upsertPreflight"] = useCallback(
    async (input) => {
      const updatedAt = new Date().toISOString();
      if (mode === "demo") {
        const id = input.id ?? `pf-${crypto.randomUUID().slice(0, 8)}`;
        const saved: PreflightSubmission = { ...input, id, updatedAt };
        const exists = data.preflights.some((p) => p.id === id);
        persistDemo({
          ...data,
          preflights: exists ? data.preflights.map((p) => (p.id === id ? saved : p)) : [saved, ...data.preflights],
        });
        return saved;
      }
      if (!user) return null;
      const payload = {
        user_id: user.id,
        course_id: input.courseId,
        deadline_id: input.deadlineId,
        assignment_title: input.assignmentTitle,
        draft_file_name: input.draftFileName,
        draft_storage_path: input.draftStoragePath,
        draft_text: input.draftText,
        rubric_file_name: input.rubricFileName,
        rubric_storage_path: input.rubricStoragePath,
        rubric_text: input.rubricText,
        checklist: input.checklist as unknown as Json,
        updated_at: updatedAt,
      };
      const res = input.id
        ? await supabase.from("preflight_submissions").update(payload).eq("id", input.id).select().single()
        : await supabase.from("preflight_submissions").insert(payload).select().single();
      if (res.error || !res.data) {
        toast.error("Could not save pre-flight check.");
        return null;
      }
      const saved: PreflightSubmission = {
        id: res.data.id,
        courseId: res.data.course_id,
        deadlineId: res.data.deadline_id,
        assignmentTitle: res.data.assignment_title,
        draftFileName: res.data.draft_file_name,
        draftStoragePath: res.data.draft_storage_path,
        draftText: res.data.draft_text,
        rubricFileName: res.data.rubric_file_name,
        rubricStoragePath: res.data.rubric_storage_path,
        rubricText: res.data.rubric_text,
        checklist: parseChecklist(res.data.checklist),
        updatedAt: res.data.updated_at,
      };
      setData((prev) => {
        const exists = prev.preflights.some((p) => p.id === saved.id);
        return {
          ...prev,
          preflights: exists ? prev.preflights.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev.preflights],
        };
      });
      return saved;
    },
    [data, mode, persistDemo, user],
  );

  const value = useMemo<StudyContextValue>(
    () => ({
      mode,
      user,
      data,
      loadingData,
      dataReady,
      enterDemoMode,
      exitDemoMode,
      signOut,
      addCourse,
      addTopic,
      reorderTopic,
      updateTopicNotes,
      addSubtopic,
      reorderSubtopic,
      toggleSubtopic,
      setSubtopicMastery,
      deleteSubtopic,
      addTopicFile,
      deleteTopicFile,
      openTopicFile,
      addDeadline,
      toggleDeadline,
      deleteDeadline,
      syncCanvasCalendar,
      resyncSavedCanvasFeeds,
      dismissDeadlineChanges,
      logPomodoroSession,
      addDailyTodo,
      addBulkTodos,
      applyRescuePlan,
      importSyllabusSchedule,
      toggleDailyTodo,
      deleteDailyTodo,
      upsertPreflight,
      uploadPreflightFile,
    }),
    [
      mode, user, data, loadingData, dataReady, enterDemoMode, exitDemoMode, signOut,
      addCourse, addTopic, reorderTopic, updateTopicNotes, addSubtopic, reorderSubtopic, toggleSubtopic, setSubtopicMastery, deleteSubtopic,
      addTopicFile, deleteTopicFile, openTopicFile, addDeadline, toggleDeadline, deleteDeadline,
      syncCanvasCalendar, resyncSavedCanvasFeeds, dismissDeadlineChanges, logPomodoroSession,
      addDailyTodo, addBulkTodos, applyRescuePlan, importSyllabusSchedule, toggleDailyTodo, deleteDailyTodo, upsertPreflight, uploadPreflightFile,
    ],
  );

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error("useStudy must be used within StudyProvider");
  return ctx;
}