import type {
  ActiveRecallQuestion,
  Course,
  DailyTodo,
  Deadline,
  ExamReviewBlock,
  ExamTopic,
  ExtractedSyllabusItem,
  RescueBlock,
  RubricAuditItem,
  RubricCriterion,
  Subtopic,
} from "./study-types";

export type UrgencyLevel = "overdue" | "critical" | "soon" | "upcoming" | "completed";

const HOUR_MS = 60 * 60 * 1000;
const MIN_MS = 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatShortDayLabel(dateStr: string, now: Date = new Date()): string {
  const todayStr = toLocalDateString(now);
  const tomorrowStr = toLocalDateString(new Date(now.getTime() + DAY_MS));
  if (dateStr === todayStr) return "Today";
  if (dateStr === tomorrowStr) return "Tomorrow";
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export function reorderByIndex<T extends { id: string }>(
  items: T[],
  id: string,
  direction: "up" | "down",
): T[] {
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return items;
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= items.length) return items;
  const next = [...items];
  const current = next[index];
  const swapped = next[targetIndex];
  if (!current || !swapped) return items;
  next[index] = swapped;
  next[targetIndex] = current;
  return next;
}

export function evaluateActiveRecallResult(
  correctCount: number,
  totalQuestions: number,
  now: Date = new Date(),
): { passed: boolean; mastered: boolean; nextReviewAtUtc: string | null } {
  const requiredToPass = totalQuestions === 3 ? 2 : Math.max(1, Math.ceil((totalQuestions * 2) / 3));
  const passed = totalQuestions > 0 && correctCount >= requiredToPass;
  if (passed) {
    return { passed: true, mastered: true, nextReviewAtUtc: null };
  }
  const tomorrow = new Date(now.getTime() + DAY_MS);
  return {
    passed: false,
    mastered: false,
    nextReviewAtUtc: tomorrow.toISOString(),
  };
}

export function generateExamReviewBlocks(
  exams: Array<{ title: string; dueAtUtc: string; courseId: string }>,
  courseCode: string,
  now: Date = new Date(),
): ExamReviewBlock[] {
  const todayStr = toLocalDateString(now);
  const prefix = courseCode ? `${courseCode}: ` : "";
  const offsets: Array<{ days: 7 | 3 | 1; label: string; minutes: number }> = [
    { days: 7, label: "7-day review — Outline & concept map", minutes: 45 },
    { days: 3, label: "3-day review — Practice & active recall", minutes: 45 },
    { days: 1, label: "1-day review — Weak spots & final summary", minutes: 30 },
  ];
  const blocks: ExamReviewBlock[] = [];

  for (const exam of exams) {
    const examDate = new Date(exam.dueAtUtc);
    if (Number.isNaN(examDate.getTime())) continue;
    for (const off of offsets) {
      const targetDate = new Date(examDate.getTime() - off.days * DAY_MS);
      const rawStr = toLocalDateString(targetDate);
      const scheduledDate = rawStr < todayStr ? todayStr : rawStr;
      blocks.push({
        id: `rev-${exam.courseId}-${exam.title.slice(0, 12)}-${off.days}d-${blocks.length}`,
        examTitle: exam.title,
        courseId: exam.courseId,
        title: `${prefix}${off.label} (${exam.title})`,
        daysBefore: off.days,
        scheduledDate,
        estimatedMinutes: off.minutes,
      });
    }
  }
  return blocks;
}

export function getUrgencyLevel(
  dueAt: string,
  isCompleted: boolean,
  now: Date = new Date(),
): UrgencyLevel {
  if (isCompleted) return "completed";
  const diff = new Date(dueAt).getTime() - now.getTime();
  if (diff < 0) return "overdue";
  if (diff <= 36 * HOUR_MS) return "critical";
  if (diff <= 4 * DAY_MS) return "soon";
  return "upcoming";
}

export function sortDeadlinesByUrgency(
  deadlines: Deadline[],
  now: Date = new Date(),
): Deadline[] {
  return [...deadlines].sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    const aTime = new Date(a.dueAt).getTime();
    const bTime = new Date(b.dueAt).getTime();
    if (aTime !== bTime) return aTime - bTime;
    const aOverdue = aTime < now.getTime() ? 0 : 1;
    const bOverdue = bTime < now.getTime() ? 0 : 1;
    return aOverdue - bOverdue;
  });
}

export function formatCountdown(dueAt: string, now: Date = new Date()): string {
  const diff = new Date(dueAt).getTime() - now.getTime();
  const absMs = Math.abs(diff);
  const totalMins = Math.max(1, Math.floor(absMs / MIN_MS));
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (diff < 0) {
    if (hours < 1) return `Overdue ${mins}m`;
    if (hours < 24) return mins > 0 ? `Overdue ${hours}h ${mins}m` : `Overdue ${hours}h`;
    return `Overdue ${Math.round(hours / 24)}d`;
  }
  if (hours < 1) return `Due in ${mins}m`;
  if (hours < 24) return mins > 0 ? `Due in ${hours}h ${mins}m` : `Due in ${hours}h`;
  const days = Math.floor(absMs / DAY_MS);
  const remHours = hours % 24;
  if (days <= 7) return remHours > 0 ? `Due in ${days}d ${remHours}h` : `Due in ${days}d`;
  return new Date(dueAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatLocalDueDate(dueAtUtc: string): string {
  const date = new Date(dueAtUtc);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function buildRescuePlan(
  deadlines: Deadline[],
  courses: Course[],
  topics: ExamTopic[],
  subtopics: Subtopic[],
  existingTodos: DailyTodo[],
  now: Date = new Date(),
): RescueBlock[] {
  const courseById = new Map(courses.map((c) => [c.id, c]));
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const todayStr = toLocalDateString(now);

  const days = Array.from({ length: 5 }, (_, idx) => {
    const dateStr = toLocalDateString(new Date(now.getTime() + idx * DAY_MS));
    return {
      dayIndex: idx,
      dateStr,
      dayLabel: formatShortDayLabel(dateStr, now),
      count: 0,
      minutes: 0,
    };
  });

  interface CandidateItem {
    id: string;
    courseId: string | null;
    title: string;
    estimatedMinutes: number;
    reason: string;
    sourceType: RescueBlock["sourceType"];
    existingTodoId?: string;
    subtopicId?: string;
  }

  const candidates: CandidateItem[] = [];
  const activeFutureTitles = new Set(
    existingTodos
      .filter((t) => !t.isCompleted && t.scheduledDate >= todayStr)
      .map((t) => t.title.trim().toLowerCase()),
  );

  // 1. Overdue daily checklist tasks (scheduled before today and still incomplete)
  for (const todo of existingTodos) {
    if (!todo.isCompleted && todo.scheduledDate < todayStr) {
      candidates.push({
        id: `rescue-todo-${todo.id}`,
        courseId: todo.courseId,
        title: todo.title,
        estimatedMinutes: Math.max(15, Math.min(60, todo.estimatedMinutes)),
        reason: `Overdue task from ${formatShortDayLabel(todo.scheduledDate, now)}`,
        sourceType: "overdue-todo",
        existingTodoId: todo.id,
      });
    }
  }

  // 2. Overdue assignments/deadlines
  const overdueDeadlines = sortDeadlinesByUrgency(
    deadlines.filter((d) => !d.isCompleted && new Date(d.dueAt).getTime() < now.getTime()),
    now,
  );
  for (const d of overdueDeadlines) {
    const course = courseById.get(d.courseId);
    const prefix = course ? `${course.code}: ` : "";
    const title = `${prefix}Catch up: ${d.title}`;
    if (!activeFutureTitles.has(title.toLowerCase())) {
      candidates.push({
        id: `rescue-dl-${d.id}`,
        courseId: d.courseId,
        title,
        estimatedMinutes: Math.min(45, Math.max(25, d.estimatedMinutes)),
        reason: `Overdue deadline (${formatCountdown(d.dueAt, now)})`,
        sourceType: "overdue-deadline",
      });
    }
  }

  // 3. Unmastered subtopics (prioritizing those scheduled for spaced-repetition review)
  const unmastered = [...subtopics]
    .filter((s) => !s.isCompleted)
    .sort((a, b) => {
      const aHasReview = a.nextReviewAtUtc ? 0 : 1;
      const bHasReview = b.nextReviewAtUtc ? 0 : 1;
      if (aHasReview !== bHasReview) return aHasReview - bHasReview;
      if (a.nextReviewAtUtc && b.nextReviewAtUtc) {
        return Date.parse(a.nextReviewAtUtc) - Date.parse(b.nextReviewAtUtc);
      }
      return a.sortOrder - b.sortOrder;
    });

  for (const sub of unmastered.slice(0, 12)) {
    const topic = topicById.get(sub.topicId);
    const course = topic ? courseById.get(topic.courseId) : undefined;
    const prefix = course ? `${course.code}: ` : "";
    const title = `${prefix}Master "${sub.title}"`;
    if (!activeFutureTitles.has(title.toLowerCase())) {
      candidates.push({
        id: `rescue-sub-${sub.id}`,
        courseId: topic?.courseId ?? null,
        title,
        estimatedMinutes: 25,
        reason: sub.nextReviewAtUtc
          ? `Spaced-repetition review · ${topic?.title ?? "Topic"}`
          : `Unmastered subtopic · ${topic?.title ?? "Topic"}`,
        sourceType: "unmastered-subtopic",
        subtopicId: sub.id,
      });
    }
  }

  // 4. Fallback to urgent upcoming deadlines within 7 days if nothing overdue/unmastered
  if (candidates.length === 0) {
    const horizonMs = now.getTime() + 7 * DAY_MS;
    const urgent = sortDeadlinesByUrgency(
      deadlines.filter((d) => !d.isCompleted && new Date(d.dueAt).getTime() <= horizonMs),
      now,
    );
    for (const d of urgent.slice(0, 5)) {
      const course = courseById.get(d.courseId);
      const prefix = course ? `${course.code}: ` : "";
      const title = `${prefix}Focus block: ${d.title}`;
      if (!activeFutureTitles.has(title.toLowerCase())) {
        candidates.push({
          id: `rescue-urg-${d.id}`,
          courseId: d.courseId,
          title,
          estimatedMinutes: Math.min(45, Math.max(25, d.estimatedMinutes)),
          reason: `${formatCountdown(d.dueAt, now)} · Stay ahead`,
          sourceType: "urgent-deadline",
        });
      }
    }
  }

  // Evenly redistribute across the next 5 days (lowest count, then lowest total minutes, then earliest day)
  const blocks: RescueBlock[] = [];
  for (const item of candidates.slice(0, 15)) {
    let chosen = days[0]!;
    for (const day of days) {
      if (
        day.count < chosen.count ||
        (day.count === chosen.count && day.minutes < chosen.minutes)
      ) {
        chosen = day;
      }
    }
    chosen.count += 1;
    chosen.minutes += item.estimatedMinutes;
    blocks.push({
      ...item,
      selected: true,
      scheduledDate: chosen.dateStr,
      dayIndex: chosen.dayIndex,
      dayLabel: chosen.dayLabel,
    });
  }

  return blocks.sort((a, b) => a.dayIndex - b.dayIndex);
}

export function buildDemoRecallQuestions(
  subtopicTitle: string,
  topicTitle: string,
  notesMarkdown: string,
): ActiveRecallQuestion[] {
  const bulletLines = notesMarkdown
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"))
    .map((line) => line.replace(/^([-*>]|\d+\.)\s*/, "").replace(/^\[[ xX]\]\s*/, "").replace(/\*\*/g, "").trim())
    .filter((line) => line.length >= 22);

  const fact1 = bulletLines[0] ?? `${subtopicTitle} connects directly to the core mechanisms covered in ${topicTitle}.`;
  const fact2 = bulletLines[1] ?? `Active recall on ${subtopicTitle} strengthens retrieval pathways before exam day.`;
  const fact3 = bulletLines[2] ?? `Explaining ${subtopicTitle} without looking at notes reveals hidden gaps early.`;

  const clip = (text: string) => (text.length > 110 ? `${text.slice(0, 107)}...` : text);

  return [
    {
      id: "demo-q1",
      question: `According to your "${topicTitle}" notes, which statement accurately reflects ${subtopicTitle}?`,
      options: [
        clip(fact1),
        `It is unrelated to ${topicTitle} and can be skipped on exams.`,
        "It only applies when all variables remain completely static.",
        "It replaces the need for primary evidence or formulas.",
      ],
      correctIndex: 0,
      explanation: `Your notes specifically highlight: "${clip(fact1)}"`,
    },
    {
      id: "demo-q2",
      question: `Which supporting detail from your study notes reinforces ${subtopicTitle}?`,
      options: [
        "Memorizing page numbers without understanding mechanisms.",
        clip(fact2),
        "Ignoring boundary conditions and edge cases.",
        "Re-reading highlighted text passively once.",
      ],
      correctIndex: 1,
      explanation: `From your notes: "${clip(fact2)}"`,
    },
    {
      id: "demo-q3",
      question: `When synthesizing "${subtopicTitle}" for an exam question on ${topicTitle}, which takeaway should you anchor on?`,
      options: [
        "Treat all subtopics as isolated definitions with no causal links.",
        "Defer review until after the final exam.",
        clip(fact3),
        "Omit worked examples or key terminology.",
      ],
      correctIndex: 2,
      explanation: `Key synthesis point from your notes: "${clip(fact3)}"`,
    },
  ];
}

export function parseDemoSyllabusText(
  syllabusText: string,
  now: Date = new Date(),
): ExtractedSyllabusItem[] {
  const lines = syllabusText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 4);
  const items: ExtractedSyllabusItem[] = [];
  let dayOffset = 4;

  for (const line of lines) {
    const weightMatch = line.match(/(\d{1,2})\s*%/);
    const isExam = /\b(exam|midterm|final|test|quiz)\b/i.test(line);
    const looksLikeItem =
      weightMatch !== null ||
      isExam ||
      /\b(assignment|essay|paper|lab|problem set|project|report|homework|due)\b/i.test(line);
    if (!looksLikeItem) continue;

    const dateMatch = line.match(
      /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d{4}-\d{2}-\d{2})\b/i,
    );
    let dueDate = new Date(now.getTime() + dayOffset * DAY_MS);
    if (dateMatch?.[1]) {
      const raw = dateMatch[1];
      const withYear = /\d{4}/.test(raw) ? raw : `${raw}, ${now.getFullYear()}`;
      const parsed = new Date(withYear);
      if (!Number.isNaN(parsed.getTime())) {
        parsed.setHours(23, 59, 0, 0);
        dueDate = parsed;
      }
    }
    dayOffset += 5;

    const title = line
      .replace(/^[-*•\d.)]+\s*/, "")
      .replace(/\(?\d{1,2}\s*%\)?/g, "")
      .replace(/\s*[-–|]\s*due.*$/i, "")
      .trim()
      .slice(0, 90);
    if (title.length < 3) continue;

    items.push({
      id: `syl-${items.length + 1}`,
      title,
      dueAtUtc: dueDate.toISOString(),
      gradeWeight: weightMatch?.[1] ? Number(weightMatch[1]) : isExam ? 20 : 10,
      isExam,
      estimatedMinutes: isExam ? 120 : 60,
      selected: true,
    });
  }

  if (items.length === 0) {
    const in10Days = new Date(now.getTime() + 10 * DAY_MS);
    const in18Days = new Date(now.getTime() + 18 * DAY_MS);
    return [
      {
        id: "syl-1",
        title: "Problem Set & Analysis Paper",
        dueAtUtc: in10Days.toISOString(),
        gradeWeight: 15,
        isExam: false,
        estimatedMinutes: 75,
        selected: true,
      },
      {
        id: "syl-2",
        title: "Midterm Exam",
        dueAtUtc: in18Days.toISOString(),
        gradeWeight: 25,
        isExam: true,
        estimatedMinutes: 120,
        selected: true,
      },
    ];
  }
  return items.slice(0, 20);
}

export function runDemoRubricCheck(
  rubricText: string,
  draftText: string,
): { summary: string; items: RubricAuditItem[] } {
  const parsed = parseRubricCriteria(rubricText);
  const items: RubricAuditItem[] = parsed.map((c) => {
    const coverage = checkCriterionCoverage(c.criterion, draftText);
    if (coverage === "matched") {
      return {
        id: c.id,
        criterion: c.criterion,
        weight: c.weight,
        status: "met",
        feedback: "Key rubric concepts appear in your draft — do a final clarity pass.",
      };
    }
    return {
      id: c.id,
      criterion: c.criterion,
      weight: c.weight,
      status: "missing",
      feedback: `Missing clear coverage of "${c.criterion}". Add explicit evidence or a dedicated paragraph addressing this requirement.`,
    };
  });
  const missingCount = items.filter((i) => i.status === "missing").length;
  const summary =
    missingCount === 0
      ? "All rubric criteria appear covered in your draft."
      : `${missingCount} rubric ${missingCount === 1 ? "requirement appears" : "requirements appear"} missing or under-developed in your draft.`;
  return { summary, items };
}

export function parseRubricCriteria(rubricText: string): RubricCriterion[] {
  const lines = rubricText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3);

  const items: RubricCriterion[] = [];
  for (const rawLine of lines) {
    const cleaned = rawLine.replace(/^([-*•]|\d+[.)]|\[[ xX]\])\s*/, "").trim();
    if (!cleaned || /^(grading\s+rubric|rubric|criteria|total)/i.test(cleaned)) continue;
    const weightMatch = cleaned.match(/(\(?\d+\s*(?:pts?|points?|%)\)?)/i);
    const weight = weightMatch?.[1]?.replace(/[()]/g, "") ?? "";
    const criterion = weightMatch ? cleaned.replace(weightMatch[0], "").replace(/[:\-–]\s*$/, "").trim() : cleaned;
    if (criterion.length < 3) continue;
    items.push({
      id: `crit-${items.length + 1}`,
      criterion,
      weight,
      checked: false,
      note: "",
    });
  }
  return items.slice(0, 20);
}

export function checkCriterionCoverage(criterion: string, draftText: string): "matched" | "review" {
  if (!draftText.trim()) return "review";
  const stopWords = new Set([
    "with", "that", "this", "from", "have", "your", "must", "should", "include",
    "clear", "clearly", "using", "about", "into", "their", "paper", "essay", "section",
  ]);
  const keywords = criterion
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));
  if (keywords.length === 0) return "review";
  const lowerDraft = draftText.toLowerCase();
  const hits = keywords.filter((kw) => lowerDraft.includes(kw));
  return hits.length >= Math.min(2, keywords.length) ? "matched" : "review";
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatInlineMarkdown(escaped: string): string {
  return escaped
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-2">$1</a>',
    );
}

export function renderMarkdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inUl = false;
  let inOl = false;
  let inCode = false;
  let codeLines: string[] = [];

  const closeLists = () => {
    if (inUl) {
      out.push("</ul>");
      inUl = false;
    }
    if (inOl) {
      out.push("</ol>");
      inOl = false;
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      closeLists();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }
    if (/^---+$/.test(trimmed)) {
      closeLists();
      out.push("<hr />");
      continue;
    }
    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading?.[1] && heading[2]) {
      closeLists();
      const lvl = heading[1].length;
      out.push(`<h${lvl}>${formatInlineMarkdown(escapeHtml(heading[2]))}</h${lvl}>`);
      continue;
    }
    if (trimmed.startsWith("> ")) {
      closeLists();
      out.push(`<blockquote>${formatInlineMarkdown(escapeHtml(trimmed.slice(2)))}</blockquote>`);
      continue;
    }
    const checkMatch = trimmed.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
    if (checkMatch?.[1] && checkMatch[2]) {
      if (inOl) {
        out.push("</ol>");
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul class="checklist-ul space-y-1">');
        inUl = true;
      }
      const checked = checkMatch[1].toLowerCase() === "x";
      const mark = checked ? "☑" : "☐";
      const cls = checked ? "line-through text-muted-foreground" : "";
      out.push(`<li class="${cls}">${mark} ${formatInlineMarkdown(escapeHtml(checkMatch[2]))}</li>`);
      continue;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      if (inOl) {
        out.push("</ol>");
        inOl = false;
      }
      if (!inUl) {
        out.push("<ul>");
        inUl = true;
      }
      out.push(`<li>${formatInlineMarkdown(escapeHtml(trimmed.replace(/^[-*]\s+/, "")))}</li>`);
      continue;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      if (inUl) {
        out.push("</ul>");
        inUl = false;
      }
      if (!inOl) {
        out.push("<ol>");
        inOl = true;
      }
      out.push(`<li>${formatInlineMarkdown(escapeHtml(trimmed.replace(/^\d+\.\s+/, "")))}</li>`);
      continue;
    }
    closeLists();
    out.push(`<p>${formatInlineMarkdown(escapeHtml(trimmed))}</p>`);
  }

  closeLists();
  if (inCode) {
    out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  }
  return out.join("\n");
}

export function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}