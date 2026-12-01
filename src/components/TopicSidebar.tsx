import { useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Link2,
  Paperclip,
  Plus,
  Trash2,
} from "lucide-react";
import { formatFileSize, formatShortDayLabel, toLocalDateString } from "@/lib/study-logic";
import { useStudy } from "@/lib/study-store";
import type { Course, ExamTopic, Subtopic, TopicFile } from "@/lib/study-types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export function TopicSidebar({
  course,
  allCourses,
  topics,
  subtopics,
  topicFiles,
  activeTopicId,
  onSelectTopic,
  onAddTopicOpen,
  onRequestActiveRecall,
}: {
  course: Course;
  allCourses: Course[];
  topics: ExamTopic[];
  subtopics: Subtopic[];
  topicFiles: TopicFile[];
  activeTopicId: string;
  onSelectTopic: (topicId: string) => void;
  onAddTopicOpen: () => void;
  onRequestActiveRecall: (topic: ExamTopic, subtopic: Subtopic) => void;
}) {
  const {
    addSubtopic,
    reorderTopic,
    reorderSubtopic,
    setSubtopicMastery,
    deleteSubtopic,
    addTopicFile,
    deleteTopicFile,
    openTopicFile,
  } = useStudy();
  const navigate = useNavigate();
  const [openTopics, setOpenTopics] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(topics.map((t) => [t.id, true])),
  );
  const [subDrafts, setSubDrafts] = useState<Record<string, string>>({});
  const [linkDraftTopic, setLinkDraftTopic] = useState<string | null>(null);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetTopicRef = useRef<string>(activeTopicId);

  function toggleCollapse(topicId: string) {
    setOpenTopics((prev) => ({ ...prev, [topicId]: !(prev[topicId] ?? true) }));
  }

  async function handleSubtopicSubmit(topicId: string) {
    const title = (subDrafts[topicId] ?? "").trim();
    if (!title) return;
    setSubDrafts((prev) => ({ ...prev, [topicId]: "" }));
    await addSubtopic(topicId, title);
  }

  function triggerFileUpload(topicId: string) {
    uploadTargetTopicRef.current = topicId;
    fileInputRef.current?.click();
  }

  async function handleFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const lower = file.name.toLowerCase();
    const fileType = lower.endsWith(".pdf") ? "pdf" : lower.endsWith(".ppt") || lower.endsWith(".pptx") ? "slides" : "file";
    await addTopicFile({ topicId: uploadTargetTopicRef.current, name: file.name, fileType, file });
  }

  async function handleLinkSave(topicId: string) {
    const name = linkTitle.trim();
    const url = linkUrl.trim();
    if (!name || !url) return;
    const safeUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    await addTopicFile({ topicId, name, fileType: "link", externalUrl: safeUrl });
    setLinkTitle("");
    setLinkUrl("");
    setLinkDraftTopic(null);
  }

  return (
    <aside className="flex h-full flex-col bg-sidebar/60">
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept=".pdf,.txt,.md,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg"
        onChange={handleFileChosen}
      />

      <div className="border-b border-border/80 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <Select
            value={course.id}
            onValueChange={(nextCourseId) => {
              void navigate({ to: "/workspace/$courseId", params: { courseId: nextCourseId }, search: { topic: undefined } });
            }}
          >
            <SelectTrigger className="h-9 bg-card text-sm font-medium" aria-label="Switch course">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {allCourses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span className="font-mono text-xs text-muted-foreground mr-2">{c.code}</span>
                  {c.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" size="sm" variant="outline" onClick={onAddTopicOpen} className="h-9 shrink-0 gap-1">
            <Plus className="size-3.5" />
            Topic
          </Button>
        </div>
        {course.instructor && (
          <p className="mt-1.5 text-xs text-muted-foreground">{course.instructor}</p>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {topics.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-5 text-center text-sm text-muted-foreground">
            No exam topics yet. Add your first topic to organize subtopics, files, and study notes.
          </div>
        ) : (
          [...topics]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((topic, topicIdx, sortedTopics) => {
            const topicSubs = subtopics
              .filter((s) => s.topicId === topic.id)
              .sort((a, b) => a.sortOrder - b.sortOrder);
            const doneCount = topicSubs.filter((s) => s.isCompleted).length;
            const files = topicFiles.filter((f) => f.topicId === topic.id);
            const isSelected = topic.id === activeTopicId;
            const isOpen = openTopics[topic.id] ?? true;

            return (
              <Collapsible
                key={topic.id}
                open={isOpen}
                onOpenChange={() => toggleCollapse(topic.id)}
                className={cn(
                  "rounded-xl border bg-card transition-colors",
                  isSelected ? "border-primary/60 shadow-2xs" : "border-border/80",
                )}
              >
                <div className="flex items-start gap-2 px-3 py-3">
                  <CollapsibleTrigger asChild>
                    <button
                      type="button"
                      className="mt-0.5 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label={isOpen ? `Collapse ${topic.title}` : `Expand ${topic.title}`}
                    >
                      {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                    </button>
                  </CollapsibleTrigger>
                  <button
                    type="button"
                    onClick={() => onSelectTopic(topic.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className={cn("text-sm font-medium leading-snug", isSelected ? "text-primary" : "text-foreground")}>
                      {topic.title}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      {doneCount}/{topicSubs.length} mastered · {files.length} {files.length === 1 ? "file" : "files"}
                    </p>
                  </button>
                  {sortedTopics.length > 1 && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={topicIdx === 0}
                        onClick={() => void reorderTopic(course.id, topic.id, "up")}
                        aria-label={`Move topic ${topic.title} up`}
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowUp className="size-3" />
                      </button>
                      <button
                        type="button"
                        disabled={topicIdx === sortedTopics.length - 1}
                        onClick={() => void reorderTopic(course.id, topic.id, "down")}
                        aria-label={`Move topic ${topic.title} down`}
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowDown className="size-3" />
                      </button>
                    </div>
                  )}
                </div>

                <CollapsibleContent className="border-t border-border/60 px-3 pt-2.5 pb-3 space-y-3">
                  <div className="space-y-1.5">
                    {topicSubs.map((sub, subIdx) => {
                      const reviewLabel =
                        !sub.isCompleted && sub.nextReviewAtUtc
                          ? formatShortDayLabel(toLocalDateString(new Date(sub.nextReviewAtUtc)))
                          : null;
                      return (
                        <div key={sub.id} className="group flex items-start gap-2 rounded-md py-1">
                          <Checkbox
                            id={`sub-${sub.id}`}
                            checked={sub.isCompleted}
                            onCheckedChange={() => {
                              if (!sub.isCompleted) {
                                onSelectTopic(topic.id);
                                onRequestActiveRecall(topic, sub);
                              } else {
                                void setSubtopicMastery(sub.id, { mastered: false, nextReviewAtUtc: null });
                              }
                            }}
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <label
                              htmlFor={`sub-${sub.id}`}
                              className={cn(
                                "block cursor-pointer text-xs leading-relaxed",
                                sub.isCompleted ? "line-through text-muted-foreground" : "text-foreground",
                              )}
                            >
                              {sub.title}
                            </label>
                            {reviewLabel && (
                              <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-urgency-soon-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-urgency-soon">
                                <CalendarClock className="size-2.5" />
                                Review {reviewLabel}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 focus-within:opacity-100">
                            {topicSubs.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={subIdx === 0}
                                  onClick={() => void reorderSubtopic(topic.id, sub.id, "up")}
                                  aria-label={`Move subtopic ${sub.title} up`}
                                  className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                                >
                                  <ArrowUp className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={subIdx === topicSubs.length - 1}
                                  onClick={() => void reorderSubtopic(topic.id, sub.id, "down")}
                                  aria-label={`Move subtopic ${sub.title} down`}
                                  className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                                >
                                  <ArrowDown className="size-3" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => void deleteSubtopic(sub.id)}
                              aria-label={`Delete subtopic ${sub.title}`}
                              className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSubtopicSubmit(topic.id);
                      }}
                      className="flex items-center gap-1.5 pt-1"
                    >
                      <Input
                        value={subDrafts[topic.id] ?? ""}
                        onChange={(e) => setSubDrafts((prev) => ({ ...prev, [topic.id]: e.target.value }))}
                        placeholder="Add subtopic checklist item..."
                        className="h-8 text-xs"
                      />
                      <Button type="submit" size="icon" variant="ghost" className="size-8 shrink-0" aria-label="Add subtopic">
                        <Plus className="size-3.5" />
                      </Button>
                    </form>
                  </div>

                  <div className="border-t border-border/60 pt-2.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Linked files
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => triggerFileUpload(topic.id)}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-accent"
                        >
                          <Paperclip className="size-3" />
                          Upload
                        </button>
                        <button
                          type="button"
                          onClick={() => setLinkDraftTopic(linkDraftTopic === topic.id ? null : topic.id)}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Link2 className="size-3" />
                          Link
                        </button>
                      </div>
                    </div>

                    {linkDraftTopic === topic.id && (
                      <div className="space-y-1.5 rounded-lg border border-border bg-muted/40 p-2">
                        <Input value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} placeholder="File or resource label" className="h-7 text-xs bg-card" />
                        <Input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://..." className="h-7 text-xs bg-card" />
                        <div className="flex justify-end gap-1">
                          <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setLinkDraftTopic(null)}>
                            Cancel
                          </Button>
                          <Button type="button" size="sm" className="h-7 text-xs" onClick={() => void handleLinkSave(topic.id)}>
                            Save
                          </Button>
                        </div>
                      </div>
                    )}

                    {files.length === 0 ? (
                      <p className="text-xs text-muted-foreground/80">No files attached yet.</p>
                    ) : (
                      files.map((file) => (
                        <div key={file.id} className="group flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-1.5">
                          <FileText className="size-3.5 shrink-0 text-primary" />
                          <button
                            type="button"
                            onClick={() => void openTopicFile(file)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="truncate text-xs font-medium text-foreground hover:text-primary">{file.name}</p>
                            {file.fileSizeBytes ? (
                              <p className="font-mono text-[10px] text-muted-foreground">{formatFileSize(file.fileSizeBytes)}</p>
                            ) : null}
                          </button>
                          <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                          <button
                            type="button"
                            onClick={() => void deleteTopicFile(file.id)}
                            aria-label={`Remove ${file.name}`}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            );
          })
        )}
      </div>
    </aside>
  );
}