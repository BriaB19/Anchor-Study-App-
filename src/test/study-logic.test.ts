import { describe, expect, it } from "vitest";
import {
  buildRescuePlan,
  checkCriterionCoverage,
  getUrgencyLevel,
  parseRubricCriteria,
  sortDeadlinesByUrgency,
} from "@/lib/study-logic";
import type { Course, Deadline, ExamTopic, Subtopic } from "@/lib/study-types";

const NOW = new Date("2026-12-01T12:00:00Z");

describe("AnchorStudy urgency and rescue rules", () => {
  const baseDl = {
    topicId: null,
    gradeWeight: 10,
    status: "todo" as const,
    isExam: false,
    externalUid: null,
    previousDueAtUtc: null,
    dueDateChangedAt: null,
  };

  it("sorts incomplete deadlines by earliest due date first and moves completed deadlines to the bottom", () => {
    const deadlines: Deadline[] = [
      { ...baseDl, id: "d-later", courseId: "c1", title: "Final", kind: "exam", isExam: true, dueAt: "2026-12-09T12:00:00Z", estimatedMinutes: 120, isCompleted: false },
      { ...baseDl, id: "d-done", courseId: "c1", title: "Done Lab", kind: "lab", status: "completed", dueAt: "2026-12-01T08:00:00Z", estimatedMinutes: 45, isCompleted: true },
      { ...baseDl, id: "d-urgent", courseId: "c1", title: "Essay", kind: "assignment", dueAt: "2026-12-02T00:00:00Z", estimatedMinutes: 90, isCompleted: false },
      { ...baseDl, id: "d-overdue", courseId: "c1", title: "Quiz", kind: "assignment", dueAt: "2026-11-30T12:00:00Z", estimatedMinutes: 30, isCompleted: false },
    ];

    const sorted = sortDeadlinesByUrgency(deadlines, NOW);
    expect(sorted.map((d) => d.id)).toEqual(["d-overdue", "d-urgent", "d-later", "d-done"]);
    expect(getUrgencyLevel(deadlines[3]!.dueAt, false, NOW)).toBe("overdue");
    expect(getUrgencyLevel(deadlines[2]!.dueAt, false, NOW)).toBe("critical");
    expect(getUrgencyLevel(deadlines[1]!.dueAt, true, NOW)).toBe("completed");
  });

  it("builds Pomodoro-sized Rescue My Week blocks prioritizing deadlines due within 7 days", () => {
    const courses: Course[] = [
      { id: "c1", code: "BIO 204", title: "Neurobiology", instructor: "", accentTone: "cobalt", canvasIcsUrl: null, createdAt: NOW.toISOString() },
    ];
    const topics: ExamTopic[] = [
      { id: "t1", courseId: "c1", title: "Synapses", examDate: null, sortOrder: 0, notesMarkdown: "", updatedAt: NOW.toISOString() },
    ];
    const subtopics: Subtopic[] = [
      { id: "s1", topicId: "t1", title: "LTP signaling", isCompleted: false, nextReviewAtUtc: null, sortOrder: 0 },
    ];
    const deadlines: Deadline[] = [
      { ...baseDl, id: "d1", courseId: "c1", topicId: "t1", title: "Midterm 2", kind: "exam", isExam: true, dueAt: "2026-12-03T12:00:00Z", estimatedMinutes: 120, isCompleted: false },
      { ...baseDl, id: "d2", courseId: "c1", title: "Far Paper", kind: "assignment", dueAt: "2026-12-20T12:00:00Z", estimatedMinutes: 60, isCompleted: false },
    ];

    const blocks = buildRescuePlan(deadlines, courses, topics, subtopics, [], NOW);
    expect(blocks.length).toBe(2);
    expect(blocks[0]?.title).toContain("BIO 204");
    expect(blocks[0]?.title).toContain("LTP signaling");
    expect(blocks[0]?.estimatedMinutes).toBeLessThanOrEqual(45);
  });

  it("parses grading rubric lines with point weights and checks draft keyword coverage", () => {
    const rubric = `Grading Rubric\n1. Clear thesis statement on Marshall Plan (25 pts)\n2. Primary source archival evidence (30%)`;
    const criteria = parseRubricCriteria(rubric);

    expect(criteria).toHaveLength(2);
    expect(criteria[0]?.weight).toBe("25 pts");
    expect(criteria[1]?.weight).toBe("30%");

    const draft = "This thesis statement examines Marshall Plan archival evidence from primary source memos.";
    expect(checkCriterionCoverage(criteria[0]!.criterion, draft)).toBe("matched");
    expect(checkCriterionCoverage("Statistical regression diagnostics table", draft)).toBe("review");
  });
});