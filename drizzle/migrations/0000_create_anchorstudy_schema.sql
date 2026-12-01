CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  code text NOT NULL,
  title text NOT NULL,
  instructor text NOT NULL DEFAULT '',
  accent_tone text NOT NULL DEFAULT 'cobalt',
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.courses TO authenticated;
GRANT ALL ON public.courses TO service_role;

ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;

CREATE INDEX courses_user_id_created_at_idx ON public.courses (user_id, created_at DESC);

CREATE POLICY "Owners can select courses"
  ON public.courses FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert courses"
  ON public.courses FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update courses"
  ON public.courses FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete courses"
  ON public.courses FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE TABLE public.exam_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  exam_date timestamptz,
  sort_order integer NOT NULL DEFAULT 0,
  notes_markdown text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_topics TO authenticated;
GRANT ALL ON public.exam_topics TO service_role;

ALTER TABLE public.exam_topics ENABLE ROW LEVEL SECURITY;

CREATE INDEX exam_topics_user_id_idx ON public.exam_topics (user_id);
CREATE INDEX exam_topics_course_id_sort_idx ON public.exam_topics (course_id, sort_order ASC);

CREATE POLICY "Owners can select exam topics"
  ON public.exam_topics FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert exam topics"
  ON public.exam_topics FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update exam topics"
  ON public.exam_topics FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete exam topics"
  ON public.exam_topics FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE TABLE public.subtopics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  topic_id uuid NOT NULL REFERENCES public.exam_topics(id) ON DELETE CASCADE,
  title text NOT NULL,
  is_completed boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.subtopics TO authenticated;
GRANT ALL ON public.subtopics TO service_role;

ALTER TABLE public.subtopics ENABLE ROW LEVEL SECURITY;

CREATE INDEX subtopics_user_id_idx ON public.subtopics (user_id);
CREATE INDEX subtopics_topic_id_sort_idx ON public.subtopics (topic_id, sort_order ASC);

CREATE POLICY "Owners can select subtopics"
  ON public.subtopics FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert subtopics"
  ON public.subtopics FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update subtopics"
  ON public.subtopics FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete subtopics"
  ON public.subtopics FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE TABLE public.topic_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  topic_id uuid NOT NULL REFERENCES public.exam_topics(id) ON DELETE CASCADE,
  name text NOT NULL,
  file_type text NOT NULL DEFAULT 'link',
  storage_path text,
  external_url text,
  file_size_bytes integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.topic_files TO authenticated;
GRANT ALL ON public.topic_files TO service_role;

ALTER TABLE public.topic_files ENABLE ROW LEVEL SECURITY;

CREATE INDEX topic_files_user_id_idx ON public.topic_files (user_id);
CREATE INDEX topic_files_topic_id_idx ON public.topic_files (topic_id, created_at DESC);

CREATE POLICY "Owners can select topic files"
  ON public.topic_files FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert topic files"
  ON public.topic_files FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update topic files"
  ON public.topic_files FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete topic files"
  ON public.topic_files FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE TABLE public.deadlines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  topic_id uuid REFERENCES public.exam_topics(id) ON DELETE SET NULL,
  title text NOT NULL,
  kind text NOT NULL DEFAULT 'assignment',
  due_at timestamptz NOT NULL,
  estimated_minutes integer NOT NULL DEFAULT 60,
  is_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.deadlines TO authenticated;
GRANT ALL ON public.deadlines TO service_role;

ALTER TABLE public.deadlines ENABLE ROW LEVEL SECURITY;

CREATE INDEX deadlines_user_id_due_at_idx ON public.deadlines (user_id, due_at ASC);
CREATE INDEX deadlines_course_id_idx ON public.deadlines (course_id);
CREATE INDEX deadlines_topic_id_idx ON public.deadlines (topic_id);

CREATE POLICY "Owners can select deadlines"
  ON public.deadlines FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert deadlines"
  ON public.deadlines FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update deadlines"
  ON public.deadlines FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete deadlines"
  ON public.deadlines FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE TABLE public.daily_todos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  title text NOT NULL,
  estimated_minutes integer NOT NULL DEFAULT 25,
  is_completed boolean NOT NULL DEFAULT false,
  scheduled_date date NOT NULL DEFAULT CURRENT_DATE,
  is_rescued boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_todos TO authenticated;
GRANT ALL ON public.daily_todos TO service_role;

ALTER TABLE public.daily_todos ENABLE ROW LEVEL SECURITY;

CREATE INDEX daily_todos_user_id_date_idx ON public.daily_todos (user_id, scheduled_date DESC, created_at ASC);
CREATE INDEX daily_todos_course_id_idx ON public.daily_todos (course_id);

CREATE POLICY "Owners can select daily todos"
  ON public.daily_todos FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert daily todos"
  ON public.daily_todos FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update daily todos"
  ON public.daily_todos FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete daily todos"
  ON public.daily_todos FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE TABLE public.preflight_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  deadline_id uuid REFERENCES public.deadlines(id) ON DELETE SET NULL,
  assignment_title text NOT NULL,
  draft_file_name text,
  draft_storage_path text,
  draft_text text NOT NULL DEFAULT '',
  rubric_file_name text,
  rubric_storage_path text,
  rubric_text text NOT NULL DEFAULT '',
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.preflight_submissions TO authenticated;
GRANT ALL ON public.preflight_submissions TO service_role;

ALTER TABLE public.preflight_submissions ENABLE ROW LEVEL SECURITY;

CREATE INDEX preflight_submissions_user_id_updated_idx ON public.preflight_submissions (user_id, updated_at DESC);
CREATE INDEX preflight_submissions_course_id_idx ON public.preflight_submissions (course_id);
CREATE INDEX preflight_submissions_deadline_id_idx ON public.preflight_submissions (deadline_id);

CREATE POLICY "Owners can select preflight submissions"
  ON public.preflight_submissions FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert preflight submissions"
  ON public.preflight_submissions FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update preflight submissions"
  ON public.preflight_submissions FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete preflight submissions"
  ON public.preflight_submissions FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can view own study files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'study-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Owners can upload own study files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'study-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Owners can update own study files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'study-files' AND (storage.foldername(name))[1] = (select auth.uid())::text)
  WITH CHECK (bucket_id = 'study-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Owners can delete own study files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'study-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);