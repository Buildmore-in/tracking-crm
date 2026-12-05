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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      behaviour_events: {
        Row: {
          brand: string | null
          category: string | null
          currency: string
          customer_id: string | null
          event_id: string
          event_name: string
          event_properties: NonNullable<Json>
          id: string
          occurred_at: string
          page_title: string | null
          page_url: string | null
          previous_page: string | null
          product_id: string | null
          product_name: string | null
          quantity: number | null
          received_at: string
          session_id: string
          value: number | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category?: string | null
          currency?: string
          customer_id?: string | null
          event_id: string
          event_name: string
          event_properties?: NonNullable<Json>
          id?: string
          occurred_at: string
          page_title?: string | null
          page_url?: string | null
          previous_page?: string | null
          product_id?: string | null
          product_name?: string | null
          quantity?: number | null
          received_at?: string
          session_id: string
          value?: number | null
          visitor_id: string
        }
        Update: {
          brand?: string | null
          category?: string | null
          currency?: string
          customer_id?: string | null
          event_id?: string
          event_name?: string
          event_properties?: NonNullable<Json>
          id?: string
          occurred_at?: string
          page_title?: string | null
          page_url?: string | null
          previous_page?: string | null
          product_id?: string | null
          product_name?: string | null
          quantity?: number | null
          received_at?: string
          session_id?: string
          value?: number | null
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "behaviour_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "visitor_sessions"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "behaviour_events_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "visitor_profiles"
            referencedColumns: ["visitor_id"]
          },
        ]
      }
      cart_snapshots: {
        Row: {
          cart_id: string
          cart_value: number
          created_at: string
          currency: string
          customer_id: string | null
          id: string
          item_count: number
          items: NonNullable<Json>
          session_id: string
          status: string
          updated_at: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          cart_id: string
          cart_value?: number
          created_at?: string
          currency?: string
          customer_id?: string | null
          id?: string
          item_count?: number
          items?: NonNullable<Json>
          session_id: string
          status?: string
          updated_at?: string
          visitor_id: string
        }
        Update: {
          cart_id?: string
          cart_value?: number
          created_at?: string
          currency?: string
          customer_id?: string | null
          id?: string
          item_count?: number
          items?: NonNullable<Json>
          session_id?: string
          status?: string
          updated_at?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_snapshots_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "visitor_sessions"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "cart_snapshots_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "visitor_profiles"
            referencedColumns: ["visitor_id"]
          },
        ]
      }
      checkout_sessions: {
        Row: {
          cart_id: string
          cart_value: number
          checkout_status: string
          checkout_step: string
          completed_at: string | null
          customer_id: string | null
          id: string
          last_activity_at: string
          order_id: string | null
          session_id: string
          started_at: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          cart_id: string
          cart_value?: number
          checkout_status?: string
          checkout_step?: string
          completed_at?: string | null
          customer_id?: string | null
          id?: string
          last_activity_at?: string
          order_id?: string | null
          session_id: string
          started_at?: string
          visitor_id: string
        }
        Update: {
          cart_id?: string
          cart_value?: number
          checkout_status?: string
          checkout_step?: string
          completed_at?: string | null
          customer_id?: string | null
          id?: string
          last_activity_at?: string
          order_id?: string | null
          session_id?: string
          started_at?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkout_sessions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "visitor_sessions"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "checkout_sessions_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "visitor_profiles"
            referencedColumns: ["visitor_id"]
          },
        ]
      }
      crm_admins: {
        Row: {
          created_at: string
          email: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      crm_settings: {
        Row: {
          allowed_origins: string[]
          cart_abandonment_window_minutes: number
          data_retention_days: number
          id: string
          mask_sensitive_inputs: boolean
          require_consent: boolean
          tracking_api_url: string
          tracking_enabled: boolean
          updated_at: string
          website_id: string
        }
        ComputedFields: never
        Insert: {
          allowed_origins?: string[]
          cart_abandonment_window_minutes?: number
          data_retention_days?: number
          id?: string
          mask_sensitive_inputs?: boolean
          require_consent?: boolean
          tracking_api_url?: string
          tracking_enabled?: boolean
          updated_at?: string
          website_id?: string
        }
        Update: {
          allowed_origins?: string[]
          cart_abandonment_window_minutes?: number
          data_retention_days?: number
          id?: string
          mask_sensitive_inputs?: boolean
          require_consent?: boolean
          tracking_api_url?: string
          tracking_enabled?: boolean
          updated_at?: string
          website_id?: string
        }
        Relationships: []
      }
      customer_journeys: {
        Row: {
          converted: boolean
          created_at: string
          customer_id: string | null
          entry_page: string | null
          exit_page: string | null
          id: string
          journey_status: string
          order_id: string | null
          revenue: number
          session_duration: number
          session_id: string
          total_events: number
          updated_at: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          converted?: boolean
          created_at?: string
          customer_id?: string | null
          entry_page?: string | null
          exit_page?: string | null
          id?: string
          journey_status?: string
          order_id?: string | null
          revenue?: number
          session_duration?: number
          session_id: string
          total_events?: number
          updated_at?: string
          visitor_id: string
        }
        Update: {
          converted?: boolean
          created_at?: string
          customer_id?: string | null
          entry_page?: string | null
          exit_page?: string | null
          id?: string
          journey_status?: string
          order_id?: string | null
          revenue?: number
          session_duration?: number
          session_id?: string
          total_events?: number
          updated_at?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_journeys_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "visitor_sessions"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "customer_journeys_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "visitor_profiles"
            referencedColumns: ["visitor_id"]
          },
        ]
      }
      orders: {
        Row: {
          confirmed_at: string
          created_at: string
          currency: string
          customer_id: string | null
          external_order_id: string
          id: string
          order_status: string
          order_value: number
          payment_status: string
          products: NonNullable<Json>
          session_id: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string
          created_at?: string
          currency?: string
          customer_id?: string | null
          external_order_id: string
          id?: string
          order_status?: string
          order_value?: number
          payment_status?: string
          products?: NonNullable<Json>
          session_id?: string | null
          visitor_id?: string | null
        }
        Update: {
          confirmed_at?: string
          created_at?: string
          currency?: string
          customer_id?: string | null
          external_order_id?: string
          id?: string
          order_status?: string
          order_value?: number
          payment_status?: string
          products?: NonNullable<Json>
          session_id?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "visitor_sessions"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "orders_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "visitor_profiles"
            referencedColumns: ["visitor_id"]
          },
        ]
      }
      payment_attempts: {
        Row: {
          amount: number
          attempt_id: string
          created_at: string
          currency: string
          customer_id: string | null
          external_order_id: string
          failure_reason: string | null
          id: string
          order_lifecycle_status: string
          payment_method: string | null
          payment_status: string
          provider: string
          refunded_amount: number
          session_id: string | null
          transaction_id: string | null
          updated_at: string
          verified_at: string
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          attempt_id: string
          created_at?: string
          currency?: string
          customer_id?: string | null
          external_order_id: string
          failure_reason?: string | null
          id?: string
          order_lifecycle_status?: string
          payment_method?: string | null
          payment_status: string
          provider?: string
          refunded_amount?: number
          session_id?: string | null
          transaction_id?: string | null
          updated_at?: string
          verified_at?: string
          visitor_id?: string | null
        }
        Update: {
          amount?: number
          attempt_id?: string
          created_at?: string
          currency?: string
          customer_id?: string | null
          external_order_id?: string
          failure_reason?: string | null
          id?: string
          order_lifecycle_status?: string
          payment_method?: string | null
          payment_status?: string
          provider?: string
          refunded_amount?: number
          session_id?: string | null
          transaction_id?: string | null
          updated_at?: string
          verified_at?: string
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_attempts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "visitor_sessions"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "payment_attempts_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "visitor_profiles"
            referencedColumns: ["visitor_id"]
          },
        ]
      }
      session_replay_events: {
        Row: {
          event_type: string
          id: string
          occurred_at: string
          page_url: string
          payload: NonNullable<Json>
          scroll_depth: number | null
          session_id: string
          target_selector: string | null
          viewport_height: number | null
          viewport_width: number | null
          visitor_id: string
          x: number | null
          y: number | null
        }
        ComputedFields: never
        Insert: {
          event_type: string
          id?: string
          occurred_at?: string
          page_url: string
          payload?: NonNullable<Json>
          scroll_depth?: number | null
          session_id: string
          target_selector?: string | null
          viewport_height?: number | null
          viewport_width?: number | null
          visitor_id: string
          x?: number | null
          y?: number | null
        }
        Update: {
          event_type?: string
          id?: string
          occurred_at?: string
          page_url?: string
          payload?: NonNullable<Json>
          scroll_depth?: number | null
          session_id?: string
          target_selector?: string | null
          viewport_height?: number | null
          viewport_width?: number | null
          visitor_id?: string
          x?: number | null
          y?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "session_replay_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "visitor_sessions"
            referencedColumns: ["session_id"]
          },
          {
            foreignKeyName: "session_replay_events_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "visitor_profiles"
            referencedColumns: ["visitor_id"]
          },
        ]
      }
      visitor_profiles: {
        Row: {
          consent_status: string
          created_at: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          firebase_uid: string | null
          first_seen_at: string
          id: string
          last_seen_at: string
          total_orders: number
          total_revenue: number
          total_sessions: number
          updated_at: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          consent_status?: string
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          firebase_uid?: string | null
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          total_orders?: number
          total_revenue?: number
          total_sessions?: number
          updated_at?: string
          visitor_id: string
        }
        Update: {
          consent_status?: string
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          firebase_uid?: string | null
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          total_orders?: number
          total_revenue?: number
          total_sessions?: number
          updated_at?: string
          visitor_id?: string
        }
        Relationships: []
      }
      visitor_sessions: {
        Row: {
          browser: string | null
          campaign: string | null
          consent_status: string
          created_at: string
          current_activity: string | null
          current_page: string | null
          customer_id: string | null
          device_type: string | null
          ended_at: string | null
          entry_page: string | null
          exit_page: string | null
          id: string
          last_activity_at: string
          medium: string | null
          operating_system: string | null
          referrer: string | null
          session_id: string
          source: string | null
          started_at: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          campaign?: string | null
          consent_status?: string
          created_at?: string
          current_activity?: string | null
          current_page?: string | null
          customer_id?: string | null
          device_type?: string | null
          ended_at?: string | null
          entry_page?: string | null
          exit_page?: string | null
          id?: string
          last_activity_at?: string
          medium?: string | null
          operating_system?: string | null
          referrer?: string | null
          session_id: string
          source?: string | null
          started_at?: string
          visitor_id: string
        }
        Update: {
          browser?: string | null
          campaign?: string | null
          consent_status?: string
          created_at?: string
          current_activity?: string | null
          current_page?: string | null
          customer_id?: string | null
          device_type?: string | null
          ended_at?: string | null
          entry_page?: string | null
          exit_page?: string | null
          id?: string
          last_activity_at?: string
          medium?: string | null
          operating_system?: string | null
          referrer?: string | null
          session_id?: string
          source?: string | null
          started_at?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visitor_sessions_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "visitor_profiles"
            referencedColumns: ["visitor_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_crm_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const