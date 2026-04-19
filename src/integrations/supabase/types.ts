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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      aviator_bets: {
        Row: {
          amount: number
          auto_cashout: number | null
          cashed_out: boolean
          cashout_multiplier: number | null
          created_at: string
          firebase_uid: string
          id: string
          idempotency_key: string
          payout: number
          result: string | null
          round_id: string
          round_no: number
        }
        Insert: {
          amount: number
          auto_cashout?: number | null
          cashed_out?: boolean
          cashout_multiplier?: number | null
          created_at?: string
          firebase_uid: string
          id?: string
          idempotency_key: string
          payout?: number
          result?: string | null
          round_id: string
          round_no: number
        }
        Update: {
          amount?: number
          auto_cashout?: number | null
          cashed_out?: boolean
          cashout_multiplier?: number | null
          created_at?: string
          firebase_uid?: string
          id?: string
          idempotency_key?: string
          payout?: number
          result?: string | null
          round_id?: string
          round_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "aviator_bets_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "aviator_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aviator_bets_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "aviator_rounds_public"
            referencedColumns: ["id"]
          },
        ]
      }
      aviator_rounds: {
        Row: {
          crash_at: string | null
          crash_point: number | null
          created_at: string
          hidden_crash: number
          id: string
          next_round_at: string
          phase: string
          public_salt: string
          round_no: number
          server_seed: string | null
          server_seed_hash: string
          start_at: string
        }
        Insert: {
          crash_at?: string | null
          crash_point?: number | null
          created_at?: string
          hidden_crash: number
          id?: string
          next_round_at: string
          phase: string
          public_salt: string
          round_no: number
          server_seed?: string | null
          server_seed_hash: string
          start_at: string
        }
        Update: {
          crash_at?: string | null
          crash_point?: number | null
          created_at?: string
          hidden_crash?: number
          id?: string
          next_round_at?: string
          phase?: string
          public_salt?: string
          round_no?: number
          server_seed?: string | null
          server_seed_hash?: string
          start_at?: string
        }
        Relationships: []
      }
      aviator_secrets: {
        Row: {
          created_at: string
          public_salt: string
          round_no: number
          server_seed: string
        }
        Insert: {
          created_at?: string
          public_salt: string
          round_no: number
          server_seed: string
        }
        Update: {
          created_at?: string
          public_salt?: string
          round_no?: number
          server_seed?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          firebase_uid: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          created_at?: string
          firebase_uid: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          created_at?: string
          firebase_uid?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
    }
    Views: {
      aviator_rounds_public: {
        Row: {
          crash_at: string | null
          crash_point: number | null
          created_at: string | null
          id: string | null
          next_round_at: string | null
          phase: string | null
          public_salt: string | null
          round_no: number | null
          server_seed: string | null
          server_seed_hash: string | null
          start_at: string | null
        }
        Insert: {
          crash_at?: string | null
          crash_point?: never
          created_at?: string | null
          id?: string | null
          next_round_at?: string | null
          phase?: string | null
          public_salt?: string | null
          round_no?: number | null
          server_seed?: never
          server_seed_hash?: string | null
          start_at?: string | null
        }
        Update: {
          crash_at?: string | null
          crash_point?: never
          created_at?: string | null
          id?: string | null
          next_round_at?: string | null
          phase?: string | null
          public_salt?: string | null
          round_no?: number | null
          server_seed?: never
          server_seed_hash?: string | null
          start_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      aviator_admin_peek: {
        Args: { _firebase_uid: string }
        Returns: {
          hidden_crash: number
          round_no: number
          seconds_until_fly: number
          start_at: string
        }[]
      }
      has_firebase_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"]; _uid: string }
        Returns: boolean
      }
      release_advisory_lock: { Args: { key: number }; Returns: boolean }
      try_advisory_lock: { Args: { key: number }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "user"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
