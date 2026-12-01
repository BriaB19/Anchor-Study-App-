import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { createDemoStudyData } from "./demo-data";
import type {
  AccentTone,
  Course,
  DailyTodo,
  Deadline,
  DeadlineKind,
  ExamTopic,
  PreflightSubmission,
  RubricCriterion,
  StudyData,
  Subtopic,
  TopicFile,
  TopicFileType,
} from "./study-types";

const DEMO_KEY = "anchorstudy_demo_active_v1";
const DEMO_DATA_KEY = "anchorstudy_demo_data_v1";

const EMPTY_DATA: StudyData = {
  courses: [],
  topics: [],
  subtopics: [],
  topicFiles: [],
  deadlines: [],
  dailyTodos: [],
  preflights: [],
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
  updateTopicNotes: (topicId: string, notesMarkdown: string) => Promise<void>;
  addSubtopic: (topicId: string, title: string) => Promise<void>;
  toggleSubtopic: (subtopicId: string) => Promise<void>;
  deleteSubtopic: (subtopicId: string) => Promise<void>;
  addTopicFile: (input: { topicId: string; name: string; fileType: TopicFileType; file?: File; externalUrl?: string }) => Promise<void>;
  deleteTopicFile: (fileId: string) => Promise<void>;
  openTopicFile: (file: TopicFile) => Promise<void>;
  addDeadline: (input: { courseId: string; topicId?: string | null; title: string; kind: DeadlineKind; dueAt: string; estimatedMinutes: number }) => Promise<void>;
  toggleDeadline: (deadlineId: string) => Promise<void>;
  deleteDeadline: (deadlineId: string) => Promise<void>;
  addDailyTodo: (input: { title: string; courseId?: string | null; estimatedMinutes?: number; isRescued?: boolean }) => Promise<void>;
  addBulkTodos: (items: Array<{ title: string; courseId?: string | null; estimatedMinutes: number; isRescued: boolean }>) => Promise<void>;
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
      const [coursesRes, topicsRes, subsRes, filesRes, deadlinesRes, todosRes, preflightsRes] =
        await Promise.all([
          supabase.from("courses").select("*").order("created_at", { ascending: true }).limit(50),
          supabase.from("exam_topics").select("*").order("sort_order", { ascending: true }).limit(200),
          supabase.from("subtopics").select("*").order("sort_order", { ascending: true }).limit(500),
          supabase.from("topic_files").select("*").order("created_at", { ascending: false }).limit(200),
          supabase.from("deadlines").select("*").order("due_at", { ascending: true }).limit(100),
          supabase.from("daily_todos").select("*").order("created_at", { ascending: true }).limit(100),
          supabase.from("preflight_submissions").select("*").order("updated_at", { ascending: false }).limit(50),
        ]);

      setData({
        courses: (coursesRes.data ?? []).map((r) => ({
          id: r.id,
          code: r.code,
          title: r.title,
          instructor: r.instructor,
          accentTone: (["cobalt", "sage", "amber", "plum"].includes(r.accent_tone)
            ? r.accent_tone
            : "cobalt") as AccentTone,
          createdAt: r.created_at,
        })),
        topics: (topicsRes.data ?? []).map((r) => ({
          id: r.id,
          courseId: r.course_id,
          title: r.title,
          examDate: r.exam_date,
          sortOrder: r.sort_order,
          notesMarkdown: r.notes_markdown,
          updatedAt: r.updated_at,
        })),
        subtopics: (subsRes.data ?? []).map((r) => ({
          id: r.id,
          topicId: r.topic_id,
          title: r.title,
          isCompleted: r.is_completed,
          sortOrder: r.sort_order,
        })),
        topicFiles: (filesRes.data ?? []).map((r) => ({
          id: r.id,
          topicId: r.topic_id,
          name: r.name,
          fileType: (["pdf", "slides", "notes", "link", "file"].includes(r.file_type)
            ? r.file_type
            : "file") as TopicFileType,
          storagePath: r.storage_path,
          externalUrl: r.external_url,
          fileSizeBytes: r.file_size_bytes,
          createdAt: r.created_at,
        })),
        deadlines: (deadlinesRes.data ?? []).map((r) => ({
          id: r.id,
          courseId: r.course_id,
          topicId: r.topic_id,
          title: r.title,
          kind: (["exam", "assignment", "lab", "reading"].includes(r.kind) ? r.kind : "assignment") as DeadlineKind,
          dueAt: r.due_at,
          estimatedMinutes: r.estimated_minutes,
          isCompleted: r.is_completed,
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
          instructor: input.instructor.trim(),
          accent_tone: input.accentTone,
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
        title: row.title,
        instructor: row.instructor,
        accentTone: input.accentTone,
        createdAt: row.created_at,
      };
      const { data: topicRow } = await supabase
        .from("exam_topics")
        .insert({
          user_id: user.id,
          course_id: row.id,
          title: "Unit 1 Foundations",
          sort_order: 0,
          notes_markdown: `# ${code} — Unit 1 Foundations\n\nStart capturing key concepts and recall questions here.`,
        })
        .select()
        .single();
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
                examDate: topicRow.exam_date,
                sortOrder: topicRow.sort_order,
                notesMarkdown: topicRow.notes_markdown,
                updatedAt: topicRow.updated_at,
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
      const { data: row, error } = await supabase
        .from("exam_topics")
        .insert({
          user_id: user.id,
          course_id: courseId,
          title: cleanTitle,
          exam_date: examDate ?? null,
          sort_order: sortOrder,
          notes_markdown: `# ${cleanTitle}\n\n`,
        })
        .select()
        .single();
      if (error || !row) {
        toast.error("Could not add exam topic.");
        return null;
      }
      const topic: ExamTopic = {
        id: row.id,
        courseId: row.course_id,
        title: row.title,
        examDate: row.exam_date,
        sortOrder: row.sort_order,
        notesMarkdown: row.notes_markdown,
        updatedAt: row.updated_at,
      };
      setData((prev) => ({ ...prev, topics: [...prev.topics, topic] }));
      return topic;
    },
    [data, mode, persistDemo, user],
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
      setData((prev) => ({
        ...prev,
        topics: prev.topics.map((t) => (t.id === topicId ? { ...t, notesMarkdown, updatedAt } : t)),
      }));
      const { error } = await supabase
        .from("exam_topics")
        .update({ notes_markdown: notesMarkdown, updated_at: updatedAt })
        .eq("id", topicId);
      if (error) toast.error("Could not save notes.");
    },
    [data, mode, persistDemo],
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
          sortOrder,
        };
        persistDemo({ ...data, subtopics: [...data.subtopics, sub] });
        return;
      }
      if (!user) return;
      const { data: row, error } = await supabase
        .from("subtopics")
        .insert({ user_id: user.id, topic_id: topicId, title: clean, sort_order: sortOrder })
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
          { id: row.id, topicId: row.topic_id, title: row.title, isCompleted: row.is_completed, sortOrder: row.sort_order },
        ],
      }));
    },
    [data, mode, persistDemo, user],
  );

  const toggleSubtopic = useCallback(
    async (subtopicId: string) => {
      const target = data.subtopics.find((s) => s.id === subtopicId);
      if (!target) return;
      const nextVal = !target.isCompleted;
      if (mode === "demo") {
        persistDemo({
          ...data,
          subtopics: data.subtopics.map((s) => (s.id === subtopicId ? { ...s, isCompleted: nextVal } : s)),
        });
        return;
      }
      setData((prev) => ({
        ...prev,
        subtopics: prev.subtopics.map((s) => (s.id === subtopicId ? { ...s, isCompleted: nextVal } : s)),
      }));
      const { error } = await supabase.from("subtopics").update({ is_completed: nextVal }).eq("id", subtopicId);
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
        const { error: uploadErr } = await supabase.storage.from("study-files").upload(path, file);
        if (uploadErr) {
          toast.error("File upload failed.");
          return;
        }
        storagePath = path;
      }
      const { data: row, error } = await supabase
        .from("topic_files")
        .insert({
          user_id: user.id,
          topic_id: topicId,
          name: cleanName,
          file_type: fileType,
          storage_path: storagePath,
          external_url: externalUrl?.trim() || null,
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
            name: row.name,
            fileType,
            storagePath: row.storage_path,
            externalUrl: row.external_url,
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
        await supabase.storage.from("study-files").remove([target.storagePath]);
      }
      const { error } = await supabase.from("topic_files").delete().eq("id", fileId);
      if (error) toast.error("Could not remove file.");
    },
    [data, mode, persistDemo],
  );

  const openTopicFile = useCallback(async (file: TopicFile) => {
    if (file.storagePath) {
      const { data: signed, error } = await supabase.storage.from("study-files").createSignedUrl(file.storagePath, 300);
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
    async ({ courseId, topicId, title, kind, dueAt, estimatedMinutes }) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      if (mode === "demo") {
        const entry: Deadline = {
          id: `d-${crypto.randomUUID().slice(0, 8)}`,
          courseId,
          topicId: topicId ?? null,
          title: cleanTitle,
          kind,
          dueAt,
          estimatedMinutes: Math.max(10, estimatedMinutes),
          isCompleted: false,
        };
        persistDemo({ ...data, deadlines: [...data.deadlines, entry] });
        return;
      }
      if (!user) return;
      const { data: row, error } = await supabase
        .from("deadlines")
        .insert({
          user_id: user.id,
          course_id: courseId,
          topic_id: topicId ?? null,
          title: cleanTitle,
          kind,
          due_at: dueAt,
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
            topicId: row.topic_id,
            title: row.title,
            kind,
            dueAt: row.due_at,
            estimatedMinutes: row.estimated_minutes,
            isCompleted: row.is_completed,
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
      if (mode === "demo") {
        persistDemo({
          ...data,
          deadlines: data.deadlines.map((d) => (d.id === deadlineId ? { ...d, isCompleted: nextVal } : d)),
        });
        return;
      }
      setData((prev) => ({
        ...prev,
        deadlines: prev.deadlines.map((d) => (d.id === deadlineId ? { ...d, isCompleted: nextVal } : d)),
      }));
      const { error } = await supabase.from("deadlines").update({ is_completed: nextVal }).eq("id", deadlineId);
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
      const { error } = await supabase.from("deadlines").delete().eq("id", deadlineId);
      if (error) toast.error("Could not delete deadline.");
    },
    [data, mode, persistDemo],
  );

  const addDailyTodo: StudyContextValue["addDailyTodo"] = useCallback(
    async ({ title, courseId, estimatedMinutes = 25, isRescued = false }) => {
      const clean = title.trim();
      if (!clean) return;
      const today = new Date().toISOString().slice(0, 10);
      if (mode === "demo") {
        const item: DailyTodo = {
          id: `td-${crypto.randomUUID().slice(0, 8)}`,
          courseId: courseId ?? null,
          title: clean,
          estimatedMinutes: Math.max(5, estimatedMinutes),
          isCompleted: false,
          scheduledDate: today,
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
          scheduled_date: today,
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
      const today = new Date().toISOString().slice(0, 10);
      if (mode === "demo") {
        const created: DailyTodo[] = items.map((it) => ({
          id: `td-${crypto.randomUUID().slice(0, 8)}`,
          courseId: it.courseId ?? null,
          title: it.title,
          estimatedMinutes: it.estimatedMinutes,
          isCompleted: false,
          scheduledDate: today,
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
            scheduled_date: today,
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
      const { error } = await supabase.storage.from("study-files").upload(path, file);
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
      updateTopicNotes,
      addSubtopic,
      toggleSubtopic,
      deleteSubtopic,
      addTopicFile,
      deleteTopicFile,
      openTopicFile,
      addDeadline,
      toggleDeadline,
      deleteDeadline,
      addDailyTodo,
      addBulkTodos,
      toggleDailyTodo,
      deleteDailyTodo,
      upsertPreflight,
      uploadPreflightFile,
    }),
    [
      mode, user, data, loadingData, dataReady, enterDemoMode, exitDemoMode, signOut,
      addCourse, addTopic, updateTopicNotes, addSubtopic, toggleSubtopic, deleteSubtopic,
      addTopicFile, deleteTopicFile, openTopicFile, addDeadline, toggleDeadline, deleteDeadline,
      addDailyTodo, addBulkTodos, toggleDailyTodo, deleteDailyTodo, upsertPreflight, uploadPreflightFile,
    ],
  );

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error("useStudy must be used within StudyProvider");
  return ctx;
}