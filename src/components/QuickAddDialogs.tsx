import { useState } from "react";
import { toast } from "sonner";
import { useStudy } from "@/lib/study-store";
import type { AccentTone, Course, DeadlineKind } from "@/lib/study-types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function AddCourseDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { addCourse } = useStudy();
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [instructor, setInstructor] = useState("");
  const [accentTone, setAccentTone] = useState<AccentTone>("cobalt");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || !title.trim()) {
      toast.error("Please enter both a course code and title.");
      return;
    }
    setSaving(true);
    try {
      const created = await addCourse({ code, title, instructor, accentTone });
      if (created) {
        toast.success(`Added ${created.code}`);
        setCode("");
        setTitle("");
        setInstructor("");
        onOpenChange(false);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-medium">Add a Course</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="course-code">Course code</Label>
              <Input id="course-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="CS 220" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course-tone">Color tone</Label>
              <Select value={accentTone} onValueChange={(v) => setAccentTone(v as AccentTone)}>
                <SelectTrigger id="course-tone"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cobalt">Cobalt</SelectItem>
                  <SelectItem value="sage">Sage</SelectItem>
                  <SelectItem value="amber">Amber</SelectItem>
                  <SelectItem value="plum">Plum</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="course-title">Course title</Label>
            <Input id="course-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Data Structures & Algorithms" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="course-instructor">Instructor (optional)</Label>
            <Input id="course-instructor" value={instructor} onChange={(e) => setInstructor(e.target.value)} placeholder="Dr. Maya Patel" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Create Course"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddDeadlineDialog({
  open,
  onOpenChange,
  courses,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  courses: Course[];
}) {
  const { addDeadline } = useStudy();
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DeadlineKind>("assignment");
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 48 * 3600 * 1000).toISOString().slice(0, 16));
  const [minutes, setMinutes] = useState("60");
  const [gradeWeight, setGradeWeight] = useState("10");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetCourse = courseId || courses[0]?.id;
    const parsedMin = Number(minutes);
    const parsedWeight = Number(gradeWeight);
    if (!targetCourse || !title.trim() || !dueDate || !Number.isFinite(parsedMin) || parsedMin < 5 || parsedMin > 1200) {
      toast.error("Please fill in all fields with a valid study estimate (5–1200 min).");
      return;
    }
    if (!Number.isFinite(parsedWeight) || parsedWeight < 0 || parsedWeight > 100) {
      toast.error("Grade weight must be between 0 and 100%.");
      return;
    }
    setSaving(true);
    try {
      await addDeadline({
        courseId: targetCourse,
        title,
        kind,
        dueAt: new Date(dueDate).toISOString(),
        gradeWeight: parsedWeight,
        isExam: kind === "exam",
        estimatedMinutes: Math.round(parsedMin),
      });
      toast.success("Deadline added.");
      setTitle("");
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-medium">Add Upcoming Deadline</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="dl-course">Course</Label>
            <Select value={courseId || courses[0]?.id || ""} onValueChange={setCourseId}>
              <SelectTrigger id="dl-course"><SelectValue placeholder="Choose a course" /></SelectTrigger>
              <SelectContent>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.code} — {c.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dl-title">Title</Label>
            <Input id="dl-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Midterm Exam 2" required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="dl-kind">Type</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as DeadlineKind)}>
                <SelectTrigger id="dl-kind"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="assignment">Assignment</SelectItem>
                  <SelectItem value="exam">Exam</SelectItem>
                  <SelectItem value="lab">Lab</SelectItem>
                  <SelectItem value="reading">Reading</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dl-weight">Weight (%)</Label>
              <Input id="dl-weight" type="number" min={0} max={100} value={gradeWeight} onChange={(e) => setGradeWeight(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dl-minutes">Est. minutes</Label>
              <Input id="dl-minutes" type="number" min={5} max={1200} value={minutes} onChange={(e) => setMinutes(e.target.value)} required />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dl-due">Due date &amp; time</Label>
            <Input id="dl-due" type="datetime-local" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving || courses.length === 0}>{saving ? "Saving..." : "Add Deadline"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddTopicDialog({
  open,
  onOpenChange,
  courseId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  courseId: string;
  onCreated?: (topicId: string) => void;
}) {
  const { addTopic } = useStudy();
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const created = await addTopic({ courseId, title });
      if (created) {
        toast.success(`Added topic "${created.title}"`);
        setTitle("");
        onCreated?.(created.id);
        onOpenChange(false);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-medium">Add Exam Topic</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="topic-title">Topic title</Label>
            <Input id="topic-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Cellular Respiration & Oxidative Phosphorylation" required />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Add Topic"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}