ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS color text NOT NULL DEFAULT 'cobalt',
  ADD COLUMN IF NOT EXISTS canvas_ics_url text;

UPDATE public.courses
SET name = CASE WHEN name = '' THEN title ELSE name END,
    color = CASE WHEN color = '' THEN accent_tone ELSE color END;

CREATE TABLE public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  due_at_utc timestamptz NOT NULL,
  grade_weight numeric(5,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'todo',
  is_exam boolean NOT NULL DEFAULT false,
  external_uid text,
  previous_due_at_utc timestamptz,
  due_date_changed_at timestamptz,
  estimated_minutes integer NOT NULL DEFAULT 60,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;
GRANT ALL ON public.assignments TO service_role;

ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;

CREATE INDEX assignments_user_id_due_idx ON public.assignments (user_id, due_at_utc ASC);
CREATE INDEX assignments_course_id_idx ON public.assignments (course_id);
CREATE UNIQUE INDEX assignments_user_external_uid_uniq ON public.assignments (user_id, external_uid) WHERE external_uid IS NOT NULL;

CREATE POLICY "Owners can select assignments"
  ON public.assignments FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert assignments"
  ON public.assignments FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update assignments"
  ON public.assignments FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete assignments"
  ON public.assignments FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE TABLE public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.topics TO authenticated;
GRANT ALL ON public.topics TO service_role;

ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;

CREATE INDEX topics_user_id_idx ON public.topics (user_id);
CREATE INDEX topics_course_id_order_idx ON public.topics (course_id, order_index ASC);

CREATE POLICY "Owners can select topics"
  ON public.topics FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert topics"
  ON public.topics FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update topics"
  ON public.topics FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete topics"
  ON public.topics FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

ALTER TABLE public.subtopics
  ADD COLUMN IF NOT EXISTS is_mastered boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS next_review_at_utc timestamptz;

ALTER TABLE public.subtopics
  DROP CONSTRAINT IF EXISTS subtopics_topic_id_fkey;

ALTER TABLE public.subtopics
  ADD CONSTRAINT subtopics_topic_id_topics_fkey
  FOREIGN KEY (topic_id) REFERENCES public.topics(id) ON DELETE CASCADE;

CREATE TABLE public.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  topic_id uuid NOT NULL UNIQUE REFERENCES public.topics(id) ON DELETE CASCADE,
  content_markdown text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notes TO authenticated;
GRANT ALL ON public.notes TO service_role;

ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

CREATE INDEX notes_user_id_idx ON public.notes (user_id);

CREATE POLICY "Owners can select notes"
  ON public.notes FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert notes"
  ON public.notes FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update notes"
  ON public.notes FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete notes"
  ON public.notes FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE TABLE public.files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  assignment_id uuid REFERENCES public.assignments(id) ON DELETE SET NULL,
  topic_id uuid REFERENCES public.topics(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  storage_url text NOT NULL DEFAULT '',
  file_type text NOT NULL DEFAULT 'file',
  file_size_bytes integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.files TO authenticated;
GRANT ALL ON public.files TO service_role;

ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;

CREATE INDEX files_user_id_idx ON public.files (user_id);
CREATE INDEX files_topic_id_idx ON public.files (topic_id, created_at DESC);
CREATE INDEX files_assignment_id_idx ON public.files (assignment_id);

CREATE POLICY "Owners can select files"
  ON public.files FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert files"
  ON public.files FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update files"
  ON public.files FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete files"
  ON public.files FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE TABLE public.pomodoro_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  subtopic_id uuid REFERENCES public.subtopics(id) ON DELETE SET NULL,
  planned_minutes integer NOT NULL DEFAULT 25,
  actual_minutes integer NOT NULL DEFAULT 0,
  micro_goal text NOT NULL DEFAULT '',
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pomodoro_sessions TO authenticated;
GRANT ALL ON public.pomodoro_sessions TO service_role;

ALTER TABLE public.pomodoro_sessions ENABLE ROW LEVEL SECURITY;

CREATE INDEX pomodoro_sessions_user_id_created_idx ON public.pomodoro_sessions (user_id, created_at DESC);
CREATE INDEX pomodoro_sessions_subtopic_id_idx ON public.pomodoro_sessions (subtopic_id);

CREATE POLICY "Owners can select pomodoro sessions"
  ON public.pomodoro_sessions FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert pomodoro sessions"
  ON public.pomodoro_sessions FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update pomodoro sessions"
  ON public.pomodoro_sessions FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete pomodoro sessions"
  ON public.pomodoro_sessions FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can view own assignment files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'assignment-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Owners can upload own assignment files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'assignment-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Owners can update own assignment files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'assignment-files' AND (storage.foldername(name))[1] = (select auth.uid())::text)
  WITH CHECK (bucket_id = 'assignment-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Owners can delete own assignment files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'assignment-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);