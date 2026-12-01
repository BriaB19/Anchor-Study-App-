import { describe, expect, it } from "vitest";
import {
  createSampleCanvasIcs,
  matchCourseByHint,
  parseIcsDateToUtcIso,
  parseIcsEvents,
  validateSafeIcsUrl,
} from "@/lib/ics-parser";

describe("Canvas .ics calendar parser and sync rules", () => {
  it("parses Canvas VEVENT blocks with folded lines, course tags, exam detection, and UTC timestamps", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "UID:canvas-101",
      "SUMMARY:Midterm Exam 2: Synapses [BIO 204]",
      "DTSTART:20261205T045900Z",
      "DESCRIPTION:Covers Chapters 4 and 5",
      " plus lecture 9 slides.",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:canvas-102",
      "SUMMARY:Problem Set 6 [ECON-310]",
      "DTSTART;VALUE=DATE:20261208",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const events = parseIcsEvents(ics);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      uid: "canvas-101",
      title: "Midterm Exam 2: Synapses",
      courseHint: "BIO 204",
      dueAtUtc: "2026-12-05T04:59:00.000Z",
      isExam: true,
    });
    expect(events[1]).toMatchObject({
      uid: "canvas-102",
      title: "Problem Set 6",
      courseHint: "ECON-310",
      dueAtUtc: "2026-12-08T23:59:00.000Z",
      isExam: false,
    });
  });

  it("matches Canvas course hints to existing courses ignoring punctuation and case", () => {
    const courses = [
      { id: "c1", code: "BIO 204", name: "Cellular Neurobiology" },
      { id: "c2", code: "ECON 310", name: "Applied Econometrics" },
    ];
    expect(matchCourseByHint("BIO-204-01", courses)).toBe("c1");
    expect(matchCourseByHint("Applied Econometrics", courses)).toBe("c2");
    expect(matchCourseByHint("CHEM 101", courses)).toBeNull();
  });

  it("normalizes webcal:// to https:// and rejects private or non-HTTPS URLs", () => {
    expect(validateSafeIcsUrl("webcal://school.instructure.com/feeds/calendars/user_1.ics")).toBe(
      "https://school.instructure.com/feeds/calendars/user_1.ics",
    );
    expect(() => validateSafeIcsUrl("http://school.instructure.com/feed.ics")).toThrow();
    expect(() => validateSafeIcsUrl("https://127.0.0.1/feed.ics")).toThrow();
    expect(() => validateSafeIcsUrl("https://localhost/feed.ics")).toThrow();
  });

  it("shifts a due date in the sample Canvas feed when simulating a re-sync change", () => {
    const initial = parseIcsEvents(createSampleCanvasIcs(false));
    const shifted = parseIcsEvents(createSampleCanvasIcs(true));
    expect(initial[0]?.uid).toBe(shifted[0]?.uid);
    expect(initial[0]?.dueAtUtc).not.toBe(shifted[0]?.dueAtUtc);
    expect(parseIcsDateToUtcIso("20261205T045900Z")).toBe("2026-12-05T04:59:00.000Z");
  });
});