import { useState } from "react";
import { CalendarSync, CheckCircle2, ExternalLink, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useStudy } from "@/lib/study-store";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function ImportCanvasModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { mode, data, syncCanvasCalendar } = useStudy();
  const savedFeed = data.courses.find((c) => c.canvasIcsUrl)?.canvasIcsUrl ?? "";
  const [icsUrl, setIcsUrl] = useState(savedFeed);
  const [defaultCourseId, setDefaultCourseId] = useState<string>("auto");
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function runImport(demoShift = false) {
    setErrorMsg(null);
    if (mode !== "demo" && !icsUrl.trim()) {
      setErrorMsg("Paste your Canvas .ics Calendar Feed URL first.");
      return;
    }
    setSyncing(true);
    try {
      const res = await syncCanvasCalendar({
        icsUrl: icsUrl.trim(),
        defaultCourseId: defaultCourseId === "auto" ? null : defaultCourseId,
        demoShift,
      });
      if (!res.ok) {
        setErrorMsg(res.error ?? "Could not sync Canvas calendar.");
        return;
      }
      if (res.changes.length > 0) {
        toast.warning(`Synced Canvas feed — ${res.changes.length} due date change(s) detected.`);
      } else {
        toast.success(
          `Synced ${res.importedCount} new event${res.importedCount === 1 ? "" : "s"}` +
            (res.coursesCreated > 0 ? ` across ${res.coursesCreated} new course(s)` : "") +
            ".",
        );
      }
      onOpenChange(false);
    } catch {
      setErrorMsg("Could not reach the Canvas calendar sync service.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-2xl font-medium">
            <CalendarSync className="size-5 text-primary" />
            Import Canvas Calendar
          </DialogTitle>
          <DialogDescription>
            Sync assignments and exams from your Canvas .ics feed. All due dates are stored in UTC
            and displayed in your local timezone with live countdown badges.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2.5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Where to copy your Canvas .ics feed
          </p>
          <ol className="space-y-1.5 text-xs leading-relaxed text-foreground list-decimal ml-4">
            <li>
              Open <strong>Canvas</strong> and click <strong>Calendar</strong> in the left global navigation bar.
            </li>
            <li>
              Scroll down the right sidebar and click <strong>Calendar Feed</strong>.
            </li>
            <li>
              Copy the <code className="rounded bg-card px-1 py-0.5 font-mono text-[11px]">.ics</code> link and paste it below.
            </li>
          </ol>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runImport(false);
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="canvas-ics-url">Canvas .ics feed URL</Label>
            <Input
              id="canvas-ics-url"
              type="url"
              value={icsUrl}
              onChange={(e) => setIcsUrl(e.target.value)}
              placeholder="https://school.instructure.com/feeds/calendars/user_xxxx.ics"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="canvas-fallback-course">Course matching</Label>
            <Select value={defaultCourseId} onValueChange={setDefaultCourseId}>
              <SelectTrigger id="canvas-fallback-course">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto-match from Canvas [Course] tags (recommended)</SelectItem>
                {data.courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    Fallback to {c.code} — {c.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {errorMsg && (
            <p className="rounded-lg bg-urgency-critical-soft px-3 py-2 text-xs font-medium text-urgency-critical">
              {errorMsg}
            </p>
          )}

          {mode === "demo" && (
            <div className="rounded-xl border border-dashed border-primary/40 bg-accent/40 p-3.5 space-y-2">
              <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-primary" />
                Demo Mode quick test
              </p>
              <p className="text-xs text-muted-foreground">
                Test the .ics parser and re-sync deadline change alerts right now with a realistic sample Canvas feed.
              </p>
              <div className="flex flex-wrap gap-2 pt-0.5">
                <Button type="button" size="sm" variant="secondary" disabled={syncing} onClick={() => void runImport(false)}>
                  <CheckCircle2 className="size-3.5 mr-1" />
                  Import Sample Canvas Feed
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={syncing} onClick={() => void runImport(true)}>
                  <ExternalLink className="size-3.5 mr-1" />
                  Simulate Re-Sync Date Change
                </Button>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={syncing}>
              {syncing ? "Syncing..." : "Sync Calendar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}