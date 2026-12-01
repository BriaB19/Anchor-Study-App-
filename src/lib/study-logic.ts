import type {
  Course,
  DailyTodo,
  Deadline,
  ExamTopic,
  RescueBlock,
  RubricCriterion,
  Subtopic,
} from "./study-types";

export type UrgencyLevel = "overdue" | "critical" | "soon" | "upcoming" | "completed";

const HOUR_MS = 60 * 60 * 1000;
const MIN_MS = 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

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
  const existingTitles = new Set(existingTodos.map((t) => t.title.trim().toLowerCase()));
  const horizonMs = now.getTime() + 7 * DAY_MS;

  const urgent = sortDeadlinesByUrgency(
    deadlines.filter((d) => !d.isCompleted && new Date(d.dueAt).getTime() <= horizonMs),
    now,
  );

  const blocks: RescueBlock[] = [];

  for (const d of urgent) {
    if (blocks.length >= 6) break;
    const course = courseById.get(d.courseId);
    const prefix = course ? `${course.code}: ` : "";
    const countdown = formatCountdown(d.dueAt, now);
    const chunkCount = d.estimatedMinutes >= 90 ? 2 : 1;
    const perBlock = Math.min(45, Math.max(25, Math.round(d.estimatedMinutes / chunkCount)));

    if (d.topicId) {
      const pendingSubs = subtopics.filter((s) => s.topicId === d.topicId && !s.isCompleted);
      const firstSub = pendingSubs[0];
      const title = firstSub
        ? `${prefix}Master "${firstSub.title}" (${d.title})`
        : `${prefix}Focused review for ${d.title}`;
      if (!existingTitles.has(title.toLowerCase())) {
        blocks.push({
          id: `rescue-${d.id}-1`,
          courseId: d.courseId,
          title,
          estimatedMinutes: perBlock,
          reason: `${countdown} · ${pendingSubs.length} subtopics left`,
          selected: true,
        });
      }
    } else {
      const title = `${prefix}Draft & verify ${d.title}`;
      if (!existingTitles.has(title.toLowerCase())) {
        blocks.push({
          id: `rescue-${d.id}-1`,
          courseId: d.courseId,
          title,
          estimatedMinutes: perBlock,
          reason: `${countdown} · ${d.estimatedMinutes}m total`,
          selected: true,
        });
      }
    }

    if (chunkCount === 2 && blocks.length < 6) {
      const secondTitle =
        d.kind === "assignment"
          ? `${prefix}Run Pre-Flight rubric check on ${d.title}`
          : `${prefix}Active recall practice for ${d.title}`;
      if (!existingTitles.has(secondTitle.toLowerCase())) {
        blocks.push({
          id: `rescue-${d.id}-2`,
          courseId: d.courseId,
          title: secondTitle,
          estimatedMinutes: 25,
          reason: `${countdown} · Lock in accuracy`,
          selected: true,
        });
      }
    }
  }

  if (blocks.length === 0) {
    const openSub = subtopics.find((s) => !s.isCompleted);
    const topic = openSub ? topics.find((t) => t.id === openSub.topicId) : topics[0];
    if (openSub && topic) {
      const course = courseById.get(topic.courseId);
      blocks.push({
        id: `rescue-sub-${openSub.id}`,
        courseId: topic.courseId,
        title: `${course ? `${course.code}: ` : ""}Review "${openSub.title}"`,
        estimatedMinutes: 25,
        reason: "Stay ahead while the week is calm",
        selected: true,
      });
    }
  }

  return blocks;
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