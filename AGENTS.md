<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## AnchorStudy Architecture

- Keep `StudyProvider` (`src/lib/study-store.tsx`) as the single state and persistence layer supporting both authenticated Lovable Cloud storage and session-scoped Demo Mode so routes remain unified without duplicating data logic.
- Keep pure domain logic (urgency sorting, Rescue My Week triage, rubric parsing, and safe Markdown rendering) in `src/lib/study-logic.ts` so UI routes stay lean and business rules remain directly testable with Vitest.
- Store user-uploaded study files, drafts, and grading rubrics in the private `assignment-files` bucket under `${user.id}/...` paths with owner-only RLS policies on `storage.objects` and all `public` tables (`courses`, `assignments`, `topics`, `subtopics`, `notes`, `files`, `pomodoro_sessions`).
- Run Canvas `.ics` calendar fetching and parsing server-side via the authenticated `syncCanvasCalendarFn` (`src/lib/canvas-sync.functions.ts`) with SSRF URL validation and pure-TS `.ics` parsing (`src/lib/ics-parser.ts`) so it stays Worker-compatible and stores all due dates in UTC.
- Run AI calls (Active Recall quiz generation, Syllabus-to-Schedule PDF/text extraction, and Pre-Flight rubric auditing) in authenticated server functions (`src/lib/gemini-ai.functions.ts`) through `@lovable.dev/ai-gateway` (`streamChatCompletion`) using `LOVABLE_API_KEY` automatically on the server, while keeping deterministic local previews for unauthenticated Demo Mode.
