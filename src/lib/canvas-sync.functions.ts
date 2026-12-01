import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { matchCourseByHint, parseIcsEvents, validateSafeIcsUrl } from "./ics-parser";

const MAX_ICS_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const TONES = ["cobalt", "sage", "amber", "plum"] as const;

export interface SyncedDeadlineChange {
  assignmentId: string;
  title: string;
  courseName: string;
  previousDueAtUtc: string;
  newDueAtUtc: string;
}

export interface CanvasSyncResult {
  ok: boolean;
  error?: string;
  importedCount: number;
  updatedCount: number;
  coursesCreated: number;
  totalEvents: number;
  changes: SyncedDeadlineChange[];
}

async function fetchIcsSafely(startUrl: string): Promise<string> {
  let currentUrl = validateSafeIcsUrl(startUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const res = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      headers: { Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1" },
      signal: AbortSignal.timeout(12000),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc || hop === MAX_REDIRECTS) {
        throw new Error("Calendar feed redirected too many times.");
      }
      const resolved = new URL(loc, currentUrl).toString();
      currentUrl = validateSafeIcsUrl(resolved);
      continue;
    }

    if (!res.ok) {
      throw new Error(`Canvas calendar feed returned HTTP ${res.status}.`);
    }

    const contentLength = Number(res.headers.get("content-length") ?? "0");
    if (contentLength > MAX_ICS_BYTES) {
      throw new Error("Calendar feed is too large to import (5 MB limit).");
    }

    const text = await res.text();
    if (text.length > MAX_ICS_BYTES) {
      throw new Error("Calendar feed is too large to import (5 MB limit).");
    }
    if (!text.includes("BEGIN:VCALENDAR")) {
      throw new Error("That URL did not return a valid .ics calendar feed.");
    }
    return text;
  }

  throw new Error("Could not fetch the Canvas calendar feed.");
}

const syncInputSchema = z.object({
  icsUrl: z.string().min(1),
  defaultCourseId: z.string().uuid().nullable().optional(),
});

export const syncCanvasCalendarFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => syncInputSchema.parse(input))
  .handler(async ({ data, context }): Promise<CanvasSyncResult> => {
    const { supabase, userId } = context;

    let safeUrl: string;
    let icsText: string;
    try {
      safeUrl = validateSafeIcsUrl(data.icsUrl);
      icsText = await fetchIcsSafely(safeUrl);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Could not fetch Canvas calendar feed.",
        importedCount: 0,
        updatedCount: 0,
        coursesCreated: 0,
        totalEvents: 0,
        changes: [],
      };
    }

    const parsedEvents = parseIcsEvents(icsText);
    if (parsedEvents.length === 0) {
      return {
        ok: false,
        error: "No calendar events were found in that .ics feed.",
        importedCount: 0,
        updatedCount: 0,
        coursesCreated: 0,
        totalEvents: 0,
        changes: [],
      };
    }

    const [{ data: existingCourses }, { data: existingAssignments }] = await Promise.all([
      supabase.from("courses").select("id, code, name, title, canvas_ics_url").order("created_at", { ascending: true }).limit(100),
      supabase.from("assignments").select("id, course_id, title, due_at_utc, external_uid").limit(500),
    ]);

    const coursesList = (existingCourses ?? []).map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name || c.title,
    }));

    const byUid = new Map<string, { id: string; course_id: string; title: string; due_at_utc: string }>();
    const byCourseAndTitle = new Map<string, { id: string; course_id: string; title: string; due_at_utc: string }>();
    for (const a of existingAssignments ?? []) {
      if (a.external_uid) byUid.set(a.external_uid, a);
      byCourseAndTitle.set(`${a.course_id}::${a.title.trim().toLowerCase()}`, a);
    }

    let importedCount = 0;
    let updatedCount = 0;
    let coursesCreated = 0;
    const touchedCourseIds = new Set<string>();
    const changes: SyncedDeadlineChange[] = [];
    const nowIso = new Date().toISOString();

    for (const ev of parsedEvents.slice(0, 150)) {
      let matchedCourseId = matchCourseByHint(ev.courseHint, coursesList);

      if (!matchedCourseId && data.defaultCourseId && coursesList.some((c) => c.id === data.defaultCourseId)) {
        matchedCourseId = data.defaultCourseId;
      }

      if (!matchedCourseId) {
        const label = ev.courseHint?.slice(0, 48) || "Canvas Course";
        const code = label.slice(0, 14).toUpperCase();
        const tone = TONES[coursesList.length % TONES.length] ?? "cobalt";
        const { data: createdCourse } = await supabase
          .from("courses")
          .insert({
            user_id: userId,
            code,
            title: label,
            name: label,
            accent_tone: tone,
            color: tone,
            canvas_ics_url: safeUrl,
          })
          .select("id, code, name, title")
          .single();
        if (!createdCourse) continue;
        const newEntry = { id: createdCourse.id, code: createdCourse.code, name: createdCourse.name || createdCourse.title };
        coursesList.push(newEntry);
        matchedCourseId = createdCourse.id;
        coursesCreated += 1;

        await supabase.from("topics").insert({
          user_id: userId,
          course_id: createdCourse.id,
          title: "Imported Canvas Syllabus",
          order_index: 0,
        });
      }

      touchedCourseIds.add(matchedCourseId);
      const courseName = coursesList.find((c) => c.id === matchedCourseId)?.name ?? "Course";
      const existing =
        byUid.get(ev.uid) ?? byCourseAndTitle.get(`${matchedCourseId}::${ev.title.trim().toLowerCase()}`);

      if (existing) {
        const oldMs = Date.parse(existing.due_at_utc);
        const newMs = Date.parse(ev.dueAtUtc);
        if (!Number.isNaN(oldMs) && !Number.isNaN(newMs) && Math.abs(oldMs - newMs) > 60_000) {
          await supabase
            .from("assignments")
            .update({
              due_at_utc: ev.dueAtUtc,
              previous_due_at_utc: existing.due_at_utc,
              due_date_changed_at: nowIso,
              external_uid: ev.uid,
            })
            .eq("id", existing.id);
          updatedCount += 1;
          changes.push({
            assignmentId: existing.id,
            title: existing.title,
            courseName,
            previousDueAtUtc: existing.due_at_utc,
            newDueAtUtc: ev.dueAtUtc,
          });
        }
      } else {
        const { data: inserted } = await supabase
          .from("assignments")
          .insert({
            user_id: userId,
            course_id: matchedCourseId,
            title: ev.title,
            due_at_utc: ev.dueAtUtc,
            grade_weight: ev.isExam ? 20 : 10,
            status: "todo",
            is_exam: ev.isExam,
            external_uid: ev.uid,
            estimated_minutes: ev.isExam ? 120 : 60,
          })
          .select("id, course_id, title, due_at_utc, external_uid")
          .single();
        if (inserted) {
          importedCount += 1;
          byUid.set(ev.uid, inserted);
          byCourseAndTitle.set(`${matchedCourseId}::${ev.title.trim().toLowerCase()}`, inserted);
        }
      }
    }

    if (touchedCourseIds.size > 0) {
      await supabase
        .from("courses")
        .update({ canvas_ics_url: safeUrl })
        .in("id", Array.from(touchedCourseIds));
    }

    return {
      ok: true,
      importedCount,
      updatedCount,
      coursesCreated,
      totalEvents: parsedEvents.length,
      changes,
    };
  });