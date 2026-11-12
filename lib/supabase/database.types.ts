export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      ai_suggestions: {
        Row: {
          created_at: string;
          final_json: Json | null;
          id: string;
          inbox_item_id: string | null;
          input_json: NonNullable<Json>;
          input_tokens: number;
          kind: string;
          model: string;
          output_json: NonNullable<Json>;
          output_tokens: number;
          project_id: string | null;
          provider: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          final_json?: Json | null;
          id?: string;
          inbox_item_id?: string | null;
          input_json: NonNullable<Json>;
          input_tokens?: number;
          kind: string;
          model: string;
          output_json: NonNullable<Json>;
          output_tokens?: number;
          project_id?: string | null;
          provider: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          final_json?: Json | null;
          id?: string;
          inbox_item_id?: string | null;
          input_json?: NonNullable<Json>;
          input_tokens?: number;
          kind?: string;
          model?: string;
          output_json?: NonNullable<Json>;
          output_tokens?: number;
          project_id?: string | null;
          provider?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_suggestions_inbox_item_id_fkey";
            columns: ["inbox_item_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "inbox_items";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "ai_suggestions_project_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      attachments: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          mime: string | null;
          name: string;
          size: number | null;
          storage_path_or_url: string;
          task_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          mime?: string | null;
          name: string;
          size?: number | null;
          storage_path_or_url: string;
          task_id: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          mime?: string | null;
          name?: string;
          size?: number | null;
          storage_path_or_url?: string;
          task_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attachments_task_id_fkey";
            columns: ["task_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      categories: {
        Row: {
          color: string | null;
          id: string;
          name: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          id?: string;
          name: string;
          user_id?: string;
        };
        Update: {
          color?: string | null;
          id?: string;
          name?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      inbox_items: {
        Row: {
          created_at: string;
          fts: unknown;
          id: string;
          processed_at: string | null;
          result_id: string | null;
          result_type: string | null;
          source: string;
          status: string;
          suggested_type: string | null;
          text: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          fts?: never;
          id?: string;
          processed_at?: string | null;
          result_id?: string | null;
          result_type?: string | null;
          source?: string;
          status?: string;
          suggested_type?: string | null;
          text: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          fts?: never;
          id?: string;
          processed_at?: string | null;
          result_id?: string | null;
          result_type?: string | null;
          source?: string;
          status?: string;
          suggested_type?: string | null;
          text?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      next_task_overrides: {
        Row: {
          project_id: string;
          task_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          project_id: string;
          task_id: string;
          user_id?: string;
        };
        Update: {
          project_id?: string;
          task_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "next_task_overrides_project_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "next_task_overrides_task_id_fkey";
            columns: ["task_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          dedupe_key: string | null;
          id: string;
          inbox_item_id: string | null;
          project_id: string | null;
          read_at: string | null;
          stage_id: string | null;
          task_id: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          dedupe_key?: string | null;
          id?: string;
          inbox_item_id?: string | null;
          project_id?: string | null;
          read_at?: string | null;
          stage_id?: string | null;
          task_id?: string | null;
          title: string;
          type: string;
          user_id?: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          dedupe_key?: string | null;
          id?: string;
          inbox_item_id?: string | null;
          project_id?: string | null;
          read_at?: string | null;
          stage_id?: string | null;
          task_id?: string | null;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_inbox_item_id_fkey";
            columns: ["inbox_item_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "inbox_items";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "notifications_project_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "notifications_stage_id_fkey";
            columns: ["stage_id", "project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "stages";
            referencedColumns: ["id", "project_id", "user_id"];
          },
          {
            foreignKeyName: "notifications_task_id_fkey";
            columns: ["task_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      project_links: {
        Row: {
          id: string;
          label: string | null;
          position: number;
          project_id: string;
          url: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          label?: string | null;
          position?: number;
          project_id: string;
          url: string;
          user_id?: string;
        };
        Update: {
          id?: string;
          label?: string | null;
          position?: number;
          project_id?: string;
          url?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_links_project_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      projects: {
        Row: {
          ai_disabled: boolean;
          category_id: string | null;
          color: string | null;
          completed_at: string | null;
          created_at: string;
          deadline: string | null;
          description: string | null;
          fts: unknown;
          icon: string | null;
          id: string;
          name: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          ai_disabled?: boolean;
          category_id?: string | null;
          color?: string | null;
          completed_at?: string | null;
          created_at?: string;
          deadline?: string | null;
          description?: string | null;
          fts?: never;
          icon?: string | null;
          id?: string;
          name: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          ai_disabled?: boolean;
          category_id?: string | null;
          color?: string | null;
          completed_at?: string | null;
          created_at?: string;
          deadline?: string | null;
          description?: string | null;
          fts?: never;
          icon?: string | null;
          id?: string;
          name?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "projects_category_id_fkey";
            columns: ["category_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      resume_notes: {
        Row: {
          created_at: string;
          id: string;
          next_task_id: string | null;
          project_id: string;
          session_id: string | null;
          text: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          next_task_id?: string | null;
          project_id: string;
          session_id?: string | null;
          text: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          next_task_id?: string | null;
          project_id?: string;
          session_id?: string | null;
          text?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resume_notes_next_task_id_fkey";
            columns: ["next_task_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "resume_notes_project_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "resume_notes_session_id_fkey";
            columns: ["session_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "work_sessions";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      settings: {
        Row: {
          key: string;
          user_id: string;
          value_json: Json | null;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          user_id?: string;
          value_json?: Json | null;
        };
        Update: {
          key?: string;
          user_id?: string;
          value_json?: Json | null;
        };
        Relationships: [];
      };
      stages: {
        Row: {
          est_end: string | null;
          est_start: string | null;
          est_weeks: number | null;
          id: string;
          kind: string;
          name: string;
          position: number;
          project_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          est_end?: string | null;
          est_start?: string | null;
          est_weeks?: number | null;
          id?: string;
          kind?: string;
          name: string;
          position?: number;
          project_id: string;
          user_id?: string;
        };
        Update: {
          est_end?: string | null;
          est_start?: string | null;
          est_weeks?: number | null;
          id?: string;
          kind?: string;
          name?: string;
          position?: number;
          project_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stages_project_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      tags: {
        Row: {
          color: string | null;
          id: string;
          name: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          id?: string;
          name: string;
          user_id?: string;
        };
        Update: {
          color?: string | null;
          id?: string;
          name?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      task_completions: {
        Row: {
          completed_at: string;
          date: string;
          id: string;
          task_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string;
          date: string;
          id?: string;
          task_id: string;
          user_id?: string;
        };
        Update: {
          completed_at?: string;
          date?: string;
          id?: string;
          task_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "task_completions_task_id_fkey";
            columns: ["task_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      task_events: {
        Row: {
          at: string;
          from_json: Json | null;
          id: string;
          project_id: string | null;
          task_id: string;
          to_json: Json | null;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          from_json?: Json | null;
          id?: string;
          project_id?: string | null;
          task_id: string;
          to_json?: Json | null;
          type: string;
          user_id?: string;
        };
        Update: {
          at?: string;
          from_json?: Json | null;
          id?: string;
          project_id?: string | null;
          task_id?: string;
          to_json?: Json | null;
          type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      task_tags: {
        Row: {
          tag_id: string;
          task_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          tag_id: string;
          task_id: string;
          user_id?: string;
        };
        Update: {
          tag_id?: string;
          task_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "task_tags_tag_id_fkey";
            columns: ["tag_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "tags";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "task_tags_task_id_fkey";
            columns: ["task_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      tasks: {
        Row: {
          ai_suggestion_id: string | null;
          completed_at: string | null;
          created_at: string;
          description_json: Json | null;
          description_text: string | null;
          due_date: string | null;
          fts: unknown;
          id: string;
          origin: string;
          position: number;
          project_id: string | null;
          recurrence: Json | null;
          stage_id: string | null;
          status: string;
          title: string;
          user_id: string;
          waiting_on: string | null;
          weight: number;
        };
        ComputedFields: never;
        Insert: {
          ai_suggestion_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          description_json?: Json | null;
          description_text?: string | null;
          due_date?: string | null;
          fts?: never;
          id?: string;
          origin?: string;
          position?: number;
          project_id?: string | null;
          recurrence?: Json | null;
          stage_id?: string | null;
          status?: string;
          title: string;
          user_id?: string;
          waiting_on?: string | null;
          weight?: number;
        };
        Update: {
          ai_suggestion_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          description_json?: Json | null;
          description_text?: string | null;
          due_date?: string | null;
          fts?: never;
          id?: string;
          origin?: string;
          position?: number;
          project_id?: string | null;
          recurrence?: Json | null;
          stage_id?: string | null;
          status?: string;
          title?: string;
          user_id?: string;
          waiting_on?: string | null;
          weight?: number;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_ai_suggestion_id_fkey";
            columns: ["ai_suggestion_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "ai_suggestions";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "tasks_project_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "tasks_stage_id_fkey";
            columns: ["stage_id", "project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "stages";
            referencedColumns: ["id", "project_id", "user_id"];
          },
        ];
      };
      templates: {
        Row: {
          ai_disabled: boolean;
          category_id: string | null;
          created_at: string;
          id: string;
          name: string;
          structure_json: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          ai_disabled?: boolean;
          category_id?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          structure_json: NonNullable<Json>;
          user_id?: string;
        };
        Update: {
          ai_disabled?: boolean;
          category_id?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          structure_json?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "templates_category_id_fkey";
            columns: ["category_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      today_hidden: {
        Row: {
          date: string;
          project_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          date: string;
          project_id: string;
          user_id?: string;
        };
        Update: {
          date?: string;
          project_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "today_hidden_project_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      weekly_focus: {
        Row: {
          created_at: string;
          project_id: string;
          stage_id: string | null;
          updated_at: string;
          user_id: string;
          week_start: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          project_id: string;
          stage_id?: string | null;
          updated_at?: string;
          user_id?: string;
          week_start: string;
        };
        Update: {
          created_at?: string;
          project_id?: string;
          stage_id?: string | null;
          updated_at?: string;
          user_id?: string;
          week_start?: string;
        };
        Relationships: [
          {
            foreignKeyName: "weekly_focus_project_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "weekly_focus_stage_id_fkey";
            columns: ["stage_id", "project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "stages";
            referencedColumns: ["id", "project_id", "user_id"];
          },
        ];
      };
      work_sessions: {
        Row: {
          ended_at: string | null;
          id: string;
          last_activity_at: string;
          project_id: string;
          started_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          ended_at?: string | null;
          id?: string;
          last_activity_at?: string;
          project_id: string;
          started_at?: string;
          user_id?: string;
        };
        Update: {
          ended_at?: string | null;
          id?: string;
          last_activity_at?: string;
          project_id?: string;
          started_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_sessions_project_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      ai_usage_month: {
        Args: { p_from: string; p_to: string };
        Returns: {
          calls: number;
          provider: string;
        }[];
      };
      build_search_query: {
        Args: { mode: string; q: string };
        Returns: unknown;
      };
      move_task: {
        Args: {
          p_ordered_ids: string[];
          p_stage_id: string;
          p_task_id: string;
        };
        Returns: undefined;
      };
      search_all: {
        Args: { q: string };
        Returns: {
          id: string;
          kind: string;
          rank: number;
          title: string;
        }[];
      };
      similar_projects: {
        Args: { category: string; lim: number; q: string };
        Returns: {
          ai_disabled: boolean;
          category_id: string | null;
          color: string | null;
          completed_at: string | null;
          created_at: string;
          deadline: string | null;
          description: string | null;
          fts: unknown;
          icon: string | null;
          id: string;
          name: string;
          status: string;
          updated_at: string;
          user_id: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "projects";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      split_task: {
        Args: { p_ai_suggestion_id?: string; p_task_id: string; p_tasks: Json };
        Returns: string[];
      };
      storage_used_bytes: { Args: never; Returns: number };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
