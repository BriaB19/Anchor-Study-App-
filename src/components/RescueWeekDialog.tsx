import { useEffect, useState } from "react";
import { Clock, LifeBuoy } from "lucide-react";
import { toast } from "sonner";
import { buildRescuePlan } from "@/lib/study-logic";
import { useStudy } from "@/lib/study-store";
import type { RescueBlock } from "@/lib/study-types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function RescueWeekDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data, addBulkTodos } = useStudy();
  const [blocks, setBlocks] = useState<RescueBlock[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setBlocks(
      buildRescuePlan(data.deadlines, data.courses, data.topics, data.subtopics, data.dailyTodos),
    );
  }, [open, data.deadlines, data.courses, data.topics, data.subtopics, data.dailyTodos]);

  const selected = blocks.filter((b) => b.selected);
  const totalMinutes = selected.reduce((sum, b) => sum + b.estimatedMinutes, 0);

  function toggleBlock(id: string) {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, selected: !b.selected } : b)));
  }

  async function handleApply() {
    if (selected.length === 0) return;
    setSaving(true);
    try {
      await addBulkTodos(
        selected.map((b) => ({
          title: b.title,
          courseId: b.courseId,
          estimatedMinutes: b.estimatedMinutes,
          isRescued: true,
        })),
      );
      toast.success(`Added ${selected.length} focused rescue blocks to today's checklist.`);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-2xl font-medium">
            <LifeBuoy className="size-5 text-primary" />
            Rescue My Week
          </DialogTitle>
          <DialogDescription>
            We triaged your deadlines due in the next 7 days into manageable Pomodoro-sized blocks.
            Pick the blocks you want to anchor into today&apos;s checklist.
          </DialogDescription>
        </DialogHeader>

        {blocks.length === 0 ? (
          <div className="rounded-xl border border-border bg-muted/40 p-5 text-center text-sm text-muted-foreground">
            Every urgent deadline is already covered on your checklist. You&apos;re in great shape!
          </div>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {blocks.map((block) => (
              <label
                key={block.id}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-3.5 transition-colors hover:bg-muted/40"
              >
                <Checkbox
                  checked={block.selected}
                  onCheckedChange={() => toggleBlock(block.id)}
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{block.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{block.reason}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-secondary px-2 py-0.5 font-mono text-xs text-secondary-foreground">
                  <Clock className="size-3" />
                  {block.estimatedMinutes}m
                </span>
              </label>
            ))}
          </div>
        )}

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {selected.length} {selected.length === 1 ? "block" : "blocks"} ·{" "}
            <span className="font-mono font-medium text-foreground">{totalMinutes} min</span> total
          </p>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={selected.length === 0 || saving} onClick={handleApply}>
              {saving ? "Adding..." : "Add to Today's Checklist"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}