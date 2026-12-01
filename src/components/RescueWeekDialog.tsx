import { useEffect, useMemo, useState } from "react";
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
  const { data, applyRescuePlan } = useStudy();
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

  const groupedByDay = useMemo(() => {
    const map = new Map<string, { dayLabel: string; scheduledDate: string; items: RescueBlock[] }>();
    for (const block of blocks) {
      const existing = map.get(block.scheduledDate);
      if (existing) {
        existing.items.push(block);
      } else {
        map.set(block.scheduledDate, {
          dayLabel: block.dayLabel,
          scheduledDate: block.scheduledDate,
          items: [block],
        });
      }
    }
    return Array.from(map.values());
  }, [blocks]);

  function toggleBlock(id: string) {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, selected: !b.selected } : b)));
  }

  async function handleApply() {
    if (selected.length === 0) return;
    setSaving(true);
    try {
      const count = await applyRescuePlan(blocks);
      toast.success(`Redistributed ${count} tasks across the next 5 days.`);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-2xl font-medium">
            <LifeBuoy className="size-5 text-primary" />
            Rescue My Week
          </DialogTitle>
          <DialogDescription>
            Overdue tasks and unmastered subtopics are evenly redistributed across the next 5 days so every day stays manageable.
          </DialogDescription>
        </DialogHeader>

        {blocks.length === 0 ? (
          <div className="rounded-xl border border-border bg-muted/40 p-5 text-center text-sm text-muted-foreground">
            Every overdue task and unmastered subtopic is already scheduled. You&apos;re in great shape!
          </div>
        ) : (
          <div className="max-h-96 space-y-4 overflow-y-auto pr-1">
            {groupedByDay.map((group) => {
              const dayMins = group.items
                .filter((b) => b.selected)
                .reduce((sum, b) => sum + b.estimatedMinutes, 0);
              return (
                <div key={group.scheduledDate} className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                      {group.dayLabel}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {group.items.filter((b) => b.selected).length}{" "}
                      {group.items.filter((b) => b.selected).length === 1 ? "task" : "tasks"} · {dayMins}m
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {group.items.map((block) => (
                      <label
                        key={block.id}
                        className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted/40"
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
                </div>
              );
            })}
          </div>
        )}

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {selected.length} {selected.length === 1 ? "block" : "blocks"} ·{" "}
            <span className="font-mono font-medium text-foreground">{totalMinutes} min</span> across {groupedByDay.length} {groupedByDay.length === 1 ? "day" : "days"}
          </p>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={selected.length === 0 || saving} onClick={handleApply}>
              {saving ? "Scheduling..." : "Apply 5-Day Plan"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}