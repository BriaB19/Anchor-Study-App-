export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      assignments: {
        Row: {
          course_id: string
          created_at: string
          due_at_utc: string
          due_date_changed_at: string | null
          estimated_minutes: number
          external_uid: string | null
          grade_weight: number
          id: string
          is_exam: boolean
          previous_due_at_utc: string | null
          status: string
          title: string
          user_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          due_at_utc: string
          due_date_changed_at?: string | null
          estimated_minutes?: number
          external_uid?: string | null
          grade_weight?: number
          id?: string
          is_exam?: boolean
          previous_due_at_utc?: string | null
          status?: string
          title: string
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          due_at_utc?: string
          due_date_changed_at?: string | null
          estimated_minutes?: number
          external_uid?: string | null
          grade_weight?: number
          id?: string
          is_exam?: boolean
          previous_due_at_utc?: string | null
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          accent_tone: string
          canvas_ics_url: string | null
          code: string
          color: string
          created_at: string
          id: string
          instructor: string
          name: string
          title: string
          user_id: string
        }
        Insert: {
          accent_tone?: string
          canvas_ics_url?: string | null
          code: string
          color?: string
          created_at?: string
          id?: string
          instructor?: string
          name?: string
          title: string
          user_id: string
        }
        Update: {
          accent_tone?: string
          canvas_ics_url?: string | null
          code?: string
          color?: string
          created_at?: string
          id?: string
          instructor?: string
          name?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_todos: {
        Row: {
          course_id: string | null
          created_at: string
          estimated_minutes: number
          id: string
          is_completed: boolean
          is_rescued: boolean
          scheduled_date: string
          title: string
          user_id: string
        }
        Insert: {
          course_id?: string | null
          created_at?: string
          estimated_minutes?: number
          id?: string
          is_completed?: boolean
          is_rescued?: boolean
          scheduled_date?: string
          title: string
          user_id: string
        }
        Update: {
          course_id?: string | null
          created_at?: string
          estimated_minutes?: number
          id?: string
          is_completed?: boolean
          is_rescued?: boolean
          scheduled_date?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_todos_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      deadlines: {
        Row: {
          course_id: string
          created_at: string
          due_at: string
          estimated_minutes: number
          id: string
          is_completed: boolean
          kind: string
          title: string
          topic_id: string | null
          user_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          due_at: string
          estimated_minutes?: number
          id?: string
          is_completed?: boolean
          kind?: string
          title: string
          topic_id?: string | null
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          due_at?: string
          estimated_minutes?: number
          id?: string
          is_completed?: boolean
          kind?: string
          title?: string
          topic_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deadlines_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadlines_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "exam_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_topics: {
        Row: {
          course_id: string
          created_at: string
          exam_date: string | null
          id: string
          notes_markdown: string
          sort_order: number
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          exam_date?: string | null
          id?: string
          notes_markdown?: string
          sort_order?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          exam_date?: string | null
          id?: string
          notes_markdown?: string
          sort_order?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_topics_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      files: {
        Row: {
          assignment_id: string | null
          created_at: string
          file_name: string
          file_size_bytes: number | null
          file_type: string
          id: string
          storage_url: string
          topic_id: string | null
          user_id: string
        }
        Insert: {
          assignment_id?: string | null
          created_at?: string
          file_name: string
          file_size_bytes?: number | null
          file_type?: string
          id?: string
          storage_url?: string
          topic_id?: string | null
          user_id: string
        }
        Update: {
          assignment_id?: string | null
          created_at?: string
          file_name?: string
          file_size_bytes?: number | null
          file_type?: string
          id?: string
          storage_url?: string
          topic_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "files_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "files_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          content_markdown: string
          created_at: string
          id: string
          topic_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          content_markdown?: string
          created_at?: string
          id?: string
          topic_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content_markdown?: string
          created_at?: string
          id?: string
          topic_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: true
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      pomodoro_sessions: {
        Row: {
          actual_minutes: number
          completed: boolean
          created_at: string
          id: string
          micro_goal: string
          planned_minutes: number
          subtopic_id: string | null
          user_id: string
        }
        Insert: {
          actual_minutes?: number
          completed?: boolean
          created_at?: string
          id?: string
          micro_goal?: string
          planned_minutes?: number
          subtopic_id?: string | null
          user_id: string
        }
        Update: {
          actual_minutes?: number
          completed?: boolean
          created_at?: string
          id?: string
          micro_goal?: string
          planned_minutes?: number
          subtopic_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pomodoro_sessions_subtopic_id_fkey"
            columns: ["subtopic_id"]
            isOneToOne: false
            referencedRelation: "subtopics"
            referencedColumns: ["id"]
          },
        ]
      }
      preflight_submissions: {
        Row: {
          assignment_title: string
          checklist: Json
          course_id: string | null
          created_at: string
          deadline_id: string | null
          draft_file_name: string | null
          draft_storage_path: string | null
          draft_text: string
          id: string
          rubric_file_name: string | null
          rubric_storage_path: string | null
          rubric_text: string
          updated_at: string
          user_id: string
        }
        Insert: {
          assignment_title: string
          checklist?: Json
          course_id?: string | null
          created_at?: string
          deadline_id?: string | null
          draft_file_name?: string | null
          draft_storage_path?: string | null
          draft_text?: string
          id?: string
          rubric_file_name?: string | null
          rubric_storage_path?: string | null
          rubric_text?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assignment_title?: string
          checklist?: Json
          course_id?: string | null
          created_at?: string
          deadline_id?: string | null
          draft_file_name?: string | null
          draft_storage_path?: string | null
          draft_text?: string
          id?: string
          rubric_file_name?: string | null
          rubric_storage_path?: string | null
          rubric_text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "preflight_submissions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "preflight_submissions_deadline_id_fkey"
            columns: ["deadline_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["id"]
          },
        ]
      }
      subtopics: {
        Row: {
          created_at: string
          id: string
          is_completed: boolean
          is_mastered: boolean
          next_review_at_utc: string | null
          sort_order: number
          title: string
          topic_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_completed?: boolean
          is_mastered?: boolean
          next_review_at_utc?: string | null
          sort_order?: number
          title: string
          topic_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_completed?: boolean
          is_mastered?: boolean
          next_review_at_utc?: string | null
          sort_order?: number
          title?: string
          topic_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subtopics_topic_id_topics_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topic_files: {
        Row: {
          created_at: string
          external_url: string | null
          file_size_bytes: number | null
          file_type: string
          id: string
          name: string
          storage_path: string | null
          topic_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          external_url?: string | null
          file_size_bytes?: number | null
          file_type?: string
          id?: string
          name: string
          storage_path?: string | null
          topic_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          external_url?: string | null
          file_size_bytes?: number | null
          file_type?: string
          id?: string
          name?: string
          storage_path?: string | null
          topic_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topic_files_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "exam_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          course_id: string
          created_at: string
          id: string
          order_index: number
          title: string
          user_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          order_index?: number
          title: string
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          order_index?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topics_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
