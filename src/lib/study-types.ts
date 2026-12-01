export type AccentTone = "cobalt" | "sage" | "amber" | "plum";
export type DeadlineKind = "exam" | "assignment" | "lab" | "reading";
export type TopicFileType = "pdf" | "slides" | "notes" | "link" | "file";

export interface Course {
  id: string;
  code: string;
  title: string;
  instructor: string;
  accentTone: AccentTone;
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
  sortOrder: number;
}

export interface TopicFile {
  id: string;
  topicId: string;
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
  estimatedMinutes: number;
  isCompleted: boolean;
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
}

export interface RescueBlock {
  id: string;
  courseId: string | null;
  title: string;
  estimatedMinutes: number;
  reason: string;
  selected: boolean;
}