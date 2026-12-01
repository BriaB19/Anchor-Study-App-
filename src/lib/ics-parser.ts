export interface ParsedCanvasEvent {
  uid: string;
  rawSummary: string;
  title: string;
  courseHint: string | null;
  dueAtUtc: string;
  isExam: boolean;
  description: string;
}

const EXAM_REGEX = /\b(exam|midterm|final|quiz|test)\b/i;

export function validateSafeIcsUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) throw new Error("Please paste a Canvas .ics feed URL.");
  const normalized = trimmed.replace(/^webcal:\/\//i, "https://");
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error("That does not look like a valid URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Canvas calendar feed URLs must use https:// or webcal://.");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new Error("Private or local network URLs are not allowed.");
  }
  return parsed.toString();
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

export function parseIcsDateToUtcIso(rawValue: string): string | null {
  const val = rawValue.trim();
  const utcMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (utcMatch) {
    const [, y, m, d, hh, mm, ss] = utcMatch;
    const ms = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }
  const localDtMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/);
  if (localDtMatch) {
    const [, y, m, d, hh, mm, ss] = localDtMatch;
    const ms = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }
  const dateOnlyMatch = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    const ms = Date.UTC(Number(y), Number(m) - 1, Number(d), 23, 59, 0);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }
  const fallback = Date.parse(val);
  return Number.isNaN(fallback) ? null : new Date(fallback).toISOString();
}

export function extractCourseHintFromSummary(summary: string): { title: string; courseHint: string | null } {
  const bracketMatch = summary.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  if (bracketMatch?.[1] && bracketMatch[2]) {
    return { title: bracketMatch[1].trim(), courseHint: bracketMatch[2].trim() };
  }
  const parenMatch = summary.match(/^(.*?)\s*\(([A-Z]{2,5}[\s-]*\d{2,4}[A-Z0-9-]*)\)\s*$/);
  if (parenMatch?.[1] && parenMatch[2]) {
    return { title: parenMatch[1].trim(), courseHint: parenMatch[2].trim() };
  }
  return { title: summary.trim(), courseHint: null };
}

export function parseIcsEvents(icsText: string): ParsedCanvasEvent[] {
  const unfolded = icsText.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
  const lines = unfolded.split("\n");
  const events: ParsedCanvasEvent[] = [];

  let inEvent = false;
  let uid = "";
  let summary = "";
  let dtStart = "";
  let due = "";
  let dtEnd = "";
  let description = "";
  let categories = "";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      uid = "";
      summary = "";
      dtStart = "";
      due = "";
      dtEnd = "";
      description = "";
      categories = "";
      continue;
    }
    if (line === "END:VEVENT" && inEvent) {
      inEvent = false;
      const dueAtUtc = parseIcsDateToUtcIso(due || dtStart || dtEnd);
      const cleanSummary = unescapeIcsText(summary);
      if (cleanSummary && dueAtUtc) {
        const { title, courseHint } = extractCourseHintFromSummary(cleanSummary);
        const finalHint = courseHint ?? (categories ? unescapeIcsText(categories) : null);
        events.push({
          uid: uid.trim() || `${cleanSummary.toLowerCase()}-${dueAtUtc.slice(0, 10)}`,
          rawSummary: cleanSummary,
          title: title || cleanSummary,
          courseHint: finalHint,
          dueAtUtc,
          isExam: EXAM_REGEX.test(title || cleanSummary),
          description: unescapeIcsText(description),
        });
      }
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const value = line.slice(colonIdx + 1);
    const propName = keyPart.split(";")[0] ?? "";

    if (propName === "UID") uid = value;
    else if (propName === "SUMMARY") summary = value;
    else if (propName === "DTSTART") dtStart = value;
    else if (propName === "DUE") due = value;
    else if (propName === "DTEND") dtEnd = value;
    else if (propName === "DESCRIPTION") description = value;
    else if (propName === "CATEGORIES") categories = value;
  }

  return events;
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function matchCourseByHint(
  hint: string | null,
  courses: Array<{ id: string; code: string; name: string }>,
): string | null {
  if (!hint || courses.length === 0) return null;
  const normHint = normalizeToken(hint);
  if (!normHint) return null;

  for (const c of courses) {
    const normCode = normalizeToken(c.code);
    const normName = normalizeToken(c.name);
    if (normCode && (normHint === normCode || normHint.includes(normCode) || normCode.includes(normHint))) {
      return c.id;
    }
    if (normName && (normHint === normName || normHint.includes(normName) || normName.includes(normHint))) {
      return c.id;
    }
  }
  return null;
}

function toIcsUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function createSampleCanvasIcs(shiftDeadline = false): string {
  const now = Date.now();
  const bioDue = new Date(now + (shiftDeadline ? 22 : 46) * 3600 * 1000);
  const econDue = new Date(now + 84 * 3600 * 1000);
  const histDue = new Date(now + 132 * 3600 * 1000);

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Canvas LMS//AnchorStudy Sample Feed//EN",
    "BEGIN:VEVENT",
    "UID:canvas-event-bio204-quiz3",
    "SUMMARY:Synaptic Plasticity Quiz 3 [BIO 204]",
    `DTSTART:${toIcsUtcStamp(bioDue)}`,
    "DESCRIPTION:Covers NMDA receptor gating and early vs late LTP.",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:canvas-event-econ310-lab6",
    "SUMMARY:2SLS Stata Replication Brief [ECON 310]",
    `DTSTART:${toIcsUtcStamp(econDue)}`,
    "DESCRIPTION:Upload replication log and summary table.",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:canvas-event-hist218-seminar",
    "SUMMARY:Treaty of Rome Seminar Response [HIST 218]",
    `DTSTART:${toIcsUtcStamp(histDue)}`,
    "DESCRIPTION:500-word response to Schuman Declaration.",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}