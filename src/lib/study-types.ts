export type AccentTone = "cobalt" | "sage" | "amber" | "plum";
export type DeadlineKind = "exam" | "assignment" | "lab" | "reading";
export type AssignmentStatus = "todo" | "in_progress" | "completed";
export type TopicFileType = "pdf" | "slides" | "notes" | "link" | "file";

export interface Course {
  id: string;
  code: string;
  title: string;
  instructor: string;
  accentTone: AccentTone;
  canvasIcsUrl: string | null;
  createdAt: string;
}

export interface ExamTopic {
  id: string;
  courseId: string;
  title: string;
  examDate: string | null;
  sortOrder: number;
  notesMarkdown: string;
  updatedAt: string;
}

export interface Subtopic {
  id: string;
  topicId: string;
  title: string;
  isCompleted: boolean;
  nextReviewAtUtc: string | null;
  sortOrder: number;
}

export interface TopicFile {
  id: string;
  topicId: string | null;
  assignmentId: string | null;
  name: string;
  fileType: TopicFileType;
  storagePath: string | null;
  externalUrl: string | null;
  fileSizeBytes: number | null;
  createdAt: string;
}

export interface Deadline {
  id: string;
  courseId: string;
  topicId: string | null;
  title: string;
  kind: DeadlineKind;
  dueAt: string;
  gradeWeight: number;
  status: AssignmentStatus;
  isExam: boolean;
  externalUid: string | null;
  previousDueAtUtc: string | null;
  dueDateChangedAt: string | null;
  estimatedMinutes: number;
  isCompleted: boolean;
}

export interface PomodoroSession {
  id: string;
  subtopicId: string | null;
  plannedMinutes: number;
  actualMinutes: number;
  microGoal: string;
  completed: boolean;
  createdAt: string;
}

export interface DailyTodo {
  id: string;
  courseId: string | null;
  title: string;
  estimatedMinutes: number;
  isCompleted: boolean;
  scheduledDate: string;
  isRescued: boolean;
}

export interface RubricCriterion {
  id: string;
  criterion: string;
  weight: string;
  checked: boolean;
  note: string;
}

export interface PreflightSubmission {
  id: string;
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
  updatedAt: string;
}

export interface StudyData {
  courses: Course[];
  topics: ExamTopic[];
  subtopics: Subtopic[];
  topicFiles: TopicFile[];
  deadlines: Deadline[];
  dailyTodos: DailyTodo[];
  preflights: PreflightSubmission[];
  pomodoroSessions: PomodoroSession[];
}

export interface RescueBlock {
  id: string;
  courseId: string | null;
  title: string;
  estimatedMinutes: number;
  reason: string;
  selected: boolean;
  scheduledDate: string;
  dayIndex: number;
  dayLabel: string;
  sourceType: "overdue-todo" | "overdue-deadline" | "unmastered-subtopic" | "urgent-deadline";
  existingTodoId?: string;
  subtopicId?: string;
}

export interface ActiveRecallQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface ExtractedSyllabusItem {
  id: string;
  title: string;
  dueAtUtc: string;
  gradeWeight: number;
  isExam: boolean;
  estimatedMinutes: number;
  selected: boolean;
}

export interface ExamReviewBlock {
  id: string;
  examTitle: string;
  courseId: string;
  title: string;
  daysBefore: 7 | 3 | 1;
  scheduledDate: string;
  estimatedMinutes: number;
}

export interface RubricAuditItem {
  id: string;
  criterion: string;
  weight: string;
  status: "met" | "partial" | "missing";
  feedback: string;
}