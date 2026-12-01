import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  CheckSquare,
  Code,
  Columns2,
  Eye,
  Heading2,
  Italic,
  List,
  Pencil,
  Quote,
} from "lucide-react";
import { renderMarkdownToHtml } from "@/lib/study-logic";
import { cn } from "@/lib/utils";

type EditorView = "write" | "split" | "preview";

export function MarkdownNotesEditor({
  topicId,
  topicTitle,
  initialValue,
  onSave,
}: {
  topicId: string;
  topicTitle: string;
  initialValue: string;
  onSave: (markdown: string) => Promise<void>;
}) {
  const [value, setValue] = useState(initialValue);
  const [view, setView] = useState<EditorView>("write");
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastSavedTopicRef = useRef(topicId);
  const pendingSaveRef = useRef<{ topicId: string; markdown: string; save: (md: string) => Promise<void> } | null>(null);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  useEffect(() => {
    if (lastSavedTopicRef.current !== topicId) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pendingSaveRef.current && pendingSaveRef.current.topicId === lastSavedTopicRef.current) {
        const pending = pendingSaveRef.current;
        pendingSaveRef.current = null;
        void pending.save(pending.markdown);
      }
      lastSavedTopicRef.current = topicId;
      setValue(initialValue);
      setSaveState("saved");
    }
  }, [topicId, initialValue]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pendingSaveRef.current) {
        const pending = pendingSaveRef.current;
        pendingSaveRef.current = null;
        void pending.save(pending.markdown);
      }
    };
  }, []);

  function handleChange(next: string) {
    setValue(next);
    setSaveState("saving");
    const saveFn = onSaveRef.current;
    pendingSaveRef.current = { topicId, markdown: next, save: saveFn };
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      pendingSaveRef.current = null;
      void saveFn(next).finally(() => setSaveState("saved"));
    }, 450);
  }

  function applySnippet(prefix: string, suffix = "", placeholder = "text") {
    const el = textareaRef.current;
    if (!el) {
      handleChange(`${value}${prefix}${placeholder}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholder;
    const updated = `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`;
    handleChange(updated);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    });
  }

  const renderedHtml = useMemo(() => renderMarkdownToHtml(value), [value]);
  const wordCount = useMemo(() => {
    const trimmed = value.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [value]);

  return (
    <div className="flex flex-1 flex-col min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/35 px-4 py-2 sm:px-5">
        <div className="flex items-center gap-0.5" role="toolbar" aria-label="Markdown formatting">
          <button type="button" onClick={() => applySnippet("## ", "", "Section heading")} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Heading">
            <Heading2 className="size-4" />
          </button>
          <button type="button" onClick={() => applySnippet("**", "**", "key term")} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Bold">
            <Bold className="size-4" />
          </button>
          <button type="button" onClick={() => applySnippet("*", "*", "emphasis")} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Italic">
            <Italic className="size-4" />
          </button>
          <button type="button" onClick={() => applySnippet("- ", "", "Key point")} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Bullet list">
            <List className="size-4" />
          </button>
          <button type="button" onClick={() => applySnippet("- [ ] ", "", "Recall question")} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Checklist item">
            <CheckSquare className="size-4" />
          </button>
          <button type="button" onClick={() => applySnippet("> ", "", "Takeaway")} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Blockquote">
            <Quote className="size-4" />
          </button>
          <button type="button" onClick={() => applySnippet("`", "`", "formula")} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Inline code">
            <Code className="size-4" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
            {wordCount} words · {saveState === "saving" ? "Saving..." : "Saved"}
          </span>
          <div className="flex items-center rounded-lg bg-muted p-0.5" role="group" aria-label="Editor view">
            <button
              type="button"
              onClick={() => setView("write")}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium",
                view === "write" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Pencil className="size-3" />
              Write
            </button>
            <button
              type="button"
              onClick={() => setView("split")}
              className={cn(
                "hidden items-center gap-1 rounded-md px-2 py-1 text-xs font-medium lg:inline-flex",
                view === "split" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Columns2 className="size-3" />
              Split
            </button>
            <button
              type="button"
              onClick={() => setView("preview")}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium",
                view === "preview" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Eye className="size-3" />
              Preview
            </button>
          </div>
        </div>
      </div>

      <div className={cn("grid flex-1 min-h-0", view === "split" ? "lg:grid-cols-2 lg:divide-x lg:divide-border/70" : "grid-cols-1")}>
        {(view === "write" || view === "split") && (
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            aria-label={`Markdown study notes for ${topicTitle}`}
            placeholder="Capture lecture takeaways, formulas, and active recall questions in Markdown..."
            className="min-h-[420px] w-full flex-1 resize-none bg-card px-5 py-5 font-mono text-[13.5px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/70 sm:px-7"
          />
        )}

        {(view === "preview" || view === "split") && (
          <div
            className="study-prose min-h-[420px] overflow-y-auto bg-card px-5 py-5 sm:px-7"
            dangerouslySetInnerHTML={{
              __html: renderedHtml || '<p class="text-muted-foreground">No notes yet for this topic.</p>',
            }}
          />
        )}
      </div>
    </div>
  );
}