import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ActiveRecallQuestion, ExtractedSyllabusItem, RubricAuditItem } from "./study-types";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const MODEL_FLASH = "gemini-2.5-flash";
const MODEL_FLASH_LITE = "gemini-2.5-flash-lite";
const MAX_BASE64_LENGTH = 10_500_000; // ~7.5 MB binary PDF

type GeminiPart =
  | { text: string }
  | { inline_data: { mime_type: string; data: string } };

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: { message?: string };
}

async function callGeminiJson(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  parts: GeminiPart[];
  responseSchema: Record<string, unknown>;
}): Promise<unknown> {
  const res = await fetch(`${GEMINI_BASE}/${params.model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": params.apiKey,
    },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: params.systemInstruction }] },
      contents: [{ role: "user", parts: params.parts }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: params.responseSchema,
        temperature: 0.25,
      },
    }),
  });

  const json = (await res.json().catch(() => null)) as GeminiApiResponse | null;
  if (!res.ok) {
    console.error("Gemini API error:", res.status, json?.error?.message ?? "unknown");
    throw new Error(
      res.status === 401 || res.status === 403
        ? "Gemini API rejected your GEMINI_API_KEY. Please verify the key in Project Settings → Secrets."
        : res.status === 429
          ? "Gemini API rate limit reached. Wait a moment and try again."
          : "Gemini AI request failed. Please try again.",
    );
  }

  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  if (!rawText.trim()) {
    throw new Error("Gemini returned an empty response.");
  }
  return JSON.parse(rawText);
}

// 1. AI Active Recall Generator (gemini-2.5-flash-lite)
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
  missingKey?: boolean;
  error?: string;
  model: string;
  questions: ActiveRecallQuestion[];
}

export const generateActiveRecallQuizFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => activeRecallInputSchema.parse(input))
  .handler(async ({ data }): Promise<ActiveRecallResponse> => {
    const apiKey = process.env["GEMINI_API_KEY"];
    if (!apiKey) {
      return {
        ok: false,
        missingKey: true,
        error: "Add your GEMINI_API_KEY secret to generate AI comprehension questions.",
        model: MODEL_FLASH_LITE,
        questions: [],
      };
    }

    try {
      const notesContent = data.notesMarkdown.trim()
        ? data.notesMarkdown.slice(0, 24_000)
        : "(The student has not written detailed notes yet — test core university-level comprehension of this subtopic.)";

      const raw = await callGeminiJson({
        apiKey,
        model: MODEL_FLASH_LITE,
        systemInstruction:
          "You are a concise university study coach creating active recall checks. Generate exactly 3 multiple-choice comprehension questions grounded in the student's linked notes and focused on the target subtopic. Each question must have 4 plausible options, exactly 1 correct option index (0-3), and a 1-sentence explanation referencing the concept.",
        parts: [
          {
            text: `Course: ${data.courseTitle}\nExam Topic: ${data.topicTitle}\nTarget Subtopic: ${data.subtopicTitle}\n\nLinked Study Notes:\n${notesContent}`,
          },
        ],
        responseSchema: {
          type: "OBJECT",
          properties: {
            questions: {
              type: "ARRAY",
              minItems: 3,
              maxItems: 3,
              items: {
                type: "OBJECT",
                properties: {
                  question: { type: "STRING" },
                  options: { type: "ARRAY", items: { type: "STRING" }, minItems: 4, maxItems: 4 },
                  correctIndex: { type: "INTEGER" },
                  explanation: { type: "STRING" },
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
        error: err instanceof Error ? err.message : "Could not generate active recall questions.",
        model: MODEL_FLASH_LITE,
        questions: [],
      };
    }
  });

// 2. Syllabus-to-Schedule Uploader (gemini-2.5-flash)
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
  missingKey?: boolean;
  error?: string;
  model: string;
  items: ExtractedSyllabusItem[];
}

export const extractSyllabusScheduleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => syllabusInputSchema.parse(input))
  .handler(async ({ data }): Promise<SyllabusExtractResponse> => {
    const apiKey = process.env["GEMINI_API_KEY"];
    if (!apiKey) {
      return {
        ok: false,
        missingKey: true,
        error: "Add your GEMINI_API_KEY secret to extract schedules from syllabi with Gemini.",
        model: MODEL_FLASH,
        items: [],
      };
    }

    if (!data.pdfBase64 && !data.syllabusText?.trim()) {
      return {
        ok: false,
        error: "Upload a PDF/text syllabus or paste syllabus text first.",
        model: MODEL_FLASH,
        items: [],
      };
    }

    try {
      const parts: GeminiPart[] = [
        {
          text: `Course: ${data.courseName}\nToday's date (UTC): ${data.referenceIsoDate}\nExtract every graded assignment, paper, lab, project, quiz, midterm, and final exam from this syllabus. Return ISO-8601 UTC timestamps for dueDateIso (if no year is given, infer the upcoming academic date relative to today; if no time is given, use 23:59:00Z). Set isExam=true for exams, midterms, finals, and major tests. Set gradeWeight to the percentage weight (0-100, or 0 if not listed).`,
        },
      ];
      if (data.pdfBase64) {
        parts.push({ inline_data: { mime_type: "application/pdf", data: data.pdfBase64 } });
      }
      if (data.syllabusText?.trim()) {
        parts.push({ text: `Syllabus text (${data.fileName ?? "pasted"}):\n${data.syllabusText.slice(0, 50_000)}` });
      }

      const raw = await callGeminiJson({
        apiKey,
        model: MODEL_FLASH,
        systemInstruction:
          "You extract structured academic schedules from university syllabi. Return clean, accurate assignment and exam titles, UTC ISO-8601 due dates, percentage grade weights, exam flags, and realistic study/work time estimates in minutes.",
        parts,
        responseSchema: {
          type: "OBJECT",
          properties: {
            items: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  title: { type: "STRING" },
                  dueDateIso: { type: "STRING" },
                  gradeWeight: { type: "NUMBER" },
                  isExam: { type: "BOOLEAN" },
                  estimatedMinutes: { type: "INTEGER" },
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
        error: err instanceof Error ? err.message : "Could not extract schedule from syllabus.",
        model: MODEL_FLASH,
        items: [],
      };
    }
  });

// 3. Pre-Flight Rubric Checker (gemini-2.5-flash)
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
  missingKey?: boolean;
  error?: string;
  model: string;
  summary: string;
  items: RubricAuditItem[];
}

export const checkPreflightRubricFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => rubricCheckInputSchema.parse(input))
  .handler(async ({ data }): Promise<PreflightRubricCheckResponse> => {
    const apiKey = process.env["GEMINI_API_KEY"];
    if (!apiKey) {
      return {
        ok: false,
        missingKey: true,
        error: "Add your GEMINI_API_KEY secret to run AI Pre-Flight rubric checks.",
        model: MODEL_FLASH,
        summary: "",
        items: [],
      };
    }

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
      const parts: GeminiPart[] = [
        {
          text: `Assignment: ${data.assignmentTitle || "Untitled Assignment"}\nCompare the student's draft against EVERY criterion in the grading rubric. Mark each criterion as "met", "partial", or "missing", and give concrete, specific feedback explaining what is missing or how to tighten it before submission.`,
        },
      ];
      if (data.rubricPdfBase64) {
        parts.push({ text: "Grading Rubric PDF attached:" });
        parts.push({ inline_data: { mime_type: "application/pdf", data: data.rubricPdfBase64 } });
      }
      if (data.rubricText?.trim()) {
        parts.push({ text: `Grading Rubric:\n${data.rubricText.slice(0, 25_000)}` });
      }
      if (data.draftPdfBase64) {
        parts.push({ text: "Student Assignment Draft PDF attached:" });
        parts.push({ inline_data: { mime_type: "application/pdf", data: data.draftPdfBase64 } });
      }
      if (data.draftText?.trim()) {
        parts.push({ text: `Student Assignment Draft:\n${data.draftText.slice(0, 50_000)}` });
      }

      const raw = await callGeminiJson({
        apiKey,
        model: MODEL_FLASH,
        systemInstruction:
          "You are a strict, constructive academic grading rubric auditor. Identify every rubric criterion, evaluate the student draft honestly against it, and spotlight missing requirements clearly so the student can fix gaps before submitting.",
        parts,
        responseSchema: {
          type: "OBJECT",
          properties: {
            summary: { type: "STRING" },
            items: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  criterion: { type: "STRING" },
                  weight: { type: "STRING" },
                  status: { type: "STRING", enum: ["met", "partial", "missing"] },
                  feedback: { type: "STRING" },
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
        error: err instanceof Error ? err.message : "Could not complete Pre-Flight rubric check.",
        model: MODEL_FLASH,
        summary: "",
        items: [],
      };
    }
  });