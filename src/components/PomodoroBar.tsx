import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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

export function PomodoroBar({ topicTitle }: { topicTitle: string }) {
  const [preset, setPreset] = useState<TimerPreset>("focus");
  const [secondsLeft, setSecondsLeft] = useState<number>(PRESET_SECONDS.focus);
  const [running, setRunning] = useState(false);
  const [completedSessions, setCompletedSessions] = useState(0);
  const intervalRef = useRef<number | null>(null);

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
          setRunning(false);
          playGentleChime();
          if (preset === "focus") {
            setCompletedSessions((c) => c + 1);
            toast.success("Focus block complete — take a 5-minute break.");
          } else {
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
  }, [running, preset]);

  function selectPreset(next: TimerPreset) {
    setRunning(false);
    setPreset(next);
    setSecondsLeft(PRESET_SECONDS[next]);
  }

  function handleReset() {
    setRunning(false);
    setSecondsLeft(PRESET_SECONDS[preset]);
  }

  const progressPct = Math.round(((PRESET_SECONDS[preset] - secondsLeft) / PRESET_SECONDS[preset]) * 100);

  return (
    <div className="sticky top-0 z-10 border-b border-border/80 bg-card/95 backdrop-blur-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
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
          <span className="hidden max-w-[180px] truncate text-xs text-muted-foreground lg:inline">
            {topicTitle}
          </span>
          {completedSessions > 0 && (
            <span className="rounded-full bg-success-soft px-2 py-0.5 font-mono text-[11px] font-medium text-success">
              {completedSessions} done
            </span>
          )}
          <Button
            type="button"
            size="sm"
            variant={running ? "secondary" : "default"}
            onClick={() => {
              if (secondsLeft === 0) setSecondsLeft(PRESET_SECONDS[preset]);
              setRunning((r) => !r);
            }}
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
      <div className="h-0.5 w-full bg-muted">
        <div
          className="h-full bg-primary transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
        />
      </div>
    </div>
  );
}