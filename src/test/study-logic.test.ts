import { describe, expect, it } from "vitest";
import {
  buildRescuePlan,
  checkCriterionCoverage,
  evaluateActiveRecallResult,
  generateExamReviewBlocks,
  getUrgencyLevel,
  parseRubricCriteria,
  reorderByIndex,
  sortDeadlinesByUrgency,
} from "@/lib/study-logic";
import type { Course, DailyTodo, Deadline, ExamTopic, Subtopic } from "@/lib/study-types";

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

  it("evenly redistributes overdue tasks and unmastered subtopics across the next 5 days", () => {
    const courses: Course[] = [
      { id: "c1", code: "BIO 204", title: "Neurobiology", instructor: "", accentTone: "cobalt", canvasIcsUrl: null, createdAt: NOW.toISOString() },
    ];
    const topics: ExamTopic[] = [
      { id: "t1", courseId: "c1", title: "Synapses", examDate: null, sortOrder: 0, notesMarkdown: "", updatedAt: NOW.toISOString() },
    ];
    const subtopics: Subtopic[] = [
      { id: "s1", topicId: "t1", title: "LTP signaling", isCompleted: false, nextReviewAtUtc: null, sortOrder: 0 },
      { id: "s2", topicId: "t1", title: "AMPA receptor trafficking", isCompleted: false, nextReviewAtUtc: null, sortOrder: 1 },
      { id: "s3", topicId: "t1", title: "NMDA Mg2+ block", isCompleted: false, nextReviewAtUtc: null, sortOrder: 2 },
      { id: "s4", topicId: "t1", title: "Mastered topic", isCompleted: true, nextReviewAtUtc: null, sortOrder: 3 },
    ];
    const deadlines: Deadline[] = [
      { ...baseDl, id: "d1", courseId: "c1", topicId: "t1", title: "Overdue Lab", kind: "assignment", isExam: false, dueAt: "2026-11-29T12:00:00Z", estimatedMinutes: 45, isCompleted: false },
    ];
    const existingTodos: DailyTodo[] = [
      { id: "td-old", courseId: "c1", title: "Finish reading Ch 4", estimatedMinutes: 30, isCompleted: false, scheduledDate: "2026-11-30", isRescued: false },
    ];

    const blocks = buildRescuePlan(deadlines, courses, topics, subtopics, existingTodos, NOW);
    expect(blocks).toHaveLength(5);
    const uniqueDays = new Set(blocks.map((b) => b.scheduledDate));
    expect(uniqueDays.size).toBe(5);
    expect(blocks.some((b) => b.existingTodoId === "td-old")).toBe(true);
    expect(blocks.some((b) => b.sourceType === "overdue-deadline")).toBe(true);
    expect(blocks.filter((b) => b.sourceType === "unmastered-subtopic")).toHaveLength(3);
  });

  it("requires at least 2 of 3 correct answers on Active Recall to master a subtopic and schedules tomorrow review otherwise", () => {
    const pass2 = evaluateActiveRecallResult(2, 3, NOW);
    expect(pass2).toEqual({ passed: true, mastered: true, nextReviewAtUtc: null });

    const pass3 = evaluateActiveRecallResult(3, 3, NOW);
    expect(pass3).toEqual({ passed: true, mastered: true, nextReviewAtUtc: null });

    const fail1 = evaluateActiveRecallResult(1, 3, NOW);
    expect(fail1.passed).toBe(false);
    expect(fail1.mastered).toBe(false);
    expect(fail1.nextReviewAtUtc).toBe("2026-12-02T12:00:00.000Z");
  });

  it("auto-creates backward exam review blocks 7 days, 3 days, and 1 day prior to exam date", () => {
    const blocks = generateExamReviewBlocks(
      [{ title: "Midterm Exam 2", dueAtUtc: "2026-12-15T18:00:00.000Z", courseId: "c1" }],
      "BIO 204",
      NOW,
    );
    expect(blocks).toHaveLength(3);
    expect(blocks.map((b) => b.daysBefore)).toEqual([7, 3, 1]);
    expect(blocks.map((b) => b.scheduledDate)).toEqual(["2026-12-08", "2026-12-12", "2026-12-14"]);
    expect(blocks[0]?.title).toContain("BIO 204");
  });

  it("reorders topics and subtopics up and down without losing items", () => {
    const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(reorderByIndex(list, "b", "up").map((x) => x.id)).toEqual(["b", "a", "c"]);
    expect(reorderByIndex(list, "b", "down").map((x) => x.id)).toEqual(["a", "c", "b"]);
    expect(reorderByIndex(list, "a", "up").map((x) => x.id)).toEqual(["a", "b", "c"]);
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