import { createServerFn } from "@tanstack/react-start";
import {
  GatewayError,
  PaymentRequiredError,
  PermissionDeniedError,
  RateLimitError,
  streamChatCompletion,
  type GeminiChatMessage,
} from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ActiveRecallQuestion, ExtractedSyllabusItem, RubricAuditItem } from "./study-types";

const MODEL_FLASH = "google/gemini-3.8-flash" as const;
const MODEL_FLASH_LITE = "google/gemini-3.1-flash-lite" as const;
const MAX_BASE64_LENGTH = 10_500_000; // ~7.5 MB binary PDF

type GatewayModelId = typeof MODEL_FLASH | typeof MODEL_FLASH_LITE;
type UserContentItem = Extract<
  Exclude<Extract<GeminiChatMessage, { role: "user" }>["content"], string>[number],
  { type: "text" } | { type: "file" }
>;

async function streamGatewayJson(params: {
  model: GatewayModelId;
  systemInstruction: string;
  userContent: UserContentItem[];
  schemaName: string;
  responseSchema: Record<string, unknown>;
}): Promise<unknown> {
  const messages: GeminiChatMessage[] = [
    { role: "system", content: params.systemInstruction },
    { role: "user", content: params.userContent },
  ];
  const responseFormat = {
    type: "json_schema" as const,
    json_schema: {
      name: params.schemaName,
      strict: true,
      schema: params.responseSchema,
    },
  };

  const stream =
    params.model === MODEL_FLASH
      ? await streamChatCompletion({
          model: MODEL_FLASH,
          messages,
          response_format: responseFormat,
          temperature: 0.25,
        })
      : await streamChatCompletion({
          model: MODEL_FLASH_LITE,
          messages,
          response_format: responseFormat,
          temperature: 0.25,
        });

  let collected = "";
  for await (const event of stream) {
    if ("choices" in event) {
      const delta = event.choices[0]?.delta;
      if (delta && typeof delta.content === "string") {
        collected += delta.content;
      }
    }
  }

  const trimmed = collected.trim();
  if (!trimmed) {
    throw new Error("AI returned an empty response.");
  }
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return JSON.parse(fenced?.[1] ?? trimmed);
}

function formatGatewayError(err: unknown, fallback: string): string {
  if (err instanceof PaymentRequiredError) {
    return "Workspace AI credits are exhausted. Add credits to continue using AI features.";
  }
  if (err instanceof RateLimitError) {
    return "AI rate limit reached. Wait a moment and try again.";
  }
  if (err instanceof PermissionDeniedError) {
    return "AI model access is restricted for this workspace.";
  }
  if (err instanceof GatewayError) {
    console.error("AI Gateway error:", err.code, err.httpStatus, err.ids);
    return fallback;
  }
  console.error("AI server error:", err);
  return err instanceof Error ? err.message : fallback;
}

// 1. AI Active Recall Generator (google/gemini-3.1-flash-lite)
const activeRecallInputSchema = z.object({
  courseTitle: z.string().max(200),
  topicTitle: z.string().max(200),
  subtopicTitle: z.string().min(1).max(200),
  notesMarkdown: z.string().max(40_000),
});

const recallOutputSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().min(5),
        options: z.array(z.string().min(1)).length(4),
        correctIndex: z.number().int().min(0).max(3),
        explanation: z.string().min(1),
      }),
    )
    .length(3),
});

export interface ActiveRecallResponse {
  ok: boolean;
  error?: string;
  model: string;
  questions: ActiveRecallQuestion[];
}

export const generateActiveRecallQuizFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => activeRecallInputSchema.parse(input))
  .handler(async ({ data }): Promise<ActiveRecallResponse> => {
    try {
      const notesContent = data.notesMarkdown.trim()
        ? data.notesMarkdown.slice(0, 24_000)
        : "(The student has not written detailed notes yet — test core university-level comprehension of this subtopic.)";

      const raw = await streamGatewayJson({
        model: MODEL_FLASH_LITE,
        schemaName: "active_recall_quiz",
        systemInstruction:
          "You are a concise university study coach creating active recall checks. Generate exactly 3 multiple-choice comprehension questions grounded in the student's linked notes and focused on the target subtopic. Each question must have 4 plausible options, exactly 1 correct option index (0-3), and a 1-sentence explanation referencing the concept.",
        userContent: [
          {
            type: "text",
            text: `Course: ${data.courseTitle}\nExam Topic: ${data.topicTitle}\nTarget Subtopic: ${data.subtopicTitle}\n\nLinked Study Notes:\n${notesContent}`,
          },
        ],
        responseSchema: {
          type: "object",
          additionalProperties: false,
          properties: {
            questions: {
              type: "array",
              minItems: 3,
              maxItems: 3,
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  question: { type: "string" },
                  options: { type: "array", items: { type: "string" }, minItems: 4, maxItems: 4 },
                  correctIndex: { type: "integer" },
                  explanation: { type: "string" },
                },
                required: ["question", "options", "correctIndex", "explanation"],
              },
            },
          },
          required: ["questions"],
        },
      });

      const parsed = recallOutputSchema.parse(raw);
      return {
        ok: true,
        model: MODEL_FLASH_LITE,
        questions: parsed.questions.map((q, idx) => ({
          id: `ai-q-${idx + 1}`,
          question: q.question,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
        })),
      };
    } catch (err) {
      return {
        ok: false,
        error: formatGatewayError(err, "Could not generate active recall questions."),
        model: MODEL_FLASH_LITE,
        questions: [],
      };
    }
  });

// 2. Syllabus-to-Schedule Uploader (google/gemini-3.8-flash)
const syllabusInputSchema = z.object({
  courseName: z.string().max(200),
  syllabusText: z.string().max(60_000).optional(),
  pdfBase64: z.string().max(MAX_BASE64_LENGTH).optional(),
  fileName: z.string().max(200).optional(),
  referenceIsoDate: z.string().max(40),
});

const syllabusOutputSchema = z.object({
  items: z.array(
    z.object({
      title: z.string().min(2),
      dueDateIso: z.string().min(8),
      gradeWeight: z.number().min(0).max(100),
      isExam: z.boolean(),
      estimatedMinutes: z.number().int().min(15).max(360),
    }),
  ),
});

export interface SyllabusExtractResponse {
  ok: boolean;
  error?: string;
  model: string;
  items: ExtractedSyllabusItem[];
}

export const extractSyllabusScheduleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => syllabusInputSchema.parse(input))
  .handler(async ({ data }): Promise<SyllabusExtractResponse> => {
    if (!data.pdfBase64 && !data.syllabusText?.trim()) {
      return {
        ok: false,
        error: "Upload a PDF/text syllabus or paste syllabus text first.",
        model: MODEL_FLASH,
        items: [],
      };
    }

    try {
      const userContent: UserContentItem[] = [
        {
          type: "text",
          text: `Course: ${data.courseName}\nToday's date (UTC): ${data.referenceIsoDate}\nExtract every graded assignment, paper, lab, project, quiz, midterm, and final exam from this syllabus. Return ISO-8601 UTC timestamps for dueDateIso (if no year is given, infer the upcoming academic date relative to today; if no time is given, use 23:59:00Z). Set isExam=true for exams, midterms, finals, and major tests. Set gradeWeight to the percentage weight (0-100, or 0 if not listed).`,
        },
      ];
      if (data.pdfBase64) {
        userContent.push({
          type: "file",
          file: {
            filename: data.fileName ?? "syllabus.pdf",
            file_data: `data:application/pdf;base64,${data.pdfBase64}`,
          },
        });
      }
      if (data.syllabusText?.trim()) {
        userContent.push({
          type: "text",
          text: `Syllabus text (${data.fileName ?? "pasted"}):\n${data.syllabusText.slice(0, 50_000)}`,
        });
      }

      const raw = await streamGatewayJson({
        model: MODEL_FLASH,
        schemaName: "syllabus_schedule",
        systemInstruction:
          "You extract structured academic schedules from university syllabi. Return clean, accurate assignment and exam titles, UTC ISO-8601 due dates, percentage grade weights, exam flags, and realistic study/work time estimates in minutes.",
        userContent,
        responseSchema: {
          type: "object",
          additionalProperties: false,
          properties: {
            items: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  title: { type: "string" },
                  dueDateIso: { type: "string" },
                  gradeWeight: { type: "number" },
                  isExam: { type: "boolean" },
                  estimatedMinutes: { type: "integer" },
                },
                required: ["title", "dueDateIso", "gradeWeight", "isExam", "estimatedMinutes"],
              },
            },
          },
          required: ["items"],
        },
      });

      const parsed = syllabusOutputSchema.parse(raw);
      const items: ExtractedSyllabusItem[] = parsed.items
        .map((it, idx) => {
          const ms = Date.parse(it.dueDateIso);
          const safeIso = Number.isNaN(ms)
            ? new Date(Date.now() + (idx + 5) * 24 * 3600 * 1000).toISOString()
            : new Date(ms).toISOString();
          return {
            id: `syl-${idx + 1}`,
            title: it.title.trim(),
            dueAtUtc: safeIso,
            gradeWeight: Math.round(it.gradeWeight * 10) / 10,
            isExam: it.isExam,
            estimatedMinutes: it.estimatedMinutes,
            selected: true,
          };
        })
        .slice(0, 40);

      return { ok: true, model: MODEL_FLASH, items };
    } catch (err) {
      return {
        ok: false,
        error: formatGatewayError(err, "Could not extract schedule from syllabus."),
        model: MODEL_FLASH,
        items: [],
      };
    }
  });

// 3. Pre-Flight Rubric Checker (google/gemini-3.8-flash)
const rubricCheckInputSchema = z.object({
  assignmentTitle: z.string().max(200),
  draftText: z.string().max(60_000).optional(),
  draftPdfBase64: z.string().max(MAX_BASE64_LENGTH).optional(),
  rubricText: z.string().max(30_000).optional(),
  rubricPdfBase64: z.string().max(MAX_BASE64_LENGTH).optional(),
});

const rubricCheckOutputSchema = z.object({
  summary: z.string().min(3),
  items: z.array(
    z.object({
      criterion: z.string().min(2),
      weight: z.string(),
      status: z.enum(["met", "partial", "missing"]),
      feedback: z.string().min(2),
    }),
  ),
});

export interface PreflightRubricCheckResponse {
  ok: boolean;
  error?: string;
  model: string;
  summary: string;
  items: RubricAuditItem[];
}

export const checkPreflightRubricFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => rubricCheckInputSchema.parse(input))
  .handler(async ({ data }): Promise<PreflightRubricCheckResponse> => {
    const hasDraft = Boolean(data.draftPdfBase64 || data.draftText?.trim());
    const hasRubric = Boolean(data.rubricPdfBase64 || data.rubricText?.trim());
    if (!hasDraft || !hasRubric) {
      return {
        ok: false,
        error: "Provide both an assignment draft and a grading rubric before running the AI check.",
        model: MODEL_FLASH,
        summary: "",
        items: [],
      };
    }

    try {
      const userContent: UserContentItem[] = [
        {
          type: "text",
          text: `Assignment: ${data.assignmentTitle || "Untitled Assignment"}\nCompare the student's draft against EVERY criterion in the grading rubric. Mark each criterion as "met", "partial", or "missing", and give concrete, specific feedback explaining what is missing or how to tighten it before submission.`,
        },
      ];
      if (data.rubricPdfBase64) {
        userContent.push({ type: "text", text: "Grading Rubric PDF attached:" });
        userContent.push({
          type: "file",
          file: {
            filename: "grading-rubric.pdf",
            file_data: `data:application/pdf;base64,${data.rubricPdfBase64}`,
          },
        });
      }
      if (data.rubricText?.trim()) {
        userContent.push({ type: "text", text: `Grading Rubric:\n${data.rubricText.slice(0, 25_000)}` });
      }
      if (data.draftPdfBase64) {
        userContent.push({ type: "text", text: "Student Assignment Draft PDF attached:" });
        userContent.push({
          type: "file",
          file: {
            filename: "assignment-draft.pdf",
            file_data: `data:application/pdf;base64,${data.draftPdfBase64}`,
          },
        });
      }
      if (data.draftText?.trim()) {
        userContent.push({ type: "text", text: `Student Assignment Draft:\n${data.draftText.slice(0, 50_000)}` });
      }

      const raw = await streamGatewayJson({
        model: MODEL_FLASH,
        schemaName: "preflight_rubric_audit",
        systemInstruction:
          "You are a strict, constructive academic grading rubric auditor. Identify every rubric criterion, evaluate the student draft honestly against it, and spotlight missing requirements clearly so the student can fix gaps before submitting.",
        userContent,
        responseSchema: {
          type: "object",
          additionalProperties: false,
          properties: {
            summary: { type: "string" },
            items: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  criterion: { type: "string" },
                  weight: { type: "string" },
                  status: { type: "string", enum: ["met", "partial", "missing"] },
                  feedback: { type: "string" },
                },
                required: ["criterion", "weight", "status", "feedback"],
              },
            },
          },
          required: ["summary", "items"],
        },
      });

      const parsed = rubricCheckOutputSchema.parse(raw);
      return {
        ok: true,
        model: MODEL_FLASH,
        summary: parsed.summary,
        items: parsed.items.map((item, idx) => ({
          id: `audit-${idx + 1}`,
          criterion: item.criterion,
          weight: item.weight,
          status: item.status,
          feedback: item.feedback,
        })),
      };
    } catch (err) {
      return {
        ok: false,
        error: formatGatewayError(err, "Could not complete Pre-Flight rubric check."),
        model: MODEL_FLASH,
        summary: "",
        items: [],
      };
    }
  });