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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      adjustments: {
        Row: {
          adjust_budget: boolean
          adjust_cash: boolean
          adjusted_amount: number
          adjustment_number: string
          approval_note: string | null
          approved_at: string | null
          approved_by: string | null
          category_id: string | null
          created_at: string
          created_by: string
          difference_amount: number
          division_id: string
          funding_source_id: string | null
          id: string
          original_amount: number
          period_id: string | null
          reason: string
          reference_id: string
          reference_type: string
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adjust_budget?: boolean
          adjust_cash?: boolean
          adjusted_amount: number
          adjustment_number: string
          approval_note?: string | null
          approved_at?: string | null
          approved_by?: string | null
          category_id?: string | null
          created_at?: string
          created_by: string
          difference_amount: number
          division_id: string
          funding_source_id?: string | null
          id?: string
          original_amount: number
          period_id?: string | null
          reason: string
          reference_id: string
          reference_type: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          adjust_budget?: boolean
          adjust_cash?: boolean
          adjusted_amount?: number
          adjustment_number?: string
          approval_note?: string | null
          approved_at?: string | null
          approved_by?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string
          difference_amount?: number
          division_id?: string
          funding_source_id?: string | null
          id?: string
          original_amount?: number
          period_id?: string | null
          reason?: string
          reference_id?: string
          reference_type?: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "adjustments_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "cost_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjustments_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjustments_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_source_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjustments_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjustments_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources_secure"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjustments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "budget_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          created_at: string
          description: string
          entity_id: string | null
          entity_type: string
          event_type: string
          id: string
          ip_address: string | null
          metadata: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          entity_id?: string | null
          entity_type: string
          event_type: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          entity_id?: string | null
          entity_type?: string
          event_type?: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      budget_ledger: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          division_budget_id: string
          entry_type: Database["public"]["Enums"]["budget_ledger_type"]
          id: string
          performed_by: string
          reference_id: string
          reference_type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          division_budget_id: string
          entry_type: Database["public"]["Enums"]["budget_ledger_type"]
          id?: string
          performed_by: string
          reference_id: string
          reference_type: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          division_budget_id?: string
          entry_type?: Database["public"]["Enums"]["budget_ledger_type"]
          id?: string
          performed_by?: string
          reference_id?: string
          reference_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_ledger_division_budget_id_fkey"
            columns: ["division_budget_id"]
            isOneToOne: false
            referencedRelation: "division_budgets"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_movements: {
        Row: {
          amount: number
          balance_after: number
          balance_before: number
          created_at: string
          description: string | null
          division_budget_id: string
          id: string
          movement_type: string
          performed_by: string
          request_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          balance_before: number
          created_at?: string
          description?: string | null
          division_budget_id: string
          id?: string
          movement_type: string
          performed_by: string
          request_id?: string | null
        }
        Update: {
          amount?: number
          balance_after?: number
          balance_before?: number
          created_at?: string
          description?: string | null
          division_budget_id?: string
          id?: string
          movement_type?: string
          performed_by?: string
          request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "budget_movements_division_budget_id_fkey"
            columns: ["division_budget_id"]
            isOneToOne: false
            referencedRelation: "division_budgets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_movements_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_movements_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests_secure"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_periods: {
        Row: {
          created_at: string
          end_date: string
          id: string
          is_active: boolean
          is_closed: boolean
          name: string
          start_date: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          is_active?: boolean
          is_closed?: boolean
          name: string
          start_date: string
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          is_active?: boolean
          is_closed?: boolean
          name?: string
          start_date?: string
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      budget_release_events: {
        Row: {
          achievement_pct: number | null
          allocated_amount: number | null
          created_at: string
          division_budget_id: string
          event_type: string
          id: string
          performed_by: string | null
          reason: string | null
          reference_id: string | null
          release_mode: string | null
          released_after: number
          released_before: number
          tier_release_pct: number | null
        }
        ComputedFields: never
        Insert: {
          achievement_pct?: number | null
          allocated_amount?: number | null
          created_at?: string
          division_budget_id: string
          event_type: string
          id?: string
          performed_by?: string | null
          reason?: string | null
          reference_id?: string | null
          release_mode?: string | null
          released_after?: number
          released_before?: number
          tier_release_pct?: number | null
        }
        Update: {
          achievement_pct?: number | null
          allocated_amount?: number | null
          created_at?: string
          division_budget_id?: string
          event_type?: string
          id?: string
          performed_by?: string | null
          reason?: string | null
          reference_id?: string | null
          release_mode?: string | null
          released_after?: number
          released_before?: number
          tier_release_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "budget_release_events_division_budget_id_fkey"
            columns: ["division_budget_id"]
            isOneToOne: false
            referencedRelation: "division_budgets"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_release_settings: {
        Row: {
          auto_release_enabled: boolean
          id: boolean
          last_sync_at: string | null
          last_sync_by: string | null
          last_sync_status: string | null
          tiers: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          auto_release_enabled?: boolean
          id?: boolean
          last_sync_at?: string | null
          last_sync_by?: string | null
          last_sync_status?: string | null
          tiers?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          auto_release_enabled?: boolean
          id?: boolean
          last_sync_at?: string | null
          last_sync_by?: string | null
          last_sync_status?: string | null
          tiers?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      budget_topup_items: {
        Row: {
          allocated_before: number | null
          amount: number
          created_at: string
          division_budget_id: string
          id: string
          notes: string | null
          topup_id: string
          used_before: number | null
        }
        ComputedFields: never
        Insert: {
          allocated_before?: number | null
          amount: number
          created_at?: string
          division_budget_id: string
          id?: string
          notes?: string | null
          topup_id: string
          used_before?: number | null
        }
        Update: {
          allocated_before?: number | null
          amount?: number
          created_at?: string
          division_budget_id?: string
          id?: string
          notes?: string | null
          topup_id?: string
          used_before?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "budget_topup_items_division_budget_id_fkey"
            columns: ["division_budget_id"]
            isOneToOne: false
            referencedRelation: "division_budgets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_topup_items_topup_id_fkey"
            columns: ["topup_id"]
            isOneToOne: false
            referencedRelation: "budget_topup_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_topup_requests: {
        Row: {
          approval_note: string | null
          approved_at: string | null
          approved_by: string | null
          created_at: string
          division_id: string
          id: string
          period_id: string
          reason: string
          reference_number: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          requester_id: string
          status: string
          submitted_at: string | null
          title: string
          topup_number: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approval_note?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          division_id: string
          id?: string
          period_id: string
          reason: string
          reference_number?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requester_id?: string
          status?: string
          submitted_at?: string | null
          title: string
          topup_number?: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          approval_note?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          division_id?: string
          id?: string
          period_id?: string
          reason?: string
          reference_number?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requester_id?: string
          status?: string
          submitted_at?: string | null
          title?: string
          topup_number?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_topup_requests_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_topup_requests_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "budget_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_transfers: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          created_at: string
          division_id: string
          from_budget_id: string
          id: string
          reason: string
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          requester_id: string
          status: string
          submitted_at: string | null
          to_budget_id: string
          to_division_id: string | null
          transfer_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          division_id: string
          from_budget_id: string
          id?: string
          reason: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requester_id: string
          status?: string
          submitted_at?: string | null
          to_budget_id: string
          to_division_id?: string | null
          transfer_number: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          division_id?: string
          from_budget_id?: string
          id?: string
          reason?: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requester_id?: string
          status?: string
          submitted_at?: string | null
          to_budget_id?: string
          to_division_id?: string | null
          transfer_number?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_transfers_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_transfers_from_budget_id_fkey"
            columns: ["from_budget_id"]
            isOneToOne: false
            referencedRelation: "division_budgets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_transfers_to_budget_id_fkey"
            columns: ["to_budget_id"]
            isOneToOne: false
            referencedRelation: "division_budgets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_transfers_to_division_id_fkey"
            columns: ["to_division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
        ]
      }
      ca_ai_gateway_state: {
        Row: {
          id: string
          message: string
          status: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id: string
          message: string
          status: number
          updated_at?: string
        }
        Update: {
          id?: string
          message?: string
          status?: number
          updated_at?: string
        }
        Relationships: []
      }
      ca_policy_settings: {
        Row: {
          attachment_rule_effective_at: string
          block_on_overdue_settlement: boolean
          company_legal_name: string
          company_npwp: string
          enforce_lead_time: boolean
          entertainment_rule_effective_at: string
          id: boolean
          min_lead_days: number
          require_entertainment_nominative: boolean
          require_settlement_attachment: boolean
          settlement_due_days: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          attachment_rule_effective_at?: string
          block_on_overdue_settlement?: boolean
          company_legal_name?: string
          company_npwp?: string
          enforce_lead_time?: boolean
          entertainment_rule_effective_at?: string
          id?: boolean
          min_lead_days?: number
          require_entertainment_nominative?: boolean
          require_settlement_attachment?: boolean
          settlement_due_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          attachment_rule_effective_at?: string
          block_on_overdue_settlement?: boolean
          company_legal_name?: string
          company_npwp?: string
          enforce_lead_time?: boolean
          entertainment_rule_effective_at?: string
          id?: boolean
          min_lead_days?: number
          require_entertainment_nominative?: boolean
          require_settlement_attachment?: boolean
          settlement_due_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      cash_advance_events: {
        Row: {
          cash_advance_id: string
          created_at: string
          description: string
          event_type: string
          id: string
          metadata: Json | null
          performed_by: string
        }
        ComputedFields: never
        Insert: {
          cash_advance_id: string
          created_at?: string
          description: string
          event_type: string
          id?: string
          metadata?: Json | null
          performed_by: string
        }
        Update: {
          cash_advance_id?: string
          created_at?: string
          description?: string
          event_type?: string
          id?: string
          metadata?: Json | null
          performed_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_advance_events_cash_advance_id_fkey"
            columns: ["cash_advance_id"]
            isOneToOne: false
            referencedRelation: "cash_advances"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_advance_items: {
        Row: {
          amount: number
          cash_advance_id: string
          category_id: string | null
          created_at: string
          description: string
          id: string
          notes: string | null
          quantity: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          cash_advance_id: string
          category_id?: string | null
          created_at?: string
          description: string
          id?: string
          notes?: string | null
          quantity?: number
          unit_price: number
        }
        Update: {
          amount?: number
          cash_advance_id?: string
          category_id?: string | null
          created_at?: string
          description?: string
          id?: string
          notes?: string | null
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "cash_advance_items_cash_advance_id_fkey"
            columns: ["cash_advance_id"]
            isOneToOne: false
            referencedRelation: "cash_advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_advance_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "cost_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_advance_settlement_attachments: {
        Row: {
          attachment_type: string
          cash_advance_id: string
          created_at: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id: string
          settlement_id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          attachment_type?: string
          cash_advance_id: string
          created_at?: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id?: string
          settlement_id: string
          uploaded_by: string
        }
        Update: {
          attachment_type?: string
          cash_advance_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number
          file_type?: string
          id?: string
          settlement_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_advance_settlement_attachments_cash_advance_id_fkey"
            columns: ["cash_advance_id"]
            isOneToOne: false
            referencedRelation: "cash_advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_advance_settlement_attachments_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "cash_advance_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_advance_settlement_items: {
        Row: {
          amount: number
          category_id: string | null
          created_at: string
          description: string
          id: string
          notes: string | null
          quantity: number
          receipt_date: string | null
          receipt_number: string | null
          settlement_id: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id?: string | null
          created_at?: string
          description: string
          id?: string
          notes?: string | null
          quantity?: number
          receipt_date?: string | null
          receipt_number?: string | null
          settlement_id: string
          unit_price: number
        }
        Update: {
          amount?: number
          category_id?: string | null
          created_at?: string
          description?: string
          id?: string
          notes?: string | null
          quantity?: number
          receipt_date?: string | null
          receipt_number?: string | null
          settlement_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "cash_advance_settlement_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "cost_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_advance_settlement_items_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "cash_advance_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_advance_settlements: {
        Row: {
          approval_note: string | null
          approved_at: string | null
          approved_by: string | null
          cash_advance_id: string
          created_at: string
          created_by: string
          id: string
          notes: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          settlement_number: string
          status: Database["public"]["Enums"]["settlement_status"]
          submitted_at: string | null
          total_realized: number
          updated_at: string
          variance_amount: number
        }
        ComputedFields: never
        Insert: {
          approval_note?: string | null
          approved_at?: string | null
          approved_by?: string | null
          cash_advance_id: string
          created_at?: string
          created_by: string
          id?: string
          notes?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          settlement_number: string
          status?: Database["public"]["Enums"]["settlement_status"]
          submitted_at?: string | null
          total_realized?: number
          updated_at?: string
          variance_amount?: number
        }
        Update: {
          approval_note?: string | null
          approved_at?: string | null
          approved_by?: string | null
          cash_advance_id?: string
          created_at?: string
          created_by?: string
          id?: string
          notes?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          settlement_number?: string
          status?: Database["public"]["Enums"]["settlement_status"]
          submitted_at?: string | null
          total_realized?: number
          updated_at?: string
          variance_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "cash_advance_settlements_cash_advance_id_fkey"
            columns: ["cash_advance_id"]
            isOneToOne: false
            referencedRelation: "cash_advances"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_advances: {
        Row: {
          activity_end_date: string | null
          activity_start_date: string | null
          approval_note: string | null
          approved_at: string | null
          approved_by: string | null
          ca_number: string
          category_id: string | null
          created_at: string
          division_id: string
          funding_source_id: string | null
          id: string
          is_locked: boolean
          locked_at: string | null
          locked_by: string | null
          needed_date: string
          notes: string | null
          paid_at: string | null
          paid_by: string | null
          period_id: string | null
          purpose: string
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          requester_id: string
          settled_at: string | null
          settled_by: string | null
          status: Database["public"]["Enums"]["cash_advance_status"]
          submitted_at: string | null
          total_amount: number
          total_realized: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_end_date?: string | null
          activity_start_date?: string | null
          approval_note?: string | null
          approved_at?: string | null
          approved_by?: string | null
          ca_number: string
          category_id?: string | null
          created_at?: string
          division_id: string
          funding_source_id?: string | null
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          needed_date: string
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          period_id?: string | null
          purpose: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requester_id: string
          settled_at?: string | null
          settled_by?: string | null
          status?: Database["public"]["Enums"]["cash_advance_status"]
          submitted_at?: string | null
          total_amount: number
          total_realized?: number | null
          updated_at?: string
        }
        Update: {
          activity_end_date?: string | null
          activity_start_date?: string | null
          approval_note?: string | null
          approved_at?: string | null
          approved_by?: string | null
          ca_number?: string
          category_id?: string | null
          created_at?: string
          division_id?: string
          funding_source_id?: string | null
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          needed_date?: string
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          period_id?: string | null
          purpose?: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requester_id?: string
          settled_at?: string | null
          settled_by?: string | null
          status?: Database["public"]["Enums"]["cash_advance_status"]
          submitted_at?: string | null
          total_amount?: number
          total_realized?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_advances_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_advances_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_source_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_advances_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_advances_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources_secure"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_advances_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "budget_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_reconciliations: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          funding_source_id: string
          id: string
          notes: string | null
          physical_balance: number
          reconciled_by: string
          reconciliation_date: string
          status: string
          system_balance: number
          variance: number
          variance_reason: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          funding_source_id: string
          id?: string
          notes?: string | null
          physical_balance: number
          reconciled_by: string
          reconciliation_date?: string
          status?: string
          system_balance: number
          variance: number
          variance_reason?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          funding_source_id?: string
          id?: string
          notes?: string | null
          physical_balance?: number
          reconciled_by?: string
          reconciliation_date?: string
          status?: string
          system_balance?: number
          variance?: number
          variance_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_reconciliations_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_source_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_reconciliations_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_reconciliations_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources_secure"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_categories: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_public: boolean
          name: string
          requires_nominative: boolean
          transfer_super_admin_only: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_public?: boolean
          name: string
          requires_nominative?: boolean
          transfer_super_admin_only?: boolean
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_public?: boolean
          name?: string
          requires_nominative?: boolean
          transfer_super_admin_only?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      division_budgets: {
        Row: {
          allocated_amount: number
          category_id: string
          created_at: string
          division_id: string
          id: string
          initial_release_amount: number
          period_id: string
          release_mode: string
          released_amount: number
          updated_at: string
          used_amount: number
        }
        ComputedFields: never
        Insert: {
          allocated_amount?: number
          category_id: string
          created_at?: string
          division_id: string
          id?: string
          initial_release_amount?: number
          period_id: string
          release_mode?: string
          released_amount?: number
          updated_at?: string
          used_amount?: number
        }
        Update: {
          allocated_amount?: number
          category_id?: string
          created_at?: string
          division_id?: string
          id?: string
          initial_release_amount?: number
          period_id?: string
          release_mode?: string
          released_amount?: number
          updated_at?: string
          used_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "division_budgets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "cost_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "division_budgets_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "division_budgets_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "budget_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      divisions: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      document_sequences: {
        Row: {
          created_at: string
          current_sequence: number
          division_id: string | null
          id: string
          month: number | null
          template_type: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_sequence?: number
          division_id?: string | null
          id?: string
          month?: number | null
          template_type: string
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          current_sequence?: number
          division_id?: string | null
          id?: string
          month?: number | null
          template_type?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_sequences_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
        ]
      }
      document_templates: {
        Row: {
          created_at: string
          draft_watermark_opacity: number
          draft_watermark_text: string
          footer_page_number: boolean
          footer_text: string | null
          header_address: string | null
          header_company_name: string
          header_email: string | null
          header_logo_url: string | null
          header_phone: string | null
          id: string
          number_format: string
          number_prefix: string | null
          reset_sequence_monthly: boolean
          reset_sequence_yearly: boolean
          show_draft_watermark: boolean
          show_footer: boolean
          show_header: boolean
          template_type: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draft_watermark_opacity?: number
          draft_watermark_text?: string
          footer_page_number?: boolean
          footer_text?: string | null
          header_address?: string | null
          header_company_name?: string
          header_email?: string | null
          header_logo_url?: string | null
          header_phone?: string | null
          id?: string
          number_format?: string
          number_prefix?: string | null
          reset_sequence_monthly?: boolean
          reset_sequence_yearly?: boolean
          show_draft_watermark?: boolean
          show_footer?: boolean
          show_header?: boolean
          template_type: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          draft_watermark_opacity?: number
          draft_watermark_text?: string
          footer_page_number?: boolean
          footer_text?: string | null
          header_address?: string | null
          header_company_name?: string
          header_email?: string | null
          header_logo_url?: string | null
          header_phone?: string | null
          id?: string
          number_format?: string
          number_prefix?: string | null
          reset_sequence_monthly?: boolean
          reset_sequence_yearly?: boolean
          show_draft_watermark?: boolean
          show_footer?: boolean
          show_header?: boolean
          template_type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      employee_medical_budgets: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          remaining_amount: number | null
          source_division_budget_id: string | null
          status: string
          total_entitlement: number
          updated_at: string
          used_amount: number
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          remaining_amount?: never
          source_division_budget_id?: string | null
          status?: string
          total_entitlement?: number
          updated_at?: string
          used_amount?: number
          year: number
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          remaining_amount?: never
          source_division_budget_id?: string | null
          status?: string
          total_entitlement?: number
          updated_at?: string
          used_amount?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "employee_medical_budgets_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_medical_budgets_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "profiles_secure"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_medical_budgets_source_division_budget_id_fkey"
            columns: ["source_division_budget_id"]
            isOneToOne: false
            referencedRelation: "division_budgets"
            referencedColumns: ["id"]
          },
        ]
      }
      entertainment_nominative_entries: {
        Row: {
          address: string
          amount: number
          created_at: string
          entertainment_type: string
          entry_date: string
          id: string
          line_no: number
          nominative_id: string
          notes: string | null
          place: string
          recipient_business_type: string
          recipient_company: string
          recipient_name: string
          recipient_position: string
        }
        ComputedFields: never
        Insert: {
          address: string
          amount: number
          created_at?: string
          entertainment_type: string
          entry_date: string
          id?: string
          line_no?: number
          nominative_id: string
          notes?: string | null
          place: string
          recipient_business_type: string
          recipient_company: string
          recipient_name: string
          recipient_position: string
        }
        Update: {
          address?: string
          amount?: number
          created_at?: string
          entertainment_type?: string
          entry_date?: string
          id?: string
          line_no?: number
          nominative_id?: string
          notes?: string | null
          place?: string
          recipient_business_type?: string
          recipient_company?: string
          recipient_name?: string
          recipient_position?: string
        }
        Relationships: [
          {
            foreignKeyName: "entertainment_nominative_entries_nominative_id_fkey"
            columns: ["nominative_id"]
            isOneToOne: false
            referencedRelation: "entertainment_nominatives"
            referencedColumns: ["id"]
          },
        ]
      }
      entertainment_nominatives: {
        Row: {
          cash_advance_id: string | null
          created_at: string
          created_by: string
          id: string
          request_id: string | null
          settlement_id: string | null
          signed_date: string | null
          signed_file_name: string | null
          signed_file_path: string | null
          signed_file_size: number | null
          signed_file_type: string | null
          signed_fingerprint: string | null
          signed_uploaded_at: string | null
          signed_uploaded_by: string | null
          signer_city: string
          signer_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cash_advance_id?: string | null
          created_at?: string
          created_by: string
          id?: string
          request_id?: string | null
          settlement_id?: string | null
          signed_date?: string | null
          signed_file_name?: string | null
          signed_file_path?: string | null
          signed_file_size?: number | null
          signed_file_type?: string | null
          signed_fingerprint?: string | null
          signed_uploaded_at?: string | null
          signed_uploaded_by?: string | null
          signer_city?: string
          signer_name?: string
          updated_at?: string
        }
        Update: {
          cash_advance_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          request_id?: string | null
          settlement_id?: string | null
          signed_date?: string | null
          signed_file_name?: string | null
          signed_file_path?: string | null
          signed_file_size?: number | null
          signed_file_type?: string | null
          signed_fingerprint?: string | null
          signed_uploaded_at?: string | null
          signed_uploaded_by?: string | null
          signer_city?: string
          signer_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entertainment_nominatives_cash_advance_id_fkey"
            columns: ["cash_advance_id"]
            isOneToOne: false
            referencedRelation: "cash_advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entertainment_nominatives_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entertainment_nominatives_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests_secure"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entertainment_nominatives_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: true
            referencedRelation: "cash_advance_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      funding_sources: {
        Row: {
          account_holder: string | null
          account_number: string | null
          balance: number
          bank_name: string | null
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_holder?: string | null
          account_number?: string | null
          balance?: number
          bank_name?: string | null
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          type: string
          updated_at?: string
        }
        Update: {
          account_holder?: string | null
          account_number?: string | null
          balance?: number
          bank_name?: string | null
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      medical_claim_attachments: {
        Row: {
          attachment_type: string
          claim_id: string
          created_at: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          attachment_type: string
          claim_id: string
          created_at?: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id?: string
          uploaded_by: string
        }
        Update: {
          attachment_type?: string
          claim_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number
          file_type?: string
          id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_claim_attachments_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "medical_claims"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_claim_events: {
        Row: {
          claim_id: string
          created_at: string
          description: string
          event_type: string
          id: string
          metadata: Json | null
          performed_by: string
        }
        ComputedFields: never
        Insert: {
          claim_id: string
          created_at?: string
          description: string
          event_type: string
          id?: string
          metadata?: Json | null
          performed_by: string
        }
        Update: {
          claim_id?: string
          created_at?: string
          description?: string
          event_type?: string
          id?: string
          metadata?: Json | null
          performed_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_claim_events_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "medical_claims"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_claims: {
        Row: {
          approved_amount: number | null
          approved_at: string | null
          approved_by: string | null
          claim_amount: number
          claim_date: string
          claim_number: string
          claim_type: string
          closed_at: string | null
          closed_by: string | null
          created_at: string
          created_by: string | null
          diagnosis: string | null
          doctor_name: string | null
          employee_id: string
          hospital_clinic: string | null
          id: string
          is_locked: boolean
          locked_at: string | null
          locked_by: string | null
          medical_budget_id: string | null
          notes: string | null
          paid_at: string | null
          paid_by: string | null
          patient_name: string
          patient_relationship: string
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          reviewed_finance_at: string | null
          reviewed_finance_by: string | null
          reviewed_hrga_at: string | null
          reviewed_hrga_by: string | null
          status: Database["public"]["Enums"]["medical_claim_status"]
          submitted_at: string | null
          treatment_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          claim_amount: number
          claim_date?: string
          claim_number: string
          claim_type: string
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          created_by?: string | null
          diagnosis?: string | null
          doctor_name?: string | null
          employee_id: string
          hospital_clinic?: string | null
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          medical_budget_id?: string | null
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          patient_name: string
          patient_relationship: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          reviewed_finance_at?: string | null
          reviewed_finance_by?: string | null
          reviewed_hrga_at?: string | null
          reviewed_hrga_by?: string | null
          status?: Database["public"]["Enums"]["medical_claim_status"]
          submitted_at?: string | null
          treatment_date: string
          updated_at?: string
        }
        Update: {
          approved_amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          claim_amount?: number
          claim_date?: string
          claim_number?: string
          claim_type?: string
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          created_by?: string | null
          diagnosis?: string | null
          doctor_name?: string | null
          employee_id?: string
          hospital_clinic?: string | null
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          medical_budget_id?: string | null
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          patient_name?: string
          patient_relationship?: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          reviewed_finance_at?: string | null
          reviewed_finance_by?: string | null
          reviewed_hrga_at?: string | null
          reviewed_hrga_by?: string | null
          status?: Database["public"]["Enums"]["medical_claim_status"]
          submitted_at?: string | null
          treatment_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_claims_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_claims_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "profiles_secure"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_claims_medical_budget_id_fkey"
            columns: ["medical_budget_id"]
            isOneToOne: false
            referencedRelation: "employee_medical_budgets"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_ledger: {
        Row: {
          amount: number
          claim_id: string | null
          created_at: string
          description: string | null
          employee_medical_budget_id: string
          entry_type: Database["public"]["Enums"]["medical_ledger_type"]
          id: string
          performed_by: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          claim_id?: string | null
          created_at?: string
          description?: string | null
          employee_medical_budget_id: string
          entry_type: Database["public"]["Enums"]["medical_ledger_type"]
          id?: string
          performed_by: string
        }
        Update: {
          amount?: number
          claim_id?: string | null
          created_at?: string
          description?: string | null
          employee_medical_budget_id?: string
          entry_type?: Database["public"]["Enums"]["medical_ledger_type"]
          id?: string
          performed_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_ledger_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "medical_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_ledger_employee_medical_budget_id_fkey"
            columns: ["employee_medical_budget_id"]
            isOneToOne: false
            referencedRelation: "employee_medical_budgets"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_logs: {
        Row: {
          created_at: string
          error_message: string | null
          event_type: string
          id: string
          recipients: string[]
          request_id: string | null
          sent_at: string | null
          status: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          event_type: string
          id?: string
          recipients: string[]
          request_id?: string | null
          sent_at?: string | null
          status?: string
          subject: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_type?: string
          id?: string
          recipients?: string[]
          request_id?: string | null
          sent_at?: string | null
          status?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_logs_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests_secure"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          created_at: string
          id: string
          notify_on_approve: boolean
          notify_on_pay: boolean
          notify_on_reject: boolean
          notify_on_settle: boolean
          notify_on_submit: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notify_on_approve?: boolean
          notify_on_pay?: boolean
          notify_on_reject?: boolean
          notify_on_settle?: boolean
          notify_on_submit?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notify_on_approve?: boolean
          notify_on_pay?: boolean
          notify_on_reject?: boolean
          notify_on_settle?: boolean
          notify_on_submit?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      otp_rate_limits: {
        Row: {
          attempt_count: number
          created_at: string
          locked_until: string | null
          total_failed_attempts: number
          updated_at: string
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          created_at?: string
          locked_until?: string | null
          total_failed_attempts?: number
          updated_at?: string
          user_id: string
          window_start?: string
        }
        Update: {
          attempt_count?: number
          created_at?: string
          locked_until?: string | null
          total_failed_attempts?: number
          updated_at?: string
          user_id?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "otp_rate_limits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "otp_rate_limits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles_secure"
            referencedColumns: ["id"]
          },
        ]
      }
      otp_secrets: {
        Row: {
          created_at: string
          secret: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          secret: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          secret?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "otp_secrets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "otp_secrets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles_secure"
            referencedColumns: ["id"]
          },
        ]
      }
      petty_cash_transactions: {
        Row: {
          amount: number
          balance_after: number
          balance_before: number
          created_at: string
          description: string | null
          funding_source_id: string
          id: string
          performed_by: string
          reference_number: string | null
          request_id: string | null
          transaction_type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          balance_before: number
          created_at?: string
          description?: string | null
          funding_source_id: string
          id?: string
          performed_by: string
          reference_number?: string | null
          request_id?: string | null
          transaction_type: string
        }
        Update: {
          amount?: number
          balance_after?: number
          balance_before?: number
          created_at?: string
          description?: string | null
          funding_source_id?: string
          id?: string
          performed_by?: string
          reference_number?: string | null
          request_id?: string | null
          transaction_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "petty_cash_transactions_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_source_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "petty_cash_transactions_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "petty_cash_transactions_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources_secure"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "petty_cash_transactions_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "petty_cash_transactions_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests_secure"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          division_id: string | null
          email: string
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          requires_otp: boolean
          signature_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          division_id?: string | null
          email: string
          full_name: string
          id: string
          is_active?: boolean
          phone?: string | null
          requires_otp?: boolean
          signature_url?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          division_id?: string | null
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          requires_otp?: boolean
          signature_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
        ]
      }
      request_attachments: {
        Row: {
          attachment_type: string
          created_at: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id: string
          request_id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          attachment_type: string
          created_at?: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id?: string
          request_id: string
          uploaded_by: string
        }
        Update: {
          attachment_type?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number
          file_type?: string
          id?: string
          request_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_attachments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_attachments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests_secure"
            referencedColumns: ["id"]
          },
        ]
      }
      request_events: {
        Row: {
          created_at: string
          description: string
          event_type: string
          id: string
          metadata: Json | null
          performed_by: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          event_type: string
          id?: string
          metadata?: Json | null
          performed_by: string
          request_id: string
        }
        Update: {
          created_at?: string
          description?: string
          event_type?: string
          id?: string
          metadata?: Json | null
          performed_by?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests_secure"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          amount: number
          approved_amount: number | null
          approved_at: string | null
          approved_by: string | null
          beneficiary_account: string | null
          beneficiary_bank: string | null
          beneficiary_email: string | null
          beneficiary_name: string | null
          category_id: string
          created_at: string
          description: string
          division_id: string
          funding_source_id: string | null
          id: string
          is_locked: boolean
          locked_at: string | null
          locked_by: string | null
          needed_date: string
          notes: string | null
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          period_id: string | null
          reference_number: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          request_number: string
          requester_id: string
          settled_at: string | null
          settled_by: string | null
          status: Database["public"]["Enums"]["request_status"]
          submitted_at: string | null
          updated_at: string
          vendor: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          beneficiary_account?: string | null
          beneficiary_bank?: string | null
          beneficiary_email?: string | null
          beneficiary_name?: string | null
          category_id: string
          created_at?: string
          description: string
          division_id: string
          funding_source_id?: string | null
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          needed_date: string
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          period_id?: string | null
          reference_number?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          request_number: string
          requester_id: string
          settled_at?: string | null
          settled_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          submitted_at?: string | null
          updated_at?: string
          vendor?: string | null
        }
        Update: {
          amount?: number
          approved_amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          beneficiary_account?: string | null
          beneficiary_bank?: string | null
          beneficiary_email?: string | null
          beneficiary_name?: string | null
          category_id?: string
          created_at?: string
          description?: string
          division_id?: string
          funding_source_id?: string | null
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          needed_date?: string
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          period_id?: string | null
          reference_number?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          request_number?: string
          requester_id?: string
          settled_at?: string | null
          settled_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          submitted_at?: string | null
          updated_at?: string
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "requests_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "cost_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_source_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources_secure"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "budget_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_performance: {
        Row: {
          actual_invoice_amount: number
          created_at: string
          id: string
          month: number
          source: string
          synced_at: string | null
          target_amount: number
          updated_at: string
          updated_by: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          actual_invoice_amount?: number
          created_at?: string
          id?: string
          month: number
          source?: string
          synced_at?: string | null
          target_amount?: number
          updated_at?: string
          updated_by?: string | null
          year: number
        }
        Update: {
          actual_invoice_amount?: number
          created_at?: string
          id?: string
          month?: number
          source?: string
          synced_at?: string | null
          target_amount?: number
          updated_at?: string
          updated_by?: string | null
          year?: number
        }
        Relationships: []
      }
      user_notifications: {
        Row: {
          body: string | null
          created_at: string
          dedupe_key: string | null
          emailed_at: string | null
          id: string
          kind: string
          link: string | null
          read_at: string | null
          ref_id: string | null
          ref_type: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          dedupe_key?: string | null
          emailed_at?: string | null
          id?: string
          kind: string
          link?: string | null
          read_at?: string | null
          ref_id?: string | null
          ref_type?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          dedupe_key?: string | null
          emailed_at?: string | null
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          ref_id?: string | null
          ref_type?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          created_at: string
          device_info: string | null
          id: string
          ip_address: string | null
          is_revoked: boolean
          last_active_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_info?: string | null
          id?: string
          ip_address?: string | null
          is_revoked?: boolean
          last_active_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_info?: string | null
          id?: string
          ip_address?: string | null
          is_revoked?: boolean
          last_active_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      funding_source_options: {
        Row: {
          code: string | null
          id: string | null
          is_active: boolean | null
          name: string | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          type?: string | null
        }
        Update: {
          code?: string | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          type?: string | null
        }
        Relationships: []
      }
      funding_sources_secure: {
        Row: {
          account_holder: string | null
          account_number: string | null
          balance: number | null
          bank_name: string | null
          code: string | null
          created_at: string | null
          id: string | null
          is_active: boolean | null
          name: string | null
          type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_holder?: never
          account_number?: never
          balance?: number | null
          bank_name?: string | null
          code?: string | null
          created_at?: string | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          type?: string | null
          updated_at?: string | null
        }
        Update: {
          account_holder?: never
          account_number?: never
          balance?: number | null
          bank_name?: string | null
          code?: string | null
          created_at?: string | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          type?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      profiles_secure: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          division_id: string | null
          email: string | null
          full_name: string | null
          id: string | null
          is_active: boolean | null
          phone: string | null
          requires_otp: boolean | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          division_id?: string | null
          email?: never
          full_name?: string | null
          id?: string | null
          is_active?: boolean | null
          phone?: never
          requires_otp?: boolean | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          division_id?: string | null
          email?: never
          full_name?: string | null
          id?: string | null
          is_active?: boolean | null
          phone?: never
          requires_otp?: boolean | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
        ]
      }
      requests_secure: {
        Row: {
          amount: number | null
          approved_amount: number | null
          approved_at: string | null
          approved_by: string | null
          beneficiary_account: string | null
          beneficiary_bank: string | null
          beneficiary_email: string | null
          beneficiary_name: string | null
          category_id: string | null
          created_at: string | null
          description: string | null
          division_id: string | null
          funding_source_id: string | null
          id: string | null
          is_locked: boolean | null
          locked_at: string | null
          locked_by: string | null
          needed_date: string | null
          notes: string | null
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          period_id: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          request_number: string | null
          requester_id: string | null
          settled_at: string | null
          settled_by: string | null
          status: Database["public"]["Enums"]["request_status"] | null
          submitted_at: string | null
          updated_at: string | null
          vendor: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          approved_amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          beneficiary_account?: never
          beneficiary_bank?: never
          beneficiary_email?: never
          beneficiary_name?: never
          category_id?: string | null
          created_at?: string | null
          description?: string | null
          division_id?: string | null
          funding_source_id?: string | null
          id?: string | null
          is_locked?: boolean | null
          locked_at?: string | null
          locked_by?: string | null
          needed_date?: string | null
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          period_id?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          request_number?: string | null
          requester_id?: string | null
          settled_at?: string | null
          settled_by?: string | null
          status?: Database["public"]["Enums"]["request_status"] | null
          submitted_at?: string | null
          updated_at?: string | null
          vendor?: string | null
        }
        Update: {
          amount?: number | null
          approved_amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          beneficiary_account?: never
          beneficiary_bank?: never
          beneficiary_email?: never
          beneficiary_name?: never
          category_id?: string | null
          created_at?: string | null
          description?: string | null
          division_id?: string | null
          funding_source_id?: string | null
          id?: string | null
          is_locked?: boolean | null
          locked_at?: string | null
          locked_by?: string | null
          needed_date?: string | null
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          period_id?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          request_number?: string | null
          requester_id?: string | null
          settled_at?: string | null
          settled_by?: string | null
          status?: Database["public"]["Enums"]["request_status"] | null
          submitted_at?: string | null
          updated_at?: string | null
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "requests_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "cost_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_source_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_funding_source_id_fkey"
            columns: ["funding_source_id"]
            isOneToOne: false
            referencedRelation: "funding_sources_secure"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "budget_periods"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_create_user: {
        Args: {
          p_division_id: string
          p_email: string
          p_full_name: string
          p_phone?: string
          p_role: Database["public"]["Enums"]["app_role"]
        }
        Returns: Json
      }
      admin_unlock_otp: { Args: { p_user_id: string }; Returns: Json }
      allocate_medical_budget: {
        Args: {
          p_employee_id: string
          p_entitlement: number
          p_performed_by?: string
          p_year: number
        }
        Returns: Json
      }
      approve_adjustment: {
        Args: { p_adjustment_id: string; p_note?: string }
        Returns: Json
      }
      approve_budget_topup: {
        Args: { p_note?: string; p_topup_id: string }
        Returns: Json
      }
      approve_budget_transfer: {
        Args: { p_transfer_id: string }
        Returns: Json
      }
      approve_cash_advance: {
        Args: { p_ca_id: string; p_note?: string }
        Returns: Json
      }
      approve_request: {
        Args: {
          p_approval_note?: string
          p_approved_amount?: number
          p_request_id: string
        }
        Returns: Json
      }
      approve_settlement: {
        Args: { p_note?: string; p_settlement_id: string }
        Returns: Json
      }
      budget_line_after_transfer: {
        Args: {
          p_amount: number
          p_from: string
          p_to: string
          p_transfer_id: string
        }
        Returns: undefined
      }
      budget_line_auto_release: {
        Args: { p_budget_id: string; p_required_open: number }
        Returns: undefined
      }
      budget_line_brake_note: { Args: { p_budget_id: string }; Returns: string }
      budget_line_claims: {
        Args: {
          p_before?: string
          p_budget_id: string
          p_exclude_ca?: string
          p_exclude_request?: string
        }
        Returns: number
      }
      budget_line_open_amount: {
        Args: { p_budget_id: string; p_simulate?: boolean }
        Returns: number
      }
      budget_line_sales_target: {
        Args: { p_budget_id: string }
        Returns: number
      }
      budget_release_tier_pct: {
        Args: { p_achievement: number }
        Returns: number
      }
      ca_overdue_settlements_for: {
        Args: { p_exclude_ca_id?: string; p_user_id: string }
        Returns: {
          activity_end_date: string
          ca_number: string
          days_overdue: number
          id: string
          settlement_due_date: string
        }[]
      }
      ca_today: { Args: Record<PropertyKey, never>; Returns: string }
      can_access_division: {
        Args: { _division_id: string; _user_id: string }
        Returns: boolean
      }
      can_edit_entertainment_nominative: {
        Args: { p_request_id: string; p_settlement_id: string }
        Returns: boolean
      }
      can_use_division_budget: {
        Args: { _category_id: string; _division_id: string; _user_id: string }
        Returns: boolean
      }
      category_requires_nominative: {
        Args: { p_category_id: string }
        Returns: boolean
      }
      check_otp_rate_limit: { Args: { p_user_id: string }; Returns: Json }
      check_session_valid: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      close_medical_claim: { Args: { p_claim_id: string }; Returns: Json }
      copy_budget_plan: {
        Args: {
          p_adjust_pct?: number
          p_basis?: string
          p_division_id?: string
          p_from_period: string
          p_overwrite?: boolean
          p_to_period: string
        }
        Returns: Json
      }
      copy_entertainment_nominative_to_settlement: {
        Args: { p_from_settlement: string; p_to_settlement: string }
        Returns: undefined
      }
      create_reconciliation: {
        Args: {
          p_funding_source_id: string
          p_notes?: string
          p_physical_balance: number
        }
        Returns: Json
      }
      decrypt_otp_secret: {
        Args: { p_encrypted_secret: string; p_user_id: string }
        Returns: string
      }
      delete_cash_advance: { Args: { p_ca_id: string }; Returns: Json }
      delete_medical_claim: { Args: { p_claim_id: string }; Returns: Json }
      encrypt_otp_secret: {
        Args: { p_secret: string; p_user_id: string }
        Returns: string
      }
      entertainment_entries_fingerprint: {
        Args: { p_nominative_id: string }
        Returns: string
      }
      entertainment_nominative_error: {
        Args: {
          p_entries_total: number
          p_entry_count: number
          p_has_signed: boolean
          p_outdated?: boolean
          p_required_amount: number
        }
        Returns: string
      }
      entertainment_nominative_status: {
        Args: { p_request_id?: string; p_settlement_id?: string }
        Returns: {
          entries_total: number
          entry_count: number
          has_signed_file: boolean
          is_complete: boolean
          missing_category: boolean
          required: boolean
          required_amount: number
          signed_outdated: boolean
        }[]
      }
      fmt_rupiah: { Args: { p: number }; Returns: string }
      generate_my_ca_reminders: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
        }[]
      }
      get_budget_brake_overview: {
        Args: { p_period_id: string }
        Returns: {
          allocated: number
          auto_target: number
          available: number
          budget_id: string
          category_code: string
          category_id: string
          category_name: string
          division_code: string
          division_id: string
          division_name: string
          held: number
          initial_release: number
          release_mode: string
          released: number
          reserved: number
          used: number
        }[]
      }
      get_budget_line_commitments: {
        Args: { p_period_id?: string }
        Returns: {
          approved_unpaid_amount: number
          budget_id: string
          held_amount: number
          pending_amount: number
          pending_ca_amount: number
          pending_request_amount: number
        }[]
      }
      get_ca_budget_options: {
        Args: { p_division_id: string }
        Returns: {
          allocated: number
          code: string
          commitment: number
          id: string
          name: string
          period_id: string
          remaining: number
          used: number
        }[]
      }
      get_ca_report_watchlist: {
        Args: { p_within_days?: number }
        Returns: {
          activity_end_date: string
          ca_id: string
          ca_number: string
          days_left: number
          division_code: string
          requester_id: string
          requester_name: string
          settlement_due_date: string
          total_amount: number
        }[]
      }
      get_entertainment_nominative_report: {
        Args: { p_year: number }
        Returns: {
          address: string
          amount: number
          division_name: string
          entertainment_type: string
          entry_date: string
          entry_id: string
          notes: string
          place: string
          recipient_business_type: string
          recipient_company: string
          recipient_name: string
          recipient_position: string
          signer_name: string
          source_number: string
          source_type: string
        }[]
      }
      get_funding_source_options: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          id: string
          is_active: boolean
          name: string
          type: string
        }[]
      }
      get_my_overdue_ca_settlements: {
        Args: Record<PropertyKey, never>
        Returns: {
          activity_end_date: string
          ca_number: string
          days_overdue: number
          id: string
          settlement_due_date: string
        }[]
      }
      get_next_adjustment_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_next_document_number: {
        Args: { p_division_id: string; p_template_type: string }
        Returns: string
      }
      get_next_medical_claim_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_request_budget_availability: {
        Args: { p_category_id: string; p_division_id: string }
        Returns: {
          allocated: number
          available: number
          held: number
          reserved: number
          used: number
        }[]
      }
      get_sales_achievement: {
        Args: { p_year: number }
        Returns: {
          achievement_pct: number
          actual_amount: number
          last_month: number
          months_counted: number
          target_amount: number
          tier_release_pct: number
          year: number
        }[]
      }
      get_user_division_id: { Args: { _user_id: string }; Returns: string }
      get_user_otp_secret: { Args: { p_user_id: string }; Returns: string }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_year_end_checklist: { Args: { p_period_id: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_user: { Args: { _user_id: string }; Returns: boolean }
      mark_my_notifications_read: {
        Args: { p_ids?: string[] }
        Returns: number
      }
      pay_cash_advance: {
        Args: { p_ca_id: string; p_funding_source_id: string }
        Returns: Json
      }
      pay_medical_claim: { Args: { p_claim_id: string }; Returns: Json }
      pay_request: {
        Args: {
          p_paid_amount?: number
          p_payment_note?: string
          p_request_id: string
        }
        Returns: Json
      }
      push_user_notification: {
        Args: {
          p_body: string
          p_dedupe: string
          p_kind: string
          p_link: string
          p_ref_id: string
          p_ref_type: string
          p_title: string
          p_user_id: string
        }
        Returns: string
      }
      record_otp_failure: { Args: { p_user_id: string }; Returns: undefined }
      reject_adjustment: {
        Args: { p_adjustment_id: string; p_reason: string }
        Returns: Json
      }
      reject_budget_topup: {
        Args: { p_reason: string; p_topup_id: string }
        Returns: Json
      }
      reject_budget_transfer: {
        Args: { p_rejection_reason: string; p_transfer_id: string }
        Returns: Json
      }
      reject_cash_advance: {
        Args: { p_ca_id: string; p_reason: string }
        Returns: Json
      }
      reject_from_payment_queue: {
        Args: { p_id: string; p_reason: string; p_type: string }
        Returns: Json
      }
      reject_request: {
        Args: { p_rejection_reason: string; p_request_id: string }
        Returns: Json
      }
      reject_settlement: {
        Args: { p_reason: string; p_settlement_id: string }
        Returns: Json
      }
      release_budget_manual: {
        Args: { p_amount: number; p_budget_id: string; p_reason: string }
        Returns: Json
      }
      reset_otp_rate_limit: { Args: { p_user_id: string }; Returns: undefined }
      review_medical_claim_finance: {
        Args: {
          p_action: string
          p_approved_amount?: number
          p_claim_id: string
          p_note?: string
        }
        Returns: Json
      }
      review_medical_claim_hrga: {
        Args: { p_action: string; p_claim_id: string; p_note?: string }
        Returns: Json
      }
      sales_achievement: {
        Args: { p_year: number }
        Returns: {
          achievement_pct: number
          actual_amount: number
          last_month: number
          months_counted: number
          target_amount: number
          year: number
        }[]
      }
      set_budget_release_plan: {
        Args: {
          p_budget_id: string
          p_initial: number
          p_mode: string
          p_note?: string
        }
        Returns: Json
      }
      set_budget_release_plan_bulk: {
        Args: {
          p_division_id: string
          p_initial_pct: number
          p_mode: string
          p_only_unset?: boolean
          p_period_id: string
        }
        Returns: Json
      }
      set_user_otp_secret: {
        Args: { p_secret: string; p_user_id: string }
        Returns: boolean
      }
      settle_request: { Args: { p_request_id: string }; Returns: Json }
      submit_cash_advance: { Args: { p_ca_id: string }; Returns: Json }
      submit_medical_claim: { Args: { p_claim_id: string }; Returns: Json }
      switch_active_period: {
        Args: { p_close_old?: boolean; p_new_period: string }
        Returns: Json
      }
      topup_petty_cash:
        | {
            Args: {
              p_amount: number
              p_description?: string
              p_funding_source_id: string
              p_reference_number?: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_amount: number
              p_description?: string
              p_funding_source_id: string
              p_reference_number?: string
              p_source_bank_id?: string
            }
            Returns: Json
          }
      unlock_settlement: {
        Args: { p_reason: string; p_settlement_id: string }
        Returns: Json
      }
      verify_user_otp: {
        Args: { p_otp_code: string; p_user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "super_admin" | "executive" | "finance" | "admin" | "user"
      budget_ledger_type:
        | "commitment_add"
        | "commitment_release"
        | "actual_add"
        | "actual_release"
        | "refund"
        | "topup"
      cash_advance_status:
        | "draft"
        | "submitted"
        | "under_review"
        | "approved"
        | "rejected"
        | "paid"
        | "partially_settled"
        | "settled"
        | "cancelled"
      medical_claim_status:
        | "draft"
        | "submitted"
        | "review_hrga"
        | "review_finance"
        | "approved"
        | "rejected"
        | "paid"
        | "closed"
        | "cancelled"
      medical_ledger_type:
        | "commitment_add"
        | "commitment_release"
        | "actual_add"
        | "adjustment"
      request_status:
        | "draft"
        | "submitted"
        | "revision"
        | "under_review"
        | "approved"
        | "rejected"
        | "paid"
        | "settled"
        | "cancelled"
      settlement_status:
        | "draft"
        | "submitted"
        | "approved"
        | "rejected"
        | "revised"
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
    Enums: {
      app_role: ["super_admin", "executive", "finance", "admin", "user"],
      budget_ledger_type: [
        "commitment_add",
        "commitment_release",
        "actual_add",
        "actual_release",
        "refund",
        "topup",
      ],
      cash_advance_status: [
        "draft",
        "submitted",
        "under_review",
        "approved",
        "rejected",
        "paid",
        "partially_settled",
        "settled",
        "cancelled",
      ],
      medical_claim_status: [
        "draft",
        "submitted",
        "review_hrga",
        "review_finance",
        "approved",
        "rejected",
        "paid",
        "closed",
        "cancelled",
      ],
      medical_ledger_type: [
        "commitment_add",
        "commitment_release",
        "actual_add",
        "adjustment",
      ],
      request_status: [
        "draft",
        "submitted",
        "revision",
        "under_review",
        "approved",
        "rejected",
        "paid",
        "settled",
        "cancelled",
      ],
      settlement_status: [
        "draft",
        "submitted",
        "approved",
        "rejected",
        "revised",
      ],
    },
  },
} as const
