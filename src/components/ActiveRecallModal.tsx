import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Brain, CalendarClock, CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { generateActiveRecallQuizFn } from "@/lib/gemini-ai.functions";
import { buildDemoRecallQuestions, evaluateActiveRecallResult } from "@/lib/study-logic";
import { useStudy } from "@/lib/study-store";
import type { ActiveRecallQuestion, ExamTopic, Subtopic } from "@/lib/study-types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export function ActiveRecallModal({
  open,
  onOpenChange,
  courseTitle,
  topic,
  subtopic,
  triggerReason,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseTitle: string;
  topic: ExamTopic | null;
  subtopic: Subtopic | null;
  triggerReason: "pomodoro" | "checkoff";
}) {
  const { mode, setSubtopicMastery } = useStudy();
  const generateQuiz = useServerFn(generateActiveRecallQuizFn);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string>("");
  const [questions, setQuestions] = useState<ActiveRecallQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<{
    score: number;
    passed: boolean;
    nextReviewAtUtc: string | null;
  } | null>(null);

  const loadQuestions = useCallback(async () => {
    if (!subtopic || !topic) return;
    setLoading(true);
    setError(null);
    setAnswers({});
    setSubmitted(false);
    setResult(null);

    if (mode === "demo") {
      setQuestions(buildDemoRecallQuestions(subtopic.title, topic.title, topic.notesMarkdown));
      setSourceLabel("Demo Mode preview");
      setLoading(false);
      return;
    }

    try {
      const res = await generateQuiz({
        data: {
          courseTitle,
          topicTitle: topic.title,
          subtopicTitle: subtopic.title,
          notesMarkdown: topic.notesMarkdown,
        },
      });
      if (!res.ok || res.questions.length === 0) {
        setError(res.error ?? "Could not generate active recall questions.");
        setQuestions([]);
      } else {
        setQuestions(res.questions);
        setSourceLabel(`Lovable AI · ${res.model.replace(/^google\//, "")}`);
      }
    } catch {
      setError("Could not reach the AI quiz generator. Try again in a moment.");
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  }, [courseTitle, generateQuiz, mode, subtopic, topic]);

  useEffect(() => {
    if (open && subtopic && topic) {
      void loadQuestions();
    }
  }, [open, subtopic, topic, loadQuestions]);

  const allAnswered = questions.length === 3 && questions.every((q) => typeof answers[q.id] === "number");

  async function handleSubmit() {
    if (!subtopic || !allAnswered) return;
    const score = questions.reduce(
      (acc, q) => (answers[q.id] === q.correctIndex ? acc + 1 : acc),
      0,
    );
    const outcome = evaluateActiveRecallResult(score, questions.length);
    setSubmitted(true);
    setResult({ score, passed: outcome.passed, nextReviewAtUtc: outcome.nextReviewAtUtc });

    await setSubtopicMastery(subtopic.id, {
      mastered: outcome.mastered,
      nextReviewAtUtc: outcome.nextReviewAtUtc,
    });

    if (outcome.passed) {
      toast.success(`Passed ${score}/3 — "${subtopic.title}" marked as mastered!`);
    } else {
      toast.info(`Scored ${score}/3 — scheduled spaced-repetition review for tomorrow.`);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[88vh] flex flex-col">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="flex items-center gap-2 font-display text-2xl font-medium">
              <Brain className="size-5 text-primary" />
              Active Recall Check
            </DialogTitle>
            {sourceLabel && (
              <span className="rounded-full bg-secondary px-2.5 py-0.5 font-mono text-[11px] text-secondary-foreground">
                {sourceLabel}
              </span>
            )}
          </div>
          <DialogDescription>
            {triggerReason === "pomodoro"
              ? `Focus block finished for "${subtopic?.title ?? ""}". `
              : `Before marking "${subtopic?.title ?? ""}" mastered, `}
            answer 3 questions from your linked notes. Pass at least 2/3 to master it; otherwise we&apos;ll schedule a spaced-repetition review for tomorrow.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <Loader2 className="size-6 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">
                Building 3 comprehension questions from your &ldquo;{topic?.title}&rdquo; notes...
              </p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-center space-y-3">
              <p className="text-sm font-medium text-foreground">{error}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void loadQuestions()} className="gap-1.5">
                <RefreshCw className="size-3.5" />
                Try Again
              </Button>
            </div>
          ) : (
            <>
              {submitted && result && (
                <div
                  role="status"
                  className={cn(
                    "rounded-xl border p-4 flex items-start gap-3",
                    result.passed
                      ? "border-success/40 bg-success-soft text-foreground"
                      : "border-urgency-soon/40 bg-urgency-soon-soft text-foreground",
                  )}
                >
                  {result.passed ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
                  ) : (
                    <CalendarClock className="mt-0.5 size-5 shrink-0 text-urgency-soon" />
                  )}
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold">
                      {result.passed
                        ? `Mastered! You scored ${result.score} out of 3.`
                        : `Review scheduled for tomorrow (${result.score}/3 correct).`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {result.passed
                        ? `"${subtopic?.title}" is now checked off as mastered.`
                        : "You need at least 2/3 to mark this subtopic mastered. Review your notes and try again tomorrow."}
                    </p>
                  </div>
                </div>
              )}

              {questions.map((q, qIdx) => {
                const picked = answers[q.id];
                return (
                  <div key={q.id} className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <p className="text-sm font-medium leading-snug text-foreground">
                      <span className="mr-1.5 font-mono text-xs text-primary">Q{qIdx + 1}.</span>
                      {q.question}
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = picked === optIdx;
                        const isCorrect = optIdx === q.correctIndex;
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                            className={cn(
                              "flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                              !submitted && isPicked && "border-primary bg-accent text-accent-foreground",
                              !submitted && !isPicked && "border-border/80 bg-background/60 hover:bg-muted/60 text-foreground",
                              submitted && isCorrect && "border-success bg-success-soft text-foreground",
                              submitted && isPicked && !isCorrect && "border-destructive bg-destructive/10 text-foreground",
                              submitted && !isPicked && !isCorrect && "border-border/60 bg-background/40 text-muted-foreground",
                            )}
                          >
                            <span className="mt-0.5 font-mono text-[11px] font-semibold shrink-0">
                              {OPTION_LETTERS[optIdx] ?? optIdx + 1}.
                            </span>
                            <span className="flex-1 leading-relaxed">{opt}</span>
                            {submitted && isCorrect && <CheckCircle2 className="size-4 shrink-0 text-success" />}
                            {submitted && isPicked && !isCorrect && <XCircle className="size-4 shrink-0 text-destructive" />}
                          </button>
                        );
                      })}
                    </div>
                    {submitted && (
                      <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-border/70 pt-3">
          <p className="text-xs text-muted-foreground">
            {submitted
              ? result?.passed
                ? "Mastery saved."
                : "Spaced-repetition review queued for tomorrow."
              : `${Object.keys(answers).length}/3 answered · 2/3 required to master`}
          </p>
          <div className="flex items-center gap-2">
            {submitted ? (
              <>
                {!result?.passed && (
                  <Button type="button" variant="outline" onClick={() => void loadQuestions()} className="gap-1.5">
                    <RefreshCw className="size-3.5" />
                    Retry Quiz
                  </Button>
                )}
                <Button type="button" onClick={() => onOpenChange(false)}>
                  Done
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="button" disabled={!allAnswered || loading} onClick={() => void handleSubmit()}>
                  Submit Recall Check
                </Button>
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}