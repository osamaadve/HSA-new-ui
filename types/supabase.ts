export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          changes: Json
          created_at: string
          id: string
          record_id: string | null
          schema_name: string
          table_name: string
          tenant_id: string
          user_id: string | null
        }
        Insert: {
          action: string
          changes?: Json
          created_at?: string
          id?: string
          record_id?: string | null
          schema_name: string
          table_name: string
          tenant_id: string
          user_id?: string | null
        }
        Update: {
          action?: string
          changes?: Json
          created_at?: string
          id?: string
          record_id?: string | null
          schema_name?: string
          table_name?: string
          tenant_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          created_at: string
          features: Json
          id: string
          limits: Json
          mode: string
          name: string
          schema_name: string
          settings: Json
          status: string
          subdomain: string
          subscription_tier: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          features?: Json
          id?: string
          limits?: Json
          mode?: string
          name: string
          schema_name: string
          settings?: Json
          status?: string
          subdomain: string
          subscription_tier?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          features?: Json
          id?: string
          limits?: Json
          mode?: string
          name?: string
          schema_name?: string
          settings?: Json
          status?: string
          subdomain?: string
          subscription_tier?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      archive_old_audit_logs: {
        Args: { days_to_keep: number }
        Returns: {
          archived_count: number
          message: string
        }[]
      }
      backup_tenant_metadata: {
        Args: { tenant_id_input: string }
        Returns: {
          backup_data: Json
        }[]
      }
      check_schema_exists: { Args: { schema_name: string }; Returns: boolean }
      check_tenant_limits: {
        Args: {
          current_usage?: number
          limit_type: string
          tenant_id_input: string
        }
        Returns: {
          current_limit: number
          current_usage_count: number
          message: string
          within_limits: boolean
        }[]
      }
      clone_schema: {
        Args: { source_schema: string; target_schema: string }
        Returns: undefined
      }
      create_tenant: {
        Args: {
          subdomain_input: string
          subscription_tier_input?: string
          tenant_mode?: string
          tenant_name: string
        }
        Returns: {
          message: string
          schema_name: string
          success: boolean
          tenant_id: string
        }[]
      }
      delete_tenant: {
        Args: { tenant_id_input: string }
        Returns: {
          message: string
          success: boolean
        }[]
      }
      drop_schema_cascade: {
        Args: { schema_name_input: string }
        Returns: undefined
      }
      generate_deployment_report: { Args: never; Returns: string }
      get_schema_stats: {
        Args: { schema_name_input: string }
        Returns: {
          active_tickets: number
          schema_name: string
          table_count: number
          ticket_count: number
          total_size: string
          user_count: number
        }[]
      }
      get_system_health: {
        Args: never
        Returns: {
          current_value: string
          metric_name: string
          recommendation: string
          status: string
        }[]
      }
      get_tenant_by_subdomain: {
        Args: { subdomain_input: string }
        Returns: {
          features: Json
          schema_name: string
          settings: Json
          status: string
          subscription_tier: string
          tenant_id: string
          tenant_mode: string
          tenant_name: string
        }[]
      }
      get_tenant_health: {
        Args: { tenant_id_input: string }
        Returns: {
          health_score: number
          issues: Json
          recommendations: Json
          schema_name: string
          status: string
          tenant_id: string
          tenant_name: string
        }[]
      }
      list_active_tenants: {
        Args: never
        Returns: {
          created_at: string
          schema_name: string
          subdomain: string
          subscription_tier: string
          tenant_id: string
          tenant_mode: string
          tenant_name: string
        }[]
      }
      migrate_tenant_schema: {
        Args: { migration_sql: string; schema_name_input: string }
        Returns: {
          message: string
          success: boolean
        }[]
      }
      run_deployment_tests: {
        Args: never
        Returns: {
          details: string
          result: string
          test_name: string
        }[]
      }
      set_tenant_context: {
        Args: { tenant_schema_name: string }
        Returns: undefined
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      validate_deployment: {
        Args: never
        Returns: {
          check_name: string
          details: string
          status: string
        }[]
      }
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
    Enums: {},
  },
} as const
