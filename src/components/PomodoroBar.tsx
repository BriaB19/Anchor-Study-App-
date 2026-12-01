import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Pause, Play, RotateCcw, Timer } from "lucide-react";
import { toast } from "sonner";
import { useStudy } from "@/lib/study-store";
import type { Subtopic } from "@/lib/study-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type TimerPreset = "focus" | "short" | "long";

const PRESET_SECONDS: Record<TimerPreset, number> = {
  focus: 25 * 60,
  short: 5 * 60,
  long: 15 * 60,
};

const PRESET_LABELS: Record<TimerPreset, string> = {
  focus: "Focus 25m",
  short: "Break 5m",
  long: "Long 15m",
};

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.7);
  } catch {
    // ignore browser audio autoplay restrictions
  }
}

export function PomodoroBar({
  topicTitle,
  subtopics = [],
  persistedCount = 0,
  onFocusComplete,
}: {
  topicTitle: string;
  subtopics?: Subtopic[];
  persistedCount?: number;
  onFocusComplete?: (subtopicId: string | null) => void;
}) {
  const { logPomodoroSession } = useStudy();
  const [preset, setPreset] = useState<TimerPreset>("focus");
  const [secondsLeft, setSecondsLeft] = useState<number>(PRESET_SECONDS.focus);
  const [running, setRunning] = useState(false);
  const [selectedSubtopicId, setSelectedSubtopicId] = useState<string>("");
  const [microGoal, setMicroGoal] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [localDone, setLocalDone] = useState(0);
  const intervalRef = useRef<number | null>(null);
  const goalInputRef = useRef<HTMLInputElement | null>(null);
  const goalRef = useRef(microGoal);
  goalRef.current = microGoal;
  const selectedSubRef = useRef(selectedSubtopicId);
  selectedSubRef.current = selectedSubtopicId;
  const onFocusCompleteRef = useRef(onFocusComplete);
  onFocusCompleteRef.current = onFocusComplete;

  useEffect(() => {
    if (selectedSubtopicId && !subtopics.some((s) => s.id === selectedSubtopicId)) {
      setSelectedSubtopicId("");
    }
  }, [subtopics, selectedSubtopicId]);

  function finishFocusBlock(elapsedSeconds: number) {
    setRunning(false);
    playGentleChime();
    setLocalDone((c) => c + 1);
    const plannedMinutes = Math.round(PRESET_SECONDS.focus / 60);
    const actualMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
    const targetId = selectedSubRef.current || null;
    void logPomodoroSession({
      subtopicId: targetId,
      plannedMinutes,
      actualMinutes,
      microGoal: goalRef.current.trim() || topicTitle,
      completed: true,
    });
    if (targetId && onFocusCompleteRef.current) {
      onFocusCompleteRef.current(targetId);
    } else {
      toast.success("Focus block complete — take a 5-minute break.");
    }
  }

  useEffect(() => {
    if (!running) {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }
    intervalRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (preset === "focus") {
            finishFocusBlock(PRESET_SECONDS.focus);
          } else {
            setRunning(false);
            playGentleChime();
            toast.info("Break finished — ready for your next focus block.");
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [running, preset, logPomodoroSession, topicTitle]);

  function selectPreset(next: TimerPreset) {
    setRunning(false);
    setPreset(next);
    setSecondsLeft(PRESET_SECONDS[next]);
    setValidationError(null);
  }

  function handleReset() {
    setRunning(false);
    setSecondsLeft(PRESET_SECONDS[preset]);
  }

  function handleStartOrPause() {
    if (running) {
      setRunning(false);
      return;
    }
    if (preset === "focus") {
      if (subtopics.length > 0 && !selectedSubtopicId) {
        setValidationError("Select a target subtopic before starting a focus block.");
        toast.error("Select a target subtopic before starting.");
        return;
      }
      if (!microGoal.trim()) {
        setValidationError("Enter a session micro-goal before starting.");
        toast.error("Enter a micro-goal before starting.");
        goalInputRef.current?.focus();
        return;
      }
    }
    setValidationError(null);
    if (secondsLeft === 0) setSecondsLeft(PRESET_SECONDS[preset]);
    setRunning(true);
  }

  function handleCompleteEarly() {
    if (preset !== "focus") return;
    const elapsed = Math.max(60, PRESET_SECONDS.focus - secondsLeft);
    setSecondsLeft(PRESET_SECONDS.focus);
    finishFocusBlock(elapsed);
  }

  const progressPct = Math.round(((PRESET_SECONDS[preset] - secondsLeft) / PRESET_SECONDS[preset]) * 100);
  const totalDone = persistedCount + localDone;

  return (
    <div className="sticky top-0 z-10 border-b border-border/80 bg-card/95 backdrop-blur-xs">
      <div className="space-y-2 px-4 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2">
              <Timer className={cn("size-4 shrink-0", running ? "text-primary" : "text-muted-foreground")} />
              <span
                className="font-mono text-xl font-medium tracking-tight tabular-nums text-foreground"
                aria-live="off"
              >
                {formatClock(secondsLeft)}
              </span>
            </div>
            <div className="hidden items-center gap-1 rounded-lg bg-muted p-0.5 sm:flex" role="group" aria-label="Timer mode">
              {(["focus", "short", "long"] as TimerPreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectPreset(key)}
                  className={cn(
                    "rounded-md px-2 py-1 text-xs font-medium transition-colors",
                    preset === key
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {PRESET_LABELS[key]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {totalDone > 0 && (
              <span className="rounded-full bg-success-soft px-2 py-0.5 font-mono text-[11px] font-medium text-success">
                {totalDone} done
              </span>
            )}
            {running && preset === "focus" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCompleteEarly}
                className="h-8 gap-1 px-2.5 text-xs"
              >
                <CheckCircle2 className="size-3.5 text-primary" />
                Finish &amp; Recall
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={running ? "secondary" : "default"}
              onClick={handleStartOrPause}
              className="h-8 gap-1.5 px-3"
            >
              {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              {running ? "Pause" : "Focus"}
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={handleReset}
              aria-label="Reset timer"
              className="size-8 text-muted-foreground"
            >
              <RotateCcw className="size-3.5" />
            </Button>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <Select
            value={selectedSubtopicId}
            onValueChange={(val) => {
              setSelectedSubtopicId(val);
              setValidationError(null);
            }}
            disabled={subtopics.length === 0}
          >
            <SelectTrigger className="h-8 bg-background text-xs" aria-label="Target subtopic for focus block">
              <SelectValue placeholder={subtopics.length === 0 ? "Add a subtopic first..." : "Select target subtopic..."} />
            </SelectTrigger>
            <SelectContent>
              {subtopics.map((s) => (
                <SelectItem key={s.id} value={s.id} className="text-xs">
                  {s.isCompleted ? "✓ " : ""}{s.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            ref={goalInputRef}
            value={microGoal}
            onChange={(e) => {
              setMicroGoal(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="Enter a specific micro-goal before starting..."
            aria-label="Pomodoro micro-goal"
            className="h-8 bg-background text-xs"
          />
        </div>

        {validationError && (
          <p role="alert" className="text-[11px] font-medium text-destructive">
            {validationError}
          </p>
        )}
      </div>
      <div className="h-0.5 w-full bg-muted">
        <div
          className="h-full bg-primary transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
        />
      </div>
    </div>
  );
}