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
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      academy_categories: {
        Row: {
          created_at: string
          description: string | null
          display_order: number
          icon: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_order?: number
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_order?: number
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      academy_certificates: {
        Row: {
          created_at: string
          criteria: NonNullable<Json>
          description: string | null
          icon: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criteria?: NonNullable<Json>
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          criteria?: NonNullable<Json>
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      academy_lesson_targets: {
        Row: {
          created_at: string
          id: string
          lesson_id: string
          target_type: Database["public"]["Enums"]["academy_target_type"]
          target_value: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lesson_id: string
          target_type: Database["public"]["Enums"]["academy_target_type"]
          target_value?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          lesson_id?: string
          target_type?: Database["public"]["Enums"]["academy_target_type"]
          target_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_lesson_targets_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "academy_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_lessons: {
        Row: {
          category_id: string | null
          created_at: string
          description: string | null
          difficulty: Database["public"]["Enums"]["academy_difficulty"]
          display_order: number
          duration_seconds: number | null
          id: string
          is_mandatory: boolean
          language: string | null
          service_type: string | null
          status: Database["public"]["Enums"]["academy_status"]
          thumbnail_url: string | null
          title: string
          updated_at: string
          youtube_url: string
          youtube_video_id: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          difficulty?: Database["public"]["Enums"]["academy_difficulty"]
          display_order?: number
          duration_seconds?: number | null
          id?: string
          is_mandatory?: boolean
          language?: string | null
          service_type?: string | null
          status?: Database["public"]["Enums"]["academy_status"]
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          youtube_url: string
          youtube_video_id?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          difficulty?: Database["public"]["Enums"]["academy_difficulty"]
          display_order?: number
          duration_seconds?: number | null
          id?: string
          is_mandatory?: boolean
          language?: string | null
          service_type?: string | null
          status?: Database["public"]["Enums"]["academy_status"]
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          youtube_url?: string
          youtube_video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_lessons_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "academy_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_quiz_questions: {
        Row: {
          correct_option: string
          created_at: string
          display_order: number
          id: string
          lesson_id: string
          option_a_image_url: string | null
          option_b_image_url: string | null
          question_image_url: string | null
          question_text: string | null
          updated_at: string
          voice_explanation_url: string | null
        }
        ComputedFields: never
        Insert: {
          correct_option?: string
          created_at?: string
          display_order?: number
          id?: string
          lesson_id: string
          option_a_image_url?: string | null
          option_b_image_url?: string | null
          question_image_url?: string | null
          question_text?: string | null
          updated_at?: string
          voice_explanation_url?: string | null
        }
        Update: {
          correct_option?: string
          created_at?: string
          display_order?: number
          id?: string
          lesson_id?: string
          option_a_image_url?: string | null
          option_b_image_url?: string | null
          question_image_url?: string | null
          question_text?: string | null
          updated_at?: string
          voice_explanation_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_quiz_questions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "academy_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_settings: {
        Row: {
          badges_config: NonNullable<Json>
          created_at: string
          id: string
          languages: NonNullable<Json>
          updated_at: string
          xp_config: NonNullable<Json>
          youtube_embed: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          badges_config?: NonNullable<Json>
          created_at?: string
          id?: string
          languages?: NonNullable<Json>
          updated_at?: string
          xp_config?: NonNullable<Json>
          youtube_embed?: NonNullable<Json>
        }
        Update: {
          badges_config?: NonNullable<Json>
          created_at?: string
          id?: string
          languages?: NonNullable<Json>
          updated_at?: string
          xp_config?: NonNullable<Json>
          youtube_embed?: NonNullable<Json>
        }
        Relationships: []
      }
      academy_worker_certificates: {
        Row: {
          certificate_id: string
          id: string
          issued_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          certificate_id: string
          id?: string
          issued_at?: string
          worker_id: string
        }
        Update: {
          certificate_id?: string
          id?: string
          issued_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_worker_certificates_certificate_id_fkey"
            columns: ["certificate_id"]
            isOneToOne: false
            referencedRelation: "academy_certificates"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_worker_progress: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          last_activity_at: string
          lesson_id: string
          quiz_score: number | null
          started_at: string
          status: Database["public"]["Enums"]["academy_progress_status"]
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          last_activity_at?: string
          lesson_id: string
          quiz_score?: number | null
          started_at?: string
          status?: Database["public"]["Enums"]["academy_progress_status"]
          updated_at?: string
          worker_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          last_activity_at?: string
          lesson_id?: string
          quiz_score?: number | null
          started_at?: string
          status?: Database["public"]["Enums"]["academy_progress_status"]
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_worker_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "academy_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_assignment_overrides: {
        Row: {
          admin_id: string | null
          booking_id: string
          created_at: string
          failed_conditions: NonNullable<Json>
          id: string
          manual_override: boolean
          override_reason: string | null
          source: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          admin_id?: string | null
          booking_id: string
          created_at?: string
          failed_conditions?: NonNullable<Json>
          id?: string
          manual_override?: boolean
          override_reason?: string | null
          source: string
          worker_id: string
        }
        Update: {
          admin_id?: string | null
          booking_id?: string
          created_at?: string
          failed_conditions?: NonNullable<Json>
          id?: string
          manual_override?: boolean
          override_reason?: string | null
          source?: string
          worker_id?: string
        }
        Relationships: []
      }
      admin_completion_overrides: {
        Row: {
          admin_user_id: string
          booking_id: string
          created_at: string
          id: string
          previous_status: string
          reason: string
          start_otp_required: boolean
          start_otp_verified: boolean
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_user_id: string
          booking_id: string
          created_at?: string
          id?: string
          previous_status: string
          reason: string
          start_otp_required: boolean
          start_otp_verified: boolean
          worker_id?: string | null
        }
        Update: {
          admin_user_id?: string
          booking_id?: string
          created_at?: string
          id?: string
          previous_status?: string
          reason?: string
          start_otp_required?: boolean
          start_otp_verified?: boolean
          worker_id?: string | null
        }
        Relationships: []
      }
      admin_completion_permissions: {
        Row: {
          created_at: string
          granted_at: string
          granted_by: string
          revoked_at: string | null
          revoked_by: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_at?: string
          granted_by: string
          revoked_at?: string | null
          revoked_by?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_at?: string
          granted_by?: string
          revoked_at?: string | null
          revoked_by?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_fcm_tokens: {
        Row: {
          app_version: string | null
          created_at: string
          device_info: string | null
          id: string
          last_seen_at: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          created_at?: string
          device_info?: string | null
          id?: string
          last_seen_at?: string
          platform?: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          app_version?: string | null
          created_at?: string
          device_info?: string | null
          id?: string
          last_seen_at?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      app_bundles: {
        Row: {
          app_id: string
          bundle_url: string
          channel: string
          created_at: string
          id: string
          is_mandatory: boolean
          message: string | null
          platform: string
          sha256: string | null
          size_bytes: number | null
          version: string
        }
        ComputedFields: never
        Insert: {
          app_id?: string
          bundle_url: string
          channel?: string
          created_at?: string
          id?: string
          is_mandatory?: boolean
          message?: string | null
          platform?: string
          sha256?: string | null
          size_bytes?: number | null
          version: string
        }
        Update: {
          app_id?: string
          bundle_url?: string
          channel?: string
          created_at?: string
          id?: string
          is_mandatory?: boolean
          message?: string | null
          platform?: string
          sha256?: string | null
          size_bytes?: number | null
          version?: string
        }
        Relationships: []
      }
      app_client_events: {
        Row: {
          app: string
          app_version: string | null
          build: number | null
          details: NonNullable<Json>
          event: string
          id: string
          occurred_at: string
          platform: string
          received_at: string
          subject_hash: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          app: string
          app_version?: string | null
          build?: number | null
          details?: NonNullable<Json>
          event: string
          id?: string
          occurred_at?: string
          platform: string
          received_at?: string
          subject_hash: string
          verified?: boolean
        }
        Update: {
          app?: string
          app_version?: string | null
          build?: number | null
          details?: NonNullable<Json>
          event?: string
          id?: string
          occurred_at?: string
          platform?: string
          received_at?: string
          subject_hash?: string
          verified?: boolean
        }
        Relationships: []
      }
      app_config: {
        Row: {
          bookings_paused: boolean
          bookings_paused_message: string | null
          bypass_worker_freshness_gate: boolean
          created_at: string | null
          disable_online_payments: boolean
          enable_bank_payout_details: boolean
          enable_pay_after_service: boolean
          force_update: boolean
          id: string
          ios_store_url: string
          ios_store_url_worker: string
          latest_version_name: string
          latest_worker_version_name: string
          min_user_version_code: number
          min_user_version_name: string
          min_worker_version_code: number
          min_worker_version_name: string
          play_store_url_user: string
          play_store_url_worker: string
          release_notes: string | null
          scheduled_bookings_paused: boolean
          soft_update_enabled: boolean
          soft_update_message: string
          support_phone: string
          update_title: string
          updated_at: string
          user_update_message: string
          worker_hard_update_enabled: boolean
          worker_release_notes: string
          worker_soft_update_enabled: boolean
          worker_support_phone: string
          worker_update_message: string
          worker_update_title: string
        }
        ComputedFields: never
        Insert: {
          bookings_paused?: boolean
          bookings_paused_message?: string | null
          bypass_worker_freshness_gate?: boolean
          created_at?: string | null
          disable_online_payments?: boolean
          enable_bank_payout_details?: boolean
          enable_pay_after_service?: boolean
          force_update?: boolean
          id?: string
          ios_store_url?: string
          ios_store_url_worker?: string
          latest_version_name?: string
          latest_worker_version_name?: string
          min_user_version_code?: number
          min_user_version_name?: string
          min_worker_version_code?: number
          min_worker_version_name?: string
          play_store_url_user?: string
          play_store_url_worker?: string
          release_notes?: string | null
          scheduled_bookings_paused?: boolean
          soft_update_enabled?: boolean
          soft_update_message?: string
          support_phone?: string
          update_title?: string
          updated_at?: string
          user_update_message?: string
          worker_hard_update_enabled?: boolean
          worker_release_notes?: string
          worker_soft_update_enabled?: boolean
          worker_support_phone?: string
          worker_update_message?: string
          worker_update_title?: string
        }
        Update: {
          bookings_paused?: boolean
          bookings_paused_message?: string | null
          bypass_worker_freshness_gate?: boolean
          created_at?: string | null
          disable_online_payments?: boolean
          enable_bank_payout_details?: boolean
          enable_pay_after_service?: boolean
          force_update?: boolean
          id?: string
          ios_store_url?: string
          ios_store_url_worker?: string
          latest_version_name?: string
          latest_worker_version_name?: string
          min_user_version_code?: number
          min_user_version_name?: string
          min_worker_version_code?: number
          min_worker_version_name?: string
          play_store_url_user?: string
          play_store_url_worker?: string
          release_notes?: string | null
          scheduled_bookings_paused?: boolean
          soft_update_enabled?: boolean
          soft_update_message?: string
          support_phone?: string
          update_title?: string
          updated_at?: string
          user_update_message?: string
          worker_hard_update_enabled?: boolean
          worker_release_notes?: string
          worker_soft_update_enabled?: boolean
          worker_support_phone?: string
          worker_update_message?: string
          worker_update_title?: string
        }
        Relationships: []
      }
      app_config_audit: {
        Row: {
          changed_at: string
          changed_by: string | null
          changed_by_email: string | null
          field_name: string
          id: string
          new_value: string | null
          note: string | null
          old_value: string | null
          scope: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          changed_by_email?: string | null
          field_name: string
          id?: string
          new_value?: string | null
          note?: string | null
          old_value?: string | null
          scope?: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          changed_by_email?: string | null
          field_name?: string
          id?: string
          new_value?: string | null
          note?: string | null
          old_value?: string | null
          scope?: string
        }
        Relationships: []
      }
      app_release_audit: {
        Row: {
          action: string
          actor_id: string | null
          actor_kind: string
          app: string
          created_at: string
          details: NonNullable<Json>
          id: string
          platform: string
          release_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_kind: string
          app: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          platform: string
          release_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_kind?: string
          app?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          platform?: string
          release_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_release_audit_release_id_fkey"
            columns: ["release_id"]
            isOneToOne: false
            referencedRelation: "app_releases"
            referencedColumns: ["id"]
          },
        ]
      }
      app_release_baselines: {
        Row: {
          app: string
          created_at: string
          highest_uploaded_build: number | null
          highest_uploaded_evidence: string | null
          highest_uploaded_verified_at: string | null
          highest_uploaded_verified_by: string | null
          live_checked_at: string | null
          live_source: string | null
          live_store_build: number | null
          live_store_version: string | null
          platform: string
          repo_build: number | null
          repo_reported_at: string | null
          repo_source: string | null
          repo_version: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          app: string
          created_at?: string
          highest_uploaded_build?: number | null
          highest_uploaded_evidence?: string | null
          highest_uploaded_verified_at?: string | null
          highest_uploaded_verified_by?: string | null
          live_checked_at?: string | null
          live_source?: string | null
          live_store_build?: number | null
          live_store_version?: string | null
          platform: string
          repo_build?: number | null
          repo_reported_at?: string | null
          repo_source?: string | null
          repo_version?: string | null
          updated_at?: string
        }
        Update: {
          app?: string
          created_at?: string
          highest_uploaded_build?: number | null
          highest_uploaded_evidence?: string | null
          highest_uploaded_verified_at?: string | null
          highest_uploaded_verified_by?: string | null
          live_checked_at?: string | null
          live_source?: string | null
          live_store_build?: number | null
          live_store_version?: string | null
          platform?: string
          repo_build?: number | null
          repo_reported_at?: string | null
          repo_source?: string | null
          repo_version?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      app_release_phases: {
        Row: {
          evidence: string
          phase: number
          release_id: string
          source: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          evidence?: string
          phase: number
          release_id: string
          source?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          evidence?: string
          phase?: number
          release_id?: string
          source?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_release_phases_release_id_fkey"
            columns: ["release_id"]
            isOneToOne: false
            referencedRelation: "app_releases"
            referencedColumns: ["id"]
          },
        ]
      }
      app_release_report_keys: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          id: string
          key_hash: string
          release_id: string
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          key_hash: string
          release_id: string
          revoked_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          key_hash?: string
          release_id?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_release_report_keys_release_id_fkey"
            columns: ["release_id"]
            isOneToOne: false
            referencedRelation: "app_releases"
            referencedColumns: ["id"]
          },
        ]
      }
      app_releases: {
        Row: {
          app: string
          build_number: number
          cancel_reason: string | null
          created_at: string
          created_by: string
          id: string
          marketing_version: string
          notes: string
          platform: string
          released_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          app: string
          build_number: number
          cancel_reason?: string | null
          created_at?: string
          created_by: string
          id?: string
          marketing_version: string
          notes?: string
          platform: string
          released_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          app?: string
          build_number?: number
          cancel_reason?: string | null
          created_at?: string
          created_by?: string
          id?: string
          marketing_version?: string
          notes?: string
          platform?: string
          released_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_releases_app_platform_fkey"
            columns: ["app", "platform"]
            isOneToOne: false
            referencedRelation: "app_release_baselines"
            referencedColumns: ["app", "platform"]
          },
        ]
      }
      app_update_configs: {
        Row: {
          app: string
          created_at: string
          id: string
          is_active: boolean
          latest_build: number
          latest_version: string
          message: string
          min_build: number
          mode: string
          platform: string
          release_notes: string
          store_id: string
          store_verified_at: string | null
          store_verified_method: string | null
          store_verified_version: string | null
          title: string
          updated_at: string
          _sync_legacy_app_update: undefined | null
        }
        ComputedFields: "_sync_legacy_app_update"
        Insert: {
          app: string
          created_at?: string
          id?: string
          is_active?: boolean
          latest_build?: number
          latest_version?: string
          message?: string
          min_build?: number
          mode?: string
          platform: string
          release_notes?: string
          store_id: string
          store_verified_at?: string | null
          store_verified_method?: string | null
          store_verified_version?: string | null
          title?: string
          updated_at?: string
        }
        Update: {
          app?: string
          created_at?: string
          id?: string
          is_active?: boolean
          latest_build?: number
          latest_version?: string
          message?: string
          min_build?: number
          mode?: string
          platform?: string
          release_notes?: string
          store_id?: string
          store_verified_at?: string | null
          store_verified_method?: string | null
          store_verified_version?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_update_force_approvals: {
        Row: {
          app: string
          consumed_at: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          latest_build: number
          latest_version: string
          min_build: number
          platform: string
          reason: string
          requested_at: string
          requested_by: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          app: string
          consumed_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          latest_build: number
          latest_version: string
          min_build: number
          platform: string
          reason?: string
          requested_at?: string
          requested_by?: string
          status?: string
          updated_at?: string
        }
        Update: {
          app?: string
          consumed_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          latest_build?: number
          latest_version?: string
          min_build?: number
          platform?: string
          reason?: string
          requested_at?: string
          requested_by?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_update_history: {
        Row: {
          action: string
          app: string
          changed_at: string
          changed_by: string | null
          id: string
          new_row: Json | null
          note: string | null
          old_row: Json | null
          platform: string
        }
        ComputedFields: never
        Insert: {
          action: string
          app: string
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_row?: Json | null
          note?: string | null
          old_row?: Json | null
          platform: string
        }
        Update: {
          action?: string
          app?: string
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_row?: Json | null
          note?: string | null
          old_row?: Json | null
          platform?: string
        }
        Relationships: []
      }
      assignments: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          notes: string | null
          status: string
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          id?: string
          notes?: string | null
          status?: string
          updated_at?: string
          worker_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          status?: string
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      banners: {
        Row: {
          created_at: string
          cta_href: string | null
          cta_label: string | null
          id: string
          image_url: string | null
          is_active: boolean
          sort_order: number
          subtitle: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cta_href?: string | null
          cta_label?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          sort_order?: number
          subtitle?: string | null
          title: string
        }
        Update: {
          created_at?: string
          cta_href?: string | null
          cta_label?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          sort_order?: number
          subtitle?: string | null
          title?: string
        }
        Relationships: []
      }
      bathroom_pricing_settings: {
        Row: {
          community: string
          glass_partition_price_inr: number
          unit_price_inr: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          community?: string
          glass_partition_price_inr?: number
          unit_price_inr?: number
          updated_at?: string
        }
        Update: {
          community?: string
          glass_partition_price_inr?: number
          unit_price_inr?: number
          updated_at?: string
        }
        Relationships: []
      }
      beneficiary_ownership_approvals: {
        Row: {
          account_last4: string
          approved_at: string
          approved_by: string
          approved_registered_name: string
          beneficiary_id: string
          cashfree_history_confirmed: boolean
          created_at: string
          id: string
          ifsc: string
          ownership_evidence: string
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          account_last4: string
          approved_at?: string
          approved_by: string
          approved_registered_name: string
          beneficiary_id: string
          cashfree_history_confirmed: boolean
          created_at?: string
          id?: string
          ifsc: string
          ownership_evidence: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          worker_id: string
        }
        Update: {
          account_last4?: string
          approved_at?: string
          approved_by?: string
          approved_registered_name?: string
          beneficiary_id?: string
          cashfree_history_confirmed?: boolean
          created_at?: string
          id?: string
          ifsc?: string
          ownership_evidence?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_ownership_approvals_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beneficiary_ownership_approvals_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_assignments: {
        Row: {
          assigned_at: string
          assignment_order: number
          booking_id: string
          created_at: string
          expires_at: string
          id: string
          response_at: string | null
          status: string
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assignment_order: number
          booking_id: string
          created_at?: string
          expires_at: string
          id?: string
          response_at?: string | null
          status?: string
          updated_at?: string
          worker_id: string
        }
        Update: {
          assigned_at?: string
          assignment_order?: number
          booking_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          response_at?: string | null
          status?: string
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_assignments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_assignments_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_assignments_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_cancellation_events: {
        Row: {
          actor_id: string | null
          actor_type: string
          booking_id: string
          code: string
          created_at: string
          event: string
          id: string
          payment_status_before: string | null
          previous_status: string | null
          reason: string | null
          refund_amount_inr: number
          refund_status: string
          request_key: string | null
          worker_compensation_decision: string
          worker_compensation_inr: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_type: string
          booking_id: string
          code: string
          created_at?: string
          event: string
          id?: string
          payment_status_before?: string | null
          previous_status?: string | null
          reason?: string | null
          refund_amount_inr?: number
          refund_status?: string
          request_key?: string | null
          worker_compensation_decision?: string
          worker_compensation_inr?: number
        }
        Update: {
          actor_id?: string | null
          actor_type?: string
          booking_id?: string
          code?: string
          created_at?: string
          event?: string
          id?: string
          payment_status_before?: string | null
          previous_status?: string | null
          reason?: string | null
          refund_amount_inr?: number
          refund_status?: string
          request_key?: string | null
          worker_compensation_decision?: string
          worker_compensation_inr?: number
        }
        Relationships: []
      }
      booking_events: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          meta: Json | null
          type: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          id?: string
          meta?: Json | null
          type: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          meta?: Json | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_issues: {
        Row: {
          booking_id: string
          created_at: string
          description: string | null
          id: string
          issue_type: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          updated_at: string
          user_id: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          description?: string | null
          id?: string
          issue_type: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
          worker_id?: string | null
        }
        Update: {
          booking_id?: string
          created_at?: string
          description?: string | null
          id?: string
          issue_type?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_issues_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_issues_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_issues_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_messages: {
        Row: {
          body: string
          booking_id: string
          created_at: string
          id: string
          sender_id: string
          sender_name: string | null
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          body: string
          booking_id: string
          created_at?: string
          id?: string
          sender_id: string
          sender_name?: string | null
          sender_role: string
        }
        Update: {
          body?: string
          booking_id?: string
          created_at?: string
          id?: string
          sender_id?: string
          sender_name?: string | null
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_messages_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_offer_events: {
        Row: {
          app_state: string | null
          app_version: string | null
          booking_id: string
          booking_request_id: string
          client_event_at: string | null
          created_at: string
          device_info: Json | null
          event_type: string
          generation_source: string | null
          id: string
          occurred_at: string
          offer_generation: number | null
          source: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          app_state?: string | null
          app_version?: string | null
          booking_id: string
          booking_request_id: string
          client_event_at?: string | null
          created_at?: string
          device_info?: Json | null
          event_type: string
          generation_source?: string | null
          id?: string
          occurred_at?: string
          offer_generation?: number | null
          source?: string
          worker_id: string
        }
        Update: {
          app_state?: string | null
          app_version?: string | null
          booking_id?: string
          booking_request_id?: string
          client_event_at?: string | null
          created_at?: string
          device_info?: Json | null
          event_type?: string
          generation_source?: string | null
          id?: string
          occurred_at?: string
          offer_generation?: number | null
          source?: string
          worker_id?: string
        }
        Relationships: []
      }
      booking_prealert_sends: {
        Row: {
          attempts: number
          booking_id: string
          claimed_at: string
          created_at: string
          id: string
          last_error: string | null
          next_retry_at: string | null
          sent_at: string | null
          status: string
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          booking_id: string
          claimed_at?: string
          created_at?: string
          id?: string
          last_error?: string | null
          next_retry_at?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
          worker_id: string
        }
        Update: {
          attempts?: number
          booking_id?: string
          claimed_at?: string
          created_at?: string
          id?: string
          last_error?: string | null
          next_retry_at?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
          worker_id?: string
        }
        Relationships: []
      }
      booking_refund_obligation_events: {
        Row: {
          actor: string | null
          amount_inr: number
          booking_id: string
          created_at: string
          detail: string | null
          event: string
          id: string
          source: string | null
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          amount_inr?: number
          booking_id: string
          created_at?: string
          detail?: string | null
          event: string
          id?: string
          source?: string | null
        }
        Update: {
          actor?: string | null
          amount_inr?: number
          booking_id?: string
          created_at?: string
          detail?: string | null
          event?: string
          id?: string
          source?: string | null
        }
        Relationships: []
      }
      booking_refund_obligations: {
        Row: {
          attempts: number
          booking_id: string
          created_at: string
          credited_inr: number
          due_inr: number
          last_error: string | null
          last_source: string | null
          paid_razorpay_inr: number
          paid_wallet_inr: number
          resolution_note: string | null
          resolved_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          booking_id: string
          created_at?: string
          credited_inr?: number
          due_inr?: number
          last_error?: string | null
          last_source?: string | null
          paid_razorpay_inr?: number
          paid_wallet_inr?: number
          resolution_note?: string | null
          resolved_by?: string | null
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          booking_id?: string
          created_at?: string
          credited_inr?: number
          due_inr?: number
          last_error?: string | null
          last_source?: string | null
          paid_razorpay_inr?: number
          paid_wallet_inr?: number
          resolution_note?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      booking_request_delivery_events: {
        Row: {
          app_state: string | null
          app_version: string | null
          booking_id: string
          booking_request_id: string | null
          created_at: string
          device_id: string | null
          id: string
          opened_at: string | null
          received_at: string | null
          received_on_device: boolean
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          app_state?: string | null
          app_version?: string | null
          booking_id: string
          booking_request_id?: string | null
          created_at?: string
          device_id?: string | null
          id?: string
          opened_at?: string | null
          received_at?: string | null
          received_on_device?: boolean
          worker_id: string
        }
        Update: {
          app_state?: string | null
          app_version?: string | null
          booking_id?: string
          booking_request_id?: string | null
          created_at?: string
          device_id?: string | null
          id?: string
          opened_at?: string | null
          received_at?: string | null
          received_on_device?: boolean
          worker_id?: string
        }
        Relationships: []
      }
      booking_requests: {
        Row: {
          alert_attempt_count: number
          alert_last_error: string | null
          booking_id: string
          created_at: string | null
          delivery_stage: string | null
          device_ack_status: string | null
          device_app_version: string | null
          device_info: Json | null
          device_opened_at: string | null
          device_received_at: string | null
          dispatch_route: string | null
          eligibility_reason: string | null
          failure_reason: string | null
          failure_reported_at: string | null
          fallback_sms_count: number
          fallback_sms_sent_at: string | null
          first_timeout_at: string | null
          id: string
          last_alert_channel: string | null
          last_reoffered_at: string | null
          notification_status: string
          notified_at: string | null
          offer_generation: number
          offered_at: string | null
          order_sequence: number
          popup_shown_at: string | null
          push_delivered_at: string | null
          push_provider_message_id: string | null
          push_requested_at: string | null
          push_sent_at: string | null
          redelivery_count: number
          responded_at: string | null
          selected_at: string | null
          status: string | null
          timeout_at: string
          unacked_retry_at: string | null
          visible_at: string | null
          wave_number: number | null
          worker_id: string
          worker_seen_at: string | null
          p2_request_delivery_stage: string | null
        }
        ComputedFields: "p2_request_delivery_stage"
        Insert: {
          alert_attempt_count?: number
          alert_last_error?: string | null
          booking_id: string
          created_at?: string | null
          delivery_stage?: string | null
          device_ack_status?: string | null
          device_app_version?: string | null
          device_info?: Json | null
          device_opened_at?: string | null
          device_received_at?: string | null
          dispatch_route?: string | null
          eligibility_reason?: string | null
          failure_reason?: string | null
          failure_reported_at?: string | null
          fallback_sms_count?: number
          fallback_sms_sent_at?: string | null
          first_timeout_at?: string | null
          id?: string
          last_alert_channel?: string | null
          last_reoffered_at?: string | null
          notification_status?: string
          notified_at?: string | null
          offer_generation?: number
          offered_at?: string | null
          order_sequence: number
          popup_shown_at?: string | null
          push_delivered_at?: string | null
          push_provider_message_id?: string | null
          push_requested_at?: string | null
          push_sent_at?: string | null
          redelivery_count?: number
          responded_at?: string | null
          selected_at?: string | null
          status?: string | null
          timeout_at?: string
          unacked_retry_at?: string | null
          visible_at?: string | null
          wave_number?: number | null
          worker_id: string
          worker_seen_at?: string | null
        }
        Update: {
          alert_attempt_count?: number
          alert_last_error?: string | null
          booking_id?: string
          created_at?: string | null
          delivery_stage?: string | null
          device_ack_status?: string | null
          device_app_version?: string | null
          device_info?: Json | null
          device_opened_at?: string | null
          device_received_at?: string | null
          dispatch_route?: string | null
          eligibility_reason?: string | null
          failure_reason?: string | null
          failure_reported_at?: string | null
          fallback_sms_count?: number
          fallback_sms_sent_at?: string | null
          first_timeout_at?: string | null
          id?: string
          last_alert_channel?: string | null
          last_reoffered_at?: string | null
          notification_status?: string
          notified_at?: string | null
          offer_generation?: number
          offered_at?: string | null
          order_sequence?: number
          popup_shown_at?: string | null
          push_delivered_at?: string | null
          push_provider_message_id?: string | null
          push_requested_at?: string | null
          push_sent_at?: string | null
          redelivery_count?: number
          responded_at?: string | null
          selected_at?: string | null
          status?: string | null
          timeout_at?: string
          unacked_retry_at?: string | null
          visible_at?: string | null
          wave_number?: number | null
          worker_id?: string
          worker_seen_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_requests_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_settlement_claims: {
        Row: {
          booking_id: string
          claimed_at: string
          earning_id: string
          payout_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          claimed_at?: string
          earning_id: string
          payout_id: string
        }
        Update: {
          booking_id?: string
          claimed_at?: string
          earning_id?: string
          payout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_settlement_claims_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: true
            referencedRelation: "worker_earnings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_settlement_claims_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_start_otp_flags: {
        Row: {
          booking_id: string
          delayed_at: string
          level: string
          resolution: string | null
          resolved_at: string | null
          updated_at: string
          urgent_at: string | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          delayed_at?: string
          level: string
          resolution?: string | null
          resolved_at?: string | null
          updated_at?: string
          urgent_at?: string | null
          worker_id?: string | null
        }
        Update: {
          booking_id?: string
          delayed_at?: string
          level?: string
          resolution?: string | null
          resolved_at?: string | null
          updated_at?: string
          urgent_at?: string | null
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_start_otp_flags_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_start_otps: {
        Row: {
          attempts: number
          booking_id: string
          code_enc: string
          code_hash: string
          code_salt: string
          expires_at: string
          issued_at: string
          issued_for_worker_id: string
          last_attempt_at: string | null
          locked_at: string | null
          updated_at: string
          verified_at: string | null
          verified_by_worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          booking_id: string
          code_enc: string
          code_hash: string
          code_salt: string
          expires_at: string
          issued_at?: string
          issued_for_worker_id: string
          last_attempt_at?: string | null
          locked_at?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_by_worker_id?: string | null
        }
        Update: {
          attempts?: number
          booking_id?: string
          code_enc?: string
          code_hash?: string
          code_salt?: string
          expires_at?: string
          issued_at?: string
          issued_for_worker_id?: string
          last_attempt_at?: string | null
          locked_at?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_by_worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_start_otps_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_status_history: {
        Row: {
          booking_id: string
          changed_by: string | null
          completed_at: string | null
          completed_by: string | null
          completion_source: string | null
          created_at: string
          from_status: string | null
          id: string
          note: string | null
          otp_verified_at: string | null
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          changed_by?: string | null
          completed_at?: string | null
          completed_by?: string | null
          completion_source?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          note?: string | null
          otp_verified_at?: string | null
          to_status?: string | null
        }
        Update: {
          booking_id?: string
          changed_by?: string | null
          completed_at?: string | null
          completed_by?: string | null
          completion_source?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          note?: string | null
          otp_verified_at?: string | null
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_status_history_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_test_flags: {
        Row: {
          booking_id: string
          created_at: string
          flagged_by: string | null
          reason: string
          source: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          flagged_by?: string | null
          reason: string
          source?: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          flagged_by?: string | null
          reason?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_test_flags_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_tip_payments: {
        Row: {
          booking_id: string
          created_at: string
          customer_id: string
          id: string
          idempotency_key: string
          increment_inr: number
          razorpay_amount_inr: number
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          status: string
          updated_at: string
          wallet_amount_inr: number
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          customer_id: string
          id?: string
          idempotency_key: string
          increment_inr: number
          razorpay_amount_inr?: number
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          status?: string
          updated_at?: string
          wallet_amount_inr?: number
        }
        Update: {
          booking_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          idempotency_key?: string
          increment_inr?: number
          razorpay_amount_inr?: number
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          status?: string
          updated_at?: string
          wallet_amount_inr?: number
        }
        Relationships: [
          {
            foreignKeyName: "booking_tip_payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_tips: {
        Row: {
          amount_inr: number
          booking_id: string
          created_at: string
          customer_id: string
          id: string
          payment_status: string
          payout_id: string | null
          payout_status: string
          pending_amount_inr: number
          razorpay_amount_inr: number
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          refund_status: string
          refunded_amount_inr: number
          refunded_at: string | null
          updated_at: string
          wallet_amount_inr: number
        }
        ComputedFields: never
        Insert: {
          amount_inr?: number
          booking_id: string
          created_at?: string
          customer_id: string
          id?: string
          payment_status?: string
          payout_id?: string | null
          payout_status?: string
          pending_amount_inr?: number
          razorpay_amount_inr?: number
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          refund_status?: string
          refunded_amount_inr?: number
          refunded_at?: string | null
          updated_at?: string
          wallet_amount_inr?: number
        }
        Update: {
          amount_inr?: number
          booking_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          payment_status?: string
          payout_id?: string | null
          payout_status?: string
          pending_amount_inr?: number
          razorpay_amount_inr?: number
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          refund_status?: string
          refunded_amount_inr?: number
          refunded_at?: string | null
          updated_at?: string
          wallet_amount_inr?: number
        }
        Relationships: [
          {
            foreignKeyName: "booking_tips_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_worker_movement_checks: {
        Row: {
          accepted_at: string
          baseline_step_value: number | null
          booking_id: string
          checked_at: string | null
          created_at: string
          error_message: string | null
          final_step_value: number | null
          id: string
          low_movement_flag: boolean
          low_movement_reason: string | null
          min_required_steps: number
          monitoring_window_seconds: number
          movement_status: string
          permission_granted: boolean
          raw_meta: Json | null
          sensor_available: boolean | null
          sensor_supported: boolean
          sensor_type_used: string | null
          steps_counted: number | null
          steps_in_window: number | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          baseline_step_value?: number | null
          booking_id: string
          checked_at?: string | null
          created_at?: string
          error_message?: never
          final_step_value?: number | null
          id?: string
          low_movement_flag?: boolean
          low_movement_reason?: string | null
          min_required_steps?: number
          monitoring_window_seconds?: number
          movement_status?: string
          permission_granted?: boolean
          raw_meta?: Json | null
          sensor_available?: never
          sensor_supported?: boolean
          sensor_type_used?: string | null
          steps_counted?: never
          steps_in_window?: number | null
          worker_id: string
        }
        Update: {
          accepted_at?: string
          baseline_step_value?: number | null
          booking_id?: string
          checked_at?: string | null
          created_at?: string
          error_message?: never
          final_step_value?: number | null
          id?: string
          low_movement_flag?: boolean
          low_movement_reason?: string | null
          min_required_steps?: number
          monitoring_window_seconds?: number
          movement_status?: string
          permission_granted?: boolean
          raw_meta?: Json | null
          sensor_available?: never
          sensor_supported?: boolean
          sensor_type_used?: string | null
          steps_counted?: never
          steps_in_window?: number | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_worker_movement_checks_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_worker_movement_checks_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_worker_movement_checks_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          accepted_at: string | null
          assigned_at: string | null
          assigned_by_admin: boolean
          assignment_method: string
          assignment_reason: string | null
          auto_complete_after_minutes: number | null
          auto_complete_at: string | null
          base_price_inr: number | null
          bathroom_count: number | null
          booking_type: string
          building_name: string | null
          can_cancel_until: string | null
          cancel_fault_party: string | null
          cancel_reason: string | null
          cancel_reason_code: string | null
          cancel_source: string | null
          cancelled_at: string | null
          community: string
          completed_at: string | null
          completed_by: string | null
          completed_count_at_booking: number | null
          completion_otp: string | null
          completion_source: string | null
          confirmed_at: string | null
          cook_cuisine_pref: string | null
          cook_gender_pref: string | null
          created_at: string
          cust_name: string
          cust_phone: string
          discount_inr: number
          discount_reason: string | null
          dish_intensity: string | null
          dish_intensity_extra_inr: number | null
          dispatch_anomaly: string | null
          dispatch_anomaly_at: string | null
          dispatch_attempts: number
          dispatch_expires_at: string | null
          dispatch_lock_until: string | null
          dispatch_started_at: string | null
          dispatch_status: string
          family_count: number | null
          flat_no: string
          flat_size: string | null
          food_pref: string | null
          glass_partition_fee: number | null
          has_glass_partition: boolean | null
          id: string
          is_demo: boolean
          last_dispatch_at: string | null
          loyalty_surcharge_inr: number
          loyalty_surge_amount: number
          loyalty_tier_id: string | null
          maid_tasks: Database["public"]["Enums"]["maid_task"][] | null
          manual_assignment_reason: string | null
          manual_assignment_required: boolean
          manual_assignment_required_at: string | null
          notes: string | null
          on_the_way_at: string | null
          otp_verified_at: string | null
          paid_at: string | null
          paid_confirmed_at: string | null
          paid_confirmed_by_user: boolean | null
          pay_enabled_at: string | null
          payment_amount_inr: number | null
          payment_method: string | null
          payment_status: string | null
          payout_amount: number | null
          prealert_sent: boolean
          preferred_worker_id: string | null
          previous_booking_id: string | null
          price_inr: number | null
          razorpay_order_id: string | null
          razorpay_paid_amount: number | null
          razorpay_payment_id: string | null
          razorpay_signature: string | null
          reach_confirmed_at: string | null
          reach_confirmed_by: string | null
          reach_status: string | null
          request_id: string | null
          scheduled_date: string | null
          scheduled_time: string | null
          service_type: string
          slot_surge_amount: number
          slot_surge_time: string | null
          start_otp_required: boolean
          started_at: string | null
          status: string
          surcharge_amount: number | null
          surcharge_reason: string | null
          updated_at: string
          user_id: string
          user_marked_paid_at: string | null
          user_payment_utr: string | null
          user_reminder_sent: boolean | null
          waiting_busy_worker_count: number | null
          waiting_started_at: string | null
          waiting_until: string | null
          wallet_used_amount: number | null
          worker_collected_at: string | null
          worker_collected_payment: boolean | null
          worker_collection_method: string | null
          worker_id: string | null
          worker_name: string | null
          worker_phone: string | null
          worker_photo_url: string | null
          worker_rejected_count: number
          worker_upi: string | null
          _cancel_eligible_amount: number | null
          _cancel_policy_doc: Json | null
          user_can_see_booking: boolean | null
        }
        ComputedFields:
          | "_cancel_eligible_amount"
          | "_cancel_policy_doc"
          | "user_can_see_booking"
        Insert: {
          accepted_at?: string | null
          assigned_at?: string | null
          assigned_by_admin?: boolean
          assignment_method?: string
          assignment_reason?: string | null
          auto_complete_after_minutes?: number | null
          auto_complete_at?: string | null
          base_price_inr?: number | null
          bathroom_count?: number | null
          booking_type: string
          building_name?: string | null
          can_cancel_until?: string | null
          cancel_fault_party?: string | null
          cancel_reason?: string | null
          cancel_reason_code?: string | null
          cancel_source?: string | null
          cancelled_at?: string | null
          community: string
          completed_at?: string | null
          completed_by?: string | null
          completed_count_at_booking?: number | null
          completion_otp?: string | null
          completion_source?: string | null
          confirmed_at?: string | null
          cook_cuisine_pref?: string | null
          cook_gender_pref?: string | null
          created_at?: string
          cust_name: string
          cust_phone: string
          discount_inr?: number
          discount_reason?: string | null
          dish_intensity?: string | null
          dish_intensity_extra_inr?: number | null
          dispatch_anomaly?: string | null
          dispatch_anomaly_at?: string | null
          dispatch_attempts?: number
          dispatch_expires_at?: string | null
          dispatch_lock_until?: string | null
          dispatch_started_at?: string | null
          dispatch_status?: string
          family_count?: number | null
          flat_no: string
          flat_size?: string | null
          food_pref?: string | null
          glass_partition_fee?: number | null
          has_glass_partition?: boolean | null
          id?: string
          is_demo?: boolean
          last_dispatch_at?: string | null
          loyalty_surcharge_inr?: number
          loyalty_surge_amount?: number
          loyalty_tier_id?: string | null
          maid_tasks?: Database["public"]["Enums"]["maid_task"][] | null
          manual_assignment_reason?: string | null
          manual_assignment_required?: boolean
          manual_assignment_required_at?: string | null
          notes?: string | null
          on_the_way_at?: string | null
          otp_verified_at?: string | null
          paid_at?: string | null
          paid_confirmed_at?: string | null
          paid_confirmed_by_user?: boolean | null
          pay_enabled_at?: string | null
          payment_amount_inr?: number | null
          payment_method?: string | null
          payment_status?: string | null
          payout_amount?: number | null
          prealert_sent?: boolean
          preferred_worker_id?: string | null
          previous_booking_id?: string | null
          price_inr?: number | null
          razorpay_order_id?: string | null
          razorpay_paid_amount?: number | null
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          reach_confirmed_at?: string | null
          reach_confirmed_by?: string | null
          reach_status?: string | null
          request_id?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          service_type: string
          slot_surge_amount?: number
          slot_surge_time?: string | null
          start_otp_required?: boolean
          started_at?: string | null
          status?: string
          surcharge_amount?: number | null
          surcharge_reason?: string | null
          updated_at?: string
          user_id: string
          user_marked_paid_at?: string | null
          user_payment_utr?: string | null
          user_reminder_sent?: boolean | null
          waiting_busy_worker_count?: number | null
          waiting_started_at?: string | null
          waiting_until?: string | null
          wallet_used_amount?: number | null
          worker_collected_at?: string | null
          worker_collected_payment?: boolean | null
          worker_collection_method?: string | null
          worker_id?: string | null
          worker_name?: string | null
          worker_phone?: string | null
          worker_photo_url?: string | null
          worker_rejected_count?: number
          worker_upi?: string | null
        }
        Update: {
          accepted_at?: string | null
          assigned_at?: string | null
          assigned_by_admin?: boolean
          assignment_method?: string
          assignment_reason?: string | null
          auto_complete_after_minutes?: number | null
          auto_complete_at?: string | null
          base_price_inr?: number | null
          bathroom_count?: number | null
          booking_type?: string
          building_name?: string | null
          can_cancel_until?: string | null
          cancel_fault_party?: string | null
          cancel_reason?: string | null
          cancel_reason_code?: string | null
          cancel_source?: string | null
          cancelled_at?: string | null
          community?: string
          completed_at?: string | null
          completed_by?: string | null
          completed_count_at_booking?: number | null
          completion_otp?: string | null
          completion_source?: string | null
          confirmed_at?: string | null
          cook_cuisine_pref?: string | null
          cook_gender_pref?: string | null
          created_at?: string
          cust_name?: string
          cust_phone?: string
          discount_inr?: number
          discount_reason?: string | null
          dish_intensity?: string | null
          dish_intensity_extra_inr?: number | null
          dispatch_anomaly?: string | null
          dispatch_anomaly_at?: string | null
          dispatch_attempts?: number
          dispatch_expires_at?: string | null
          dispatch_lock_until?: string | null
          dispatch_started_at?: string | null
          dispatch_status?: string
          family_count?: number | null
          flat_no?: string
          flat_size?: string | null
          food_pref?: string | null
          glass_partition_fee?: number | null
          has_glass_partition?: boolean | null
          id?: string
          is_demo?: boolean
          last_dispatch_at?: string | null
          loyalty_surcharge_inr?: number
          loyalty_surge_amount?: number
          loyalty_tier_id?: string | null
          maid_tasks?: Database["public"]["Enums"]["maid_task"][] | null
          manual_assignment_reason?: string | null
          manual_assignment_required?: boolean
          manual_assignment_required_at?: string | null
          notes?: string | null
          on_the_way_at?: string | null
          otp_verified_at?: string | null
          paid_at?: string | null
          paid_confirmed_at?: string | null
          paid_confirmed_by_user?: boolean | null
          pay_enabled_at?: string | null
          payment_amount_inr?: number | null
          payment_method?: string | null
          payment_status?: string | null
          payout_amount?: number | null
          prealert_sent?: boolean
          preferred_worker_id?: string | null
          previous_booking_id?: string | null
          price_inr?: number | null
          razorpay_order_id?: string | null
          razorpay_paid_amount?: number | null
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          reach_confirmed_at?: string | null
          reach_confirmed_by?: string | null
          reach_status?: string | null
          request_id?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          service_type?: string
          slot_surge_amount?: number
          slot_surge_time?: string | null
          start_otp_required?: boolean
          started_at?: string | null
          status?: string
          surcharge_amount?: number | null
          surcharge_reason?: string | null
          updated_at?: string
          user_id?: string
          user_marked_paid_at?: string | null
          user_payment_utr?: string | null
          user_reminder_sent?: boolean | null
          waiting_busy_worker_count?: number | null
          waiting_started_at?: string | null
          waiting_until?: string | null
          wallet_used_amount?: number | null
          worker_collected_at?: string | null
          worker_collected_payment?: boolean | null
          worker_collection_method?: string | null
          worker_id?: string | null
          worker_name?: string | null
          worker_phone?: string | null
          worker_photo_url?: string | null
          worker_rejected_count?: number
          worker_upi?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_loyalty_tier_id_fkey"
            columns: ["loyalty_tier_id"]
            isOneToOne: false
            referencedRelation: "dynamic_pricing_tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_preferred_worker_id_fkey"
            columns: ["preferred_worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_preferred_worker_id_fkey"
            columns: ["preferred_worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_previous_booking_id_fkey"
            columns: ["previous_booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      buildings: {
        Row: {
          community_id: string
          created_at: string | null
          id: string
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string | null
          id?: string
          name: string
          updated_at?: string | null
        }
        Update: {
          community_id?: string
          created_at?: string | null
          id?: string
          name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buildings_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      bulkpe_rpd_pilot: {
        Row: {
          authorized_by: string
          charge: number | null
          created_at: string
          creation_transaction_id: string
          credit_amount: number | null
          credit_utr: string | null
          evidence_source: string | null
          expires_at: string
          gst: number | null
          masked_account: string | null
          masked_ifsc: string | null
          masked_name: string | null
          payment_link: string | null
          reconciled_at: string | null
          reference_id: string
          remitter_envelope: Json | null
          singleton: boolean
          transaction_id: string | null
          transaction_status: string | null
          updated_at: string
          valid_from: string
          window_kind: string
        }
        ComputedFields: never
        Insert: {
          authorized_by: string
          charge?: number | null
          created_at?: string
          creation_transaction_id: string
          credit_amount?: number | null
          credit_utr?: string | null
          evidence_source?: string | null
          expires_at: string
          gst?: number | null
          masked_account?: string | null
          masked_ifsc?: string | null
          masked_name?: string | null
          payment_link?: string | null
          reconciled_at?: string | null
          reference_id: string
          remitter_envelope?: Json | null
          singleton?: boolean
          transaction_id?: string | null
          transaction_status?: string | null
          updated_at?: string
          valid_from: string
          window_kind?: string
        }
        Update: {
          authorized_by?: string
          charge?: number | null
          created_at?: string
          creation_transaction_id?: string
          credit_amount?: number | null
          credit_utr?: string | null
          evidence_source?: string | null
          expires_at?: string
          gst?: number | null
          masked_account?: string | null
          masked_ifsc?: string | null
          masked_name?: string | null
          payment_link?: string | null
          reconciled_at?: string | null
          reference_id?: string
          remitter_envelope?: Json | null
          singleton?: boolean
          transaction_id?: string | null
          transaction_status?: string | null
          updated_at?: string
          valid_from?: string
          window_kind?: string
        }
        Relationships: []
      }
      callback_requests: {
        Row: {
          best_time: string | null
          created_at: string
          id: string
          ip: string | null
          name: string
          notes: string | null
          phone: string
          status: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          best_time?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          name: string
          notes?: string | null
          phone: string
          status?: string
          user_agent?: string | null
        }
        Update: {
          best_time?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          name?: string
          notes?: string | null
          phone?: string
          status?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      cashfree_balance_snapshots: {
        Row: {
          available_paise: number
          created_at: string
          id: number
          in_flight_paise: number
          source: string
        }
        ComputedFields: never
        Insert: {
          available_paise: number
          created_at?: string
          id?: number
          in_flight_paise: number
          source: string
        }
        Update: {
          available_paise?: number
          created_at?: string
          id?: number
          in_flight_paise?: number
          source?: string
        }
        Relationships: []
      }
      cashfree_instant_entitlements: {
        Row: {
          booking_id: string
          created_at: string
          earning_id: string
          payout_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          earning_id: string
          payout_id: string
          worker_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          earning_id?: string
          payout_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cashfree_instant_entitlements_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cashfree_instant_entitlements_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: true
            referencedRelation: "worker_earnings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cashfree_instant_entitlements_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cashfree_instant_entitlements_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cashfree_instant_entitlements_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      closing_otp_attempt_log: {
        Row: {
          admin_uid: string | null
          booking_id: string
          created_at: string
          id: number
          outcome: string
          reason: string | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_uid?: string | null
          booking_id: string
          created_at?: string
          id?: number
          outcome: string
          reason?: string | null
          worker_id?: string | null
        }
        Update: {
          admin_uid?: string | null
          booking_id?: string
          created_at?: string
          id?: number
          outcome?: string
          reason?: string | null
          worker_id?: string | null
        }
        Relationships: []
      }
      closing_otp_attempts: {
        Row: {
          booking_id: string
          failed_count: number
          last_attempt_at: string | null
          lifetime_failed_count: number
          lifetime_locked_at: string | null
          locked_until: string | null
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          failed_count?: number
          last_attempt_at?: string | null
          lifetime_failed_count?: number
          lifetime_locked_at?: string | null
          locked_until?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          booking_id?: string
          failed_count?: number
          last_attempt_at?: string | null
          lifetime_failed_count?: number
          lifetime_locked_at?: string | null
          locked_until?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "closing_otp_attempts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      communities: {
        Row: {
          center_lat: number | null
          center_lng: number | null
          city: string | null
          community_type: string
          created_at: string
          flat_format: string | null
          id: string
          is_active: boolean
          name: string
          platform_fee_percent: number
          radius_m: number | null
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          center_lat?: number | null
          center_lng?: number | null
          city?: string | null
          community_type?: string
          created_at?: string
          flat_format?: string | null
          id?: string
          is_active?: boolean
          name: string
          platform_fee_percent?: number
          radius_m?: number | null
          updated_at?: string
          value: string
        }
        Update: {
          center_lat?: number | null
          center_lng?: number | null
          city?: string | null
          community_type?: string
          created_at?: string
          flat_format?: string | null
          id?: string
          is_active?: boolean
          name?: string
          platform_fee_percent?: number
          radius_m?: number | null
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      contact_leads: {
        Row: {
          created_at: string | null
          email: string
          id: string
          message: string
          name: string
          phone: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          id?: string
          message: string
          name: string
          phone: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          message?: string
          name?: string
          phone?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      cook_pricing_settings: {
        Row: {
          base_price_inr: number
          community: string
          non_veg_extra_inr: number
          per_extra_person_inr: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_price_inr?: number
          community?: string
          non_veg_extra_inr?: number
          per_extra_person_inr?: number
          updated_at?: string
        }
        Update: {
          base_price_inr?: number
          community?: string
          non_veg_extra_inr?: number
          per_extra_person_inr?: number
          updated_at?: string
        }
        Relationships: []
      }
      device_tokens: {
        Row: {
          created_at: string | null
          platform: string
          token: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          platform: string
          token: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          platform?: string
          token?: string
          user_id?: string | null
        }
        Relationships: []
      }
      dish_intensity_pricing: {
        Row: {
          community: string
          description: string
          extra_inr: number
          id: string
          intensity: string
          label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          community?: string
          description?: string
          extra_inr?: number
          id?: string
          intensity: string
          label?: string
          updated_at?: string
        }
        Update: {
          community?: string
          description?: string
          extra_inr?: number
          id?: string
          intensity?: string
          label?: string
          updated_at?: string
        }
        Relationships: []
      }
      dispatch_config: {
        Row: {
          booking_type: string
          community: string
          created_at: string
          dispatch_cooldown_seconds: number
          first_batch_size: number
          id: string
          instant_expiry_minutes: number
          is_active: boolean
          max_consecutive_timeouts: number
          max_dispatch_attempts: number
          max_total_requests: number
          max_wait_for_worker_minutes: number
          no_ack_fallback_enabled: boolean
          no_ack_fallback_seconds: number
          retry_batch_size: number
          service_type: string
          updated_at: string
          worker_ttl_seconds: number
        }
        ComputedFields: never
        Insert: {
          booking_type?: string
          community?: string
          created_at?: string
          dispatch_cooldown_seconds?: number
          first_batch_size?: number
          id?: string
          instant_expiry_minutes?: number
          is_active?: boolean
          max_consecutive_timeouts?: number
          max_dispatch_attempts?: number
          max_total_requests?: number
          max_wait_for_worker_minutes?: number
          no_ack_fallback_enabled?: boolean
          no_ack_fallback_seconds?: number
          retry_batch_size?: number
          service_type?: string
          updated_at?: string
          worker_ttl_seconds?: number
        }
        Update: {
          booking_type?: string
          community?: string
          created_at?: string
          dispatch_cooldown_seconds?: number
          first_batch_size?: number
          id?: string
          instant_expiry_minutes?: number
          is_active?: boolean
          max_consecutive_timeouts?: number
          max_dispatch_attempts?: number
          max_total_requests?: number
          max_wait_for_worker_minutes?: number
          no_ack_fallback_enabled?: boolean
          no_ack_fallback_seconds?: number
          retry_batch_size?: number
          service_type?: string
          updated_at?: string
          worker_ttl_seconds?: number
        }
        Relationships: []
      }
      dispatch_health: {
        Row: {
          checked_at: string
          checks: NonNullable<Json>
          deployed_version: string | null
          drift: boolean
          errors: NonNullable<Json>
          expected_version: string | null
          id: string
          last_failure_at: string | null
          last_success_at: string | null
          latency_ms: number | null
          ok: boolean
          queue_length: number | null
          requests_last_minute: number | null
          stale_pending: number | null
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          checks?: NonNullable<Json>
          deployed_version?: string | null
          drift?: boolean
          errors?: NonNullable<Json>
          expected_version?: string | null
          id?: string
          last_failure_at?: string | null
          last_success_at?: string | null
          latency_ms?: number | null
          ok: boolean
          queue_length?: number | null
          requests_last_minute?: number | null
          stale_pending?: number | null
        }
        Update: {
          checked_at?: string
          checks?: NonNullable<Json>
          deployed_version?: string | null
          drift?: boolean
          errors?: NonNullable<Json>
          expected_version?: string | null
          id?: string
          last_failure_at?: string | null
          last_success_at?: string | null
          latency_ms?: number | null
          ok?: boolean
          queue_length?: number | null
          requests_last_minute?: number | null
          stale_pending?: number | null
        }
        Relationships: []
      }
      dispatch_nudge_flag_audit: {
        Row: {
          admin_id: string
          created_at: string
          id: number
          new_enabled: boolean
          nudge: string
          old_enabled: boolean | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          created_at?: string
          id?: number
          new_enabled: boolean
          nudge: string
          old_enabled?: boolean | null
          reason: string
        }
        Update: {
          admin_id?: string
          created_at?: string
          id?: number
          new_enabled?: boolean
          nudge?: string
          old_enabled?: boolean | null
          reason?: string
        }
        Relationships: []
      }
      dispatch_nudge_flags: {
        Row: {
          enabled: boolean
          nudge: string
          reason: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          nudge: string
          reason?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          nudge?: string
          reason?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      dispatch_offer_ledger: {
        Row: {
          attempt_key: string
          booking_id: string
          id: number
          offered_at: string
          request_id: string
          route: string
          wave_number: number | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempt_key: string
          booking_id: string
          id?: number
          offered_at?: string
          request_id: string
          route?: string
          wave_number?: number | null
          worker_id?: string | null
        }
        Update: {
          attempt_key?: string
          booking_id?: string
          id?: number
          offered_at?: string
          request_id?: string
          route?: string
          wave_number?: number | null
          worker_id?: string | null
        }
        Relationships: []
      }
      dispatch_reachability_audit: {
        Row: {
          ack_status: string | null
          app_version: string | null
          attempted_at: string
          booking_id: string | null
          eligible_after: boolean | null
          eligible_before: boolean | null
          extra: Json | null
          fcm_status: string | null
          heartbeat_age_s: number | null
          id: string
          is_available: boolean | null
          is_busy: boolean | null
          pool_type: string | null
          reason_dropped: string | null
          suppressed_until: string | null
          suppression_active: boolean | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          ack_status?: string | null
          app_version?: string | null
          attempted_at?: string
          booking_id?: string | null
          eligible_after?: boolean | null
          eligible_before?: boolean | null
          extra?: Json | null
          fcm_status?: string | null
          heartbeat_age_s?: number | null
          id?: string
          is_available?: boolean | null
          is_busy?: boolean | null
          pool_type?: string | null
          reason_dropped?: string | null
          suppressed_until?: string | null
          suppression_active?: boolean | null
          worker_id?: string | null
        }
        Update: {
          ack_status?: string | null
          app_version?: string | null
          attempted_at?: string
          booking_id?: string | null
          eligible_after?: boolean | null
          eligible_before?: boolean | null
          extra?: Json | null
          fcm_status?: string | null
          heartbeat_age_s?: number | null
          id?: string
          is_available?: boolean | null
          is_busy?: boolean | null
          pool_type?: string | null
          reason_dropped?: string | null
          suppressed_until?: string | null
          suppression_active?: boolean | null
          worker_id?: string | null
        }
        Relationships: []
      }
      dispatch_run_workers: {
        Row: {
          created_at: string
          decision: string
          exclusion_reason: string | null
          fcm_result: string | null
          fcm_token_present: boolean | null
          id: string
          predictive_score: number | null
          reachability_tier: string | null
          run_id: string
          worker_id: string
          worker_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decision?: string
          exclusion_reason?: string | null
          fcm_result?: string | null
          fcm_token_present?: boolean | null
          id?: string
          predictive_score?: number | null
          reachability_tier?: string | null
          run_id: string
          worker_id: string
          worker_name?: string | null
        }
        Update: {
          created_at?: string
          decision?: string
          exclusion_reason?: string | null
          fcm_result?: string | null
          fcm_token_present?: boolean | null
          id?: string
          predictive_score?: number | null
          reachability_tier?: string | null
          run_id?: string
          worker_id?: string
          worker_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_run_workers_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "dispatch_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_runs: {
        Row: {
          attempt_number: number
          booking_id: string
          completed_at: string | null
          created_at: string
          error_message: string | null
          id: string
          meta: Json | null
          outcome: string
          started_at: string
          trigger_source: string
          workers_eligible: number
          workers_evaluated: number
          workers_failed: number
          workers_notified: number
          workers_push_ready: number
          workers_selected: number
          workers_skipped: number
        }
        ComputedFields: never
        Insert: {
          attempt_number?: number
          booking_id: string
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          meta?: Json | null
          outcome?: string
          started_at?: string
          trigger_source?: string
          workers_eligible?: number
          workers_evaluated?: number
          workers_failed?: number
          workers_notified?: number
          workers_push_ready?: number
          workers_selected?: number
          workers_skipped?: number
        }
        Update: {
          attempt_number?: number
          booking_id?: string
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          meta?: Json | null
          outcome?: string
          started_at?: string
          trigger_source?: string
          workers_eligible?: number
          workers_evaluated?: number
          workers_failed?: number
          workers_notified?: number
          workers_push_ready?: number
          workers_selected?: number
          workers_skipped?: number
        }
        Relationships: []
      }
      dispatch_self_test_runs: {
        Row: {
          checks: NonNullable<Json>
          function_version: string | null
          id: string
          pass: boolean
          ran_at: string
          run_by: string | null
        }
        ComputedFields: never
        Insert: {
          checks: NonNullable<Json>
          function_version?: string | null
          id?: string
          pass: boolean
          ran_at?: string
          run_by?: string | null
        }
        Update: {
          checks?: NonNullable<Json>
          function_version?: string | null
          id?: string
          pass?: boolean
          ran_at?: string
          run_by?: string | null
        }
        Relationships: []
      }
      dispatch_simulation_logs: {
        Row: {
          accepted_at: string | null
          accepted_worker_id: string | null
          booking_id: string
          candidate_count: number
          created_at: string
          dispatched_at: string
          id: string
          outcome: string
          outcome_at: string | null
          same_top: boolean | null
          top_worker_v2_id: string | null
          top_worker_v2_score: number | null
          top_worker_v3_id: string | null
          top_worker_v3_score: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_worker_id?: string | null
          booking_id: string
          candidate_count?: number
          created_at?: string
          dispatched_at?: string
          id?: string
          outcome?: string
          outcome_at?: string | null
          same_top?: never
          top_worker_v2_id?: string | null
          top_worker_v2_score?: number | null
          top_worker_v3_id?: string | null
          top_worker_v3_score?: number | null
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_worker_id?: string | null
          booking_id?: string
          candidate_count?: number
          created_at?: string
          dispatched_at?: string
          id?: string
          outcome?: string
          outcome_at?: string | null
          same_top?: never
          top_worker_v2_id?: string | null
          top_worker_v2_score?: number | null
          top_worker_v3_id?: string | null
          top_worker_v3_score?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      dynamic_pricing_tiers: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          max_completed: number | null
          min_completed: number
          surcharge_inr: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          max_completed?: number | null
          min_completed: number
          surcharge_inr?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          max_completed?: number | null
          min_completed?: number
          surcharge_inr?: number
          updated_at?: string
        }
        Relationships: []
      }
      events_ingestion: {
        Row: {
          error_count: number | null
          event_time: string | null
          id: string
          new_count: number | null
          notes: string | null
          source: string
          updated_count: number | null
        }
        ComputedFields: never
        Insert: {
          error_count?: number | null
          event_time?: string | null
          id?: string
          new_count?: number | null
          notes?: string | null
          source: string
          updated_count?: number | null
        }
        Update: {
          error_count?: number | null
          event_time?: string | null
          id?: string
          new_count?: number | null
          notes?: string | null
          source?: string
          updated_count?: number | null
        }
        Relationships: []
      }
      expert_schedules: {
        Row: {
          created_at: string | null
          day_of_week: number
          end_time: string
          expert_id: string
          id: string
          is_active: boolean | null
          start_time: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          day_of_week: number
          end_time: string
          expert_id: string
          id?: string
          is_active?: boolean | null
          start_time: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          day_of_week?: number
          end_time?: string
          expert_id?: string
          id?: string
          is_active?: boolean | null
          start_time?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expert_schedules_expert_id_fkey"
            columns: ["expert_id"]
            isOneToOne: false
            referencedRelation: "experts"
            referencedColumns: ["id"]
          },
        ]
      }
      experts: {
        Row: {
          auto_accept_bookings: boolean | null
          availability_status: string | null
          community: string
          created_at: string | null
          email: string
          fcm_token: string | null
          full_name: string
          id: string
          is_active: boolean | null
          is_available: boolean | null
          last_active_at: string | null
          max_concurrent_bookings: number | null
          phone: string
          rating: number | null
          service: string
          total_bookings: number | null
          total_ratings: number | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          auto_accept_bookings?: boolean | null
          availability_status?: string | null
          community: string
          created_at?: string | null
          email: string
          fcm_token?: string | null
          full_name: string
          id?: string
          is_active?: boolean | null
          is_available?: boolean | null
          last_active_at?: string | null
          max_concurrent_bookings?: number | null
          phone: string
          rating?: number | null
          service: string
          total_bookings?: number | null
          total_ratings?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          auto_accept_bookings?: boolean | null
          availability_status?: string | null
          community?: string
          created_at?: string | null
          email?: string
          fcm_token?: string | null
          full_name?: string
          id?: string
          is_active?: boolean | null
          is_available?: boolean | null
          last_active_at?: string | null
          max_concurrent_bookings?: number | null
          phone?: string
          rating?: number | null
          service?: string
          total_bookings?: number | null
          total_ratings?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      faq_feedback: {
        Row: {
          comment: string | null
          created_at: string
          helpful: boolean
          id: string
          question_key: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          helpful: boolean
          id?: string
          question_key: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          helpful?: boolean
          id?: string
          question_key?: string
        }
        Relationships: []
      }
      faqs: {
        Row: {
          answer: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          question: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          question: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          answer?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          question?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      fcm_tokens: {
        Row: {
          app_version: string | null
          last_seen_at: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          last_seen_at?: string
          platform?: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          app_version?: string | null
          last_seen_at?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      feedback: {
        Row: {
          booking_id: string | null
          category: string
          created_at: string
          id: string
          message: string
          rating: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          category: string
          created_at?: string
          id?: string
          message: string
          rating?: number | null
          user_id: string
        }
        Update: {
          booking_id?: string | null
          category?: string
          created_at?: string
          id?: string
          message?: string
          rating?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      flats: {
        Row: {
          building_id: string | null
          community_id: string
          created_at: string | null
          display_name: string | null
          door: number | null
          flat_no: string
          flat_size: string | null
          floor: number | null
          id: string
          tower: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          building_id?: string | null
          community_id: string
          created_at?: string | null
          display_name?: string | null
          door?: number | null
          flat_no: string
          flat_size?: string | null
          floor?: number | null
          id?: string
          tower?: number | null
          updated_at?: string | null
        }
        Update: {
          building_id?: string | null
          community_id?: string
          created_at?: string | null
          display_name?: string | null
          door?: number | null
          flat_no?: string
          flat_size?: string | null
          floor?: number | null
          id?: string
          tower?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flats_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flats_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_offline_settlements: {
        Row: {
          amount_inr: number
          created_at: string
          note: string
          payout_id: string
          prior_status: string
          settled_by: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          created_at?: string
          note: string
          payout_id: string
          prior_status: string
          settled_by: string
        }
        Update: {
          amount_inr?: number
          created_at?: string
          note?: string
          payout_id?: string
          prior_status?: string
          settled_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "historical_offline_settlements_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_provider_status_checks: {
        Row: {
          checked_at: string
          id: number
          payout_id: string
          provider_status: string
          terminal: boolean
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          id?: number
          payout_id: string
          provider_status: string
          terminal: boolean
        }
        Update: {
          checked_at?: string
          id?: number
          payout_id?: string
          provider_status?: string
          terminal?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "historical_provider_status_checks_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_settlement_approvals: {
        Row: {
          amount_inr: number
          approval_reference: string
          bank_last4: string
          booking_id: string
          created_at: string
          earning_id: string
          legacy_payout_id: string | null
          payout_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          approval_reference: string
          bank_last4: string
          booking_id: string
          created_at?: string
          earning_id: string
          legacy_payout_id?: string | null
          payout_id: string
          worker_id: string
        }
        Update: {
          amount_inr?: number
          approval_reference?: string
          bank_last4?: string
          booking_id?: string
          created_at?: string
          earning_id?: string
          legacy_payout_id?: string | null
          payout_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historical_settlement_approvals_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: true
            referencedRelation: "worker_earnings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_settlement_approvals_legacy_payout_id_fkey"
            columns: ["legacy_payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_settlement_approvals_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_settlement_events: {
        Row: {
          admin_id: string | null
          amount_inr: number | null
          created_at: string
          detail: Json | null
          earning_id: string
          event_type: string
          id: number
          payout_id: string | null
          settlement_id: string | null
          transfer_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_id?: string | null
          amount_inr?: number | null
          created_at?: string
          detail?: Json | null
          earning_id: string
          event_type: string
          id?: number
          payout_id?: string | null
          settlement_id?: string | null
          transfer_id?: string | null
        }
        Update: {
          admin_id?: string | null
          amount_inr?: number | null
          created_at?: string
          detail?: Json | null
          earning_id?: string
          event_type?: string
          id?: number
          payout_id?: string | null
          settlement_id?: string | null
          transfer_id?: string | null
        }
        Relationships: []
      }
      historical_settlements: {
        Row: {
          amount_inr: number
          approved_at: string
          approved_by: string
          booking_id: string
          confirmation_text: string
          earning_id: string
          id: string
          last_checked_at: string | null
          last_provider_status: string | null
          payout_id: string
          preflight: NonNullable<Json>
          provider_reference: string | null
          status: string
          transfer_id: string
          updated_at: string
          utr: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          approved_at?: string
          approved_by: string
          booking_id: string
          confirmation_text: string
          earning_id: string
          id?: string
          last_checked_at?: string | null
          last_provider_status?: string | null
          payout_id: string
          preflight: NonNullable<Json>
          provider_reference?: string | null
          status?: string
          transfer_id: string
          updated_at?: string
          utr?: string | null
          worker_id: string
        }
        Update: {
          amount_inr?: number
          approved_at?: string
          approved_by?: string
          booking_id?: string
          confirmation_text?: string
          earning_id?: string
          id?: string
          last_checked_at?: string | null
          last_provider_status?: string | null
          payout_id?: string
          preflight?: NonNullable<Json>
          provider_reference?: string | null
          status?: string
          transfer_id?: string
          updated_at?: string
          utr?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historical_settlements_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: true
            referencedRelation: "historical_settlement_approvals"
            referencedColumns: ["earning_id"]
          },
          {
            foreignKeyName: "historical_settlements_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      hybrid_payout_settings: {
        Row: {
          auto_retry_enabled: boolean
          backlog_auto_processing_enabled: boolean
          bank_execution_enabled: boolean
          daily_settlement_prep_enabled: boolean
          hybrid_mode: string
          id: number
          manual_recording_enabled: boolean
          provider_test_transfer_enabled: boolean
          settlement_cutoff_time: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          auto_retry_enabled?: boolean
          backlog_auto_processing_enabled?: boolean
          bank_execution_enabled?: boolean
          daily_settlement_prep_enabled?: boolean
          hybrid_mode?: string
          id?: number
          manual_recording_enabled?: boolean
          provider_test_transfer_enabled?: boolean
          settlement_cutoff_time?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          auto_retry_enabled?: boolean
          backlog_auto_processing_enabled?: boolean
          bank_execution_enabled?: boolean
          daily_settlement_prep_enabled?: boolean
          hybrid_mode?: string
          id?: number
          manual_recording_enabled?: boolean
          provider_test_transfer_enabled?: boolean
          settlement_cutoff_time?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      imps_completion_policy: {
        Row: {
          id: number
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          id: number
          starts_at: string
        }
        Update: {
          id?: number
          starts_at?: string
        }
        Relationships: []
      }
      imps_completion_slots: {
        Row: {
          booking_id: string
          earning_id: string
          slot_no: number
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          earning_id: string
          slot_no: number
          worker_id: string
        }
        Update: {
          booking_id?: string
          earning_id?: string
          slot_no?: number
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "imps_completion_slots_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "imps_completion_slots_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: true
            referencedRelation: "worker_earnings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "imps_completion_slots_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "imps_completion_slots_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      imps_counted_transfers: {
        Row: {
          counted_at: string
          payout_id: string
          reversed_at: string | null
          transfer_ref: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          counted_at?: string
          payout_id: string
          reversed_at?: string | null
          transfer_ref: string
          worker_id: string
        }
        Update: {
          counted_at?: string
          payout_id?: string
          reversed_at?: string | null
          transfer_ref?: string
          worker_id?: string
        }
        Relationships: []
      }
      imps_daily_execution_slots: {
        Row: {
          cycle_date: string
          payout_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          cycle_date: string
          payout_id: string
          worker_id: string
        }
        Update: {
          cycle_date?: string
          payout_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "imps_daily_execution_slots_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "imps_daily_execution_slots_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "imps_daily_execution_slots_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_test_payouts: {
        Row: {
          account_holder: string | null
          amount_inr: number
          authorised_reference: string
          bank_last4: string
          beneficiary_id: string
          claimed_at: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          created_by: string
          id: string
          one_shot: boolean
          payout_id: string
          transfer_id: string | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          account_holder?: string | null
          amount_inr: number
          authorised_reference?: string
          bank_last4: string
          beneficiary_id: string
          claimed_at?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by: string
          id?: string
          one_shot?: boolean
          payout_id: string
          transfer_id?: string | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          account_holder?: string | null
          amount_inr?: number
          authorised_reference?: string
          bank_last4?: string
          beneficiary_id?: string
          claimed_at?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string
          id?: string
          one_shot?: boolean
          payout_id?: string
          transfer_id?: string | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "internal_test_payouts_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_inr: number
          booking_id: string
          created_at: string
          generated_by: string | null
          id: string
          invoice_no: string
          invoice_type: string
          payload: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_inr?: number
          booking_id: string
          created_at?: string
          generated_by?: string | null
          id?: string
          invoice_no: string
          invoice_type: string
          payload?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          amount_inr?: number
          booking_id?: string
          created_at?: string
          generated_by?: string | null
          id?: string
          invoice_no?: string
          invoice_type?: string
          payload?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      landlord_properties: {
        Row: {
          id: string
          landlord_id: string
          property_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          landlord_id: string
          property_id: string
        }
        Update: {
          id?: string
          landlord_id?: string
          property_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "landlord_properties_landlord_id_fkey"
            columns: ["landlord_id"]
            isOneToOne: false
            referencedRelation: "landlords"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "landlord_properties_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      landlords: {
        Row: {
          company_name: string | null
          created_at: string | null
          gstin: string | null
          id: string
          note: string | null
          profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_name?: string | null
          created_at?: string | null
          gstin?: string | null
          id?: string
          note?: string | null
          profile_id?: string | null
        }
        Update: {
          company_name?: string | null
          created_at?: string | null
          gstin?: string | null
          id?: string
          note?: string | null
          profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "landlords_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          created_at: string
          email: string | null
          id: string
          message: string | null
          name: string
          phone: string | null
          source: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          message?: string | null
          name: string
          phone?: string | null
          source?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          message?: string | null
          name?: string
          phone?: string | null
          source?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      leases: {
        Row: {
          created_at: string | null
          end_date: string | null
          file_url: string | null
          id: string
          notice_period_days: number | null
          property_id: string
          start_date: string
          status: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          end_date?: string | null
          file_url?: string | null
          id?: string
          notice_period_days?: number | null
          property_id: string
          start_date: string
          status?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string | null
          end_date?: string | null
          file_url?: string | null
          id?: string
          notice_period_days?: number | null
          property_id?: string
          start_date?: string
          status?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leases_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      listings: {
        Row: {
          address_raw: string | null
          amenities: Json | null
          bathrooms: number | null
          bedrooms: number | null
          bhk: number | null
          carpet_sqft: number | null
          city: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string | null
          deposit_amount_inr: number | null
          description: string | null
          first_seen_at: string | null
          floor_no: number | null
          furnishing: string | null
          id: string
          images: Json | null
          last_seen_at: string | null
          lat: number | null
          listing_date: string | null
          locality: string | null
          lon: number | null
          maintenance_inr: number | null
          parking: boolean | null
          pets_allowed: boolean | null
          pincode: string | null
          quality_score: number | null
          rent_amount_inr: number | null
          source: string
          source_url: string
          status: string | null
          super_builtup_sqft: number | null
          title: string | null
          total_floors: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          address_raw?: string | null
          amenities?: Json | null
          bathrooms?: number | null
          bedrooms?: number | null
          bhk?: number | null
          carpet_sqft?: number | null
          city?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string | null
          deposit_amount_inr?: number | null
          description?: string | null
          first_seen_at?: string | null
          floor_no?: number | null
          furnishing?: string | null
          id?: string
          images?: Json | null
          last_seen_at?: string | null
          lat?: number | null
          listing_date?: string | null
          locality?: string | null
          lon?: number | null
          maintenance_inr?: number | null
          parking?: boolean | null
          pets_allowed?: boolean | null
          pincode?: string | null
          quality_score?: number | null
          rent_amount_inr?: number | null
          source: string
          source_url: string
          status?: string | null
          super_builtup_sqft?: number | null
          title?: string | null
          total_floors?: number | null
          updated_at?: string | null
        }
        Update: {
          address_raw?: string | null
          amenities?: Json | null
          bathrooms?: number | null
          bedrooms?: number | null
          bhk?: number | null
          carpet_sqft?: number | null
          city?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string | null
          deposit_amount_inr?: number | null
          description?: string | null
          first_seen_at?: string | null
          floor_no?: number | null
          furnishing?: string | null
          id?: string
          images?: Json | null
          last_seen_at?: string | null
          lat?: number | null
          listing_date?: string | null
          locality?: string | null
          lon?: number | null
          maintenance_inr?: number | null
          parking?: boolean | null
          pets_allowed?: boolean | null
          pincode?: string | null
          quality_score?: number | null
          rent_amount_inr?: number | null
          source?: string
          source_url?: string
          status?: string | null
          super_builtup_sqft?: number | null
          title?: string | null
          total_floors?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      listings_hashes: {
        Row: {
          address_norm_hash: string | null
          created_at: string | null
          id: string
          image_phash: string | null
          listing_id: string | null
          url_hash: string | null
        }
        ComputedFields: never
        Insert: {
          address_norm_hash?: string | null
          created_at?: string | null
          id?: string
          image_phash?: string | null
          listing_id?: string | null
          url_hash?: string | null
        }
        Update: {
          address_norm_hash?: string | null
          created_at?: string | null
          id?: string
          image_phash?: string | null
          listing_id?: string | null
          url_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listings_hashes_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      maid_pricing_tasks: {
        Row: {
          active: boolean
          community: string
          created_at: string
          flat_size: string
          id: number
          price_inr: number
          task: Database["public"]["Enums"]["maid_task"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          community?: string
          created_at?: string
          flat_size: string
          id?: never
          price_inr: number
          task: Database["public"]["Enums"]["maid_task"]
          updated_at?: string
        }
        Update: {
          active?: boolean
          community?: string
          created_at?: string
          flat_size?: string
          id?: never
          price_inr?: number
          task?: Database["public"]["Enums"]["maid_task"]
          updated_at?: string
        }
        Relationships: []
      }
      manual_payout_records: {
        Row: {
          amount_inr: number
          confirmed_at: string | null
          confirmed_by: string | null
          evidence: NonNullable<Json>
          id: string
          method: string
          paid_on: string
          payout_id: string
          recorded_at: string
          recorded_by: string
          rejected_reason: string | null
          status: string
          utr: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          evidence: NonNullable<Json>
          id?: string
          method: string
          paid_on: string
          payout_id: string
          recorded_at?: string
          recorded_by: string
          rejected_reason?: string | null
          status?: string
          utr: string
          worker_id: string
        }
        Update: {
          amount_inr?: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          evidence?: NonNullable<Json>
          id?: string
          method?: string
          paid_on?: string
          payout_id?: string
          recorded_at?: string
          recorded_by?: string
          rejected_reason?: string | null
          status?: string
          utr?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "manual_payout_records_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_delivery_events: {
        Row: {
          booking_id: string | null
          created_at: string
          event_type: string
          id: string
          payload: NonNullable<Json>
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          payload?: NonNullable<Json>
          worker_id?: string | null
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_delivery_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_delivery_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_logs: {
        Row: {
          booking_id: string | null
          created_at: string | null
          delivered_at: string | null
          error_code: string | null
          fcm_message_id: string | null
          fcm_status: string | null
          id: string
          notification_type: string
          opened_at: string | null
          response_action: string | null
          response_at: string | null
          retry_attempt: number | null
          sent_at: string | null
          token_source: string | null
          token_used: string | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string | null
          delivered_at?: string | null
          error_code?: string | null
          fcm_message_id?: string | null
          fcm_status?: string | null
          id?: string
          notification_type: string
          opened_at?: string | null
          response_action?: string | null
          response_at?: string | null
          retry_attempt?: number | null
          sent_at?: string | null
          token_source?: string | null
          token_used?: string | null
          worker_id?: string | null
        }
        Update: {
          booking_id?: string | null
          created_at?: string | null
          delivered_at?: string | null
          error_code?: string | null
          fcm_message_id?: string | null
          fcm_status?: string | null
          id?: string
          notification_type?: string
          opened_at?: string | null
          response_action?: string | null
          response_at?: string | null
          retry_attempt?: number | null
          sent_at?: string | null
          token_source?: string | null
          token_used?: string | null
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_logs_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_queue: {
        Row: {
          body: string
          booking_id: string | null
          created_at: string | null
          data: Json | null
          id: string
          notification_type: string
          sent_at: string | null
          status: string | null
          target_user_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          booking_id?: string | null
          created_at?: string | null
          data?: Json | null
          id?: string
          notification_type: string
          sent_at?: string | null
          status?: string | null
          target_user_id?: string | null
          title: string
        }
        Update: {
          body?: string
          booking_id?: string | null
          created_at?: string | null
          data?: Json | null
          id?: string
          notification_type?: string
          sent_at?: string | null
          status?: string | null
          target_user_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_queue_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_alerts: {
        Row: {
          alert_type: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          message: string
          metadata: Json | null
          recommended_action: string | null
          resolved_at: string | null
          severity: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_type: string
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          message: string
          metadata?: Json | null
          recommended_action?: string | null
          resolved_at?: string | null
          severity?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          alert_type?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          message?: string
          metadata?: Json | null
          recommended_action?: string | null
          resolved_at?: string | null
          severity?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ops_settings: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      orphan_payments: {
        Row: {
          amount_inr: number | null
          created_at: string
          currency: string | null
          id: string
          notes: string | null
          razorpay_order_id: string | null
          razorpay_payment_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
          user_id: string | null
          webhook_payload: Json | null
        }
        ComputedFields: never
        Insert: {
          amount_inr?: number | null
          created_at?: string
          currency?: string | null
          id?: string
          notes?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_id?: string | null
          webhook_payload?: Json | null
        }
        Update: {
          amount_inr?: number | null
          created_at?: string
          currency?: string | null
          id?: string
          notes?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_id?: string | null
          webhook_payload?: Json | null
        }
        Relationships: []
      }
      otp_rate_limits: {
        Row: {
          created_at: string
          id: string
          ip: string | null
          phone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip?: string | null
          phone: string
        }
        Update: {
          created_at?: string
          id?: string
          ip?: string | null
          phone?: string
        }
        Relationships: []
      }
      otp_reminder_events: {
        Row: {
          booking_id: string
          created_at: string
          event_type: string
          id: string
          metadata: Json | null
          user_id: string | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json | null
          user_id?: string | null
          worker_id?: string | null
        }
        Update: {
          booking_id?: string
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json | null
          user_id?: string | null
          worker_id?: string | null
        }
        Relationships: []
      }
      payment_compensation_claims: {
        Row: {
          amount_inr: number
          closed_at: string | null
          created_at: string
          created_by: string | null
          evidence: string | null
          id: string
          method: string
          payment_id: string
          razorpay_refund_id: string | null
          request_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          evidence?: string | null
          id?: string
          method: string
          payment_id: string
          razorpay_refund_id?: string | null
          request_id?: string | null
          status: string
        }
        Update: {
          amount_inr?: number
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          evidence?: string | null
          id?: string
          method?: string
          payment_id?: string
          razorpay_refund_id?: string | null
          request_id?: string | null
          status?: string
        }
        Relationships: []
      }
      payment_intents: {
        Row: {
          amount_inr: number
          booking_data: NonNullable<Json>
          created_at: string
          expires_at: string
          id: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          status: string
          updated_at: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          booking_data: NonNullable<Json>
          created_at?: string
          expires_at?: string
          id?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          amount_inr?: number
          booking_data?: NonNullable<Json>
          created_at?: string
          expires_at?: string
          id?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      payment_wallet_issue_resolutions: {
        Row: {
          assigned_to: string | null
          booking_id: string | null
          created_at: string
          id: string
          internal_notes: string | null
          issue_type: string
          payment_intent_id: string | null
          resolution_status: string
          resolved_at: string | null
          resolved_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          updated_at: string
          user_id: string | null
          wallet_transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          booking_id?: string | null
          created_at?: string
          id?: string
          internal_notes?: string | null
          issue_type: string
          payment_intent_id?: string | null
          resolution_status?: string
          resolved_at?: string | null
          resolved_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
          user_id?: string | null
          wallet_transaction_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          booking_id?: string | null
          created_at?: string
          id?: string
          internal_notes?: string | null
          issue_type?: string
          payment_intent_id?: string | null
          resolution_status?: string
          resolved_at?: string | null
          resolved_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
          user_id?: string | null
          wallet_transaction_id?: string | null
        }
        Relationships: []
      }
      payout_charge_records: {
        Row: {
          actual_fee_paise: number | null
          actual_gst_paise: number | null
          created_at: string
          est_fee_paise: number
          est_gst_paise: number
          payout_id: string
          reconciled_at: string | null
          worker_paise: number
        }
        ComputedFields: never
        Insert: {
          actual_fee_paise?: number | null
          actual_gst_paise?: number | null
          created_at?: string
          est_fee_paise: number
          est_gst_paise: number
          payout_id: string
          reconciled_at?: string | null
          worker_paise: number
        }
        Update: {
          actual_fee_paise?: number | null
          actual_gst_paise?: number | null
          created_at?: string
          est_fee_paise?: number
          est_gst_paise?: number
          payout_id?: string
          reconciled_at?: string | null
          worker_paise?: number
        }
        Relationships: [
          {
            foreignKeyName: "payout_charge_records_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_holds: {
        Row: {
          created_at: string
          earning_id: string
          id: string
          reason: string
          released_at: string | null
          released_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          earning_id: string
          id?: string
          reason: string
          released_at?: string | null
          released_by?: string | null
        }
        Update: {
          created_at?: string
          earning_id?: string
          id?: string
          reason?: string
          released_at?: string | null
          released_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payout_holds_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: false
            referencedRelation: "worker_earnings"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_ledger_events: {
        Row: {
          actor: string | null
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string
          event_type: string
          id: number
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type: string
          event_type: string
          id?: number
        }
        Update: {
          actor?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string
          event_type?: string
          id?: number
        }
        Relationships: []
      }
      payout_notification_templates: {
        Row: {
          body: string
          key: string
          lang: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          key: string
          lang: string
          title: string
        }
        Update: {
          body?: string
          key?: string
          lang?: string
          title?: string
        }
        Relationships: []
      }
      payout_owner_holds: {
        Row: {
          amount_inr: number
          created_at: string
          earning_id: string
          hold_kind: string
          id: string
          reason: string
          recovery_action: string
          released_at: string | null
          released_by: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          created_at?: string
          earning_id: string
          hold_kind: string
          id?: string
          reason: string
          recovery_action: string
          released_at?: string | null
          released_by?: string | null
          worker_id: string
        }
        Update: {
          amount_inr?: number
          created_at?: string
          earning_id?: string
          hold_kind?: string
          id?: string
          reason?: string
          recovery_action?: string
          released_at?: string | null
          released_by?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_owner_holds_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: false
            referencedRelation: "worker_earnings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_owner_holds_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_owner_holds_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_programme_audit: {
        Row: {
          admin_id: string
          created_at: string
          id: number
          new_value: Json | null
          old_value: Json | null
          reason: string
          setting: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          created_at?: string
          id?: number
          new_value?: Json | null
          old_value?: Json | null
          reason: string
          setting: string
        }
        Update: {
          admin_id?: string
          created_at?: string
          id?: number
          new_value?: Json | null
          old_value?: Json | null
          reason?: string
          setting?: string
        }
        Relationships: []
      }
      payout_programme_settings: {
        Row: {
          cashfree_imps_enabled: boolean
          cashfree_transfer_method: string
          collect_worker_upi: boolean
          controlled_armed_at: string | null
          controlled_armed_by: string | null
          controlled_claimed_at: string | null
          controlled_payout_id: string | null
          controlled_sends_remaining: number
          cutoff_at: string
          failed_retry_auto_armed: boolean
          failed_retry_auto_enabled: boolean
          gst_bps: number
          id: number
          imps_fee_paise: number
          instant_limit: number
          low_balance_alert_paise: number
          max_transfer_paise: number
          min_transfer_paise: number
          razorpayx_enabled: boolean
          razorpayx_owner_hold: boolean
          require_bank_beneficiary_for_dispatch: boolean
          rollout_mode: string
          settlement_time_ist: string
          updated_at: string
          updated_by: string | null
          upi_activated_at: string | null
          upi_activated_by: string | null
          upi_bank_approval_ref: string | null
          upi_daily_count: number
          upi_daily_paise: number
          upi_instant_limit: number
          upi_live_enabled: boolean
          upi_max_txn_paise: number
          upi_monthly_count: number
          upi_monthly_paise: number
        }
        ComputedFields: never
        Insert: {
          cashfree_imps_enabled?: boolean
          cashfree_transfer_method?: string
          collect_worker_upi?: boolean
          controlled_armed_at?: string | null
          controlled_armed_by?: string | null
          controlled_claimed_at?: string | null
          controlled_payout_id?: string | null
          controlled_sends_remaining?: number
          cutoff_at?: string
          failed_retry_auto_armed?: boolean
          failed_retry_auto_enabled?: boolean
          gst_bps?: number
          id?: number
          imps_fee_paise?: number
          instant_limit?: number
          low_balance_alert_paise?: number
          max_transfer_paise?: number
          min_transfer_paise?: number
          razorpayx_enabled?: boolean
          razorpayx_owner_hold?: boolean
          require_bank_beneficiary_for_dispatch?: boolean
          rollout_mode?: string
          settlement_time_ist?: string
          updated_at?: string
          updated_by?: string | null
          upi_activated_at?: string | null
          upi_activated_by?: string | null
          upi_bank_approval_ref?: string | null
          upi_daily_count?: number
          upi_daily_paise?: number
          upi_instant_limit?: number
          upi_live_enabled?: boolean
          upi_max_txn_paise?: number
          upi_monthly_count?: number
          upi_monthly_paise?: number
        }
        Update: {
          cashfree_imps_enabled?: boolean
          cashfree_transfer_method?: string
          collect_worker_upi?: boolean
          controlled_armed_at?: string | null
          controlled_armed_by?: string | null
          controlled_claimed_at?: string | null
          controlled_payout_id?: string | null
          controlled_sends_remaining?: number
          cutoff_at?: string
          failed_retry_auto_armed?: boolean
          failed_retry_auto_enabled?: boolean
          gst_bps?: number
          id?: number
          imps_fee_paise?: number
          instant_limit?: number
          low_balance_alert_paise?: number
          max_transfer_paise?: number
          min_transfer_paise?: number
          razorpayx_enabled?: boolean
          razorpayx_owner_hold?: boolean
          require_bank_beneficiary_for_dispatch?: boolean
          rollout_mode?: string
          settlement_time_ist?: string
          updated_at?: string
          updated_by?: string | null
          upi_activated_at?: string | null
          upi_activated_by?: string | null
          upi_bank_approval_ref?: string | null
          upi_daily_count?: number
          upi_daily_paise?: number
          upi_instant_limit?: number
          upi_live_enabled?: boolean
          upi_max_txn_paise?: number
          upi_monthly_count?: number
          upi_monthly_paise?: number
        }
        Relationships: []
      }
      payout_provider_config: {
        Row: {
          active_payout_provider: string
          allow_provider_fallback: boolean
          bank_transfer_provider: string
          cashfree_enabled: boolean
          created_at: string
          id: number
          notes: string | null
          payout_auto_enabled: boolean
          payout_mode_preference: string
          razorpayx_enabled: boolean
          updated_at: string
          updated_by: string | null
          upi_provider: string
        }
        ComputedFields: never
        Insert: {
          active_payout_provider?: string
          allow_provider_fallback?: boolean
          bank_transfer_provider?: string
          cashfree_enabled?: boolean
          created_at?: string
          id?: number
          notes?: string | null
          payout_auto_enabled?: boolean
          payout_mode_preference?: string
          razorpayx_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
          upi_provider?: string
        }
        Update: {
          active_payout_provider?: string
          allow_provider_fallback?: boolean
          bank_transfer_provider?: string
          cashfree_enabled?: boolean
          created_at?: string
          id?: number
          notes?: string | null
          payout_auto_enabled?: boolean
          payout_mode_preference?: string
          razorpayx_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
          upi_provider?: string
        }
        Relationships: []
      }
      payout_recovery_cases: {
        Row: {
          amount_inr: number
          booking_id: string
          created_at: string
          earning_id: string | null
          id: string
          notes: string | null
          owner: string | null
          reason: string
          resolved_at: string | null
          status: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          booking_id: string
          created_at?: string
          earning_id?: string | null
          id?: string
          notes?: string | null
          owner?: string | null
          reason: string
          resolved_at?: string | null
          status?: string
          worker_id: string
        }
        Update: {
          amount_inr?: number
          booking_id?: string
          created_at?: string
          earning_id?: string | null
          id?: string
          notes?: string | null
          owner?: string | null
          reason?: string
          resolved_at?: string | null
          status?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_recovery_cases_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: false
            referencedRelation: "worker_earnings"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_success_notifications: {
        Row: {
          created_at: string
          enqueue_error: string | null
          payout_id: string
          request_id: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enqueue_error?: string | null
          payout_id: string
          request_id?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          enqueue_error?: string | null
          payout_id?: string
          request_id?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_success_notifications_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_v2_allowances: {
        Row: {
          created_at: string
          graduated_at: string | null
          reserved_count: number
          success_count: number
          updated_at: string
          upi_reserved_count: number
          upi_success_count: number
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          graduated_at?: string | null
          reserved_count?: number
          success_count?: number
          updated_at?: string
          upi_reserved_count?: number
          upi_success_count?: number
          worker_id: string
        }
        Update: {
          created_at?: string
          graduated_at?: string | null
          reserved_count?: number
          success_count?: number
          updated_at?: string
          upi_reserved_count?: number
          upi_success_count?: number
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_v2_allowances_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: true
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_v2_allowances_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: true
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_v2_reservations: {
        Row: {
          created_at: string
          earning_id: string
          payout_id: string
          state: string
          transfer_ref: string | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          earning_id: string
          payout_id: string
          state?: string
          transfer_ref?: string | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          created_at?: string
          earning_id?: string
          payout_id?: string
          state?: string
          transfer_ref?: string | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_v2_reservations_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: true
            referencedRelation: "worker_earnings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_v2_reservations_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_v2_reservations_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_v2_reservations_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_webhook_events: {
        Row: {
          created_at: string
          error_message: string | null
          event_key: string | null
          event_type: string | null
          external_payout_id: string | null
          http_status: number | null
          id: string
          payout_id: string | null
          provider: string
          raw_body: Json | null
          raw_headers: Json | null
          signature_valid: boolean | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          event_key?: string | null
          event_type?: string | null
          external_payout_id?: string | null
          http_status?: number | null
          id?: string
          payout_id?: string | null
          provider: string
          raw_body?: Json | null
          raw_headers?: Json | null
          signature_valid?: boolean | null
          status?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_key?: string | null
          event_type?: string | null
          external_payout_id?: string | null
          http_status?: number | null
          id?: string
          payout_id?: string | null
          provider?: string
          raw_body?: Json | null
          raw_headers?: Json | null
          signature_valid?: boolean | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_webhook_events_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_bookings: {
        Row: {
          amount_inr: number
          booking_data: NonNullable<Json>
          booking_id: string | null
          consumed_at: string | null
          created_at: string
          last_checked_at: string | null
          last_error: string | null
          payment_type: string
          razorpay_order_id: string
          request_id: string
          status: string
          user_id: string
          wallet_amount: number | null
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          booking_data: NonNullable<Json>
          booking_id?: string | null
          consumed_at?: string | null
          created_at?: string
          last_checked_at?: string | null
          last_error?: string | null
          payment_type: string
          razorpay_order_id: string
          request_id: string
          status?: string
          user_id: string
          wallet_amount?: number | null
        }
        Update: {
          amount_inr?: number
          booking_data?: NonNullable<Json>
          booking_id?: string | null
          consumed_at?: string | null
          created_at?: string
          last_checked_at?: string | null
          last_error?: string | null
          payment_type?: string
          razorpay_order_id?: string
          request_id?: string
          status?: string
          user_id?: string
          wallet_amount?: number | null
        }
        Relationships: []
      }
      practice_push_attempts: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          outcome: string
          practice_id: string
          token_sha256: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          outcome?: string
          practice_id: string
          token_sha256: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          outcome?: string
          practice_id?: string
          token_sha256?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pricing: {
        Row: {
          active: boolean
          community: string | null
          created_at: string
          effective_from: string | null
          flat_size: string
          id: number
          price_inr: number
          service_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          community?: string | null
          created_at?: string
          effective_from?: string | null
          flat_size: string
          id?: number
          price_inr: number
          service_type: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          community?: string | null
          created_at?: string
          effective_from?: string | null
          flat_size?: string
          id?: number
          price_inr?: number
          service_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      priority_late_start_exemptions: {
        Row: {
          booking_id: string
          created_at: string
          evidence_reference: string
          note: string
          reason: string
          updated_at: string
          verified_by: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          evidence_reference: string
          note: string
          reason: string
          updated_at?: string
          verified_by: string
          worker_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          evidence_reference?: string
          note?: string
          reason?: string
          updated_at?: string
          verified_by?: string
          worker_id?: string
        }
        Relationships: []
      }
      priority_late_start_history: {
        Row: {
          actor_id: string | null
          booking_id: string
          created_at: string
          event_type: string
          id: number
          points_change: number
          reason: string
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          booking_id: string
          created_at?: string
          event_type: string
          id?: never
          points_change: number
          reason: string
          updated_at?: string
          worker_id: string
        }
        Update: {
          actor_id?: string | null
          booking_id?: string
          created_at?: string
          event_type?: string
          id?: never
          points_change?: number
          reason?: string
          updated_at?: string
          worker_id?: string
        }
        Relationships: []
      }
      priority_late_start_penalties: {
        Row: {
          accepted_at: string
          booking_id: string
          created_at: string
          deadline_at: string
          expires_at: string
          points: number
          settings_id: string
          updated_at: string
          verified_at: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at: string
          booking_id: string
          created_at?: string
          deadline_at: string
          expires_at: string
          points: number
          settings_id: string
          updated_at?: string
          verified_at?: string | null
          worker_id: string
        }
        Update: {
          accepted_at?: string
          booking_id?: string
          created_at?: string
          deadline_at?: string
          expires_at?: string
          points?: number
          settings_id?: string
          updated_at?: string
          verified_at?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "priority_late_start_penalties_settings_id_fkey"
            columns: ["settings_id"]
            isOneToOne: false
            referencedRelation: "priority_late_start_settings"
            referencedColumns: ["id"]
          },
        ]
      }
      priority_late_start_settings: {
        Row: {
          created_at: string
          created_by: string | null
          deadline_minutes: number
          deduction_points: number
          enabled: boolean
          enabled_since: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deadline_minutes?: number
          deduction_points?: number
          enabled?: boolean
          enabled_since?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deadline_minutes?: number
          deduction_points?: number
          enabled?: boolean
          enabled_since?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          blocked_at: string | null
          blocked_reason: string | null
          building_id: string | null
          community: string
          community_id: string | null
          completed_bookings_count: number
          created_at: string
          firebase_uid: string | null
          flat_id: string | null
          flat_no: string
          full_name: string
          id: string
          is_admin: boolean
          is_blocked: boolean | null
          is_flat_locked: boolean
          legal_version: string | null
          phone: string
          privacy_accepted_at: string | null
          tos_accepted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_at?: string | null
          blocked_reason?: string | null
          building_id?: string | null
          community: string
          community_id?: string | null
          completed_bookings_count?: number
          created_at?: string
          firebase_uid?: string | null
          flat_id?: string | null
          flat_no: string
          full_name: string
          id?: string
          is_admin?: boolean
          is_blocked?: boolean | null
          is_flat_locked?: boolean
          legal_version?: string | null
          phone: string
          privacy_accepted_at?: string | null
          tos_accepted_at?: string | null
          updated_at?: string
        }
        Update: {
          blocked_at?: string | null
          blocked_reason?: string | null
          building_id?: string | null
          community?: string
          community_id?: string | null
          completed_bookings_count?: number
          created_at?: string
          firebase_uid?: string | null
          flat_id?: string | null
          flat_no?: string
          full_name?: string
          id?: string
          is_admin?: boolean
          is_blocked?: boolean | null
          is_flat_locked?: boolean
          legal_version?: string | null
          phone?: string
          privacy_accepted_at?: string | null
          tos_accepted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_flat_id_fkey"
            columns: ["flat_id"]
            isOneToOne: false
            referencedRelation: "flats"
            referencedColumns: ["id"]
          },
        ]
      }
      properties: {
        Row: {
          address: string | null
          area_sqft: number | null
          city: string | null
          code: string | null
          created_at: string | null
          id: string
          name: string
          photos: Json | null
          pincode: string | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          area_sqft?: number | null
          city?: string | null
          code?: string | null
          created_at?: string | null
          id?: string
          name: string
          photos?: Json | null
          pincode?: string | null
          type?: string | null
        }
        Update: {
          address?: string | null
          area_sqft?: number | null
          city?: string | null
          code?: string | null
          created_at?: string | null
          id?: string
          name?: string
          photos?: Json | null
          pincode?: string | null
          type?: string | null
        }
        Relationships: []
      }
      psv2_audit: {
        Row: {
          action: string
          actor: string | null
          created_at: string
          detail: Json | null
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          created_at?: string
          detail?: Json | null
          id?: never
        }
        Update: {
          action?: string
          actor?: string | null
          created_at?: string
          detail?: Json | null
          id?: never
        }
        Relationships: []
      }
      psv2_config_versions: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          note: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          note?: string | null
          version?: never
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          note?: string | null
          version?: never
        }
        Relationships: []
      }
      psv2_eligible_skips: {
        Row: {
          skipped_eligible_rounds: number
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          skipped_eligible_rounds?: number
          updated_at?: string
          worker_id: string
        }
        Update: {
          skipped_eligible_rounds?: number
          updated_at?: string
          worker_id?: string
        }
        Relationships: []
      }
      psv2_penalties: {
        Row: {
          booking_id: string | null
          created_at: string
          expires_at: string
          id: string
          incident_key: string
          points: number
          reason: string | null
          reverse_reason: string | null
          reversed_at: string | null
          reversed_by: string | null
          source_id: string
          source_type: string
          verified_by: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          expires_at: string
          id?: string
          incident_key: string
          points: number
          reason?: string | null
          reverse_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          source_id: string
          source_type: string
          verified_by?: string | null
          worker_id: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          incident_key?: string
          points?: number
          reason?: string | null
          reverse_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          source_id?: string
          source_type?: string
          verified_by?: string | null
          worker_id?: string
        }
        Relationships: []
      }
      psv2_snapshots: {
        Row: {
          accepted_count: number | null
          completed_count: number | null
          computed_at: string
          config_version: number
          current_score: number | null
          id: number
          ignored_count: number | null
          is_new_worker_label: boolean | null
          neutral_offer_count: number | null
          new_worker_protected: boolean | null
          otp_measured: number | null
          otp_neutral: boolean | null
          otp_on_time: number | null
          p_acceptance: number | null
          p_completed: number | null
          p_otp: number | null
          p_rating: number | null
          penalties: number | null
          performance_score: number | null
          protection_adjustment: number | null
          rating_avg: number | null
          rating_count: number | null
          raw_score: number | null
          rejected_count: number | null
          run_id: string
          total: number | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_count?: number | null
          completed_count?: number | null
          computed_at?: string
          config_version: number
          current_score?: number | null
          id?: never
          ignored_count?: number | null
          is_new_worker_label?: boolean | null
          neutral_offer_count?: number | null
          new_worker_protected?: boolean | null
          otp_measured?: number | null
          otp_neutral?: boolean | null
          otp_on_time?: number | null
          p_acceptance?: number | null
          p_completed?: number | null
          p_otp?: number | null
          p_rating?: number | null
          penalties?: number | null
          performance_score?: number | null
          protection_adjustment?: number | null
          rating_avg?: number | null
          rating_count?: number | null
          raw_score?: number | null
          rejected_count?: number | null
          run_id: string
          total?: number | null
          worker_id: string
        }
        Update: {
          accepted_count?: number | null
          completed_count?: number | null
          computed_at?: string
          config_version?: number
          current_score?: number | null
          id?: never
          ignored_count?: number | null
          is_new_worker_label?: boolean | null
          neutral_offer_count?: number | null
          new_worker_protected?: boolean | null
          otp_measured?: number | null
          otp_neutral?: boolean | null
          otp_on_time?: number | null
          p_acceptance?: number | null
          p_completed?: number | null
          p_otp?: number | null
          p_rating?: number | null
          penalties?: number | null
          performance_score?: number | null
          protection_adjustment?: number | null
          rating_avg?: number | null
          rating_count?: number | null
          raw_score?: number | null
          rejected_count?: number | null
          run_id?: string
          total?: number | null
          worker_id?: string
        }
        Relationships: []
      }
      psv2_state: {
        Row: {
          active_version: number
          dispatch_mode: string
          id: boolean
          integration_ready: boolean
          late_start_mode: string
          otp_component_live: boolean
          score_mode: string
          shadow_enabled: boolean
          shadow_until: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active_version: number
          dispatch_mode?: string
          id?: boolean
          integration_ready?: boolean
          late_start_mode?: string
          otp_component_live?: boolean
          score_mode?: string
          shadow_enabled?: boolean
          shadow_until?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active_version?: number
          dispatch_mode?: string
          id?: boolean
          integration_ready?: boolean
          late_start_mode?: string
          otp_component_live?: boolean
          score_mode?: string
          shadow_enabled?: boolean
          shadow_until?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "psv2_state_active_version_fkey"
            columns: ["active_version"]
            isOneToOne: false
            referencedRelation: "psv2_config_versions"
            referencedColumns: ["version"]
          },
        ]
      }
      pushcut_debug_log: {
        Row: {
          created_at: string
          error: string | null
          http_status: number | null
          id: string
          info: Json | null
          message_id: string | null
          stage: string
          thread_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          http_status?: number | null
          id?: string
          info?: Json | null
          message_id?: string | null
          stage: string
          thread_id?: string | null
        }
        Update: {
          created_at?: string
          error?: string | null
          http_status?: number | null
          id?: string
          info?: Json | null
          message_id?: string | null
          stage?: string
          thread_id?: string | null
        }
        Relationships: []
      }
      rating_reveal_events: {
        Row: {
          booking_id: string
          created_at: string
          event: string
          id: string
          rating: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          event: string
          id?: string
          rating: number
          updated_at?: string
          user_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          event?: string
          id?: string
          rating?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rating_reveal_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      razorpayx_readonly_checks: {
        Row: {
          checked_at: string
          checked_by: string | null
          evidence: Json | null
          executed: string
          failure_reason: string | null
          http_status: number | null
          id: string
          needs_manual: boolean
          payout_id: string
          provider_amount_inr: number | null
          provider_status: string | null
          razorpay_payout_id: string
          reversed: boolean | null
          utr: string | null
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          checked_by?: string | null
          evidence?: Json | null
          executed: string
          failure_reason?: string | null
          http_status?: number | null
          id?: string
          needs_manual: boolean
          payout_id: string
          provider_amount_inr?: number | null
          provider_status?: string | null
          razorpay_payout_id: string
          reversed?: boolean | null
          utr?: string | null
        }
        Update: {
          checked_at?: string
          checked_by?: string | null
          evidence?: Json | null
          executed?: string
          failure_reason?: string | null
          http_status?: number | null
          id?: string
          needs_manual?: boolean
          payout_id?: string
          provider_amount_inr?: number | null
          provider_status?: string | null
          razorpay_payout_id?: string
          reversed?: boolean | null
          utr?: string | null
        }
        Relationships: []
      }
      reel_watch_history: {
        Row: {
          first_viewed_at: string
          last_viewed_at: string
          reel_id: string
          user_id: string
          visible_duration_ms: number
          watched_at: string | null
        }
        ComputedFields: never
        Insert: {
          first_viewed_at?: string
          last_viewed_at?: string
          reel_id: string
          user_id: string
          visible_duration_ms?: number
          watched_at?: string | null
        }
        Update: {
          first_viewed_at?: string
          last_viewed_at?: string
          reel_id?: string
          user_id?: string
          visible_duration_ms?: number
          watched_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reel_watch_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reels_catalog: {
        Row: {
          category: string
          created_at: string
          display_order: number
          id: string
          instagram_url: string
          is_enabled: boolean
          published_at: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          display_order: number
          id?: string
          instagram_url: string
          is_enabled?: boolean
          published_at?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          display_order?: number
          id?: string
          instagram_url?: string
          is_enabled?: boolean
          published_at?: string | null
        }
        Relationships: []
      }
      rent_invoices: {
        Row: {
          amount: number
          created_at: string | null
          due_date: string
          id: string
          lease_id: string | null
          notes: string | null
          paid_on: string | null
          payment_ref: string | null
          period_end: string
          period_start: string
          property_id: string
          status: Database["public"]["Enums"]["payment_status"]
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string | null
          due_date: string
          id?: string
          lease_id?: string | null
          notes?: string | null
          paid_on?: string | null
          payment_ref?: string | null
          period_end: string
          period_start: string
          property_id: string
          status?: Database["public"]["Enums"]["payment_status"]
          tenant_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          due_date?: string
          id?: string
          lease_id?: string | null
          notes?: string | null
          paid_on?: string | null
          payment_ref?: string | null
          period_end?: string
          period_start?: string
          property_id?: string
          status?: Database["public"]["Enums"]["payment_status"]
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rent_invoices_lease_id_fkey"
            columns: ["lease_id"]
            isOneToOne: false
            referencedRelation: "leases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rent_invoices_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rent_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rtc_calls: {
        Row: {
          booking_id: string
          callee_id: string
          callee_token: string | null
          caller_id: string
          caller_token: string | null
          created_at: string
          duration_sec: number | null
          ended_at: string | null
          id: string
          room_id: string
          started_at: string | null
          status: string
          updated_at: string
          vendor: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          callee_id: string
          callee_token?: string | null
          caller_id: string
          caller_token?: string | null
          created_at?: string
          duration_sec?: number | null
          ended_at?: string | null
          id?: string
          room_id: string
          started_at?: string | null
          status?: string
          updated_at?: string
          vendor?: string
        }
        Update: {
          booking_id?: string
          callee_id?: string
          callee_token?: string | null
          caller_id?: string
          caller_token?: string | null
          created_at?: string
          duration_sec?: number | null
          ended_at?: string | null
          id?: string
          room_id?: string
          started_at?: string | null
          status?: string
          updated_at?: string
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "rtc_calls_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      search_queries: {
        Row: {
          bhk: number | null
          city: string | null
          created_at: string | null
          email_alerts: boolean | null
          furnishing: string | null
          has_parking: boolean | null
          id: string
          last_sent_at: string | null
          locality: string[] | null
          max_distance_m: number | null
          max_rent: number | null
          min_rent: number | null
          pets_allowed: boolean | null
          schedule: string | null
          telegram_alerts: boolean | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          bhk?: number | null
          city?: string | null
          created_at?: string | null
          email_alerts?: boolean | null
          furnishing?: string | null
          has_parking?: boolean | null
          id?: string
          last_sent_at?: string | null
          locality?: string[] | null
          max_distance_m?: number | null
          max_rent?: number | null
          min_rent?: number | null
          pets_allowed?: boolean | null
          schedule?: string | null
          telegram_alerts?: boolean | null
          user_id?: string | null
        }
        Update: {
          bhk?: number | null
          city?: string | null
          created_at?: string | null
          email_alerts?: boolean | null
          furnishing?: string | null
          has_parking?: boolean | null
          id?: string
          last_sent_at?: string | null
          locality?: string[] | null
          max_distance_m?: number | null
          max_rent?: number | null
          min_rent?: number | null
          pets_allowed?: boolean | null
          schedule?: string | null
          telegram_alerts?: boolean | null
          user_id?: string | null
        }
        Relationships: []
      }
      service_area_requests: {
        Row: {
          created_at: string
          id: string
          normalized_area: string | null
          notes: string | null
          phone: string | null
          pincode: string | null
          profile_id: string | null
          requested_area: string
          search_text: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          normalized_area?: string | null
          notes?: string | null
          phone?: string | null
          pincode?: string | null
          profile_id?: string | null
          requested_area: string
          search_text?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          normalized_area?: string | null
          notes?: string | null
          phone?: string | null
          pincode?: string | null
          profile_id?: string | null
          requested_area?: string
          search_text?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_area_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_request_audit: {
        Row: {
          admin_id: string | null
          changed_at: string
          id: string
          new_notes: string | null
          new_status: string | null
          old_notes: string | null
          old_status: string | null
          service_request_id: string
        }
        ComputedFields: never
        Insert: {
          admin_id?: string | null
          changed_at?: string
          id?: string
          new_notes?: string | null
          new_status?: string | null
          old_notes?: string | null
          old_status?: string | null
          service_request_id: string
        }
        Update: {
          admin_id?: string | null
          changed_at?: string
          id?: string
          new_notes?: string | null
          new_status?: string | null
          old_notes?: string | null
          old_status?: string | null
          service_request_id?: string
        }
        Relationships: []
      }
      service_requests: {
        Row: {
          admin_notes: string | null
          client_request_id: string
          community: string | null
          created_at: string
          custom_request: string | null
          customer_name: string | null
          flat_no: string | null
          id: string
          phone: string | null
          profile_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          services: string[]
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          client_request_id: string
          community?: string | null
          created_at?: string
          custom_request?: string | null
          customer_name?: string | null
          flat_no?: string | null
          id?: string
          phone?: string | null
          profile_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          services: string[]
          status?: string
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          client_request_id?: string
          community?: string | null
          created_at?: string
          custom_request?: string | null
          customer_name?: string | null
          flat_no?: string | null
          id?: string
          phone?: string | null
          profile_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          services?: string[]
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          created_at: string | null
          id: string
          label: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id: string
          label: string
        }
        Update: {
          created_at?: string | null
          id?: string
          label?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          auto_cancel_minutes: number
          cleaning_enabled: boolean
          cook_enabled: boolean
          id: number
          maid_enabled: boolean
          operating_end_time: string
          operating_start_time: string
          scheduled_dispatch_minutes: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          auto_cancel_minutes?: number
          cleaning_enabled?: boolean
          cook_enabled?: boolean
          id?: number
          maid_enabled?: boolean
          operating_end_time?: string
          operating_start_time?: string
          scheduled_dispatch_minutes?: number
          updated_at?: string | null
        }
        Update: {
          auto_cancel_minutes?: number
          cleaning_enabled?: boolean
          cook_enabled?: boolean
          id?: number
          maid_enabled?: boolean
          operating_end_time?: string
          operating_start_time?: string
          scheduled_dispatch_minutes?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      settlement_batches: {
        Row: {
          batch_date: string
          created_at: string
          cutoff_at: string
          earning_count: number
          id: string
          prepared_at: string | null
          run_count: number
          status: string
          total_inr: number
          updated_at: string
          worker_count: number
        }
        ComputedFields: never
        Insert: {
          batch_date: string
          created_at?: string
          cutoff_at: string
          earning_count?: number
          id?: string
          prepared_at?: string | null
          run_count?: number
          status?: string
          total_inr?: number
          updated_at?: string
          worker_count?: number
        }
        Update: {
          batch_date?: string
          created_at?: string
          cutoff_at?: string
          earning_count?: number
          id?: string
          prepared_at?: string | null
          run_count?: number
          status?: string
          total_inr?: number
          updated_at?: string
          worker_count?: number
        }
        Relationships: []
      }
      slot_surge_pricing: {
        Row: {
          community_id: string
          id: string
          is_active: boolean
          service_key: string
          slot_period: string
          slot_time: string
          surge_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          id?: string
          is_active?: boolean
          service_key?: string
          slot_period: string
          slot_time: string
          surge_amount?: number
          updated_at?: string
        }
        Update: {
          community_id?: string
          id?: string
          is_active?: boolean
          service_key?: string
          slot_period?: string
          slot_time?: string
          surge_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "slot_surge_pricing_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      start_otp_config: {
        Row: {
          enabled: boolean
          id: boolean
          max_attempts: number
          min_seconds_between_attempts: number
          ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: boolean
          max_attempts?: number
          min_seconds_between_attempts?: number
          ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          id?: boolean
          max_attempts?: number
          min_seconds_between_attempts?: number
          ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      start_otp_releases: {
        Row: {
          booking_id: string
          reason: string | null
          released_at: string
          released_by: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          reason?: string | null
          released_at?: string
          released_by?: string | null
        }
        Update: {
          booking_id?: string
          reason?: string | null
          released_at?: string
          released_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "start_otp_releases_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          created_at: string
          id: string
          message: string
          seen: boolean
          seen_at: string | null
          sender: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          seen?: boolean
          seen_at?: string | null
          sender: string
          thread_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          seen?: boolean
          seen_at?: string | null
          sender?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "support_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      support_pushcut_throttle: {
        Row: {
          last_notified_at: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          last_notified_at?: string
          thread_id: string
        }
        Update: {
          last_notified_at?: string
          thread_id?: string
        }
        Relationships: []
      }
      support_threads: {
        Row: {
          booking_id: string | null
          created_at: string
          id: string
          last_message: string | null
          last_sender: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          id?: string
          last_message?: string | null
          last_sender?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          id?: string
          last_message?: string | null
          last_sender?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_threads_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_threads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      surge_pricing_rules: {
        Row: {
          community: string | null
          created_at: string
          day_of_week: number
          hour: number
          id: string
          is_active: boolean
          multiplier: number
          service_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          community?: string | null
          created_at?: string
          day_of_week: number
          hour: number
          id?: string
          is_active?: boolean
          multiplier?: number
          service_type?: string | null
          updated_at?: string
        }
        Update: {
          community?: string | null
          created_at?: string
          day_of_week?: number
          hour?: number
          id?: string
          is_active?: boolean
          multiplier?: number
          service_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tenants: {
        Row: {
          active: boolean | null
          created_at: string | null
          deposit: number | null
          due_day: number
          email: string | null
          end_date: string | null
          full_name: string
          id: string
          monthly_rent: number
          phone: string | null
          property_id: string
          start_date: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          created_at?: string | null
          deposit?: number | null
          due_day?: number
          email?: string | null
          end_date?: string | null
          full_name: string
          id?: string
          monthly_rent?: number
          phone?: string | null
          property_id: string
          start_date?: string | null
        }
        Update: {
          active?: boolean | null
          created_at?: string | null
          deposit?: number | null
          due_day?: number
          email?: string | null
          end_date?: string | null
          full_name?: string
          id?: string
          monthly_rent?: number
          phone?: string | null
          property_id?: string
          start_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenants_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          avatar_url: string | null
          community: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          quote: string
          rating: number | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          community?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          quote: string
          rating?: number | null
          sort_order?: number
        }
        Update: {
          avatar_url?: string | null
          community?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          quote?: string
          rating?: number | null
          sort_order?: number
        }
        Relationships: []
      }
      token_repair_events: {
        Row: {
          created_at: string
          detail: Json | null
          event_type: string
          id: string
          new_status: string | null
          previous_status: string | null
          source: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: Json | null
          event_type: string
          id?: string
          new_status?: string | null
          previous_status?: string | null
          source: string
          worker_id: string
        }
        Update: {
          created_at?: string
          detail?: Json | null
          event_type?: string
          id?: string
          new_status?: string | null
          previous_status?: string | null
          source?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "token_repair_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "token_repair_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      upi_payout_reservations: {
        Row: {
          amount_paise: number
          created_at: string
          earning_id: string
          ist_date: string
          payout_id: string
          state: string
          transfer_ref: string | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          created_at?: string
          earning_id: string
          ist_date: string
          payout_id: string
          state?: string
          transfer_ref?: string | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          amount_paise?: number
          created_at?: string
          earning_id?: string
          ist_date?: string
          payout_id?: string
          state?: string
          transfer_ref?: string | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "upi_payout_reservations_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      upi_worker_approvals: {
        Row: {
          approved_at: string
          attempts_used: number
          created_at: string
          max_amount_paise: number
          max_attempts: number
          reason: string
          revoked_at: string | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          attempts_used?: number
          created_at?: string
          max_amount_paise: number
          max_attempts?: number
          reason: string
          revoked_at?: string | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          approved_at?: string
          attempts_used?: number
          created_at?: string
          max_amount_paise?: number
          max_attempts?: number
          reason?: string
          revoked_at?: string | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "upi_worker_approvals_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: true
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upi_worker_approvals_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: true
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_fcm_tokens: {
        Row: {
          app_version: string | null
          created_at: string | null
          device_info: Json | null
          id: string
          last_seen_at: string
          platform: string
          token: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          created_at?: string | null
          device_info?: Json | null
          id?: string
          last_seen_at?: string
          platform?: string
          token: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          app_version?: string | null
          created_at?: string | null
          device_info?: Json | null
          id?: string
          last_seen_at?: string
          platform?: string
          token?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_fcm_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
      user_wallets: {
        Row: {
          balance_inr: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_inr?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance_inr?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string | null
          email: string
          full_name: string
          id: string
          phone: string | null
          profile_image_url: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          full_name: string
          id?: string
          phone?: string | null
          profile_image_url?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          full_name?: string
          id?: string
          phone?: string | null
          profile_image_url?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      vm_addresses: {
        Row: {
          address_line: string
          city: string
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          id: string
          is_default: boolean
          label: string
          landmark: string | null
          pincode: string | null
          state: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address_line: string
          city: string
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          landmark?: string | null
          pincode?: string | null
          state?: string | null
          user_id: string
        }
        Update: {
          address_line?: string
          city?: string
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          landmark?: string | null
          pincode?: string | null
          state?: string | null
          user_id?: string
        }
        Relationships: []
      }
      vm_banners: {
        Row: {
          bg_color: string | null
          created_at: string
          cta_link: string | null
          cta_text: string | null
          display_order: number
          id: string
          is_active: boolean
          subtitle: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          bg_color?: string | null
          created_at?: string
          cta_link?: string | null
          cta_text?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          subtitle?: string | null
          title: string
        }
        Update: {
          bg_color?: string | null
          created_at?: string
          cta_link?: string | null
          cta_text?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          subtitle?: string | null
          title?: string
        }
        Relationships: []
      }
      vm_categories: {
        Row: {
          created_at: string
          display_order: number
          icon: string | null
          id: string
          is_active: boolean
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          display_order?: number
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
        }
        Relationships: []
      }
      vm_order_items: {
        Row: {
          created_at: string
          id: string
          line_total: number
          order_id: string
          price: number
          product_id: string | null
          product_name: string
          quantity: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          line_total: number
          order_id: string
          price: number
          product_id?: string | null
          product_name: string
          quantity: number
          unit: string
        }
        Update: {
          created_at?: string
          id?: string
          line_total?: number
          order_id?: string
          price?: number
          product_id?: string | null
          product_name?: string
          quantity?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "vm_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "vm_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vm_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "vm_products"
            referencedColumns: ["id"]
          },
        ]
      }
      vm_orders: {
        Row: {
          admin_notes: string | null
          business_name: string | null
          created_at: string
          customer_name: string | null
          delivery_address: string
          delivery_notes: string | null
          id: string
          mobile: string | null
          order_number: string
          payment_method: Database["public"]["Enums"]["vm_payment_method"]
          payment_status: string
          status: Database["public"]["Enums"]["vm_order_status"]
          subtotal: number
          total: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          business_name?: string | null
          created_at?: string
          customer_name?: string | null
          delivery_address: string
          delivery_notes?: string | null
          id?: string
          mobile?: string | null
          order_number?: string
          payment_method?: Database["public"]["Enums"]["vm_payment_method"]
          payment_status?: string
          status?: Database["public"]["Enums"]["vm_order_status"]
          subtotal?: number
          total?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          business_name?: string | null
          created_at?: string
          customer_name?: string | null
          delivery_address?: string
          delivery_notes?: string | null
          id?: string
          mobile?: string | null
          order_number?: string
          payment_method?: Database["public"]["Enums"]["vm_payment_method"]
          payment_status?: string
          status?: Database["public"]["Enums"]["vm_order_status"]
          subtotal?: number
          total?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vm_products: {
        Row: {
          category_id: string | null
          created_at: string
          description: string | null
          freshness_note: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_featured: boolean
          is_out_of_stock: boolean
          min_order_qty: number
          name: string
          price: number
          stock: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          freshness_note?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_featured?: boolean
          is_out_of_stock?: boolean
          min_order_qty?: number
          name: string
          price: number
          stock?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          freshness_note?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_featured?: boolean
          is_out_of_stock?: boolean
          min_order_qty?: number
          name?: string
          price?: number
          stock?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vm_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "vm_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      vm_profiles: {
        Row: {
          business_name: string | null
          business_type: Database["public"]["Enums"]["vm_business_type"] | null
          created_at: string
          email: string | null
          full_name: string | null
          gst_number: string | null
          id: string
          internal_remarks: string | null
          is_active: boolean
          mobile: string | null
          notes: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          business_type?: Database["public"]["Enums"]["vm_business_type"] | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          gst_number?: string | null
          id?: string
          internal_remarks?: string | null
          is_active?: boolean
          mobile?: string | null
          notes?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          business_name?: string | null
          business_type?: Database["public"]["Enums"]["vm_business_type"] | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          gst_number?: string | null
          id?: string
          internal_remarks?: string | null
          is_active?: boolean
          mobile?: string | null
          notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vm_settings: {
        Row: {
          business_name: string | null
          contact_phone: string | null
          id: string
          updated_at: string
          welcome_text: string | null
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          contact_phone?: string | null
          id?: string
          updated_at?: string
          welcome_text?: string | null
        }
        Update: {
          business_name?: string | null
          contact_phone?: string | null
          id?: string
          updated_at?: string
          welcome_text?: string | null
        }
        Relationships: []
      }
      voice_calls: {
        Row: {
          agora_channel: string
          booking_id: string
          created_at: string | null
          customer_id: string
          ended_at: string | null
          id: string
          started_at: string | null
          status: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          agora_channel: string
          booking_id: string
          created_at?: string | null
          customer_id: string
          ended_at?: string | null
          id?: string
          started_at?: string | null
          status?: string | null
          worker_id: string
        }
        Update: {
          agora_channel?: string
          booking_id?: string
          created_at?: string | null
          customer_id?: string
          ended_at?: string | null
          id?: string
          started_at?: string | null
          status?: string | null
          worker_id?: string
        }
        Relationships: []
      }
      voice_conversations: {
        Row: {
          created_at: string
          ended_at: string | null
          id: string
          language: string | null
          started_at: string
          turn_count: number
          user_id: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          id?: string
          language?: string | null
          started_at?: string
          turn_count?: number
          user_id: string
          worker_id?: string | null
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          id?: string
          language?: string | null
          started_at?: string
          turn_count?: number
          user_id?: string
          worker_id?: string | null
        }
        Relationships: []
      }
      voice_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          payload: Json | null
          user_id: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          payload?: Json | null
          user_id: string
          worker_id?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          payload?: Json | null
          user_id?: string
          worker_id?: string | null
        }
        Relationships: []
      }
      voice_messages: {
        Row: {
          content: string | null
          conversation_id: string
          created_at: string
          id: string
          language: string | null
          role: string
          tool_calls: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          language?: string | null
          role: string
          tool_calls?: Json | null
          user_id: string
        }
        Update: {
          content?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          language?: string | null
          role?: string
          tool_calls?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "voice_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      vr_results: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: number
          label: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          id?: number
          label: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: number
          label?: string
        }
        Relationships: []
      }
      wallet_booking_requests: {
        Row: {
          amount_inr: number
          booking_payload: NonNullable<Json>
          created_at: string
          customer_id: string
          request_id: string
          result: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          booking_payload: NonNullable<Json>
          created_at?: string
          customer_id: string
          request_id: string
          result?: Json | null
          updated_at?: string
        }
        Update: {
          amount_inr?: number
          booking_payload?: NonNullable<Json>
          created_at?: string
          customer_id?: string
          request_id?: string
          result?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount_inr: number
          booking_id: string | null
          created_at: string
          id: string
          performed_by: string | null
          reason: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          booking_id?: string | null
          created_at?: string
          id?: string
          performed_by?: string | null
          reason?: string | null
          type: string
          user_id: string
        }
        Update: {
          amount_inr?: number
          booking_id?: string | null
          created_at?: string
          id?: string
          performed_by?: string | null
          reason?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      web_push_subscriptions: {
        Row: {
          auth: string
          created_at: string | null
          endpoint: string
          p256dh: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string | null
          endpoint: string
          p256dh: string
          user_id?: string | null
        }
        Update: {
          auth?: string
          created_at?: string | null
          endpoint?: string
          p256dh?: string
          user_id?: string | null
        }
        Relationships: []
      }
      worker_app_events: {
        Row: {
          app_version: string | null
          build_number: number | null
          created_at: string
          detail: string | null
          event: string
          id: string
          occurred_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          build_number?: number | null
          created_at?: string
          detail?: string | null
          event: string
          id?: string
          occurred_at: string
          worker_id: string
        }
        Update: {
          app_version?: string | null
          build_number?: number | null
          created_at?: string
          detail?: string | null
          event?: string
          id?: string
          occurred_at?: string
          worker_id?: string
        }
        Relationships: []
      }
      worker_app_version_history: {
        Row: {
          changed_at: string
          id: string
          new_build: string | null
          new_version: string | null
          old_build: string | null
          old_version: string | null
          source: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          id?: string
          new_build?: string | null
          new_version?: string | null
          old_build?: string | null
          old_version?: string | null
          source?: string
          worker_id: string
        }
        Update: {
          changed_at?: string
          id?: string
          new_build?: string | null
          new_version?: string | null
          old_build?: string | null
          old_version?: string | null
          source?: string
          worker_id?: string
        }
        Relationships: []
      }
      worker_approval_events: {
        Row: {
          actor_id: string
          created_at: string
          from_status: string | null
          id: string
          reason: string | null
          to_status: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          from_status?: string | null
          id?: string
          reason?: string | null
          to_status: string
          worker_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          from_status?: string | null
          id?: string
          reason?: string | null
          to_status?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_approval_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_approval_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_archive: {
        Row: {
          archived_at: string
          archived_by: string | null
          bank_account_number: string | null
          bank_name: string | null
          cashfree_beneficiary_id: string | null
          communities: string[] | null
          community: string | null
          deletion_reason: string | null
          first_seen_at: string | null
          full_name: string | null
          id: string
          last_seen_at: string | null
          phone: string | null
          razorpay_bank_fund_account_id: string | null
          razorpay_contact_id: string | null
          razorpay_fund_account_id: string | null
          razorpay_vpa_fund_account_id: string | null
          snapshot: Json | null
          upi_id: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string
          archived_by?: string | null
          bank_account_number?: string | null
          bank_name?: string | null
          cashfree_beneficiary_id?: string | null
          communities?: string[] | null
          community?: string | null
          deletion_reason?: string | null
          first_seen_at?: string | null
          full_name?: string | null
          id: string
          last_seen_at?: string | null
          phone?: string | null
          razorpay_bank_fund_account_id?: string | null
          razorpay_contact_id?: string | null
          razorpay_fund_account_id?: string | null
          razorpay_vpa_fund_account_id?: string | null
          snapshot?: Json | null
          upi_id?: string | null
        }
        Update: {
          archived_at?: string
          archived_by?: string | null
          bank_account_number?: string | null
          bank_name?: string | null
          cashfree_beneficiary_id?: string | null
          communities?: string[] | null
          community?: string | null
          deletion_reason?: string | null
          first_seen_at?: string | null
          full_name?: string | null
          id?: string
          last_seen_at?: string | null
          phone?: string | null
          razorpay_bank_fund_account_id?: string | null
          razorpay_contact_id?: string | null
          razorpay_fund_account_id?: string | null
          razorpay_vpa_fund_account_id?: string | null
          snapshot?: Json | null
          upi_id?: string | null
        }
        Relationships: []
      }
      worker_auth_reset_events: {
        Row: {
          actor_id: string
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: string
          operation_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          operation_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          operation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_auth_reset_events_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "worker_auth_reset_operations"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_auth_reset_operations: {
        Row: {
          actor_id: string
          created_at: string
          id: string
          original_phone: string
          previous_active: boolean | null
          previous_available: boolean | null
          reason: string
          state: string
          updated_at: string
          user_id: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          id?: string
          original_phone: string
          previous_active?: boolean | null
          previous_available?: boolean | null
          reason: string
          state?: string
          updated_at?: string
          user_id?: string | null
          worker_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: string
          original_phone?: string
          previous_active?: boolean | null
          previous_available?: boolean | null
          reason?: string
          state?: string
          updated_at?: string
          user_id?: string | null
          worker_id?: string
        }
        Relationships: []
      }
      worker_auth_reset_receipts: {
        Row: {
          created_at: string
          phone_released_at: string
          sessions_revoked_at: string
          user_id: string
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          phone_released_at: string
          sessions_revoked_at: string
          user_id: string
          verified_by?: string | null
        }
        Update: {
          created_at?: string
          phone_released_at?: string
          sessions_revoked_at?: string
          user_id?: string
          verified_by?: string | null
        }
        Relationships: []
      }
      worker_availability: {
        Row: {
          day_of_week: number
          id: string
          slots: string[]
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          day_of_week: number
          id?: string
          slots: string[]
          updated_at?: string
          worker_id: string
        }
        Update: {
          day_of_week?: number
          id?: string
          slots?: string[]
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_availability_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_availability_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_blackouts: {
        Row: {
          date: string
          id: string
          reason: string | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          date: string
          id?: string
          reason?: string | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          date?: string
          id?: string
          reason?: string | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_blackouts_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_blackouts_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_busy_log: {
        Row: {
          booking_id: string | null
          created_at: string
          id: string
          new_value: boolean
          old_value: boolean | null
          source: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          id?: string
          new_value: boolean
          old_value?: boolean | null
          source: string
          worker_id: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          id?: string
          new_value?: boolean
          old_value?: boolean | null
          source?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_busy_log_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_busy_log_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_busy_log_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_contact_access_log: {
        Row: {
          accessed_at: string
          accessed_by: string | null
          booking_id: string | null
          id: string
          ip_address: string | null
        }
        ComputedFields: never
        Insert: {
          accessed_at?: string
          accessed_by?: string | null
          booking_id?: string | null
          id?: string
          ip_address?: string | null
        }
        Update: {
          accessed_at?: string
          accessed_by?: string | null
          booking_id?: string | null
          id?: string
          ip_address?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "worker_contact_access_log_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_deletion_audit: {
        Row: {
          deleted_at: string
          deleted_by: string | null
          deleted_by_email: string | null
          id: string
          month_end: string | null
          month_start: string | null
          reason: string
          snapshot: Json | null
          worker_community: string | null
          worker_id: string
          worker_name: string | null
          worker_phone: string | null
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          deleted_by?: string | null
          deleted_by_email?: string | null
          id?: string
          month_end?: string | null
          month_start?: string | null
          reason?: string
          snapshot?: Json | null
          worker_community?: string | null
          worker_id: string
          worker_name?: string | null
          worker_phone?: string | null
        }
        Update: {
          deleted_at?: string
          deleted_by?: string | null
          deleted_by_email?: string | null
          id?: string
          month_end?: string | null
          month_start?: string | null
          reason?: string
          snapshot?: Json | null
          worker_community?: string | null
          worker_id?: string
          worker_name?: string | null
          worker_phone?: string | null
        }
        Relationships: []
      }
      worker_diagnostic_events: {
        Row: {
          data: NonNullable<Json>
          event_id: string
          id: number
          kind: string
          observed_at: string
          received_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          event_id: string
          id?: number
          kind: string
          observed_at: string
          received_at?: string
          worker_id: string
        }
        Update: {
          data?: NonNullable<Json>
          event_id?: string
          id?: number
          kind?: string
          observed_at?: string
          received_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_diagnostic_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_diagnostic_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_diagnostic_status: {
        Row: {
          app_version: string | null
          last_logout_at: string | null
          network: string | null
          notification_permission: string | null
          observed_at: string
          received_at: string
          session_state: string | null
          slot_state: string | null
          token_registered: boolean | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          last_logout_at?: string | null
          network?: string | null
          notification_permission?: string | null
          observed_at: string
          received_at?: string
          session_state?: string | null
          slot_state?: string | null
          token_registered?: boolean | null
          worker_id: string
        }
        Update: {
          app_version?: string | null
          last_logout_at?: string | null
          network?: string | null
          notification_permission?: string | null
          observed_at?: string
          received_at?: string
          session_state?: string | null
          slot_state?: string | null
          token_registered?: boolean | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_diagnostic_status_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: true
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_diagnostic_status_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: true
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_earnings: {
        Row: {
          booking_id: string
          completed_at: string
          created_at: string
          earning_inr: number
          id: string
          instant_slot_no: number | null
          legacy_payout_id: string | null
          payout_path: string
          platform_fee_inr: number
          programme: string
          service_earning_inr: number
          status: string
          tip_inr: number
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          completed_at: string
          created_at?: string
          earning_inr: number
          id?: string
          instant_slot_no?: number | null
          legacy_payout_id?: string | null
          payout_path: string
          platform_fee_inr?: number
          programme?: string
          service_earning_inr?: number
          status?: string
          tip_inr?: number
          updated_at?: string
          worker_id: string
        }
        Update: {
          booking_id?: string
          completed_at?: string
          created_at?: string
          earning_inr?: number
          id?: string
          instant_slot_no?: number | null
          legacy_payout_id?: string | null
          payout_path?: string
          platform_fee_inr?: number
          programme?: string
          service_earning_inr?: number
          status?: string
          tip_inr?: number
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_earnings_legacy_payout_id_fkey"
            columns: ["legacy_payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_emergency_pause: {
        Row: {
          id: string
          paused_at: string
          paused_by: string | null
          prev_is_available: boolean | null
          reason: string | null
          released_at: string | null
          released_by: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          paused_at?: string
          paused_by?: string | null
          prev_is_available?: boolean | null
          reason?: string | null
          released_at?: string | null
          released_by?: string | null
          worker_id: string
        }
        Update: {
          id?: string
          paused_at?: string
          paused_by?: string | null
          prev_is_available?: boolean | null
          reason?: string | null
          released_at?: string | null
          released_by?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_emergency_pause_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_emergency_pause_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_fault_events: {
        Row: {
          booking_id: string | null
          created_at: string
          id: string
          note: string | null
          reason_code: string
          source: string
          triggered_by: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          reason_code: string
          source: string
          triggered_by?: string | null
          worker_id: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          reason_code?: string
          source?: string
          triggered_by?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_fault_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_fault_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_fault_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_field_guard_events: {
        Row: {
          auth_uid: string | null
          created_at: string
          fields: string[]
          id: number
          mode: string
          op: string
          reverted: boolean
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          auth_uid?: string | null
          created_at?: string
          fields: string[]
          id?: number
          mode: string
          op: string
          reverted: boolean
          worker_id?: string | null
        }
        Update: {
          auth_uid?: string | null
          created_at?: string
          fields?: string[]
          id?: number
          mode?: string
          op?: string
          reverted?: boolean
          worker_id?: string | null
        }
        Relationships: []
      }
      worker_fix_followups: {
        Row: {
          call_outcome: string | null
          created_at: string
          created_by: string | null
          id: string
          next_followup_at: string | null
          ops_note: string | null
          reason_code: string
          resolved_at: string | null
          status: string
          updated_at: string
          updated_by: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          call_outcome?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          next_followup_at?: string | null
          ops_note?: string | null
          reason_code: string
          resolved_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          worker_id: string
        }
        Update: {
          call_outcome?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          next_followup_at?: string | null
          ops_note?: string | null
          reason_code?: string
          resolved_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          worker_id?: string
        }
        Relationships: []
      }
      worker_heartbeats: {
        Row: {
          app_state: string | null
          app_version: string | null
          battery_level: number | null
          heartbeat_at: string
          id: string
          network_type: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          app_state?: string | null
          app_version?: string | null
          battery_level?: number | null
          heartbeat_at?: string
          id?: string
          network_type?: string | null
          worker_id: string
        }
        Update: {
          app_state?: string | null
          app_version?: string | null
          battery_level?: number | null
          heartbeat_at?: string
          id?: string
          network_type?: string | null
          worker_id?: string
        }
        Relationships: []
      }
      worker_imps_progress: {
        Row: {
          graduated_at: string | null
          reserved_count: number
          success_count: number
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          graduated_at?: string | null
          reserved_count?: number
          success_count?: number
          updated_at?: string
          worker_id: string
        }
        Update: {
          graduated_at?: string | null
          reserved_count?: number
          success_count?: number
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_imps_progress_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: true
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_imps_progress_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: true
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_issue_contacts: {
        Row: {
          contacted_at: string
          contacted_by: string | null
          contacted_by_name: string | null
          created_at: string
          id: string
          issue_keys: string[]
          note: string | null
          outcome: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          contacted_at?: string
          contacted_by?: string | null
          contacted_by_name?: string | null
          created_at?: string
          id?: string
          issue_keys?: string[]
          note?: string | null
          outcome?: string | null
          worker_id: string
        }
        Update: {
          contacted_at?: string
          contacted_by?: string | null
          contacted_by_name?: string | null
          created_at?: string
          id?: string
          issue_keys?: string[]
          note?: string | null
          outcome?: string | null
          worker_id?: string
        }
        Relationships: []
      }
      worker_live_steps: {
        Row: {
          booking_id: string
          created_at: string
          device_info: Json | null
          last_step_at: string
          motion_status: string
          step_count: number
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          device_info?: Json | null
          last_step_at?: string
          motion_status?: string
          step_count?: number
          updated_at?: string
          worker_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          device_info?: Json | null
          last_step_at?: string
          motion_status?: string
          step_count?: number
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_live_steps_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_missed_booking_diagnostics: {
        Row: {
          app_state: string | null
          app_version: string | null
          battery_optimized: boolean | null
          booking_id: string | null
          booking_request_id: string | null
          created_at: string
          extra: Json | null
          fcm_token_present: boolean | null
          fcm_token_status: string | null
          id: string
          is_online_toggle: boolean | null
          last_heartbeat_at: string | null
          last_notification_at: string | null
          manufacturer: string | null
          model: string | null
          network_online: boolean | null
          notification_permission: string | null
          overlay_granted: boolean | null
          platform: string | null
          reason: string
          sdk: number | null
          user_id: string | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          app_state?: string | null
          app_version?: string | null
          battery_optimized?: boolean | null
          booking_id?: string | null
          booking_request_id?: string | null
          created_at?: string
          extra?: Json | null
          fcm_token_present?: boolean | null
          fcm_token_status?: string | null
          id?: string
          is_online_toggle?: boolean | null
          last_heartbeat_at?: string | null
          last_notification_at?: string | null
          manufacturer?: string | null
          model?: string | null
          network_online?: boolean | null
          notification_permission?: string | null
          overlay_granted?: boolean | null
          platform?: string | null
          reason: string
          sdk?: number | null
          user_id?: string | null
          worker_id?: string | null
        }
        Update: {
          app_state?: string | null
          app_version?: string | null
          battery_optimized?: boolean | null
          booking_id?: string | null
          booking_request_id?: string | null
          created_at?: string
          extra?: Json | null
          fcm_token_present?: boolean | null
          fcm_token_status?: string | null
          id?: string
          is_online_toggle?: boolean | null
          last_heartbeat_at?: string | null
          last_notification_at?: string | null
          manufacturer?: string | null
          model?: string | null
          network_online?: boolean | null
          notification_permission?: string | null
          overlay_granted?: boolean | null
          platform?: string | null
          reason?: string
          sdk?: number | null
          user_id?: string | null
          worker_id?: string | null
        }
        Relationships: []
      }
      worker_ops_case_events: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          case_id: string
          created_at: string
          event_type: string
          id: string
          message: string | null
          payload: Json | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          case_id: string
          created_at?: string
          event_type: string
          id?: string
          message?: string | null
          payload?: Json | null
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          case_id?: string
          created_at?: string
          event_type?: string
          id?: string
          message?: string | null
          payload?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "worker_ops_case_events_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "worker_ops_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_ops_cases: {
        Row: {
          all_issue_keys: string[]
          assigned_at: string | null
          assigned_to: string | null
          assigned_to_name: string | null
          auto_resolved: boolean
          case_number: number
          category: string | null
          community: string | null
          created_at: string
          downtime_seconds: number | null
          escalation: string
          first_response_at: string | null
          id: string
          issue_key: string
          issue_label: string | null
          last_reminder_at: string | null
          reminders_sent: number
          resolution_code: string | null
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          resolved_by_name: string | null
          service: string | null
          severity: string
          sla_breached_at: string | null
          sla_due_at: string
          sla_target_minutes: number
          status: string
          updated_at: string
          worker_id: string
          worker_name: string | null
          worker_phone: string | null
        }
        ComputedFields: never
        Insert: {
          all_issue_keys?: string[]
          assigned_at?: string | null
          assigned_to?: string | null
          assigned_to_name?: string | null
          auto_resolved?: boolean
          case_number?: number
          category?: string | null
          community?: string | null
          created_at?: string
          downtime_seconds?: number | null
          escalation?: string
          first_response_at?: string | null
          id?: string
          issue_key: string
          issue_label?: string | null
          last_reminder_at?: string | null
          reminders_sent?: number
          resolution_code?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_by_name?: string | null
          service?: string | null
          severity?: string
          sla_breached_at?: string | null
          sla_due_at?: string
          sla_target_minutes?: number
          status?: string
          updated_at?: string
          worker_id: string
          worker_name?: string | null
          worker_phone?: string | null
        }
        Update: {
          all_issue_keys?: string[]
          assigned_at?: string | null
          assigned_to?: string | null
          assigned_to_name?: string | null
          auto_resolved?: boolean
          case_number?: number
          category?: string | null
          community?: string | null
          created_at?: string
          downtime_seconds?: number | null
          escalation?: string
          first_response_at?: string | null
          id?: string
          issue_key?: string
          issue_label?: string | null
          last_reminder_at?: string | null
          reminders_sent?: number
          resolution_code?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_by_name?: string | null
          service?: string | null
          severity?: string
          sla_breached_at?: string | null
          sla_due_at?: string
          sla_target_minutes?: number
          status?: string
          updated_at?: string
          worker_id?: string
          worker_name?: string | null
          worker_phone?: string | null
        }
        Relationships: []
      }
      worker_ops_resolution_codes: {
        Row: {
          category: string | null
          code: string
          is_success: boolean
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          code: string
          is_success?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          category?: string | null
          code?: string
          is_success?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      worker_passive_movement: {
        Row: {
          created_at: string
          id: string
          is_moving: boolean
          previous_step_count: number
          sampled_at: string
          sensor_type: string | null
          source: string | null
          step_count: number
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_moving?: boolean
          previous_step_count?: number
          sampled_at?: string
          sensor_type?: string | null
          source?: string | null
          step_count?: number
          worker_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_moving?: boolean
          previous_step_count?: number
          sampled_at?: string
          sensor_type?: string | null
          source?: string | null
          step_count?: number
          worker_id?: string
        }
        Relationships: []
      }
      worker_payout_attempt_outcomes: {
        Row: {
          attempt_id: string
          evidence: NonNullable<Json>
          id: string
          outcome: string
          provider: string | null
          provider_confirmed_not_paid: boolean
          provider_reference: string | null
          recorded_at: string
          recorded_by: string | null
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          evidence?: NonNullable<Json>
          id?: string
          outcome: string
          provider?: string | null
          provider_confirmed_not_paid?: boolean
          provider_reference?: string | null
          recorded_at?: string
          recorded_by?: string | null
        }
        Update: {
          attempt_id?: string
          evidence?: NonNullable<Json>
          id?: string
          outcome?: string
          provider?: string | null
          provider_confirmed_not_paid?: boolean
          provider_reference?: string | null
          recorded_at?: string
          recorded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "worker_payout_attempt_outcomes_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "worker_payout_attempt_latest"
            referencedColumns: ["attempt_id"]
          },
          {
            foreignKeyName: "worker_payout_attempt_outcomes_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "worker_payout_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_payout_attempts: {
        Row: {
          attempt_no: number
          id: string
          idempotency_key: string
          payout_id: string
          requested_at: string
          source: string
        }
        ComputedFields: never
        Insert: {
          attempt_no: number
          id?: string
          idempotency_key: string
          payout_id: string
          requested_at?: string
          source: string
        }
        Update: {
          attempt_no?: number
          id?: string
          idempotency_key?: string
          payout_id?: string
          requested_at?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_payout_attempts_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_payout_audit_log: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          id: string
          updated_by_admin_id: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          updated_by_admin_id?: string | null
          worker_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          updated_by_admin_id?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_payout_audit_log_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_payout_audit_log_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_payout_beneficiaries: {
        Row: {
          bank_account_number_hash: string
          bank_ifsc: string
          beneficiary_id: string
          created_at: string
          id: string
          is_shared: boolean
          provider: string
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          bank_account_number_hash: string
          bank_ifsc: string
          beneficiary_id: string
          created_at?: string
          id?: string
          is_shared?: boolean
          provider?: string
          updated_at?: string
          worker_id: string
        }
        Update: {
          bank_account_number_hash?: string
          bank_ifsc?: string
          beneficiary_id?: string
          created_at?: string
          id?: string
          is_shared?: boolean
          provider?: string
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_payout_beneficiaries_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_payout_beneficiaries_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_payout_destinations: {
        Row: {
          account_last4: string | null
          bank_name: string | null
          capture_source: string
          captured_at: string
          created_at: string
          ifsc: string | null
          payout_id: string
          provider: string | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          account_last4?: string | null
          bank_name?: string | null
          capture_source?: string
          captured_at?: string
          created_at?: string
          ifsc?: string | null
          payout_id: string
          provider?: string | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          account_last4?: string | null
          bank_name?: string | null
          capture_source?: string
          captured_at?: string
          created_at?: string
          ifsc?: string | null
          payout_id?: string
          provider?: string | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_payout_destinations_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_payout_events: {
        Row: {
          created_at: string
          event_type: string | null
          from_status: string | null
          id: string
          metadata: NonNullable<Json>
          notes: string | null
          payout_id: string
          performed_by: string | null
          to_status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type?: string | null
          from_status?: string | null
          id?: string
          metadata?: NonNullable<Json>
          notes?: string | null
          payout_id: string
          performed_by?: string | null
          to_status: string
        }
        Update: {
          created_at?: string
          event_type?: string | null
          from_status?: string | null
          id?: string
          metadata?: NonNullable<Json>
          notes?: string | null
          payout_id?: string
          performed_by?: string | null
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_payout_events_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_payout_items: {
        Row: {
          active: boolean
          amount_inr: number
          created_at: string
          deactivated_at: string | null
          deactivated_reason: string | null
          earning_id: string
          id: string
          payout_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_inr: number
          created_at?: string
          deactivated_at?: string | null
          deactivated_reason?: string | null
          earning_id: string
          id?: string
          payout_id: string
        }
        Update: {
          active?: boolean
          amount_inr?: number
          created_at?: string
          deactivated_at?: string | null
          deactivated_reason?: string | null
          earning_id?: string
          id?: string
          payout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_payout_items_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: false
            referencedRelation: "worker_earnings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_payout_items_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_payout_milestones: {
        Row: {
          initialized_from_history: number
          instant_slots_allocated: number
          instant_slots_settled: number
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          initialized_from_history?: number
          instant_slots_allocated?: number
          instant_slots_settled?: number
          updated_at?: string
          worker_id: string
        }
        Update: {
          initialized_from_history?: number
          instant_slots_allocated?: number
          instant_slots_settled?: number
          updated_at?: string
          worker_id?: string
        }
        Relationships: []
      }
      worker_payout_notifications: {
        Row: {
          created_at: string
          dedupe_key: string
          enqueue_error: string | null
          event_type: string
          payload: NonNullable<Json>
          payout_id: string | null
          request_id: number | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key: string
          enqueue_error?: string | null
          event_type: string
          payload?: NonNullable<Json>
          payout_id?: string | null
          request_id?: number | null
          worker_id: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string
          enqueue_error?: string | null
          event_type?: string
          payload?: NonNullable<Json>
          payout_id?: string | null
          request_id?: number | null
          worker_id?: string
        }
        Relationships: []
      }
      worker_payout_provider_checks: {
        Row: {
          actual_method: string | null
          attempt_id: string | null
          checked_at: string
          http_status: number | null
          id: string
          payout_id: string
          provider_reference: string | null
          provider_status: string | null
          provider_status_code: string | null
          provider_status_description: string | null
          provider_utr: string | null
          requested_method: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          actual_method?: string | null
          attempt_id?: string | null
          checked_at?: string
          http_status?: number | null
          id?: string
          payout_id: string
          provider_reference?: string | null
          provider_status?: string | null
          provider_status_code?: string | null
          provider_status_description?: string | null
          provider_utr?: string | null
          requested_method?: string | null
          source: string
        }
        Update: {
          actual_method?: string | null
          attempt_id?: string | null
          checked_at?: string
          http_status?: number | null
          id?: string
          payout_id?: string
          provider_reference?: string | null
          provider_status?: string | null
          provider_status_code?: string | null
          provider_status_description?: string | null
          provider_utr?: string | null
          requested_method?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_payout_provider_checks_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "worker_payout_attempt_latest"
            referencedColumns: ["attempt_id"]
          },
          {
            foreignKeyName: "worker_payout_provider_checks_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "worker_payout_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_payout_provider_checks_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_payouts: {
        Row: {
          admin_notes: string | null
          approved_at: string | null
          auto_retry_enabled: boolean
          batch_id: string | null
          booking_id: string | null
          created_at: string
          currency: string
          external_reference: string | null
          failed_at: string | null
          failure_category: string | null
          failure_reason: string | null
          frozen_at: string | null
          frozen_reason: string | null
          gross_amount: number
          held_at: string | null
          hold_reason: string | null
          id: string
          idempotency_key: string | null
          imps_status_checked_at: string | null
          imps_status_not_before: string | null
          last_error: string | null
          last_retry_at: string | null
          manual_utr: string | null
          next_retry_at: string | null
          paid_at: string | null
          payout_amount: number
          payout_method: string | null
          payout_source: string
          payout_type: string
          platform_fee: number
          processed_at: string | null
          processed_by_admin_id: string | null
          provider: string | null
          raw_response: Json | null
          razorpay_payout_id: string | null
          reference_id: string | null
          retry_count: number
          retry_stage: string | null
          reversed_at: string | null
          service_earning_inr: number | null
          status: string
          tip_amount: number
          updated_at: string
          worker_id: string
          _cashfree_historical_payout_disposition: string | null
          _cashfree_unresolved_provider_record: boolean | null
          _payout_is_v2_fresh: boolean | null
          payout_display_label: string | null
        }
        ComputedFields:
          | "_cashfree_historical_payout_disposition"
          | "_cashfree_unresolved_provider_record"
          | "_payout_is_v2_fresh"
          | "payout_display_label"
        Insert: {
          admin_notes?: string | null
          approved_at?: string | null
          auto_retry_enabled?: boolean
          batch_id?: string | null
          booking_id?: string | null
          created_at?: string
          currency?: string
          external_reference?: string | null
          failed_at?: string | null
          failure_category?: string | null
          failure_reason?: string | null
          frozen_at?: string | null
          frozen_reason?: string | null
          gross_amount: number
          held_at?: string | null
          hold_reason?: string | null
          id?: string
          idempotency_key?: string | null
          imps_status_checked_at?: string | null
          imps_status_not_before?: string | null
          last_error?: string | null
          last_retry_at?: string | null
          manual_utr?: string | null
          next_retry_at?: string | null
          paid_at?: string | null
          payout_amount: number
          payout_method?: string | null
          payout_source?: string
          payout_type?: string
          platform_fee?: number
          processed_at?: string | null
          processed_by_admin_id?: string | null
          provider?: string | null
          raw_response?: Json | null
          razorpay_payout_id?: string | null
          reference_id?: string | null
          retry_count?: number
          retry_stage?: string | null
          reversed_at?: string | null
          service_earning_inr?: number | null
          status?: string
          tip_amount?: number
          updated_at?: string
          worker_id: string
        }
        Update: {
          admin_notes?: string | null
          approved_at?: string | null
          auto_retry_enabled?: boolean
          batch_id?: string | null
          booking_id?: string | null
          created_at?: string
          currency?: string
          external_reference?: string | null
          failed_at?: string | null
          failure_category?: string | null
          failure_reason?: string | null
          frozen_at?: string | null
          frozen_reason?: string | null
          gross_amount?: number
          held_at?: string | null
          hold_reason?: string | null
          id?: string
          idempotency_key?: string | null
          imps_status_checked_at?: string | null
          imps_status_not_before?: string | null
          last_error?: string | null
          last_retry_at?: string | null
          manual_utr?: string | null
          next_retry_at?: string | null
          paid_at?: string | null
          payout_amount?: number
          payout_method?: string | null
          payout_source?: string
          payout_type?: string
          platform_fee?: number
          processed_at?: string | null
          processed_by_admin_id?: string | null
          provider?: string | null
          raw_response?: Json | null
          razorpay_payout_id?: string | null
          reference_id?: string | null
          retry_count?: number
          retry_stage?: string | null
          reversed_at?: string | null
          service_earning_inr?: number | null
          status?: string
          tip_amount?: number
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_payouts_batch_fk"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "settlement_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_payouts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_payouts_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_payouts_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_performance_followups: {
        Row: {
          admin_id: string
          created_at: string
          id: string
          note: string
          previous_status: string | null
          reasons: string[]
          request_id: string
          scheduled_at: string | null
          status: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          created_at?: string
          id?: string
          note?: string
          previous_status?: string | null
          reasons?: string[]
          request_id: string
          scheduled_at?: string | null
          status: string
          worker_id: string
        }
        Update: {
          admin_id?: string
          created_at?: string
          id?: string
          note?: string
          previous_status?: string | null
          reasons?: string[]
          request_id?: string
          scheduled_at?: string | null
          status?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_performance_followups_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_performance_followups_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_performance_settings: {
        Row: {
          alert_consecutive_no_response: number
          alert_low_acceptance_pct: number
          alert_technical_7d: number
          excellent_min: number
          exposure_seconds: number
          good_min: number
          high_no_response_pct: number
          high_rejection_pct: number
          id: boolean
          improvement_min: number
          min_valid: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          alert_consecutive_no_response?: number
          alert_low_acceptance_pct?: number
          alert_technical_7d?: number
          excellent_min?: number
          exposure_seconds?: number
          good_min?: number
          high_no_response_pct?: number
          high_rejection_pct?: number
          id?: boolean
          improvement_min?: number
          min_valid?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          alert_consecutive_no_response?: number
          alert_low_acceptance_pct?: number
          alert_technical_7d?: number
          excellent_min?: number
          exposure_seconds?: number
          good_min?: number
          high_no_response_pct?: number
          high_rejection_pct?: number
          id?: boolean
          improvement_min?: number
          min_valid?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      worker_performance_settings_history: {
        Row: {
          admin_id: string
          changed_at: string
          id: string
          next: NonNullable<Json>
          previous: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          changed_at?: string
          id?: string
          next: NonNullable<Json>
          previous: NonNullable<Json>
        }
        Update: {
          admin_id?: string
          changed_at?: string
          id?: string
          next?: NonNullable<Json>
          previous?: NonNullable<Json>
        }
        Relationships: []
      }
      worker_presence_logs: {
        Row: {
          community: string | null
          created_at: string
          id: string
          service: string | null
          status: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          community?: string | null
          created_at?: string
          id?: string
          service?: string | null
          status: string
          worker_id: string
        }
        Update: {
          community?: string | null
          created_at?: string
          id?: string
          service?: string | null
          status?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_presence_logs_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_presence_logs_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_presence_snapshots: {
        Row: {
          community: string | null
          created_at: string
          id: string
          is_available: boolean | null
          is_busy: boolean | null
          last_seen_at: string | null
          service_type: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          community?: string | null
          created_at?: string
          id?: string
          is_available?: boolean | null
          is_busy?: boolean | null
          last_seen_at?: string | null
          service_type?: string | null
          worker_id: string
        }
        Update: {
          community?: string | null
          created_at?: string
          id?: string
          is_available?: boolean | null
          is_busy?: boolean | null
          last_seen_at?: string | null
          service_type?: string | null
          worker_id?: string
        }
        Relationships: []
      }
      worker_ratings: {
        Row: {
          booking_id: string
          comment: string | null
          created_at: string
          feedback_tags: string[]
          id: string
          rating: number
          user_id: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          comment?: string | null
          created_at?: string
          feedback_tags?: string[]
          id?: string
          rating: number
          user_id: string
          worker_id?: string | null
        }
        Update: {
          booking_id?: string
          comment?: string | null
          created_at?: string
          feedback_tags?: string[]
          id?: string
          rating?: number
          user_id?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "worker_ratings_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_ratings_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_ratings_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_reach_events: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          note: string | null
          reach_outcome: string
          source: string
          user_id: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          id?: string
          note?: string | null
          reach_outcome: string
          source?: string
          user_id?: string | null
          worker_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          note?: string | null
          reach_outcome?: string
          source?: string
          user_id?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_reach_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_reach_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_reach_events_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_reconnect_followups: {
        Row: {
          created_at: string
          id: string
          note: string | null
          reason: string
          resolved_at: string | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          reason: string
          resolved_at?: string | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          reason?: string
          resolved_at?: string | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: []
      }
      worker_registration_requests: {
        Row: {
          community: string
          created_at: string
          full_name: string
          id: string
          phone: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          service_types: string[]
          status: string
          updated_at: string
          upi_id: string
        }
        ComputedFields: never
        Insert: {
          community: string
          created_at?: string
          full_name: string
          id?: string
          phone: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_types: string[]
          status?: string
          updated_at?: string
          upi_id: string
        }
        Update: {
          community?: string
          created_at?: string
          full_name?: string
          id?: string
          phone?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_types?: string[]
          status?: string
          updated_at?: string
          upi_id?: string
        }
        Relationships: []
      }
      worker_reviews: {
        Row: {
          booking_id: string
          comment: string | null
          created_at: string
          customer_id: string
          id: string
          rating: number
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          comment?: string | null
          created_at?: string
          customer_id: string
          id?: string
          rating: number
          updated_at?: string
          worker_id: string
        }
        Update: {
          booking_id?: string
          comment?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          rating?: number
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_status_history: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          id: string
          new_state: Json | null
          prev_state: Json | null
          reason: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_state?: Json | null
          prev_state?: Json | null
          reason?: string | null
          worker_id: string
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_state?: Json | null
          prev_state?: Json | null
          reason?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_status_history_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_status_history_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_support_alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          alert_type: string
          created_at: string
          details: NonNullable<Json>
          first_detected_at: string
          id: string
          last_detected_at: string
          resolution: string | null
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          alert_type: string
          created_at?: string
          details?: NonNullable<Json>
          first_detected_at?: string
          id?: string
          last_detected_at?: string
          resolution?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          worker_id: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          alert_type?: string
          created_at?: string
          details?: NonNullable<Json>
          first_detected_at?: string
          id?: string
          last_detected_at?: string
          resolution?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_support_alerts_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_support_alerts_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_telemetry_probes: {
        Row: {
          created_at: string
          created_by: string | null
          device_received_at: string | null
          fcm_send_error: string | null
          fcm_send_ok: boolean | null
          id: string
          notes: string | null
          popup_shown_at: string | null
          started_at: string
          worker_action: string | null
          worker_id: string
          worker_seen_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          device_received_at?: string | null
          fcm_send_error?: string | null
          fcm_send_ok?: boolean | null
          id?: string
          notes?: string | null
          popup_shown_at?: string | null
          started_at?: string
          worker_action?: string | null
          worker_id: string
          worker_seen_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          device_received_at?: string | null
          fcm_send_error?: string | null
          fcm_send_ok?: boolean | null
          id?: string
          notes?: string | null
          popup_shown_at?: string | null
          started_at?: string
          worker_action?: string | null
          worker_id?: string
          worker_seen_at?: string | null
        }
        Relationships: []
      }
      worker_training_video_settings: {
        Row: {
          enabled: boolean
          id: boolean
          updated_at: string
          updated_by: string | null
          youtube_video_id: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: boolean
          updated_at?: string
          updated_by?: string | null
          youtube_video_id?: string | null
        }
        Update: {
          enabled?: boolean
          id?: boolean
          updated_at?: string
          updated_by?: string | null
          youtube_video_id?: string | null
        }
        Relationships: []
      }
      workers: {
        Row: {
          acceptance_rate_7d: number | null
          account_holder_name: string | null
          admin_fault_7d: number
          admin_override_rating: number | null
          app_platform: string | null
          app_standby_bucket: string | null
          app_state: string | null
          app_version: string | null
          approval_rejection_reason: string | null
          approval_reviewed_at: string | null
          approval_reviewed_by: string | null
          approval_status: string
          archived_provider_snapshot: Json | null
          auto_pause_notified_at: string | null
          auto_paused_at: string | null
          auto_paused_reason: string | null
          auto_paused_restored_at: string | null
          auto_paused_source: string | null
          availability_last_changed_at: string | null
          availability_last_reason: string | null
          availability_last_source: string | null
          availability_requires_approval: boolean
          availability_state: string
          bank_account_number: string | null
          bank_details_source: string | null
          bank_details_verified: boolean
          bank_name: string | null
          bank_verification_notes: string | null
          bank_verification_status: string
          bank_verified_at: string | null
          battery_hint_shown_at: string | null
          battery_optimization_disabled: boolean | null
          battery_optimization_status: string | null
          battery_optimized: boolean | null
          blocked_at: string | null
          blocked_by: string | null
          blocked_reason: string | null
          blocked_until: string | null
          build_number: string | null
          cashfree_beneficiary_address: string | null
          cashfree_beneficiary_email: string | null
          cashfree_beneficiary_id: string | null
          cashfree_beneficiary_instrument: string | null
          cashfree_beneficiary_last_attempt_at: string | null
          cashfree_beneficiary_last_error: string | null
          cashfree_beneficiary_next_retry_at: string | null
          cashfree_beneficiary_retry_count: number
          cashfree_beneficiary_status: string
          cashfree_beneficiary_synced_at: string | null
          cashfree_review_flagged_at: string | null
          cashfree_review_reason: string | null
          cashfree_review_related_worker_id: string | null
          cashfree_shared_bank_approved_at: string | null
          cashfree_shared_bank_approved_by: string | null
          communities: string[] | null
          community: string | null
          consecutive_delivery_failures: number
          cook_cuisine_tags: string[]
          created_at: string
          daily_duty_started_at: string | null
          daily_streak_count: number
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          device_info: Json | null
          device_manufacturer: string | null
          dispatch_cooldown_until: string | null
          fcm_last_fail_at: string | null
          fcm_last_fail_reason: string | null
          fcm_last_send_at: string | null
          fcm_token: string | null
          fcm_token_platform: string | null
          fcm_token_status: string
          fcm_token_updated_at: string | null
          first_booking_completed_at: string | null
          full_name: string
          id: string
          ifsc_code: string | null
          in_geofence: boolean | null
          is_active: boolean
          is_available: boolean | null
          is_blocked: boolean
          is_busy: boolean | null
          is_core_worker: boolean
          last_7_days_completed_bookings: number
          last_7_days_online_hours: number
          last_acknowledged_booking_at: string | null
          last_active_at: string | null
          last_app_opened_at: string | null
          last_booking_completed_at: string | null
          last_boot_android_version: string | null
          last_boot_at: string | null
          last_boot_oem: string | null
          last_device_ack_at: string | null
          last_fcm_success_at: string | null
          last_fcm_token_refresh_at: string | null
          last_heartbeat_at: string | null
          last_keepalive_ack_at: string | null
          last_keepalive_sent_at: string | null
          last_lat: number | null
          last_lng: number | null
          last_notification_received_at: string | null
          last_offer_at: string | null
          last_popup_ack_at: string | null
          last_push_error_at: string | null
          last_push_error_code: string | null
          last_push_success_at: string | null
          last_reconnect_reminder_at: string | null
          last_seen_at: string | null
          last_streak_date: string | null
          last_verified_app_open_at: string | null
          location_enabled: boolean | null
          no_ack_count: number | null
          not_reached_7d: number
          notification_health: string
          notification_health_score: number
          notification_health_updated_at: string | null
          notification_permission: string | null
          notification_permission_granted: boolean | null
          notification_repair_failures: number
          operational_archived_at: string | null
          overlay_permission: string | null
          overlay_permission_granted: boolean | null
          overlay_permission_updated_at: string | null
          passbook_url: string | null
          payout_address: string | null
          payout_email: string | null
          payout_last_error: string | null
          payout_provider_preference: string | null
          payout_ready: boolean
          payout_verified_at: string | null
          pending_permanent_delete_at: string | null
          permissions_onboarded_at: string | null
          phone: string
          photo_url: string | null
          preferred_language: string | null
          preferred_payout_method: string | null
          priority_score: number
          priority_score_updated_at: string | null
          push_block_reason: string | null
          push_deprioritized_until: string | null
          push_health_status: string
          rating: number | null
          rating_bucket: string
          razorpay_bank_fund_account_id: string | null
          razorpay_contact_id: string | null
          razorpay_fund_account_id: string | null
          razorpay_vpa_fund_account_id: string | null
          reachability_score: number | null
          reachability_status: string | null
          reconnect_paused_by_admin: boolean
          reconnect_paused_by_worker: boolean
          reliability_score: number
          respect_availability: boolean | null
          score_reason: string | null
          selected_community_id: string | null
          service_types: string[]
          stale_device: boolean
          stale_since: string | null
          timezone: string | null
          total_bookings_completed: number
          total_earnings: number | null
          total_ratings: number | null
          total_requests_7d: number
          updated_at: string
          upi_id: string | null
          upi_qr_payload: string | null
          upi_qr_uploaded_at: string | null
          upi_qr_url: string | null
          user_id: string | null
          p2_is_reachable: boolean | null
          p2_issue_flags: Json | null
          p2_worker_status: string | null
          p2_worker_status_reason: string | null
        }
        ComputedFields:
          | "p2_is_reachable"
          | "p2_issue_flags"
          | "p2_worker_status"
          | "p2_worker_status_reason"
        Insert: {
          acceptance_rate_7d?: number | null
          account_holder_name?: string | null
          admin_fault_7d?: number
          admin_override_rating?: number | null
          app_platform?: string | null
          app_standby_bucket?: string | null
          app_state?: string | null
          app_version?: string | null
          approval_rejection_reason?: string | null
          approval_reviewed_at?: string | null
          approval_reviewed_by?: string | null
          approval_status?: string
          archived_provider_snapshot?: Json | null
          auto_pause_notified_at?: string | null
          auto_paused_at?: string | null
          auto_paused_reason?: string | null
          auto_paused_restored_at?: string | null
          auto_paused_source?: string | null
          availability_last_changed_at?: string | null
          availability_last_reason?: string | null
          availability_last_source?: string | null
          availability_requires_approval?: boolean
          availability_state?: string
          bank_account_number?: string | null
          bank_details_source?: string | null
          bank_details_verified?: boolean
          bank_name?: string | null
          bank_verification_notes?: string | null
          bank_verification_status?: string
          bank_verified_at?: string | null
          battery_hint_shown_at?: string | null
          battery_optimization_disabled?: boolean | null
          battery_optimization_status?: string | null
          battery_optimized?: boolean | null
          blocked_at?: string | null
          blocked_by?: string | null
          blocked_reason?: string | null
          blocked_until?: string | null
          build_number?: string | null
          cashfree_beneficiary_address?: string | null
          cashfree_beneficiary_email?: string | null
          cashfree_beneficiary_id?: string | null
          cashfree_beneficiary_instrument?: string | null
          cashfree_beneficiary_last_attempt_at?: string | null
          cashfree_beneficiary_last_error?: string | null
          cashfree_beneficiary_next_retry_at?: string | null
          cashfree_beneficiary_retry_count?: number
          cashfree_beneficiary_status?: string
          cashfree_beneficiary_synced_at?: string | null
          cashfree_review_flagged_at?: string | null
          cashfree_review_reason?: string | null
          cashfree_review_related_worker_id?: string | null
          cashfree_shared_bank_approved_at?: string | null
          cashfree_shared_bank_approved_by?: string | null
          communities?: string[] | null
          community?: string | null
          consecutive_delivery_failures?: number
          cook_cuisine_tags?: string[]
          created_at?: string
          daily_duty_started_at?: string | null
          daily_streak_count?: number
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          device_info?: Json | null
          device_manufacturer?: string | null
          dispatch_cooldown_until?: string | null
          fcm_last_fail_at?: string | null
          fcm_last_fail_reason?: string | null
          fcm_last_send_at?: string | null
          fcm_token?: string | null
          fcm_token_platform?: string | null
          fcm_token_status?: string
          fcm_token_updated_at?: string | null
          first_booking_completed_at?: string | null
          full_name: string
          id?: string
          ifsc_code?: string | null
          in_geofence?: boolean | null
          is_active?: boolean
          is_available?: boolean | null
          is_blocked?: boolean
          is_busy?: boolean | null
          is_core_worker?: boolean
          last_7_days_completed_bookings?: number
          last_7_days_online_hours?: number
          last_acknowledged_booking_at?: string | null
          last_active_at?: string | null
          last_app_opened_at?: string | null
          last_booking_completed_at?: string | null
          last_boot_android_version?: string | null
          last_boot_at?: string | null
          last_boot_oem?: string | null
          last_device_ack_at?: string | null
          last_fcm_success_at?: string | null
          last_fcm_token_refresh_at?: string | null
          last_heartbeat_at?: string | null
          last_keepalive_ack_at?: string | null
          last_keepalive_sent_at?: string | null
          last_lat?: number | null
          last_lng?: number | null
          last_notification_received_at?: string | null
          last_offer_at?: string | null
          last_popup_ack_at?: string | null
          last_push_error_at?: string | null
          last_push_error_code?: string | null
          last_push_success_at?: string | null
          last_reconnect_reminder_at?: string | null
          last_seen_at?: string | null
          last_streak_date?: string | null
          last_verified_app_open_at?: string | null
          location_enabled?: boolean | null
          no_ack_count?: number | null
          not_reached_7d?: number
          notification_health?: string
          notification_health_score?: number
          notification_health_updated_at?: string | null
          notification_permission?: string | null
          notification_permission_granted?: boolean | null
          notification_repair_failures?: number
          operational_archived_at?: string | null
          overlay_permission?: string | null
          overlay_permission_granted?: boolean | null
          overlay_permission_updated_at?: string | null
          passbook_url?: string | null
          payout_address?: string | null
          payout_email?: string | null
          payout_last_error?: string | null
          payout_provider_preference?: string | null
          payout_ready?: boolean
          payout_verified_at?: string | null
          pending_permanent_delete_at?: string | null
          permissions_onboarded_at?: string | null
          phone: string
          photo_url?: string | null
          preferred_language?: string | null
          preferred_payout_method?: string | null
          priority_score?: number
          priority_score_updated_at?: string | null
          push_block_reason?: string | null
          push_deprioritized_until?: string | null
          push_health_status?: string
          rating?: number | null
          rating_bucket?: string
          razorpay_bank_fund_account_id?: string | null
          razorpay_contact_id?: string | null
          razorpay_fund_account_id?: string | null
          razorpay_vpa_fund_account_id?: string | null
          reachability_score?: number | null
          reachability_status?: string | null
          reconnect_paused_by_admin?: boolean
          reconnect_paused_by_worker?: boolean
          reliability_score?: number
          respect_availability?: boolean | null
          score_reason?: string | null
          selected_community_id?: string | null
          service_types?: string[]
          stale_device?: boolean
          stale_since?: string | null
          timezone?: string | null
          total_bookings_completed?: number
          total_earnings?: number | null
          total_ratings?: number | null
          total_requests_7d?: number
          updated_at?: string
          upi_id?: string | null
          upi_qr_payload?: string | null
          upi_qr_uploaded_at?: string | null
          upi_qr_url?: string | null
          user_id?: string | null
        }
        Update: {
          acceptance_rate_7d?: number | null
          account_holder_name?: string | null
          admin_fault_7d?: number
          admin_override_rating?: number | null
          app_platform?: string | null
          app_standby_bucket?: string | null
          app_state?: string | null
          app_version?: string | null
          approval_rejection_reason?: string | null
          approval_reviewed_at?: string | null
          approval_reviewed_by?: string | null
          approval_status?: string
          archived_provider_snapshot?: Json | null
          auto_pause_notified_at?: string | null
          auto_paused_at?: string | null
          auto_paused_reason?: string | null
          auto_paused_restored_at?: string | null
          auto_paused_source?: string | null
          availability_last_changed_at?: string | null
          availability_last_reason?: string | null
          availability_last_source?: string | null
          availability_requires_approval?: boolean
          availability_state?: string
          bank_account_number?: string | null
          bank_details_source?: string | null
          bank_details_verified?: boolean
          bank_name?: string | null
          bank_verification_notes?: string | null
          bank_verification_status?: string
          bank_verified_at?: string | null
          battery_hint_shown_at?: string | null
          battery_optimization_disabled?: boolean | null
          battery_optimization_status?: string | null
          battery_optimized?: boolean | null
          blocked_at?: string | null
          blocked_by?: string | null
          blocked_reason?: string | null
          blocked_until?: string | null
          build_number?: string | null
          cashfree_beneficiary_address?: string | null
          cashfree_beneficiary_email?: string | null
          cashfree_beneficiary_id?: string | null
          cashfree_beneficiary_instrument?: string | null
          cashfree_beneficiary_last_attempt_at?: string | null
          cashfree_beneficiary_last_error?: string | null
          cashfree_beneficiary_next_retry_at?: string | null
          cashfree_beneficiary_retry_count?: number
          cashfree_beneficiary_status?: string
          cashfree_beneficiary_synced_at?: string | null
          cashfree_review_flagged_at?: string | null
          cashfree_review_reason?: string | null
          cashfree_review_related_worker_id?: string | null
          cashfree_shared_bank_approved_at?: string | null
          cashfree_shared_bank_approved_by?: string | null
          communities?: string[] | null
          community?: string | null
          consecutive_delivery_failures?: number
          cook_cuisine_tags?: string[]
          created_at?: string
          daily_duty_started_at?: string | null
          daily_streak_count?: number
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          device_info?: Json | null
          device_manufacturer?: string | null
          dispatch_cooldown_until?: string | null
          fcm_last_fail_at?: string | null
          fcm_last_fail_reason?: string | null
          fcm_last_send_at?: string | null
          fcm_token?: string | null
          fcm_token_platform?: string | null
          fcm_token_status?: string
          fcm_token_updated_at?: string | null
          first_booking_completed_at?: string | null
          full_name?: string
          id?: string
          ifsc_code?: string | null
          in_geofence?: boolean | null
          is_active?: boolean
          is_available?: boolean | null
          is_blocked?: boolean
          is_busy?: boolean | null
          is_core_worker?: boolean
          last_7_days_completed_bookings?: number
          last_7_days_online_hours?: number
          last_acknowledged_booking_at?: string | null
          last_active_at?: string | null
          last_app_opened_at?: string | null
          last_booking_completed_at?: string | null
          last_boot_android_version?: string | null
          last_boot_at?: string | null
          last_boot_oem?: string | null
          last_device_ack_at?: string | null
          last_fcm_success_at?: string | null
          last_fcm_token_refresh_at?: string | null
          last_heartbeat_at?: string | null
          last_keepalive_ack_at?: string | null
          last_keepalive_sent_at?: string | null
          last_lat?: number | null
          last_lng?: number | null
          last_notification_received_at?: string | null
          last_offer_at?: string | null
          last_popup_ack_at?: string | null
          last_push_error_at?: string | null
          last_push_error_code?: string | null
          last_push_success_at?: string | null
          last_reconnect_reminder_at?: string | null
          last_seen_at?: string | null
          last_streak_date?: string | null
          last_verified_app_open_at?: string | null
          location_enabled?: boolean | null
          no_ack_count?: number | null
          not_reached_7d?: number
          notification_health?: string
          notification_health_score?: number
          notification_health_updated_at?: string | null
          notification_permission?: string | null
          notification_permission_granted?: boolean | null
          notification_repair_failures?: number
          operational_archived_at?: string | null
          overlay_permission?: string | null
          overlay_permission_granted?: boolean | null
          overlay_permission_updated_at?: string | null
          passbook_url?: string | null
          payout_address?: string | null
          payout_email?: string | null
          payout_last_error?: string | null
          payout_provider_preference?: string | null
          payout_ready?: boolean
          payout_verified_at?: string | null
          pending_permanent_delete_at?: string | null
          permissions_onboarded_at?: string | null
          phone?: string
          photo_url?: string | null
          preferred_language?: string | null
          preferred_payout_method?: string | null
          priority_score?: number
          priority_score_updated_at?: string | null
          push_block_reason?: string | null
          push_deprioritized_until?: string | null
          push_health_status?: string
          rating?: number | null
          rating_bucket?: string
          razorpay_bank_fund_account_id?: string | null
          razorpay_contact_id?: string | null
          razorpay_fund_account_id?: string | null
          razorpay_vpa_fund_account_id?: string | null
          reachability_score?: number | null
          reachability_status?: string | null
          reconnect_paused_by_admin?: boolean
          reconnect_paused_by_worker?: boolean
          reliability_score?: number
          respect_availability?: boolean | null
          score_reason?: string | null
          selected_community_id?: string | null
          service_types?: string[]
          stale_device?: boolean
          stale_since?: string | null
          timezone?: string | null
          total_bookings_completed?: number
          total_earnings?: number | null
          total_ratings?: number | null
          total_requests_7d?: number
          updated_at?: string
          upi_id?: string | null
          upi_qr_payload?: string | null
          upi_qr_uploaded_at?: string | null
          upi_qr_url?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workers_selected_community_id_fkey"
            columns: ["selected_community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      community_hourly_availability: {
        Row: {
          community: string | null
          computed_at: string | null
          failed_bookings: number | null
          fulfilled_bookings: number | null
          fulfillment_rate: number | null
          hour_of_day: number | null
          service_type: string | null
          total_bookings: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_payment_wallet_issues: {
        Row: {
          booking_id: string | null
          details: Json | null
          error_summary: string | null
          issue_type: string | null
          payment_intent_id: string | null
          severity: string | null
          user_id: string | null
          wallet_transaction_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      worker_payout_attempt_latest: {
        Row: {
          attempt_id: string | null
          attempt_no: number | null
          outcome: string | null
          payout_id: string | null
          provider_confirmed_not_paid: boolean | null
          recorded_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "worker_payout_attempts_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_payout_latest_provider_check: {
        Row: {
          actual_method: string | null
          attempt_id: string | null
          checked_at: string | null
          http_status: number | null
          id: string | null
          payout_id: string | null
          provider_reference: string | null
          provider_status: string | null
          provider_status_code: string | null
          provider_status_description: string | null
          provider_utr: string | null
          requested_method: string | null
          source: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "worker_payout_provider_checks_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "worker_payout_attempt_latest"
            referencedColumns: ["attempt_id"]
          },
          {
            foreignKeyName: "worker_payout_provider_checks_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "worker_payout_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_payout_provider_checks_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "worker_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_rating_stats: {
        Row: {
          avg_rating: number | null
          ratings_count: number | null
          worker_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "worker_ratings_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "worker_reliability_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_ratings_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_reliability_v: {
        Row: {
          app_standby_bucket: string | null
          availability_state: string | null
          battery_optimized: boolean | null
          consecutive_delivery_failures: number | null
          dispatch_cooldown_until: string | null
          fcm_token_platform: string | null
          fcm_token_status: string | null
          fcm_token_updated_at: string | null
          full_name: string | null
          id: string | null
          is_available: boolean | null
          last_active_at: string | null
          last_boot_android_version: string | null
          last_boot_at: string | null
          last_boot_oem: string | null
          last_fcm_token_refresh_at: string | null
          last_keepalive_ack_at: string | null
          last_keepalive_sent_at: string | null
          last_notification_received_at: string | null
          last_seen_at: string | null
          notification_permission: string | null
          phone: string | null
          reliability_score: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          app_standby_bucket?: string | null
          availability_state?: string | null
          battery_optimized?: boolean | null
          consecutive_delivery_failures?: number | null
          dispatch_cooldown_until?: string | null
          fcm_token_platform?: string | null
          fcm_token_status?: string | null
          fcm_token_updated_at?: string | null
          full_name?: string | null
          id?: string | null
          is_available?: boolean | null
          last_active_at?: string | null
          last_boot_android_version?: string | null
          last_boot_at?: string | null
          last_boot_oem?: string | null
          last_fcm_token_refresh_at?: string | null
          last_keepalive_ack_at?: string | null
          last_keepalive_sent_at?: string | null
          last_notification_received_at?: string | null
          last_seen_at?: string | null
          notification_permission?: string | null
          phone?: string | null
          reliability_score?: number | null
          user_id?: string | null
        }
        Update: {
          app_standby_bucket?: string | null
          availability_state?: string | null
          battery_optimized?: boolean | null
          consecutive_delivery_failures?: number | null
          dispatch_cooldown_until?: string | null
          fcm_token_platform?: string | null
          fcm_token_status?: string | null
          fcm_token_updated_at?: string | null
          full_name?: string | null
          id?: string | null
          is_available?: boolean | null
          last_active_at?: string | null
          last_boot_android_version?: string | null
          last_boot_at?: string | null
          last_boot_oem?: string | null
          last_fcm_token_refresh_at?: string | null
          last_keepalive_ack_at?: string | null
          last_keepalive_sent_at?: string | null
          last_notification_received_at?: string | null
          last_seen_at?: string | null
          notification_permission?: string | null
          phone?: string | null
          reliability_score?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      _app_version_lt: { Args: { a: string; b: string }; Returns: boolean }
      _bank_gate_on: { Args: Record<PropertyKey, never>; Returns: boolean }
      _booking_paid_evidence: { Args: { p_booking_id: string }; Returns: Json }
      _cancel_caller_is_privileged: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      _cancel_eligible_amount: {
        Args: {
          b: Omit<
            Database["public"]["Tables"]["bookings"]["Row"],
            Database["public"]["Tables"]["bookings"]["ComputedFields"]
          >
        }
        Returns: number
      }
      _cancel_policy_doc: {
        Args: {
          b: Omit<
            Database["public"]["Tables"]["bookings"]["Row"],
            Database["public"]["Tables"]["bookings"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      _cash_clear_blocker: { Args: { _payout_id: string }; Returns: string }
      _cashfree_apply_status_locked: {
        Args: {
          _detail: Json
          _event_key: string
          _expected_payout_id: string
          _reason: string
          _status: string
          _transfer_ref: string
          _utr: string
        }
        Returns: Json
      }
      _cashfree_bank_eligible: {
        Args: { _worker_id: string }
        Returns: boolean
      }
      _cashfree_booking_window: {
        Args: {
          _cutoff: string
          _p: Omit<
            Database["public"]["Tables"]["worker_payouts"]["Row"],
            Database["public"]["Tables"]["worker_payouts"]["ComputedFields"]
          >
        }
        Returns: string
      }
      _cashfree_historical_payout_disposition: {
        Args: {
          _p: Omit<
            Database["public"]["Tables"]["worker_payouts"]["Row"],
            Database["public"]["Tables"]["worker_payouts"]["ComputedFields"]
          >
        }
        Returns: string
      }
      _cashfree_hold_reason: {
        Args: { _payout_id: string; _worker_id: string }
        Returns: string
      }
      _cashfree_in_period: {
        Args: {
          cutoff: string
          p: Omit<
            Database["public"]["Tables"]["worker_payouts"]["Row"],
            Database["public"]["Tables"]["worker_payouts"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      _cashfree_needs_transfer_review: {
        Args: { _payout_id: string; _worker_id: string }
        Returns: boolean
      }
      _cashfree_payout_eligible: {
        Args: { _worker_id: string }
        Returns: boolean
      }
      _cashfree_record_payout_hold: {
        Args: { _payout_id: string }
        Returns: undefined
      }
      _cashfree_reserve_instant: {
        Args: { _earning_id: string }
        Returns: string
      }
      _cashfree_status_candidates: { Args: { _ref: string }; Returns: string[] }
      _cashfree_unresolved_provider_record: {
        Args: {
          _p: Omit<
            Database["public"]["Tables"]["worker_payouts"]["Row"],
            Database["public"]["Tables"]["worker_payouts"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      _cashfree_upi_eligible: { Args: { _worker_id: string }; Returns: boolean }
      _closing_otp_verify_and_complete: {
        Args: { p_booking_id: string; p_otp: string; p_worker_id: string }
        Returns: Json
      }
      _create_worker_payout_core: {
        Args: { p_booking_id: string; p_note: string }
        Returns: undefined
      }
      _customer_cancel_core: {
        Args: {
          p_booking_id: string
          p_key: string
          p_profile: string
          p_reason: string
        }
        Returns: Json
      }
      _earning_label: { Args: { s: string }; Returns: string }
      _get_int_setting: {
        Args: { default_val: number; k: string }
        Returns: number
      }
      _historical_prepare_recovery: {
        Args: { _earning_id: string }
        Returns: string
      }
      _imps_beneficiary_ready_safe: {
        Args: { _worker_id: string }
        Returns: boolean
      }
      _imps_carry_unattempted_daily: {
        Args: { _batch_date: string; _cutoff: string }
        Returns: undefined
      }
      _imps_controlled_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      _imps_hold_daily_execution_slot: {
        Args: { _payout_id: string; _worker_id: string }
        Returns: undefined
      }
      _imps_instant_tx_success: {
        Args: { _worker_id: string }
        Returns: number
      }
      _imps_instant_tx_used: { Args: { _worker_id: string }; Returns: number }
      _imps_release_slot_holds: {
        Args: { _worker_id: string }
        Returns: number
      }
      _imps_reserve_completion: {
        Args: { _earning_id: string }
        Returns: number
      }
      _is_admin_message: { Args: { rec: unknown }; Returns: boolean }
      _is_transient_cashfree_code: { Args: { _code: string }; Returns: boolean }
      _is_trusted_completion_caller: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      _issue_start_otp: {
        Args: { p_booking_id: string; p_worker_id: string }
        Returns: undefined
      }
      _late_start_active_points: {
        Args: { p_worker_id: string }
        Returns: number
      }
      _late_start_deadline: {
        Args: {
          p_accepted: string
          p_booking_type: string
          p_date: string
          p_minutes: number
          p_time: string
        }
        Returns: string
      }
      _late_start_deadline_basis: {
        Args: {
          p_accepted: string
          p_booking_type: string
          p_date: string
          p_time: string
        }
        Returns: string
      }
      _log_slot_violation: {
        Args: { p_booking_id: string; p_channel: string; p_worker_id: string }
        Returns: undefined
      }
      _my_worker_id: { Args: Record<PropertyKey, never>; Returns: string }
      _notify_payout_localized: {
        Args: {
          _dedupe: string
          _key: string
          _params: Json
          _payout: string
          _type: string
          _worker: string
        }
        Returns: undefined
      }
      _notify_payout_localized_hold: {
        Args: {
          _amount: number
          _code: string
          _dedupe: string
          _payout: string
          _worker: string
        }
        Returns: undefined
      }
      _notify_worker_payout_event: {
        Args: {
          _body: string
          _data: Json
          _dedupe: string
          _payout: string
          _title: string
          _type: string
          _worker: string
        }
        Returns: undefined
      }
      _payout_amount_text: { Args: { _a: number }; Returns: string }
      _payout_covered_earnings: {
        Args: { _payout_id: string }
        Returns: string[]
      }
      _payout_fill: { Args: { _p: Json; _s: string }; Returns: string }
      _payout_has_owner_hold: { Args: { _payout_id: string }; Returns: boolean }
      _payout_hold_code: { Args: { _raw: string }; Returns: string }
      _payout_is_v2_fresh: {
        Args: {
          _p: Omit<
            Database["public"]["Tables"]["worker_payouts"]["Row"],
            Database["public"]["Tables"]["worker_payouts"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      _payout_item_transfer_fields: {
        Args: { _payout_id: string }
        Returns: Json
      }
      _payout_label: { Args: { s: string }; Returns: string }
      _payout_retry_safe: { Args: { _payout_id: string }; Returns: boolean }
      _payout_status_code: {
        Args: {
          _has_earlier_inflight: boolean
          p: Omit<
            Database["public"]["Tables"]["worker_payouts"]["Row"],
            Database["public"]["Tables"]["worker_payouts"]["ComputedFields"]
          >
        }
        Returns: string
      }
      _payout_trusted_caller: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      _process_late_start_penalties: { Args: { p_now: string }; Returns: Json }
      _refund_booking_tip: { Args: { p_booking_id: string }; Returns: number }
      _refund_cancelled_booking: {
        Args: { p_booking_id: string; p_source: string }
        Returns: Json
      }
      _reject_booking_request_core: {
        Args: { p_booking_id: string; p_worker_id: string }
        Returns: Json
      }
      _sla_core_work: { Args: Record<PropertyKey, never>; Returns: undefined }
      _start_otp_for_customer: {
        Args: { p_booking_id: string; p_profile_id: string }
        Returns: Json
      }
      _start_otp_hash: {
        Args: { p_code: string; p_salt: string }
        Returns: string
      }
      _start_otp_key: { Args: Record<PropertyKey, never>; Returns: string }
      _sync_legacy_app_update: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["app_update_configs"]["Row"],
            Database["public"]["Tables"]["app_update_configs"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      _tip_booking_open: { Args: { p_booking_id: string }; Returns: boolean }
      _upi_after_outcome_notify: {
        Args: { _outcome: string; _payout_id: string }
        Returns: undefined
      }
      _upi_hold_text: { Args: { _code: string }; Returns: string }
      _upi_payout_permitted: { Args: { _payout_id: string }; Returns: boolean }
      _upi_try_reserve: {
        Args: {
          _amount_paise: number
          _earning_id: string
          _payout_id: string
          _worker_id: string
        }
        Returns: string
      }
      _v2_earning_already_settled: {
        Args: { _earning_id: string }
        Returns: boolean
      }
      _v2_reassess_worker: { Args: { _worker_id: string }; Returns: number }
      _v2_recover_failed_payouts: {
        Args: { _worker_id: string }
        Returns: number
      }
      _validate_offer_action: {
        Args: {
          p_action: string
          p_booking_id: string
          p_booking_request_id: string
          p_offer_generation: number
        }
        Returns: Json
      }
      _woc_sla_minutes: { Args: { p_esc: string }; Returns: number }
      _worker_bank_ready: { Args: { p_worker_id: string }; Returns: boolean }
      _worker_guard_log: {
        Args: {
          p_fields: string[]
          p_mode: string
          p_op: string
          p_reverted: boolean
          p_worker_id: string
        }
        Returns: undefined
      }
      _worker_guard_mode: { Args: Record<PropertyKey, never>; Returns: string }
      _worker_reset_blocked: { Args: { p_worker_id: string }; Returns: boolean }
      _worker_reset_blockers: { Args: { p_worker_id: string }; Returns: Json }
      _worker_reset_one: {
        Args: { p_reason: string; p_worker_id: string }
        Returns: undefined
      }
      abandon_booking_tip: { Args: { p_tip_payment_id: string }; Returns: Json }
      academy_dashboard_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      accept_booking: { Args: { p_booking_id: string }; Returns: Json }
      accept_booking_authoritative: {
        Args: { p_booking_id: string; p_worker_id?: string }
        Returns: Json
      }
      admin_ack_chain_for_booking: {
        Args: { p_booking_id: string }
        Returns: {
          app_version: string
          break_stage: string
          delivered_at: string
          device_ack_at: string
          fcm_error_code: string
          fcm_send_status: string
          fcm_status: string
          last_heartbeat_at: string
          offered_at: string
          popup_opened_at: string
          request_status: string
          responded_at: string
          response_action: string
          worker_id: string
          worker_name: string
          worker_phone: string
        }[]
      }
      admin_activate_upi_live: {
        Args: { p_approval_ref: string; p_confirm: string }
        Returns: Json
      }
      admin_app_version_summary: {
        Args: { _app: string; _days?: number }
        Returns: Json
      }
      admin_approve_beneficiary_ownership: {
        Args: {
          p_beneficiary_id: string
          p_cashfree_history_confirmed: boolean
          p_confirm: string
          p_ownership_evidence: string
          p_registered_name: string
          p_worker_id: string
        }
        Returns: string
      }
      admin_approve_worker_registration: {
        Args: { p_photo_url?: string; p_request_id: string }
        Returns: undefined
      }
      admin_archive_all_existing_workers: {
        Args: {
          p_confirm: string
          p_dry_run?: boolean
          p_expected_count: number
        }
        Returns: Json
      }
      admin_arm_failed_retry_auto: {
        Args: { _armed: boolean; _reason: string }
        Returns: undefined
      }
      admin_assign_case: {
        Args: { p_assignee: string; p_assignee_name: string; p_case: string }
        Returns: undefined
      }
      admin_audit_inactive_worker: {
        Args: { p_worker_id: string }
        Returns: Json
      }
      admin_audit_worker_eligibility: {
        Args: {
          p_booking_id?: string
          p_community?: string
          p_service?: string
        }
        Returns: {
          already_attempted: boolean
          app_version: string
          attempt_status: string
          bypass_active: boolean
          client_tier: string
          communities: string[]
          community_match: boolean
          dispatch_eligible: boolean
          exclusion_reasons: string[]
          fcm_token_status: string
          freshness_ok: boolean
          full_name: string
          has_fcm_token: boolean
          in_availability_slot: boolean
          is_active: boolean
          is_available: boolean
          is_blocked: boolean
          is_busy: boolean
          last_app_opened_at: string
          last_heartbeat_at: string
          last_seen_at: string
          no_ack_count: number
          notification_health: string
          online: boolean
          phone: string
          reachable: boolean
          service_match: boolean
          service_types: string[]
          stale_device: boolean
          worker_id: string
        }[]
      }
      admin_authorize_bulkpe_rpd_pilot: {
        Args: {
          p_creation_transaction_id: string
          p_expires_at: string
          p_reference_id: string
          p_valid_from: string
        }
        Returns: undefined
      }
      admin_auto_resolve_healthy_cases: {
        Args: { p_still_open?: Json }
        Returns: number
      }
      admin_beneficiary_health: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_beneficiary_pending_workers: {
        Args: Record<PropertyKey, never>
        Returns: {
          full_name: string
          last_attempt_at: string
          last_error: string
          minutes_pending: number
          next_retry_at: string
          phone: string
          retry_count: number
          status: string
          worker_created_at: string
          worker_id: string
        }[]
      }
      admin_block_worker_bank: {
        Args: { _reason: string; _worker_id: string }
        Returns: undefined
      }
      admin_booking_delivery_health: {
        Args: { p_booking_id: string }
        Returns: Json
      }
      admin_booking_dispatch_analytics: {
        Args: {
          _community?: string
          _from?: string
          _limit?: number
          _service?: string
          _status?: string
          _to?: string
        }
        Returns: {
          assigned_at: string
          booking_id: string
          community: string
          created_at: string
          eligible_workers: number
          filter_reasons: Json
          filtered_workers: number
          first_ack_at: string
          last_ack_at: string
          offers_accepted: number
          offers_rejected: number
          offers_sent: number
          offers_timed_out: number
          scheduled_time: string
          service_type: string
          status: string
        }[]
      }
      admin_booking_opportunity_audit: {
        Args: { _day?: string }
        Returns: Json
      }
      admin_bulk_enable_worker_availability: {
        Args: {
          p_community_id: string
          p_dry_run?: boolean
          p_reviewed_at: string
          p_service: string
          p_worker_ids: string[]
        }
        Returns: Json
      }
      admin_bulk_set_test_flag_by_user: {
        Args: {
          p_confirm_count?: number
          p_is_test: boolean
          p_user_id: string
        }
        Returns: Json
      }
      admin_bulkpe_worker_attempts: {
        Args: { p_worker: string }
        Returns: Json
      }
      admin_can_emergency_complete: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      admin_cancel_booking: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: undefined
      }
      admin_cancel_booking_structured: {
        Args: {
          p_booking_id: string
          p_fault_party?: string
          p_penalize_worker?: boolean
          p_reason?: string
          p_reason_code?: string
          p_worker_id?: string
        }
        Returns: Json
      }
      admin_cancel_release: {
        Args: { p_reason: string; p_release: string }
        Returns: Json
      }
      admin_cancel_scheduled_recovery_retry: {
        Args: { _payout_id: string; _reason: string }
        Returns: Json
      }
      admin_capacity_trends: {
        Args: { _days?: number }
        Returns: {
          cancelled: number
          community: string
          completed: number
          demand: number
          recommended_workers: number
          slot_hour: number
        }[]
      }
      admin_captured_payment_settlements: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_inr: number
          checkout_status: string
          created_at: string
          outstanding_inr: number
          payment_id: string
          razorpay_order_id: string
          razorpay_refund_id: string
          request_id: string
          settlement_method: string
          settlement_status: string
          user_id: string
        }[]
      }
      admin_check_assignment_eligibility: {
        Args: { p_booking_id: string; p_worker_id: string }
        Returns: Json
      }
      admin_classify_inactive_worker: {
        Args: { p_worker_id: string }
        Returns: string
      }
      admin_clear_payouts_in_cash: {
        Args: { _note: string; _paid_on: string; _payout_ids: string[] }
        Returns: Json
      }
      admin_clear_stale_requests: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_clear_worker_bank_block: {
        Args: { _worker_id: string }
        Returns: undefined
      }
      admin_clear_worker_rating: {
        Args: { p_worker_id: string }
        Returns: undefined
      }
      admin_community_delete_impact: {
        Args: { p_community_id: string }
        Returns: Json
      }
      admin_complete_booking_with_otp: {
        Args: { p_booking_id: string; p_otp: string }
        Returns: Json
      }
      admin_complete_source_refund: {
        Args: { p_payment_id: string; p_refund_id: string }
        Returns: Json
      }
      admin_confirm_internal_test_payout: {
        Args: { _confirm: string }
        Returns: Json
      }
      admin_confirm_manual_payout: {
        Args: { _confirm_utr: string; _payout_id: string }
        Returns: boolean
      }
      admin_confirm_store_version: {
        Args: {
          _app: string
          _method: string
          _platform: string
          _version: string
        }
        Returns: {
          app: string
          created_at: string
          id: string
          is_active: boolean
          latest_build: number
          latest_version: string
          message: string
          min_build: number
          mode: string
          platform: string
          release_notes: string
          store_id: string
          store_verified_at: string | null
          store_verified_method: string | null
          store_verified_version: string | null
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "app_update_configs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_create_release_report_key: {
        Args: { p_release: string }
        Returns: Json
      }
      admin_credit_wallet: {
        Args: {
          p_amount: number
          p_booking_id?: string
          p_reason?: string
          p_user_id: string
        }
        Returns: Json
      }
      admin_deactivate_upi_live: { Args: { p_reason: string }; Returns: Json }
      admin_debit_wallet: {
        Args: {
          p_amount: number
          p_booking_id?: string
          p_reason?: string
          p_user_id: string
        }
        Returns: Json
      }
      admin_decide_force_update: {
        Args: { _approve: boolean; _request_id: string }
        Returns: {
          app: string
          consumed_at: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          latest_build: number
          latest_version: string
          min_build: number
          platform: string
          reason: string
          requested_at: string
          requested_by: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "app_update_force_approvals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_delete_community: {
        Args: { p_community_id: string; p_detach_customer_addresses?: boolean }
        Returns: Json
      }
      admin_delete_inactive_worker: {
        Args: { p_worker_id: string }
        Returns: Json
      }
      admin_delete_worker_operational: {
        Args: {
          p_confirm?: string
          p_dry_run?: boolean
          p_reason?: string
          p_worker_id: string
        }
        Returns: Json
      }
      admin_dismiss_all_failed_payouts: {
        Args: { p_note?: string }
        Returns: number
      }
      admin_dismiss_failed_payout: {
        Args: { p_note?: string; p_payout_id: string }
        Returns: undefined
      }
      admin_dispatch_health_snapshot: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_dispatch_live_monitor: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_dispatch_nudge_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_dispatch_performance_dashboard: {
        Args: {
          p_community?: string
          p_from: string
          p_service?: string
          p_to: string
        }
        Returns: Json
      }
      admin_dispatch_performance_metrics: {
        Args: { p_days?: number }
        Returns: Json
      }
      admin_dispatch_reporting_summary: {
        Args: {
          p_community?: string
          p_from: string
          p_include_tests?: boolean
          p_service?: string
          p_to: string
        }
        Returns: Json
      }
      admin_dispatch_speed_metrics: { Args: { p_days?: number }; Returns: Json }
      admin_dispatch_speed_v2: {
        Args: {
          p_community?: string
          p_from: string
          p_service?: string
          p_to: string
        }
        Returns: Json
      }
      admin_emergency_complete_booking: {
        Args: { p_booking_id: string; p_confirmation: string; p_reason: string }
        Returns: Json
      }
      admin_emergency_manual_assign: {
        Args: { p_admin_id?: string; p_booking_id: string; p_worker_id: string }
        Returns: Json
      }
      admin_emergency_pause_update_prompts: {
        Args: { _reason: string }
        Returns: number
      }
      admin_emergency_undo_pauses: {
        Args: { p_admin_id?: string }
        Returns: Json
      }
      admin_exempt_late_start_booking: {
        Args: {
          p_booking_id: string
          p_evidence_reference: string
          p_note: string
          p_reason: string
        }
        Returns: undefined
      }
      admin_fail_source_refund: {
        Args: { p_payment_id: string; p_provider_evidence: string }
        Returns: Json
      }
      admin_find_worker_duplicates: {
        Args: { p_worker_id: string }
        Returns: {
          full_name: string
          id: string
          match_reason: string
          phone: string
        }[]
      }
      admin_force_dispatch_now: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_get_booking_completion_otp: {
        Args: { p_booking_id: string }
        Returns: string
      }
      admin_get_booking_completion_otps: {
        Args: { p_booking_ids: string[] }
        Returns: {
          booking_id: string
          completion_otp: string
        }[]
      }
      admin_get_booking_start_otps: {
        Args: { p_booking_ids: string[] }
        Returns: {
          booking_id: string
          expires_at: string
          start_otp: string
          start_otp_required: boolean
          verified_at: string
        }[]
      }
      admin_get_bulkpe_rpd_pilot: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_get_cashfree_lifetime_overview: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: Json
      }
      admin_get_failed_retry_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_get_historical_rejection_evidence: {
        Args: { _booking_id?: string; _worker_id?: string }
        Returns: Json
      }
      admin_get_legal_pdfs: {
        Args: Record<PropertyKey, never>
        Returns: {
          privacy_url: string
          terms_url: string
        }[]
      }
      admin_get_payout_health: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_get_payout_operational_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_get_payout_programme: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_get_web_version: {
        Args: Record<PropertyKey, never>
        Returns: {
          force: boolean
          web_version: string
        }[]
      }
      admin_get_worker_bank_status: {
        Args: { p_worker_id: string }
        Returns: Json
      }
      admin_get_worker_payout_readiness: {
        Args: { p_worker_id: string }
        Returns: Json
      }
      admin_hybrid_audit: { Args: { _limit?: number }; Returns: Json }
      admin_hybrid_batches: { Args: { _limit?: number }; Returns: Json }
      admin_hybrid_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_hybrid_queue: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_hybrid_worker_detail: {
        Args: { _worker_id: string }
        Returns: Json
      }
      admin_hybrid_workers: { Args: { _mode?: string }; Returns: Json }
      admin_imps_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_imps_recent_transfers: {
        Args: { _limit?: number }
        Returns: {
          amount_paise: number
          cashfree_reference: string
          controlled_test: boolean
          failure_reason: string
          payout_id: string
          payout_type: string
          status: string
          transfer_id: string
          updated_at: string
          utr: string
          worker_name: string
        }[]
      }
      admin_imps_rollout_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_imps_test_candidates: {
        Args: { _limit?: number }
        Returns: {
          amount_paise: number
          created_at: string
          fee_paise: number
          gst_paise: number
          ifsc: string
          masked_account: string
          payout_id: string
          payout_type: string
          total_paise: number
          worker_id: string
          worker_name: string
        }[]
      }
      admin_instant_dispatch_funnel: {
        Args: { p_booking_id: string }
        Returns: Json
      }
      admin_internal_test_preview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_late_start_state: { Args: { p_before?: number }; Returns: Json }
      admin_list_admins_for_assignment: {
        Args: Record<PropertyKey, never>
        Returns: {
          name: string
          user_id: string
        }[]
      }
      admin_list_archive_candidates: {
        Args: { p_community?: string; p_service?: string }
        Returns: {
          accepted_this_month: number
          archive_reasons: string[]
          completed_this_month: number
          fcm_status: string
          full_name: string
          has_active_booking: boolean
          has_pending_payout: boolean
          is_available: boolean
          last_seen_at: string
          offers_this_month: number
          phone: string
          worker_id: string
        }[]
      }
      admin_list_inactive_workers: {
        Args: Record<PropertyKey, never>
        Returns: {
          accepted_this_month: number
          app_version: string
          assigned_this_month: number
          cashfree_beneficiary_status: string
          classification: string
          communities: string[]
          community: string
          completed_this_month: number
          created_at: string
          deleted_at: string
          device_acks_this_month: number
          eligible: boolean
          fcm_token_count: number
          full_name: string
          has_active_booking: boolean
          has_duplicates: boolean
          has_processing_payout: boolean
          id: string
          is_active: boolean
          is_available: boolean
          is_blocked: boolean
          last_app_opened_at: string
          last_booking_assigned_at: string
          last_booking_offer_at: string
          last_completed_booking_at: string
          last_fcm_token_refresh_at: string
          last_heartbeat_at: string
          offers_received_this_month: number
          pending_permanent_delete_at: string
          phone: string
          skip_reason: string
          status: string
        }[]
      }
      admin_log_assignment_override: {
        Args: {
          p_booking_id: string
          p_failed: Json
          p_reason: string
          p_source: string
          p_worker_id: string
        }
        Returns: string
      }
      admin_log_worker_fault: {
        Args: {
          p_booking_id: string
          p_note?: string
          p_reason_code: string
          p_source: string
          p_worker_id: string
        }
        Returns: string
      }
      admin_log_worker_reach: {
        Args: { p_booking_id: string; p_note?: string; p_outcome: string }
        Returns: string
      }
      admin_mark_booking_failed_no_worker: {
        Args: { p_admin_id: string; p_booking_id: string; p_reason?: string }
        Returns: Json
      }
      admin_mark_worker_payout_ready: {
        Args: { p_worker_id: string }
        Returns: Json
      }
      admin_offline_worker_forensics: {
        Args: { p_community?: string; p_service?: string }
        Returns: {
          app_version: string
          availability_last_changed_at: string
          availability_last_reason: string
          availability_last_source: string
          fcm_status: string
          full_name: string
          is_active: boolean
          is_available: boolean
          last_availability_on: string
          last_heartbeat_at: string
          last_seen_at: string
          last_toggle_by: string
          last_toggle_reason: string
          phone: string
          worker_id: string
        }[]
      }
      admin_open_source_refund: {
        Args: {
          p_amount_inr: number
          p_consent_note: string
          p_payment_id: string
          p_request_id: string
        }
        Returns: Json
      }
      admin_ops_alerts_live: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          key: string
          message: string
          severity: string
          title: string
          value: number
        }[]
      }
      admin_ops_case_analytics: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      admin_ops_case_dashboard: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_payout_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_payout_v2_breakdown: {
        Args: { p_payout_id: string }
        Returns: Json
      }
      admin_payout_v2_overview: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: Json
      }
      admin_pending_cash_settlements: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_inr: number
          bank_status: string
          booking_id: string
          completed_at: string
          created_at: string
          payout_id: string
          status: string
          worker_id: string
          worker_name: string
          worker_phone: string
          worker_photo_url: string
        }[]
      }
      admin_permanent_delete_worker: {
        Args: { p_force?: boolean; p_worker_id: string }
        Returns: Json
      }
      admin_practice_push_attempts: {
        Args: { p_limit?: number }
        Returns: {
          created_at: string
          expires_at: string
          outcome: string
          practice_id: string
          token_hint: string
          updated_at: string
          user_id: string
        }[]
      }
      admin_prepare_internal_test_payout: {
        Args: { _confirm: string }
        Returns: Json
      }
      admin_prepare_next_release: {
        Args: { p_app: string; p_platform: string; p_version: string }
        Returns: Json
      }
      admin_prepare_worker_auth_reset: {
        Args: {
          p_commit?: boolean
          p_confirm_phone?: string
          p_reason?: string
          p_worker_id: string
        }
        Returns: Json
      }
      admin_preview_controlled_payout: {
        Args: { _payout_id: string }
        Returns: Json
      }
      admin_preview_min_build_impact: {
        Args: {
          _app: string
          _min_build: number
          _min_version?: string
          _platform: string
        }
        Returns: Json
      }
      admin_process_case_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      admin_psv2_emergency_rollback: {
        Args: { p_reason: string }
        Returns: Json
      }
      admin_psv2_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_psv2_reverse_penalty: {
        Args: { p_penalty: string; p_reason: string }
        Returns: undefined
      }
      admin_psv2_run_shadow: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      admin_psv2_save_config: {
        Args: { p_config: Json; p_note: string }
        Returns: number
      }
      admin_psv2_set_modes: {
        Args: {
          p_dispatch_mode: string
          p_late_start_mode: string
          p_otp_live: boolean
          p_reason: string
          p_score_mode: string
        }
        Returns: Json
      }
      admin_psv2_shadow_report: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_psv2_verify_complaint: {
        Args: { p_issue_id: string; p_note: string }
        Returns: string
      }
      admin_psv2_worker_detail: { Args: { p_worker: string }; Returns: Json }
      admin_publish_mandatory_update: {
        Args: {
          _app: string
          _build: number
          _method: string
          _platform: string
          _version: string
        }
        Returns: {
          app: string
          created_at: string
          id: string
          is_active: boolean
          latest_build: number
          latest_version: string
          message: string
          min_build: number
          mode: string
          platform: string
          release_notes: string
          store_id: string
          store_verified_at: string | null
          store_verified_method: string | null
          store_verified_version: string | null
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "app_update_configs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_push_health_daily_metrics: {
        Args: { p_day?: string }
        Returns: Json
      }
      admin_quick_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_reassign_booking_worker: {
        Args: {
          p_booking_id: string
          p_fault_party?: string
          p_reason?: string
          p_reason_code?: string
          p_worker_id: string
        }
        Returns: Json
      }
      admin_record_legacy_payout_attempt: {
        Args: {
          _evidence: Json
          _payout_id: string
          _provider_reference: string
        }
        Returns: string
      }
      admin_record_manual_payout: {
        Args: {
          _amount_inr: number
          _earning_ids: string[]
          _evidence: Json
          _method: string
          _paid_on: string
          _utr: string
          _worker_id: string
        }
        Returns: string
      }
      admin_recreate_cancelled_booking: {
        Args: { p_booking_id: string }
        Returns: Json
      }
      admin_refresh_worker_support_alerts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_reject_manual_payout: {
        Args: { _payout_id: string; _reason: string }
        Returns: boolean
      }
      admin_reject_worker_bank: {
        Args: { _reason: string; _worker_id: string }
        Returns: undefined
      }
      admin_reject_worker_registration: {
        Args: { p_rejection_reason: string; p_request_id: string }
        Returns: undefined
      }
      admin_release_payout_holds: {
        Args: { _note: string; _reason_filter: string }
        Returns: Json
      }
      admin_release_start_otp: {
        Args: { p_booking_id: string; p_reason?: string }
        Returns: Json
      }
      admin_reorder_reels: { Args: { p_ids: string[] }; Returns: undefined }
      admin_request_force_update: {
        Args: { _app: string; _platform: string; _reason: string }
        Returns: {
          app: string
          consumed_at: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          latest_build: number
          latest_version: string
          min_build: number
          platform: string
          reason: string
          requested_at: string
          requested_by: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "app_update_force_approvals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_reset_all_workers: {
        Args: { p_commit?: boolean; p_confirm_phrase: string; p_reason: string }
        Returns: Json
      }
      admin_reset_closing_otp_attempts: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: Json
      }
      admin_reset_start_otp: { Args: { p_booking_id: string }; Returns: Json }
      admin_reset_worker: {
        Args: {
          p_commit?: boolean
          p_confirm_phone: string
          p_reason: string
          p_worker_id: string
        }
        Returns: Json
      }
      admin_resolve_beneficiary_review: {
        Args: { p_approve: boolean; p_note: string; p_worker_id: string }
        Returns: Json
      }
      admin_resolve_captured_payment_to_wallet: {
        Args: {
          p_amount_inr: number
          p_consent_note: string
          p_payment_id: string
          p_request_id: string
        }
        Returns: Json
      }
      admin_resolve_case: {
        Args: {
          p_case: string
          p_closed_unresolved?: boolean
          p_code: string
          p_note: string
        }
        Returns: undefined
      }
      admin_resolve_mixed_checkout_debited_wallet: {
        Args: {
          p_card_amount_inr: number
          p_payment_id: string
          p_refund_id: string
          p_request_id: string
          p_verification_note: string
          p_wallet_amount_inr: number
          p_wallet_debit_tx_id: string
        }
        Returns: Json
      }
      admin_resolve_refund_obligation: {
        Args: { p_action: string; p_booking_id: string; p_note: string }
        Returns: Json
      }
      admin_restart_dispatch_engine: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_restore_worker: { Args: { p_worker_id: string }; Returns: Json }
      admin_retry_failed_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_retry_worker_beneficiary: {
        Args: { p_worker_id: string }
        Returns: Json
      }
      admin_reveal_worker_bank_account: {
        Args: { p_worker: string }
        Returns: string
      }
      admin_reverse_late_start_penalty: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: undefined
      }
      admin_review_post_start_case: {
        Args: {
          p_booking_id: string
          p_customer_refund_inr: number
          p_reason: string
          p_worker_compensation_decision: string
          p_worker_compensation_inr: number
        }
        Returns: Json
      }
      admin_revoke_worker_payout_ready: {
        Args: { p_reason?: string; p_worker_id: string }
        Returns: Json
      }
      admin_run_dispatch_self_test: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_save_app_update: {
        Args: {
          _app: string
          _latest_build: number
          _latest_version: string
          _message: string
          _min_build: number
          _mode: string
          _platform: string
          _release_notes: string
          _title: string
        }
        Returns: {
          app: string
          created_at: string
          id: string
          is_active: boolean
          latest_build: number
          latest_version: string
          message: string
          min_build: number
          mode: string
          platform: string
          release_notes: string
          store_id: string
          store_verified_at: string | null
          store_verified_method: string | null
          store_verified_version: string | null
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "app_update_configs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_save_late_start_settings: {
        Args: {
          p_deadline_minutes: number
          p_deduction_points: number
          p_enabled: boolean
        }
        Returns: Json
      }
      admin_save_worker_payout_details: {
        Args: {
          p_account_holder_name: string
          p_bank_account_number: string
          p_bank_name?: string
          p_ifsc_code: string
          p_mark_ready?: boolean
          p_upi_id?: string
          p_worker_id: string
        }
        Returns: Json
      }
      admin_schedule_failed_payout_retry: {
        Args: { _admin_id: string; _evidence: Json; _payout_id: string }
        Returns: Json
      }
      admin_select_controlled_payout: {
        Args: { _confirm: string; _payout_id: string }
        Returns: Json
      }
      admin_set_app_update_active: {
        Args: { _active: boolean; _app: string; _platform: string }
        Returns: {
          app: string
          created_at: string
          id: string
          is_active: boolean
          latest_build: number
          latest_version: string
          message: string
          min_build: number
          mode: string
          platform: string
          release_notes: string
          store_id: string
          store_verified_at: string | null
          store_verified_method: string | null
          store_verified_version: string | null
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "app_update_configs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_set_booking_status: {
        Args: { p_booking_id: string; p_new_status: string; p_note?: string }
        Returns: undefined
      }
      admin_set_booking_test_flag: {
        Args: { p_booking_id: string; p_is_test: boolean; p_reason?: string }
        Returns: undefined
      }
      admin_set_cashfree_transfer_method: {
        Args: { _confirm: string; _method: string }
        Returns: Json
      }
      admin_set_dispatch_nudge: {
        Args: { p_enabled: boolean; p_nudge: string; p_reason: string }
        Returns: Json
      }
      admin_set_failed_retry_auto: {
        Args: { _enabled: boolean; _reason: string }
        Returns: undefined
      }
      admin_set_imps_rollout_mode: {
        Args: { _confirm?: string; _mode: string; _reason: string }
        Returns: Json
      }
      admin_set_legal_pdf: {
        Args: { kind: string; url: string }
        Returns: undefined
      }
      admin_set_payout_programme: {
        Args: { _reason: string; _setting: string; _value: Json }
        Returns: Json
      }
      admin_set_reconnect_pause: {
        Args: { _paused: boolean; _worker_id: string }
        Returns: Json
      }
      admin_set_release_baseline: {
        Args: {
          p_app: string
          p_build: number
          p_evidence: string
          p_field: string
          p_platform: string
          p_version: string
        }
        Returns: Json
      }
      admin_set_upi_limits: {
        Args: {
          p_daily_count: number
          p_daily_inr: number
          p_monthly_count: number
          p_monthly_inr: number
          p_per_txn_inr: number
          p_reason: string
        }
        Returns: Json
      }
      admin_set_web_version: {
        Args: { force?: boolean; new_version: string }
        Returns: undefined
      }
      admin_set_worker_approval: {
        Args: { p_decision: string; p_reason?: string; p_worker_id: string }
        Returns: Json
      }
      admin_set_worker_rating: {
        Args: { p_rating: number; p_worker_id: string }
        Returns: undefined
      }
      admin_set_worker_training_video: {
        Args: { p_enabled: boolean; p_video_id: string }
        Returns: {
          enabled: boolean
          id: boolean
          updated_at: string
          updated_by: string | null
          youtube_video_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "worker_training_video_settings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_slot_supply_breakdown: {
        Args: { p_community?: string; p_slot_start: string }
        Returns: Json
      }
      admin_slot_supply_demand: {
        Args: { _date?: string }
        Returns: {
          assigned: number
          available_workers: number
          bookings_received: number
          busy_workers: number
          cancel_rate: number
          cancelled: number
          completed: number
          fill_rate: number
          health: string
          pending: number
          reachable_workers: number
          required_workers: number
          slot_start: string
          supply_gap: number
        }[]
      }
      admin_soft_delete_worker: {
        Args: { p_reason?: string; p_worker_id: string }
        Returns: Json
      }
      admin_suspected_test_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          bookings: number
          flagged: number
          name: string
          phone: string
          user_id: string
        }[]
      }
      admin_sync_worker_cases: {
        Args: { p_rows: Json }
        Returns: {
          case_id: string
          created: boolean
        }[]
      }
      admin_tip_ledger: {
        Args: { p_only_unresolved?: boolean }
        Returns: {
          booking_id: string
          booking_payment_status: string
          booking_status: string
          confirmed_tip_inr: number
          customer_id: string
          payout_id: string
          pending_inr: number
          refunded_amount_inr: number
          tip_location: string
          updated_at: string
          worker_id: string
        }[]
      }
      admin_unfreeze_worker_payout: {
        Args: { p_payout_id: string; p_reason: string }
        Returns: Json
      }
      admin_update_case_status: {
        Args: { p_case: string; p_note: string; p_status: string }
        Returns: undefined
      }
      admin_update_hybrid_settings: {
        Args: { _patch: Json }
        Returns: {
          auto_retry_enabled: boolean
          backlog_auto_processing_enabled: boolean
          bank_execution_enabled: boolean
          daily_settlement_prep_enabled: boolean
          hybrid_mode: string
          id: number
          manual_recording_enabled: boolean
          provider_test_transfer_enabled: boolean
          settlement_cutoff_time: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "hybrid_payout_settings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_update_release_phase: {
        Args: {
          p_evidence: string
          p_phase: number
          p_release: string
          p_status: string
        }
        Returns: Json
      }
      admin_upi_hold_capacity: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_upi_hold_rows: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_paise: number
          booking_id: string
          completed_at: string
          earning_id: string
          worker_id: string
          worker_name: string
        }[]
      }
      admin_upi_payout_settings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_upsert_worker:
        | {
            Args: {
              p_community: string
              p_full_name: string
              p_is_active?: boolean
              p_phone: string
              p_photo_url?: string
              p_service_types: string[]
              p_upi_id: string
            }
            Returns: {
              acceptance_rate_7d: number | null
              account_holder_name: string | null
              admin_fault_7d: number
              admin_override_rating: number | null
              app_platform: string | null
              app_standby_bucket: string | null
              app_state: string | null
              app_version: string | null
              approval_rejection_reason: string | null
              approval_reviewed_at: string | null
              approval_reviewed_by: string | null
              approval_status: string
              archived_provider_snapshot: Json | null
              auto_pause_notified_at: string | null
              auto_paused_at: string | null
              auto_paused_reason: string | null
              auto_paused_restored_at: string | null
              auto_paused_source: string | null
              availability_last_changed_at: string | null
              availability_last_reason: string | null
              availability_last_source: string | null
              availability_requires_approval: boolean
              availability_state: string
              bank_account_number: string | null
              bank_details_source: string | null
              bank_details_verified: boolean
              bank_name: string | null
              bank_verification_notes: string | null
              bank_verification_status: string
              bank_verified_at: string | null
              battery_hint_shown_at: string | null
              battery_optimization_disabled: boolean | null
              battery_optimization_status: string | null
              battery_optimized: boolean | null
              blocked_at: string | null
              blocked_by: string | null
              blocked_reason: string | null
              blocked_until: string | null
              build_number: string | null
              cashfree_beneficiary_address: string | null
              cashfree_beneficiary_email: string | null
              cashfree_beneficiary_id: string | null
              cashfree_beneficiary_instrument: string | null
              cashfree_beneficiary_last_attempt_at: string | null
              cashfree_beneficiary_last_error: string | null
              cashfree_beneficiary_next_retry_at: string | null
              cashfree_beneficiary_retry_count: number
              cashfree_beneficiary_status: string
              cashfree_beneficiary_synced_at: string | null
              cashfree_review_flagged_at: string | null
              cashfree_review_reason: string | null
              cashfree_review_related_worker_id: string | null
              cashfree_shared_bank_approved_at: string | null
              cashfree_shared_bank_approved_by: string | null
              communities: string[] | null
              community: string | null
              consecutive_delivery_failures: number
              cook_cuisine_tags: string[]
              created_at: string
              daily_duty_started_at: string | null
              daily_streak_count: number
              deleted_at: string | null
              deleted_by: string | null
              deletion_reason: string | null
              device_info: Json | null
              device_manufacturer: string | null
              dispatch_cooldown_until: string | null
              fcm_last_fail_at: string | null
              fcm_last_fail_reason: string | null
              fcm_last_send_at: string | null
              fcm_token: string | null
              fcm_token_platform: string | null
              fcm_token_status: string
              fcm_token_updated_at: string | null
              first_booking_completed_at: string | null
              full_name: string
              id: string
              ifsc_code: string | null
              in_geofence: boolean | null
              is_active: boolean
              is_available: boolean | null
              is_blocked: boolean
              is_busy: boolean | null
              is_core_worker: boolean
              last_7_days_completed_bookings: number
              last_7_days_online_hours: number
              last_acknowledged_booking_at: string | null
              last_active_at: string | null
              last_app_opened_at: string | null
              last_booking_completed_at: string | null
              last_boot_android_version: string | null
              last_boot_at: string | null
              last_boot_oem: string | null
              last_device_ack_at: string | null
              last_fcm_success_at: string | null
              last_fcm_token_refresh_at: string | null
              last_heartbeat_at: string | null
              last_keepalive_ack_at: string | null
              last_keepalive_sent_at: string | null
              last_lat: number | null
              last_lng: number | null
              last_notification_received_at: string | null
              last_offer_at: string | null
              last_popup_ack_at: string | null
              last_push_error_at: string | null
              last_push_error_code: string | null
              last_push_success_at: string | null
              last_reconnect_reminder_at: string | null
              last_seen_at: string | null
              last_streak_date: string | null
              last_verified_app_open_at: string | null
              location_enabled: boolean | null
              no_ack_count: number | null
              not_reached_7d: number
              notification_health: string
              notification_health_score: number
              notification_health_updated_at: string | null
              notification_permission: string | null
              notification_permission_granted: boolean | null
              notification_repair_failures: number
              operational_archived_at: string | null
              overlay_permission: string | null
              overlay_permission_granted: boolean | null
              overlay_permission_updated_at: string | null
              passbook_url: string | null
              payout_address: string | null
              payout_email: string | null
              payout_last_error: string | null
              payout_provider_preference: string | null
              payout_ready: boolean
              payout_verified_at: string | null
              pending_permanent_delete_at: string | null
              permissions_onboarded_at: string | null
              phone: string
              photo_url: string | null
              preferred_language: string | null
              preferred_payout_method: string | null
              priority_score: number
              priority_score_updated_at: string | null
              push_block_reason: string | null
              push_deprioritized_until: string | null
              push_health_status: string
              rating: number | null
              rating_bucket: string
              razorpay_bank_fund_account_id: string | null
              razorpay_contact_id: string | null
              razorpay_fund_account_id: string | null
              razorpay_vpa_fund_account_id: string | null
              reachability_score: number | null
              reachability_status: string | null
              reconnect_paused_by_admin: boolean
              reconnect_paused_by_worker: boolean
              reliability_score: number
              respect_availability: boolean | null
              score_reason: string | null
              selected_community_id: string | null
              service_types: string[]
              stale_device: boolean
              stale_since: string | null
              timezone: string | null
              total_bookings_completed: number
              total_earnings: number | null
              total_ratings: number | null
              total_requests_7d: number
              updated_at: string
              upi_id: string | null
              upi_qr_payload: string | null
              upi_qr_uploaded_at: string | null
              upi_qr_url: string | null
              user_id: string | null
            }
            SetofOptions: {
              from: "*"
              to: "workers"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: { p_worker: Json }
            Returns: {
              acceptance_rate_7d: number | null
              account_holder_name: string | null
              admin_fault_7d: number
              admin_override_rating: number | null
              app_platform: string | null
              app_standby_bucket: string | null
              app_state: string | null
              app_version: string | null
              approval_rejection_reason: string | null
              approval_reviewed_at: string | null
              approval_reviewed_by: string | null
              approval_status: string
              archived_provider_snapshot: Json | null
              auto_pause_notified_at: string | null
              auto_paused_at: string | null
              auto_paused_reason: string | null
              auto_paused_restored_at: string | null
              auto_paused_source: string | null
              availability_last_changed_at: string | null
              availability_last_reason: string | null
              availability_last_source: string | null
              availability_requires_approval: boolean
              availability_state: string
              bank_account_number: string | null
              bank_details_source: string | null
              bank_details_verified: boolean
              bank_name: string | null
              bank_verification_notes: string | null
              bank_verification_status: string
              bank_verified_at: string | null
              battery_hint_shown_at: string | null
              battery_optimization_disabled: boolean | null
              battery_optimization_status: string | null
              battery_optimized: boolean | null
              blocked_at: string | null
              blocked_by: string | null
              blocked_reason: string | null
              blocked_until: string | null
              build_number: string | null
              cashfree_beneficiary_address: string | null
              cashfree_beneficiary_email: string | null
              cashfree_beneficiary_id: string | null
              cashfree_beneficiary_instrument: string | null
              cashfree_beneficiary_last_attempt_at: string | null
              cashfree_beneficiary_last_error: string | null
              cashfree_beneficiary_next_retry_at: string | null
              cashfree_beneficiary_retry_count: number
              cashfree_beneficiary_status: string
              cashfree_beneficiary_synced_at: string | null
              cashfree_review_flagged_at: string | null
              cashfree_review_reason: string | null
              cashfree_review_related_worker_id: string | null
              cashfree_shared_bank_approved_at: string | null
              cashfree_shared_bank_approved_by: string | null
              communities: string[] | null
              community: string | null
              consecutive_delivery_failures: number
              cook_cuisine_tags: string[]
              created_at: string
              daily_duty_started_at: string | null
              daily_streak_count: number
              deleted_at: string | null
              deleted_by: string | null
              deletion_reason: string | null
              device_info: Json | null
              device_manufacturer: string | null
              dispatch_cooldown_until: string | null
              fcm_last_fail_at: string | null
              fcm_last_fail_reason: string | null
              fcm_last_send_at: string | null
              fcm_token: string | null
              fcm_token_platform: string | null
              fcm_token_status: string
              fcm_token_updated_at: string | null
              first_booking_completed_at: string | null
              full_name: string
              id: string
              ifsc_code: string | null
              in_geofence: boolean | null
              is_active: boolean
              is_available: boolean | null
              is_blocked: boolean
              is_busy: boolean | null
              is_core_worker: boolean
              last_7_days_completed_bookings: number
              last_7_days_online_hours: number
              last_acknowledged_booking_at: string | null
              last_active_at: string | null
              last_app_opened_at: string | null
              last_booking_completed_at: string | null
              last_boot_android_version: string | null
              last_boot_at: string | null
              last_boot_oem: string | null
              last_device_ack_at: string | null
              last_fcm_success_at: string | null
              last_fcm_token_refresh_at: string | null
              last_heartbeat_at: string | null
              last_keepalive_ack_at: string | null
              last_keepalive_sent_at: string | null
              last_lat: number | null
              last_lng: number | null
              last_notification_received_at: string | null
              last_offer_at: string | null
              last_popup_ack_at: string | null
              last_push_error_at: string | null
              last_push_error_code: string | null
              last_push_success_at: string | null
              last_reconnect_reminder_at: string | null
              last_seen_at: string | null
              last_streak_date: string | null
              last_verified_app_open_at: string | null
              location_enabled: boolean | null
              no_ack_count: number | null
              not_reached_7d: number
              notification_health: string
              notification_health_score: number
              notification_health_updated_at: string | null
              notification_permission: string | null
              notification_permission_granted: boolean | null
              notification_repair_failures: number
              operational_archived_at: string | null
              overlay_permission: string | null
              overlay_permission_granted: boolean | null
              overlay_permission_updated_at: string | null
              passbook_url: string | null
              payout_address: string | null
              payout_email: string | null
              payout_last_error: string | null
              payout_provider_preference: string | null
              payout_ready: boolean
              payout_verified_at: string | null
              pending_permanent_delete_at: string | null
              permissions_onboarded_at: string | null
              phone: string
              photo_url: string | null
              preferred_language: string | null
              preferred_payout_method: string | null
              priority_score: number
              priority_score_updated_at: string | null
              push_block_reason: string | null
              push_deprioritized_until: string | null
              push_health_status: string
              rating: number | null
              rating_bucket: string
              razorpay_bank_fund_account_id: string | null
              razorpay_contact_id: string | null
              razorpay_fund_account_id: string | null
              razorpay_vpa_fund_account_id: string | null
              reachability_score: number | null
              reachability_status: string | null
              reconnect_paused_by_admin: boolean
              reconnect_paused_by_worker: boolean
              reliability_score: number
              respect_availability: boolean | null
              score_reason: string | null
              selected_community_id: string | null
              service_types: string[]
              stale_device: boolean
              stale_since: string | null
              timezone: string | null
              total_bookings_completed: number
              total_earnings: number | null
              total_ratings: number | null
              total_requests_7d: number
              updated_at: string
              upi_id: string | null
              upi_qr_payload: string | null
              upi_qr_uploaded_at: string | null
              upi_qr_url: string | null
              user_id: string | null
            }
            SetofOptions: {
              from: "*"
              to: "workers"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      admin_worker_archive_preflight: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_worker_availability_diagnosis: {
        Args: { p_community: string }
        Returns: Json
      }
      admin_worker_bank_evidence: { Args: { p_worker: string }; Returns: Json }
      admin_worker_display: {
        Args: { p_worker?: string }
        Returns: {
          acceptance_rate_7d: number | null
          account_holder_name: string | null
          admin_fault_7d: number
          admin_override_rating: number | null
          app_platform: string | null
          app_standby_bucket: string | null
          app_state: string | null
          app_version: string | null
          approval_rejection_reason: string | null
          approval_reviewed_at: string | null
          approval_reviewed_by: string | null
          approval_status: string
          archived_provider_snapshot: Json | null
          auto_pause_notified_at: string | null
          auto_paused_at: string | null
          auto_paused_reason: string | null
          auto_paused_restored_at: string | null
          auto_paused_source: string | null
          availability_last_changed_at: string | null
          availability_last_reason: string | null
          availability_last_source: string | null
          availability_requires_approval: boolean
          availability_state: string
          bank_account_number: string | null
          bank_details_source: string | null
          bank_details_verified: boolean
          bank_name: string | null
          bank_verification_notes: string | null
          bank_verification_status: string
          bank_verified_at: string | null
          battery_hint_shown_at: string | null
          battery_optimization_disabled: boolean | null
          battery_optimization_status: string | null
          battery_optimized: boolean | null
          blocked_at: string | null
          blocked_by: string | null
          blocked_reason: string | null
          blocked_until: string | null
          build_number: string | null
          cashfree_beneficiary_address: string | null
          cashfree_beneficiary_email: string | null
          cashfree_beneficiary_id: string | null
          cashfree_beneficiary_instrument: string | null
          cashfree_beneficiary_last_attempt_at: string | null
          cashfree_beneficiary_last_error: string | null
          cashfree_beneficiary_next_retry_at: string | null
          cashfree_beneficiary_retry_count: number
          cashfree_beneficiary_status: string
          cashfree_beneficiary_synced_at: string | null
          cashfree_review_flagged_at: string | null
          cashfree_review_reason: string | null
          cashfree_review_related_worker_id: string | null
          cashfree_shared_bank_approved_at: string | null
          cashfree_shared_bank_approved_by: string | null
          communities: string[] | null
          community: string | null
          consecutive_delivery_failures: number
          cook_cuisine_tags: string[]
          created_at: string
          daily_duty_started_at: string | null
          daily_streak_count: number
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          device_info: Json | null
          device_manufacturer: string | null
          dispatch_cooldown_until: string | null
          fcm_last_fail_at: string | null
          fcm_last_fail_reason: string | null
          fcm_last_send_at: string | null
          fcm_token: string | null
          fcm_token_platform: string | null
          fcm_token_status: string
          fcm_token_updated_at: string | null
          first_booking_completed_at: string | null
          full_name: string
          id: string
          ifsc_code: string | null
          in_geofence: boolean | null
          is_active: boolean
          is_available: boolean | null
          is_blocked: boolean
          is_busy: boolean | null
          is_core_worker: boolean
          last_7_days_completed_bookings: number
          last_7_days_online_hours: number
          last_acknowledged_booking_at: string | null
          last_active_at: string | null
          last_app_opened_at: string | null
          last_booking_completed_at: string | null
          last_boot_android_version: string | null
          last_boot_at: string | null
          last_boot_oem: string | null
          last_device_ack_at: string | null
          last_fcm_success_at: string | null
          last_fcm_token_refresh_at: string | null
          last_heartbeat_at: string | null
          last_keepalive_ack_at: string | null
          last_keepalive_sent_at: string | null
          last_lat: number | null
          last_lng: number | null
          last_notification_received_at: string | null
          last_offer_at: string | null
          last_popup_ack_at: string | null
          last_push_error_at: string | null
          last_push_error_code: string | null
          last_push_success_at: string | null
          last_reconnect_reminder_at: string | null
          last_seen_at: string | null
          last_streak_date: string | null
          last_verified_app_open_at: string | null
          location_enabled: boolean | null
          no_ack_count: number | null
          not_reached_7d: number
          notification_health: string
          notification_health_score: number
          notification_health_updated_at: string | null
          notification_permission: string | null
          notification_permission_granted: boolean | null
          notification_repair_failures: number
          operational_archived_at: string | null
          overlay_permission: string | null
          overlay_permission_granted: boolean | null
          overlay_permission_updated_at: string | null
          passbook_url: string | null
          payout_address: string | null
          payout_email: string | null
          payout_last_error: string | null
          payout_provider_preference: string | null
          payout_ready: boolean
          payout_verified_at: string | null
          pending_permanent_delete_at: string | null
          permissions_onboarded_at: string | null
          phone: string
          photo_url: string | null
          preferred_language: string | null
          preferred_payout_method: string | null
          priority_score: number
          priority_score_updated_at: string | null
          push_block_reason: string | null
          push_deprioritized_until: string | null
          push_health_status: string
          rating: number | null
          rating_bucket: string
          razorpay_bank_fund_account_id: string | null
          razorpay_contact_id: string | null
          razorpay_fund_account_id: string | null
          razorpay_vpa_fund_account_id: string | null
          reachability_score: number | null
          reachability_status: string | null
          reconnect_paused_by_admin: boolean
          reconnect_paused_by_worker: boolean
          reliability_score: number
          respect_availability: boolean | null
          score_reason: string | null
          selected_community_id: string | null
          service_types: string[]
          stale_device: boolean
          stale_since: string | null
          timezone: string | null
          total_bookings_completed: number
          total_earnings: number | null
          total_ratings: number | null
          total_requests_7d: number
          updated_at: string
          upi_id: string | null
          upi_qr_payload: string | null
          upi_qr_uploaded_at: string | null
          upi_qr_url: string | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "workers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_worker_financial_display: {
        Args: { p_ids?: string[] }
        Returns: {
          acceptance_rate_7d: number | null
          account_holder_name: string | null
          admin_fault_7d: number
          admin_override_rating: number | null
          app_platform: string | null
          app_standby_bucket: string | null
          app_state: string | null
          app_version: string | null
          approval_rejection_reason: string | null
          approval_reviewed_at: string | null
          approval_reviewed_by: string | null
          approval_status: string
          archived_provider_snapshot: Json | null
          auto_pause_notified_at: string | null
          auto_paused_at: string | null
          auto_paused_reason: string | null
          auto_paused_restored_at: string | null
          auto_paused_source: string | null
          availability_last_changed_at: string | null
          availability_last_reason: string | null
          availability_last_source: string | null
          availability_requires_approval: boolean
          availability_state: string
          bank_account_number: string | null
          bank_details_source: string | null
          bank_details_verified: boolean
          bank_name: string | null
          bank_verification_notes: string | null
          bank_verification_status: string
          bank_verified_at: string | null
          battery_hint_shown_at: string | null
          battery_optimization_disabled: boolean | null
          battery_optimization_status: string | null
          battery_optimized: boolean | null
          blocked_at: string | null
          blocked_by: string | null
          blocked_reason: string | null
          blocked_until: string | null
          build_number: string | null
          cashfree_beneficiary_address: string | null
          cashfree_beneficiary_email: string | null
          cashfree_beneficiary_id: string | null
          cashfree_beneficiary_instrument: string | null
          cashfree_beneficiary_last_attempt_at: string | null
          cashfree_beneficiary_last_error: string | null
          cashfree_beneficiary_next_retry_at: string | null
          cashfree_beneficiary_retry_count: number
          cashfree_beneficiary_status: string
          cashfree_beneficiary_synced_at: string | null
          cashfree_review_flagged_at: string | null
          cashfree_review_reason: string | null
          cashfree_review_related_worker_id: string | null
          cashfree_shared_bank_approved_at: string | null
          cashfree_shared_bank_approved_by: string | null
          communities: string[] | null
          community: string | null
          consecutive_delivery_failures: number
          cook_cuisine_tags: string[]
          created_at: string
          daily_duty_started_at: string | null
          daily_streak_count: number
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          device_info: Json | null
          device_manufacturer: string | null
          dispatch_cooldown_until: string | null
          fcm_last_fail_at: string | null
          fcm_last_fail_reason: string | null
          fcm_last_send_at: string | null
          fcm_token: string | null
          fcm_token_platform: string | null
          fcm_token_status: string
          fcm_token_updated_at: string | null
          first_booking_completed_at: string | null
          full_name: string
          id: string
          ifsc_code: string | null
          in_geofence: boolean | null
          is_active: boolean
          is_available: boolean | null
          is_blocked: boolean
          is_busy: boolean | null
          is_core_worker: boolean
          last_7_days_completed_bookings: number
          last_7_days_online_hours: number
          last_acknowledged_booking_at: string | null
          last_active_at: string | null
          last_app_opened_at: string | null
          last_booking_completed_at: string | null
          last_boot_android_version: string | null
          last_boot_at: string | null
          last_boot_oem: string | null
          last_device_ack_at: string | null
          last_fcm_success_at: string | null
          last_fcm_token_refresh_at: string | null
          last_heartbeat_at: string | null
          last_keepalive_ack_at: string | null
          last_keepalive_sent_at: string | null
          last_lat: number | null
          last_lng: number | null
          last_notification_received_at: string | null
          last_offer_at: string | null
          last_popup_ack_at: string | null
          last_push_error_at: string | null
          last_push_error_code: string | null
          last_push_success_at: string | null
          last_reconnect_reminder_at: string | null
          last_seen_at: string | null
          last_streak_date: string | null
          last_verified_app_open_at: string | null
          location_enabled: boolean | null
          no_ack_count: number | null
          not_reached_7d: number
          notification_health: string
          notification_health_score: number
          notification_health_updated_at: string | null
          notification_permission: string | null
          notification_permission_granted: boolean | null
          notification_repair_failures: number
          operational_archived_at: string | null
          overlay_permission: string | null
          overlay_permission_granted: boolean | null
          overlay_permission_updated_at: string | null
          passbook_url: string | null
          payout_address: string | null
          payout_email: string | null
          payout_last_error: string | null
          payout_provider_preference: string | null
          payout_ready: boolean
          payout_verified_at: string | null
          pending_permanent_delete_at: string | null
          permissions_onboarded_at: string | null
          phone: string
          photo_url: string | null
          preferred_language: string | null
          preferred_payout_method: string | null
          priority_score: number
          priority_score_updated_at: string | null
          push_block_reason: string | null
          push_deprioritized_until: string | null
          push_health_status: string
          rating: number | null
          rating_bucket: string
          razorpay_bank_fund_account_id: string | null
          razorpay_contact_id: string | null
          razorpay_fund_account_id: string | null
          razorpay_vpa_fund_account_id: string | null
          reachability_score: number | null
          reachability_status: string | null
          reconnect_paused_by_admin: boolean
          reconnect_paused_by_worker: boolean
          reliability_score: number
          respect_availability: boolean | null
          score_reason: string | null
          selected_community_id: string | null
          service_types: string[]
          stale_device: boolean
          stale_since: string | null
          timezone: string | null
          total_bookings_completed: number
          total_earnings: number | null
          total_ratings: number | null
          total_requests_7d: number
          updated_at: string
          upi_id: string | null
          upi_qr_payload: string | null
          upi_qr_uploaded_at: string | null
          upi_qr_url: string | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "workers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_worker_health_buckets: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_worker_issue_daily_analytics: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_worker_issue_impact: {
        Args: { p_worker_ids: string[] }
        Returns: {
          estimated_revenue_lost: number
          last_accepted_at: string
          last_completed_at: string
          last_contact_note: string
          last_contact_outcome: string
          last_contacted_at: string
          last_contacted_by_name: string
          missed_7d: number
          missed_today: number
          worker_id: string
        }[]
      }
      admin_worker_performance: {
        Args: { _filters?: Json; _limit?: number; _offset?: number }
        Returns: Json
      }
      admin_worker_performance_detail: {
        Args: {
          _end: string
          _limit?: number
          _offset?: number
          _start: string
          _worker: string
        }
        Returns: Json
      }
      admin_worker_performance_distribution: {
        Args: { _community?: string; _end: string; _start: string }
        Returns: Json
      }
      admin_worker_performance_followup: {
        Args: {
          _note: string
          _reasons: string[]
          _request: string
          _scheduled: string
          _status: string
          _worker: string
        }
        Returns: Json
      }
      admin_worker_performance_settings_update: {
        Args: { _settings: Json }
        Returns: Json
      }
      admin_worker_push_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          accepts_last_24h: number
          android_version: string
          app_version: string
          consecutive_no_ack_count: number
          device_manufacturer: string
          device_model: string
          full_name: string
          has_fcm_token: boolean
          last_acknowledged_booking_at: string
          last_device_ack_at: string
          last_heartbeat_at: string
          last_notification_received_at: string
          last_push_error_at: string
          last_push_error_code: string
          last_push_success_at: string
          needs_battery_config: boolean
          no_ack_last_24h: number
          offers_last_24h: number
          phone: string
          push_deprioritized_until: string
          push_health_status: string
          worker_id: string
        }[]
      }
      admin_worker_reach_audit: {
        Args: Record<PropertyKey, never>
        Returns: {
          app_version: string
          battery_optimization_disabled: boolean
          category: string
          communities: string[]
          device_manufacturer: string
          evidence: string
          fcm_token_present: boolean
          fcm_token_status: string
          full_name: string
          is_active: boolean
          is_available: boolean
          is_blocked: boolean
          is_busy: boolean
          is_dispatch_eligible: boolean
          is_online: boolean
          is_reachable: boolean
          last_acknowledged_booking_at: string
          last_app_opened_at: string
          last_booking_completed_at: string
          last_heartbeat_at: string
          last_offer_at: string
          last_seen_at: string
          no_ack_count: number
          notification_permission_granted: boolean
          offers_accepted_today: number
          offers_no_ack_today: number
          offers_rejected_today: number
          offers_timeout_today: number
          offers_today: number
          phone: string
          primary_reason: string
          push_health_status: string
          reachability_score: number
          reachability_status: string
          recommended_fix: string
          service_types: string[]
          worker_id: string
        }[]
      }
      admin_worker_reach_audit_counts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_worker_rollout_status: {
        Args: { p_target_version?: string }
        Returns: {
          ack_rate_7d: number
          acks_7d: number
          app_version: string
          build_number: string
          fcm_token_status: string
          fcm_token_updated_at: string
          full_name: string
          has_fcm_token: boolean
          is_active: boolean
          is_available: boolean
          last_accepted_booking_at: string
          last_device_ack_at: string
          last_heartbeat_at: string
          last_push_sent_at: string
          last_visible_booking_at: string
          offers_7d: number
          phone: string
          target_version: string
          update_required: boolean
          worker_id: string
        }[]
      }
      admin_worker_status_bulk: {
        Args: Record<PropertyKey, never>
        Returns: {
          is_online: boolean
          is_reachable: boolean
          reason: string
          status: string
          worker_id: string
        }[]
      }
      admin_worker_status_counts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_worker_status_list: {
        Args: {
          _community?: string
          _search?: string
          _service?: string
          _tab?: string
        }
        Returns: {
          app_version: string
          communities: string[]
          current_booking_id: string
          fcm_token_present: boolean
          full_name: string
          is_active: boolean
          is_available: boolean
          is_busy: boolean
          issue_flags: Json
          last_device_ack_at: string
          last_heartbeat_at: string
          no_ack_count: number
          phone: string
          push_deprioritized_until: string
          reachable: boolean
          services: string[]
          status: string
          today_completed: number
          worker_id: string
        }[]
      }
      admin_worker_status_one: { Args: { p_worker_id: string }; Returns: Json }
      admin_worker_support_alert_action: {
        Args: { _action: string; _alert: string; _note?: string }
        Returns: Json
      }
      admin_worker_support_alerts: {
        Args: {
          _limit?: number
          _offset?: number
          _status?: string
          _type?: string
        }
        Returns: Json
      }
      admin_worker_version_fleet: {
        Args: Record<PropertyKey, never>
        Returns: {
          app_version: string
          available_workers: number
          build_number: string
          last_seen: string
          workers: number
        }[]
      }
      app_release_apply_report: {
        Args: {
          p_evidence: string
          p_key_hash: string
          p_phase: number
          p_repo_build: number
          p_repo_version: string
          p_status: string
        }
        Returns: Json
      }
      app_release_for_key: { Args: { p_key_hash: string }; Returns: Json }
      app_release_record_store_lookup: {
        Args: {
          p_actor: string
          p_app: string
          p_platform: string
          p_source: string
          p_version: string
        }
        Returns: undefined
      }
      apply_cashfree_status_for_payout: {
        Args: {
          _detail: Json
          _event_key: string
          _expected_payout_id: string
          _reason: string
          _status: string
          _transfer_ref: string
          _utr: string
        }
        Returns: Json
      }
      apply_cashfree_status_with_evidence: {
        Args: {
          _detail: Json
          _event_key: string
          _reason: string
          _status: string
          _transfer_ref: string
          _utr: string
        }
        Returns: Json
      }
      apply_razorpayx_status_only: {
        Args: { _ref: string; _status: string }
        Returns: Json
      }
      approve_worker_payout: {
        Args: { p_admin_notes?: string; p_payout_id: string }
        Returns: Json
      }
      assign_booking_to_next_worker: {
        Args: { p_booking_id: string }
        Returns: Record<string, unknown>
      }
      assign_to_next_worker: { Args: { p_booking_id: string }; Returns: Json }
      assign_worker: {
        Args: { p_booking_id: string; p_worker_id: string }
        Returns: undefined
      }
      assign_worker_to_booking:
        | { Args: { p_booking_id: string; p_worker_id: string }; Returns: Json }
        | {
            Args: {
              p_assigned_by?: string
              p_booking_id: string
              p_worker_id: string
            }
            Returns: {
              accepted_at: string | null
              assigned_at: string | null
              assigned_by_admin: boolean
              assignment_method: string
              assignment_reason: string | null
              auto_complete_after_minutes: number | null
              auto_complete_at: string | null
              base_price_inr: number | null
              bathroom_count: number | null
              booking_type: string
              building_name: string | null
              can_cancel_until: string | null
              cancel_fault_party: string | null
              cancel_reason: string | null
              cancel_reason_code: string | null
              cancel_source: string | null
              cancelled_at: string | null
              community: string
              completed_at: string | null
              completed_by: string | null
              completed_count_at_booking: number | null
              completion_otp: string | null
              completion_source: string | null
              confirmed_at: string | null
              cook_cuisine_pref: string | null
              cook_gender_pref: string | null
              created_at: string
              cust_name: string
              cust_phone: string
              discount_inr: number
              discount_reason: string | null
              dish_intensity: string | null
              dish_intensity_extra_inr: number | null
              dispatch_anomaly: string | null
              dispatch_anomaly_at: string | null
              dispatch_attempts: number
              dispatch_expires_at: string | null
              dispatch_lock_until: string | null
              dispatch_started_at: string | null
              dispatch_status: string
              family_count: number | null
              flat_no: string
              flat_size: string | null
              food_pref: string | null
              glass_partition_fee: number | null
              has_glass_partition: boolean | null
              id: string
              is_demo: boolean
              last_dispatch_at: string | null
              loyalty_surcharge_inr: number
              loyalty_surge_amount: number
              loyalty_tier_id: string | null
              maid_tasks: Database["public"]["Enums"]["maid_task"][] | null
              manual_assignment_reason: string | null
              manual_assignment_required: boolean
              manual_assignment_required_at: string | null
              notes: string | null
              on_the_way_at: string | null
              otp_verified_at: string | null
              paid_at: string | null
              paid_confirmed_at: string | null
              paid_confirmed_by_user: boolean | null
              pay_enabled_at: string | null
              payment_amount_inr: number | null
              payment_method: string | null
              payment_status: string | null
              payout_amount: number | null
              prealert_sent: boolean
              preferred_worker_id: string | null
              previous_booking_id: string | null
              price_inr: number | null
              razorpay_order_id: string | null
              razorpay_paid_amount: number | null
              razorpay_payment_id: string | null
              razorpay_signature: string | null
              reach_confirmed_at: string | null
              reach_confirmed_by: string | null
              reach_status: string | null
              request_id: string | null
              scheduled_date: string | null
              scheduled_time: string | null
              service_type: string
              slot_surge_amount: number
              slot_surge_time: string | null
              start_otp_required: boolean
              started_at: string | null
              status: string
              surcharge_amount: number | null
              surcharge_reason: string | null
              updated_at: string
              user_id: string
              user_marked_paid_at: string | null
              user_payment_utr: string | null
              user_reminder_sent: boolean | null
              waiting_busy_worker_count: number | null
              waiting_started_at: string | null
              waiting_until: string | null
              wallet_used_amount: number | null
              worker_collected_at: string | null
              worker_collected_payment: boolean | null
              worker_collection_method: string | null
              worker_id: string | null
              worker_name: string | null
              worker_phone: string | null
              worker_photo_url: string | null
              worker_rejected_count: number
              worker_upi: string | null
            }
            SetofOptions: {
              from: "*"
              to: "bookings"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      atomic_accept_booking: {
        Args: {
          p_booking_id: string
          p_worker_id: string
          p_worker_name?: string
          p_worker_phone?: string
        }
        Returns: {
          accepted: boolean
          message: string
        }[]
      }
      attach_tip_razorpay_order: {
        Args: { p_razorpay_order_id: string; p_tip_payment_id: string }
        Returns: Json
      }
      auto_cancel_stale_instant_bookings: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      auto_complete_assigned: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      auto_enable_stale_offline_workers: {
        Args: Record<PropertyKey, never>
        Returns: {
          hours_offline: number
          worker_id: string
        }[]
      }
      auto_handle_overdue_bookings: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      auto_heal_stale_worker_busy: {
        Args: Record<PropertyKey, never>
        Returns: {
          was_fixed: boolean
          worker_id: string
          worker_name: string
        }[]
      }
      auto_offline_stale_heartbeat_workers: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      auto_schedule_failed_payout_retries: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      auto_unblock_expired_workers: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      bath_total_price: {
        Args: { p_community?: string; p_count: number }
        Returns: number
      }
      beneficiary_sync_candidates: {
        Args: { p_limit?: number }
        Returns: string[]
      }
      booking_effective_slot: {
        Args: { p_booking_id: string }
        Returns: {
          eff_day: number
          eff_slot: string
          slot_source: string
        }[]
      }
      booking_offer_open: { Args: { p_booking_id: string }; Returns: boolean }
      bulkpe_rpd_commit: {
        Args: {
          p_created_at: string
          p_envelope: Json
          p_masked_account: string
          p_masked_ifsc: string
          p_masked_name: string
          p_reference_id: string
          p_status: string
          p_transaction_id: string
        }
        Returns: boolean
      }
      bulkpe_rpd_commit_v2: {
        Args: {
          p_charge: number
          p_created_at: string
          p_envelope: Json
          p_evidence_source: string
          p_gst: number
          p_masked_account: string
          p_masked_ifsc: string
          p_masked_name: string
          p_reference_id: string
          p_status: string
          p_transaction_id: string
        }
        Returns: boolean
      }
      bulkpe_rpd_commit_v3: {
        Args: {
          p_charge: number
          p_created_at: string
          p_credit_amount: number
          p_envelope: Json
          p_evidence_source: string
          p_gst: number
          p_masked_account: string
          p_masked_ifsc: string
          p_masked_name: string
          p_reference_id: string
          p_status: string
          p_transaction_id: string
          p_utr: string
        }
        Returns: boolean
      }
      bulkpe_rpd_creation_claim: {
        Args: { p_admin_id: string; p_consent: boolean }
        Returns: Json
      }
      bulkpe_rpd_creation_finish: {
        Args: {
          p_claim_token: string
          p_payment_link: string
          p_reference_id: string
          p_transaction_id: string
        }
        Returns: boolean
      }
      bytea_to_text: { Args: { data: string }; Returns: string }
      cashfree_auto_retry_candidates: {
        Args: { _limit?: number }
        Returns: {
          payout_id: string
        }[]
      }
      cashfree_partner_recovery_proof: {
        Args: { _payout_id: string }
        Returns: Json
      }
      check_dispatch_stuck_bookings: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      check_expired_assignments: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      check_instant_supply: { Args: { p_community: string }; Returns: number }
      check_instant_supply_for_service: {
        Args: { p_community: string; p_service_type: string }
        Returns: number
      }
      check_payout_eligibility: { Args: { p_payout_id: string }; Returns: Json }
      check_worker_login_eligibility: {
        Args: { p_phone: string }
        Returns: Json
      }
      claim_cashfree_imps_transfer: {
        Args: {
          _admin_explicit: boolean
          _amount_paise: number
          _available_paise: number
          _beneficiary: string
          _fee_paise: number
          _gst_paise: number
          _payout_id: string
        }
        Returns: {
          attempt_id: string
          attempt_no: number
          idempotency_key: string
        }[]
      }
      claim_internal_test_payout: {
        Args: { _payout_id: string }
        Returns: {
          amount_paise: number
          attempt_id: string
          beneficiary_id: string
          idempotency_key: string
        }[]
      }
      claim_payout_for_initiation: {
        Args: { _payout_id: string; _source: string }
        Returns: {
          attempt_id: string
          attempt_no: number
          idempotency_key: string
        }[]
      }
      claim_practice_push_attempt: {
        Args: {
          p_expires_at: string
          p_practice_id: string
          p_token_sha256: string
          p_user_id: string
        }
        Returns: string
      }
      claim_upi_payout_for_initiation: {
        Args: { _payout_id: string }
        Returns: {
          attempt_id: string
          attempt_no: number
          idempotency_key: string
        }[]
      }
      cleanup_old_booking_requests: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_old_heartbeats: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_old_presence_snapshots: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_old_support_chats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_old_worker_busy_logs: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_payment_intents: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_stale_worker_busy_flags: {
        Args: Record<PropertyKey, never>
        Returns: {
          was_busy: boolean
          worker_id: string
          worker_name: string
        }[]
      }
      compute_worker_availability_state: {
        Args: { _worker_id: string }
        Returns: string
      }
      compute_worker_reachability: {
        Args: { p_worker_id: string }
        Returns: string
      }
      confirm_cashfree_bank_beneficiary: {
        Args: {
          _account_hash: string
          _address: string
          _beneficiary: string
          _email: string
          _holder: string
          _ifsc: string
          _worker_id: string
        }
        Returns: boolean
      }
      confirm_tip_razorpay: {
        Args: {
          p_amount_inr: number
          p_razorpay_order_id: string
          p_razorpay_payment_id: string
          p_tip_payment_id: string
        }
        Returns: Json
      }
      count_matching_busy_workers: {
        Args: { p_booking_id: string }
        Returns: {
          busy_count: number
          worker_ids: string[]
        }[]
      }
      create_admin_email_user: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      create_booking_from_checkout_atomic: {
        Args: { p_razorpay_payment_id?: string; p_request_id: string }
        Returns: Json
      }
      create_wallet_booking: {
        Args: { p_amount_inr: number; p_booking: Json; p_user_id: string }
        Returns: Json
      }
      create_worker_payout_on_completion_for: {
        Args: { p_booking_id: string }
        Returns: undefined
      }
      credit_wallet_on_cancel: {
        Args: {
          p_booking_id: string
          p_reason?: string
          p_skip_booking_update?: boolean
        }
        Returns: Json
      }
      current_worker_id: { Args: Record<PropertyKey, never>; Returns: string }
      customer_cancel_booking:
        | { Args: { p_booking_id: string; p_reason?: string }; Returns: Json }
        | {
            Args: {
              p_booking_id: string
              p_idempotency_key: string
              p_reason: string
              p_user_id: string
            }
            Returns: Json
          }
      customer_cancellation_policy: {
        Args: { p_booking_id: string; p_user_id: string }
        Returns: Json
      }
      customer_report_issue: {
        Args: {
          p_booking_id: string
          p_description: string
          p_issue_type: string
          p_user_id: string
        }
        Returns: Json
      }
      debit_wallet_for_booking: {
        Args: { p_amount: number; p_booking_id: string }
        Returns: undefined
      }
      delete_my_data: { Args: Record<PropertyKey, never>; Returns: undefined }
      delete_worker_cascade: {
        Args: { p_worker_id: string }
        Returns: undefined
      }
      detect_and_suppress_silent_workers: {
        Args: Record<PropertyKey, never>
        Returns: {
          suppressed_until: string
          worker_id: string
        }[]
      }
      dispatch_all_tried_alert: {
        Args: { p_booking: string; p_eligible: string[] }
        Returns: Json
      }
      dispatch_booking: { Args: { p_booking_id: string }; Returns: undefined }
      dispatch_health_probe: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dispatch_retry_unacked_once: {
        Args: {
          p_batch?: number
          p_booking: string
          p_eligible: string[]
          p_ttl_seconds?: number
        }
        Returns: Json
      }
      enqueue_payout_success_notification: {
        Args: { _payout_id: string }
        Returns: undefined
      }
      ensure_worker_profile: { Args: Record<PropertyKey, never>; Returns: Json }
      escalate_booking_manual_assignment: {
        Args: { p_booking_id: string; p_reason?: string }
        Returns: Json
      }
      escalate_overdue_bookings: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json }
      filter_reachable_workers: {
        Args: { p_worker_ids: string[] }
        Returns: {
          reachable: boolean
          reason: string
          worker_id: string
        }[]
      }
      generate_worker_payout_address: {
        Args: { _community: string }
        Returns: string
      }
      get_academy_lesson_quiz: { Args: { p_lesson_id: string }; Returns: Json }
      get_active_booking_statuses: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_app_setting: { Args: { k: string }; Returns: string }
      get_app_update_decision:
        | {
            Args: { _app: string; _build: number; _platform: string }
            Returns: Json
          }
        | {
            Args: {
              _app: string
              _build: number
              _platform: string
              _version: string
            }
            Returns: Json
          }
      get_assigned_worker_info: {
        Args: { booking_id: string }
        Returns: {
          is_active: boolean
          service_types: string[]
          worker_id: string
          worker_name: string
        }[]
      }
      get_assigned_worker_safe_info: {
        Args: { p_booking_id: string }
        Returns: {
          worker_id: string
          worker_name: string
          worker_photo_url: string
          worker_rating: number
          worker_total_ratings: number
        }[]
      }
      get_auto_cancel_audit: {
        Args: {
          p_community?: string
          p_from?: string
          p_limit?: number
          p_reason?: string
          p_service?: string
          p_to?: string
          p_under_minutes?: number
          p_wrong_only?: boolean
        }
        Returns: {
          age_minutes: number
          booking_id: string
          booking_type: string
          cancel_reason: string
          cancel_source: string
          cancellation_function: string
          cancelled_at: string
          community: string
          created_at: string
          cust_name: string
          cust_phone: string
          decision_explanation: string
          dispatch_attempts: number
          flat_size: string
          is_wrong_cancellation: boolean
          last_offer_at: string
          matching_busy_workers_count: number
          service_type: string
          waiting_until: string
          was_waiting_for_worker: boolean
          workers_failed: number
          workers_notified: number
          workers_rejected: number
          workers_timedout: number
        }[]
      }
      get_availability_forecast: {
        Args: { p_community: string; p_service: string }
        Returns: {
          availability_pct: number
          bucket: string
          failed_bookings: number
          fulfilled_bookings: number
          hour_of_day: number
          total_bookings: number
        }[]
      }
      get_available_experts_for_booking: {
        Args: {
          p_booking_time?: string
          p_community: string
          p_service_type: string
        }
        Returns: {
          expert_id: string
          expert_name: string
          expert_phone: string
          expert_rating: number
          fcm_token: string
          priority_score: number
        }[]
      }
      get_available_workers_by_rating: {
        Args: { p_community?: string; p_service_type: string }
        Returns: {
          fcm_token: string
          full_name: string
          phone: string
          rating: number
          total_ratings: number
          worker_id: string
        }[]
      }
      get_available_workers_safe: {
        Args: { p_community?: string; p_service_type?: string }
        Returns: {
          full_name: string
          id: string
          photo_url: string
          rating: number
          service_types: string[]
          total_ratings: number
        }[]
      }
      get_blocked_auto_cancels: {
        Args: { p_hours?: number }
        Returns: {
          attempted_reason: string
          attempted_source: string
          attempted_status: string
          blocked_at: string
          booking_id: string
          dispatch_attempts: number
        }[]
      }
      get_booking_assignment_status: {
        Args: { p_booking_id: string }
        Returns: Json
      }
      get_booking_dispatch_audit: {
        Args: { p_booking_id: string }
        Returns: Json
      }
      get_booking_participants: {
        Args: { p_booking_id: string }
        Returns: {
          user_id: string
          worker_id: string
        }[]
      }
      get_booking_starvation_audit: {
        Args: { p_booking_id: string }
        Returns: Json
      }
      get_booking_status: { Args: { p_booking_id: string }; Returns: Json }
      get_cancel_reason_breakdown:
        | {
            Args: {
              p_community?: string
              p_end: string
              p_service?: string
              p_start: string
            }
            Returns: {
              count: number
              reason: string
            }[]
          }
        | {
            Args: {
              p_cancel_source?: string
              p_community?: string
              p_end: string
              p_service?: string
              p_start: string
            }
            Returns: {
              count: number
              reason: string
            }[]
          }
      get_cancellation_analytics: {
        Args: {
          p_cancelled_by?: string
          p_community?: string
          p_end: string
          p_service?: string
          p_start: string
          p_type?: string
        }
        Returns: Json
      }
      get_cancelled_booking_audit: {
        Args: { p_booking_id: string }
        Returns: Json
      }
      get_community_flats: {
        Args: { _building_id?: string; _community_id: string }
        Returns: {
          building_id: string
          community_id: string
          display_name: string
          flat_no: string
          id: string
        }[]
      }
      get_community_platform_fee_percent: {
        Args: { _community: string }
        Returns: number
      }
      get_community_types: {
        Args: Record<PropertyKey, never>
        Returns: {
          community_type: string
          flat_format: string
          id: string
          name: string
          value: string
        }[]
      }
      get_customer_booking_worker_reviews: {
        Args: {
          p_booking_id: string
          p_cursor_at?: string
          p_cursor_id?: string
          p_firebase_uid: string
          p_limit?: number
        }
        Returns: Json
      }
      get_dispatch_config:
        | {
            Args: { p_community: string; p_service_type: string }
            Returns: {
              dispatch_cooldown_seconds: number
              first_batch_size: number
              instant_expiry_minutes: number
              max_consecutive_timeouts: number
              max_dispatch_attempts: number
              max_total_requests: number
              retry_batch_size: number
              worker_ttl_seconds: number
            }[]
          }
        | {
            Args: {
              p_booking_type?: string
              p_community: string
              p_service_type: string
            }
            Returns: {
              dispatch_cooldown_seconds: number
              first_batch_size: number
              instant_expiry_minutes: number
              max_consecutive_timeouts: number
              max_dispatch_attempts: number
              max_total_requests: number
              retry_batch_size: number
              worker_ttl_seconds: number
            }[]
          }
      get_dispatch_eligible_worker_count: {
        Args: {
          p_community: string
          p_day?: number
          p_service: string
          p_slot?: string
        }
        Returns: number
      }
      get_dispatch_eligible_workers: {
        Args: {
          p_community: string
          p_day?: number
          p_service: string
          p_slot?: string
        }
        Returns: {
          full_name: string
          last_heartbeat_at: string
          last_seen_at: string
          phone: string
          worker_id: string
        }[]
      }
      get_dispatch_health: { Args: Record<PropertyKey, never>; Returns: Json }
      get_dispatch_simulation_summary: {
        Args: { p_days?: number }
        Returns: Json
      }
      get_edge_function_versions: {
        Args: Record<PropertyKey, never>
        Returns: {
          events_last_hour: number
          function_name: string
          last_seen_at: string
          observed_version: string
        }[]
      }
      get_eligible_workers: {
        Args: { p_community: string; p_limit?: number; p_service: string }
        Returns: {
          completed_bookings_count: number
          full_name: string
          is_fresh: boolean
          last_seen_at: string
          photo_url: string
          rating_avg: number
          rating_count: number
          worker_id: string
        }[]
      }
      get_emergency_pending_view: {
        Args: Record<PropertyKey, never>
        Returns: {
          age_minutes: number
          attempted_workers: Json
          booking_id: string
          booking_type: string
          community: string
          created_at: string
          cust_name: string
          cust_phone: string
          dispatch_attempts: number
          flat_no: string
          flat_size: string
          scheduled_date: string
          scheduled_time: string
          service_type: string
          status: string
        }[]
      }
      get_favorite_workers:
        | {
            Args: { p_community: string; p_service: string }
            Returns: {
              completed_bookings_count: number
              full_name: string
              is_online: boolean
              last_booking_at: string
              last_seen_at: string
              photo_url: string
              rating_avg: number
              rating_count: number
              worker_id: string
            }[]
          }
        | {
            Args: { p_community: string; p_service: string; p_user_id?: string }
            Returns: {
              completed_bookings_count: number
              full_name: string
              is_online: boolean
              last_booking_at: string
              last_seen_at: string
              photo_url: string
              rating_avg: number
              rating_count: number
              worker_id: string
            }[]
          }
      get_hourly_supply_demand: {
        Args: {
          p_booking_type?: string
          p_community?: string
          p_end_ts: string
          p_service_type?: string
          p_start_ts: string
        }
        Returns: {
          bookings_assigned: number
          bookings_completed: number
          bookings_created: number
          busy_workers: number
          hour_label: string
          hour_ts: string
          online_workers: number
          shortage_score: number
          total_active_workers: number
          utilization_pct: number
        }[]
      }
      get_hourly_worker_online_metrics: {
        Args: Record<PropertyKey, never>
        Returns: {
          hour: string
          workers_active_count: number
          workers_available_count: number
          workers_busy_count: number
          workers_online_count: number
        }[]
      }
      get_legal_pdfs: {
        Args: Record<PropertyKey, never>
        Returns: {
          privacy_url: string
          terms_url: string
        }[]
      }
      get_loyalty_tier_for_count: {
        Args: { p_count: number }
        Returns: {
          created_at: string
          id: string
          is_active: boolean
          max_completed: number | null
          min_completed: number
          surcharge_inr: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "dynamic_pricing_tiers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_most_requested_areas: {
        Args: { p_limit?: number }
        Returns: {
          display_area: string
          latest_request_at: string
          new_count: number
          normalized_area: string
          request_count: number
        }[]
      }
      get_my_active_booking: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_bank_details: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_cashfree_lifetime_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_community_earnings_board: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_customer_rating_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          avg_rating: number
          ratings_count: number
        }[]
      }
      get_my_customer_reviews: {
        Args: Record<PropertyKey, never>
        Returns: {
          booking_id: string
          comment: string
          created_at: string
          feedback_tags: string[]
          id: string
          rating: number
        }[]
      }
      get_my_earnings: {
        Args: { p_cursor?: string; p_limit?: number; p_status?: string }
        Returns: Json
      }
      get_my_late_start_status: {
        Args: { p_before?: number; p_booking_id?: string }
        Returns: Json
      }
      get_my_login_eligibility: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_payout_breakdown: { Args: { p_booking_id: string }; Returns: Json }
      get_my_payout_detail: { Args: { p_payout_id: string }; Returns: Json }
      get_my_payout_history: {
        Args: { p_cursor?: string; p_limit?: number }
        Returns: Json
      }
      get_my_payout_info_v1: { Args: { p_limit?: number }; Returns: Json }
      get_my_payout_readiness: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_payout_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_payout_v2_breakdown: {
        Args: { p_payout_id: string }
        Returns: Json
      }
      get_my_payout_v2_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_priority_score: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_service_pricing: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_start_otp: { Args: { p_booking_id: string }; Returns: Json }
      get_my_wallet_balance: {
        Args: Record<PropertyKey, never>
        Returns: {
          balance_inr: number
        }[]
      }
      get_my_wallet_transactions: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_inr: number
          booking_id: string
          created_at: string
          id: string
          reason: string
          type: string
        }[]
      }
      get_my_worker_operational_state: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_online_workers_count: {
        Args: { p_community: string }
        Returns: {
          fresh_count: number
          online_count: number
          service: string
          stale_count: number
          total_count: number
        }[]
      }
      get_online_workers_count_core: {
        Args: { p_community: string }
        Returns: {
          fresh_count: number
          service: string
          stale_count: number
          total_count: number
        }[]
      }
      get_ops_hourly_metrics: {
        Args: {
          p_community?: string
          p_end: string
          p_service?: string
          p_start: string
        }
        Returns: {
          acceptance_rate_pct: number
          assigned_auto_count: number
          assigned_manual_count: number
          avg_response_time_seconds: number
          bookings_instant: number
          bookings_scheduled: number
          bookings_total: number
          cancel_by_user_count: number
          cancel_by_worker_count: number
          cancel_total: number
          hour_label: string
          hour_start: string
          not_assigned_count: number
          rejection_count: number
          risk_score: number
          workers_available_count: number
          workers_busy_count: number
          workers_online_count: number
        }[]
      }
      get_ops_setting: { Args: { p_key: string }; Returns: string }
      get_or_create_invoice: {
        Args: {
          p_amount: number
          p_booking_id: string
          p_invoice_type: string
          p_payload: Json
        }
        Returns: {
          amount_inr: number
          booking_id: string
          created_at: string
          generated_by: string | null
          id: string
          invoice_no: string
          invoice_type: string
          payload: NonNullable<Json>
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_owner_managed_flat_size: {
        Args: { p_firebase_uid: string }
        Returns: Json
      }
      get_payout_health_today: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_payout_onboarding_policy: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_payout_reliability_metrics: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_payout_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      get_priority_shadow_comparison: {
        Args: Record<PropertyKey, never>
        Returns: {
          community: string
          completed_bookings: number
          diff: number
          full_name: string
          is_active: boolean
          rank_change: number
          rank_v2: number
          rank_v3: number
          score_v2: number
          score_v3: number
          v3_updated_at: string
          worker_id: string
        }[]
      }
      get_profile_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_public_app_config: { Args: Record<PropertyKey, never>; Returns: Json }
      get_realtime_active_workers: {
        Args: { p_community?: string; p_service?: string }
        Returns: {
          active_workers: number
          available_workers: number
          busy_workers: number
          offline_workers: number
        }[]
      }
      get_scheduled_slot_availability: {
        Args: { p_community: string; p_date: string; p_service_type: string }
        Returns: {
          slot_time: string
          worker_count: number
        }[]
      }
      get_setting: {
        Args: { p_default: string; p_key: string }
        Returns: string
      }
      get_setting_int: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      get_shared_bank_workers: {
        Args: { _worker_id: string }
        Returns: {
          beneficiary_id: string
          full_name: string
          worker_id: string
        }[]
      }
      get_slot_bookings_drilldown: {
        Args: {
          p_community: string
          p_end_date: string
          p_service_type: string
          p_slot_time: string
          p_start_date: string
        }
        Returns: {
          booking_id: string
          booking_type: string
          cancel_reason: string
          cancel_source: string
          created_at: string
          cust_name: string
          cust_phone: string
          scheduled_date: string
          scheduled_time: string
          status: string
          worker_id: string
          worker_name: string
        }[]
      }
      get_slot_demand_analytics: {
        Args: {
          p_community: string
          p_end_date: string
          p_service_type: string
          p_start_date: string
        }
        Returns: {
          bookings_cancelled: number
          bookings_completed: number
          bookings_created: number
          cancel_reasons: Json
          slot_time: string
        }[]
      }
      get_stuck_pending_bookings: {
        Args: { p_threshold_minutes?: number }
        Returns: {
          age_minutes: number
          booking_id: string
          booking_type: string
          community: string
          created_at: string
          cust_name: string
          dispatch_attempts: number
          dispatch_expires_at: string
          dispatch_status: string
          last_dispatch_event: string
          last_dispatch_event_at: string
          service_type: string
          workers_pending: number
          workers_rejected: number
          workers_timed_out: number
          workers_tried: number
        }[]
      }
      get_supply_gap_analysis: {
        Args: Record<PropertyKey, never>
        Returns: {
          acceptance_pct: number
          accepted: number
          hour_ist: number
          missed: number
          rejected: number
          total_requests: number
        }[]
      }
      get_user_post_launch_completed_count: {
        Args: { p_user_id: string }
        Returns: number
      }
      get_user_surge_amount: {
        Args: { p_user_id: string }
        Returns: {
          booking_count: number
          next_surge_amount: number
          next_tier_booking: number
          surge_amount: number
          tier_number: number
        }[]
      }
      get_worker_contact: { Args: { p_booking_id: string }; Returns: Json }
      get_worker_dispatch_scores: {
        Args: { p_worker_ids: string[] }
        Returns: {
          acceptance_rate: number
          accepted_count: number
          last_accepted_at: string
          last_completed_at: string
          predictive_score: number
          push_success_rate: number
          rejected_count: number
          rejection_rate: number
          timed_out_count: number
          timeout_rate: number
          total_requests: number
          worker_id: string
        }[]
      }
      get_worker_live_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          completed_7d: number
          live_priority_score: number
          worker_id: string
        }[]
      }
      get_worker_online_hourly: {
        Args: { p_community?: string; p_date: string }
        Returns: {
          available_workers_count: number
          busy_workers_count: number
          demand_count: number
          hour_label: string
          hour_start: string
          offline_workers_count: number
          online_workers_count: number
        }[]
      }
      get_worker_payout_onboarding_config: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_worker_performance_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          acceptance_rate: number
          accepted: number
          community: string
          completed: number
          completion_rate: number
          full_name: string
          id: string
          is_active: boolean
          is_available: boolean
          is_busy: boolean
          last_seen_at: string
          missed: number
          rating: number
          rejected: number
          req_accepted: number
          service_types: string[]
          total_earnings: number
          total_ratings: number
        }[]
      }
      get_worker_ranking_board: {
        Args: { p_community_id?: string }
        Returns: {
          avg_rating: number
          full_name: string
          is_me: boolean
          photo_url: string
          rank: number
          ratings_count: number
          worker_id: string
        }[]
      }
      get_worker_rating_distribution: {
        Args: Record<PropertyKey, never>
        Returns: {
          rating_range: string
          worker_count: number
        }[]
      }
      get_worker_score_debug: {
        Args: { p_community?: string; p_service_type?: string }
        Returns: {
          completed_7d: number
          effective_rating: number
          final_rank: number
          is_active: boolean
          is_available: boolean
          is_busy: boolean
          last_seen_at: string
          not_reached_7d: number
          priority_score: number
          rating_bucket: string
          score_reason: string
          score_updated_at: string
          worker_fault_7d: number
          worker_id: string
          worker_name: string
        }[]
      }
      get_worker_slot_supply: {
        Args: {
          p_community: string
          p_day_of_week: number
          p_service_type: string
        }
        Returns: {
          slot_time: string
          worker_count: number
        }[]
      }
      get_worker_supply_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          total_workers: number
          workers_active_last_3_days: number
          workers_active_last_7_days: number
          workers_active_today: number
          workers_available_now: number
          workers_busy_now: number
          workers_inactive_over_7_days: number
          workers_never_received_booking: number
          workers_offline_now: number
          workers_with_atleast_1_booking: number
        }[]
      }
      get_worker_upcoming_scheduled_bookings: {
        Args: { p_limit?: number }
        Returns: {
          booking_id: string
          community: string
          payout_amount: number
          price_inr: number
          scheduled_date: string
          scheduled_time: string
          service_type: string
          status: string
        }[]
      }
      get_workers_for_notification: {
        Args: { p_community: string; p_service_type: string }
        Returns: {
          fcm_token: string
          worker_id: string
        }[]
      }
      get_workers_for_slot: {
        Args: {
          p_community: string
          p_day_of_week: number
          p_service_type: string
          p_slot_time: string
        }
        Returns: {
          communities: string[]
          full_name: string
          id: string
          is_available: boolean
          is_busy: boolean
          phone: string
          photo_url: string
          rating: number
          service_types: string[]
        }[]
      }
      get_workers_never_received_booking: {
        Args: Record<PropertyKey, never>
        Returns: {
          communities: string[]
          created_at: string
          earnings: number
          is_active: boolean
          is_available: boolean
          last_seen_at: string
          name: string
          phone: string
          rating: number
          service_types: string[]
          total_bookings_completed: number
          worker_id: string
        }[]
      }
      handle_assignment_timeout: {
        Args: { p_assignment_id: string }
        Returns: Json
      }
      handle_assignment_timeouts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      handle_expert_booking_response: {
        Args: {
          p_assignment_id: string
          p_expert_id: string
          p_response: string
        }
        Returns: Json
      }
      handle_expired_assignments: {
        Args: Record<PropertyKey, never>
        Returns: {
          booking_id: string
          expired_worker_id: string
          next_assignment_id: string
          next_worker_fcm_token: string
          next_worker_id: string
          next_worker_name: string
        }[]
      }
      handle_worker_response: {
        Args: {
          p_assignment_id: string
          p_response: string
          p_worker_id: string
        }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      haversine_m: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      heal_black_hole_bookings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      heal_stuck_busy_workers: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      historical_auto_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          earning_id: string
        }[]
      }
      historical_settlement_claim: {
        Args: {
          _admin_id: string
          _confirmation: string
          _earning_id: string
          _evidence: Json
        }
        Returns: Json
      }
      historical_settlement_claim_system: {
        Args: { _earning_id: string; _evidence: Json }
        Returns: Json
      }
      historical_settlement_preflight: {
        Args: { _earning_id: string }
        Returns: Json
      }
      historical_settlement_record: {
        Args: {
          _admin_id: string
          _detail: Json
          _outcome: string
          _provider_ref: string
          _provider_status: string
          _reason: string
          _settlement_id: string
          _utr: string
        }
        Returns: Json
      }
      hold_worker_payout: {
        Args: {
          p_admin_notes?: string
          p_hold_reason: string
          p_payout_id: string
        }
        Returns: Json
      }
      http: {
        Args: { request: Database["public"]["CompositeTypes"]["http_request"] }
        Returns: Database["public"]["CompositeTypes"]["http_response"]
        SetofOptions: {
          from: "http_request"
          to: "http_response"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      http_delete:
        | {
            Args: { uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: { content: string; content_type: string; uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      http_get:
        | {
            Args: { uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: { data: Json; uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      http_head: {
        Args: { uri: string }
        Returns: Database["public"]["CompositeTypes"]["http_response"]
        SetofOptions: {
          from: "*"
          to: "http_response"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      http_header: {
        Args: { field: string; value: string }
        Returns: Database["public"]["CompositeTypes"]["http_header"]
        SetofOptions: {
          from: "*"
          to: "http_header"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      http_list_curlopt: {
        Args: Record<PropertyKey, never>
        Returns: {
          curlopt: string
          value: string
        }[]
      }
      http_patch: {
        Args: { content: string; content_type: string; uri: string }
        Returns: Database["public"]["CompositeTypes"]["http_response"]
        SetofOptions: {
          from: "*"
          to: "http_response"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      http_post:
        | {
            Args: { content: string; content_type: string; uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: { data: Json; uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      http_put: {
        Args: { content: string; content_type: string; uri: string }
        Returns: Database["public"]["CompositeTypes"]["http_response"]
        SetofOptions: {
          from: "*"
          to: "http_response"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      http_reset_curlopt: { Args: Record<PropertyKey, never>; Returns: boolean }
      http_set_curlopt: {
        Args: { curlopt: string; value: string }
        Returns: boolean
      }
      hybrid_handle_booking_refund: {
        Args: { _booking_id: string; _reason: string }
        Returns: string
      }
      imps_apply_provider_status: {
        Args: {
          _detail?: Json
          _event_key?: string
          _reason?: string
          _status: string
          _transfer_ref: string
          _utr?: string
        }
        Returns: Json
      }
      imps_authorize_send: {
        Args: { _admin_explicit: boolean; _payout_id: string }
        Returns: Json
      }
      imps_claim_status_checks: {
        Args: { _limit?: number }
        Returns: {
          id: string
          transfer_id: string
        }[]
      }
      imps_hold_payout: {
        Args: { _detail?: Json; _payout_id: string; _reason: string }
        Returns: Json
      }
      imps_prepare_send: { Args: { _payout_id: string }; Returns: Json }
      imps_record_sent: {
        Args: {
          _cf_ref: string
          _cf_status: string
          _fee_paise: number
          _gst_paise: number
          _payout_id: string
          _response: Json
          _transfer_id: string
        }
        Returns: Json
      }
      imps_recoverable_payouts: {
        Args: { _limit?: number }
        Returns: {
          payout_id: string
          payout_type: string
        }[]
      }
      imps_refresh_payout_holds: { Args: { _limit?: number }; Returns: number }
      imps_status_backoff: { Args: { _seconds: number }; Returns: undefined }
      imps_v2_reassess: { Args: Record<PropertyKey, never>; Returns: Json }
      increment_worker_failure: {
        Args: { _cooldown_until: string; _worker_id: string }
        Returns: undefined
      }
      initiate_booking_assignment: {
        Args: {
          p_booking_id: string
          p_community: string
          p_service_type: string
        }
        Returns: Json
      }
      instant_limit_for_service: {
        Args: { p_service_type: string }
        Returns: number
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_step_generated_reach_event: {
        Args: { p_note: string; p_source: string }
        Returns: boolean
      }
      is_worker_available_at_time: {
        Args: { p_timestamp: string; p_worker_id: string }
        Returns: boolean
      }
      is_worker_reachable: { Args: { p_worker_id: string }; Returns: boolean }
      list_payment_wallet_issues: {
        Args: {
          p_booking_status?: string
          p_community?: string
          p_from?: string
          p_issue_type?: string
          p_limit?: number
          p_payment_method?: string
          p_payment_status?: string
          p_resolution_status?: string
          p_search?: string
          p_service_type?: string
          p_severity?: string
          p_to?: string
        }
        Returns: {
          booking_created_at: string
          booking_id: string
          booking_status: string
          community: string
          cust_name: string
          cust_phone: string
          details: Json
          error_summary: string
          internal_notes: string
          issue_type: string
          payment_intent_id: string
          payment_method: string
          payment_status: string
          price_inr: number
          resolution_id: string
          resolution_status: string
          resolved_at: string
          resolved_by: string
          reviewed_at: string
          reviewed_by: string
          service_type: string
          severity: string
          user_id: string
          wallet_transaction_id: string
        }[]
      }
      list_reel_watch_history: {
        Args: { p_user_id: string }
        Returns: {
          first_viewed_at: string
          last_viewed_at: string
          reel_id: string
          user_id: string
          visible_duration_ms: number
          watched_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "reel_watch_history"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      log_dispatch_reachability: { Args: { p_rows: Json }; Returns: number }
      log_otp_reminder_event: {
        Args: { p_booking_id: string; p_event_type: string; p_metadata?: Json }
        Returns: string
      }
      log_payout_event: {
        Args: {
          p_event_type: string
          p_metadata?: Json
          p_notes?: string
          p_payout_id: string
          p_to_status: string
        }
        Returns: string
      }
      log_worker_app_event: {
        Args: {
          p_app_version: string
          p_at: string
          p_build: number
          p_detail: string
          p_event: string
        }
        Returns: undefined
      }
      maid_total_price: {
        Args: {
          p_community?: string
          p_flat: string
          p_tasks: Database["public"]["Enums"]["maid_task"][]
        }
        Returns: number
      }
      mark_stale_push_tokens: {
        Args: { p_stale_days?: number }
        Returns: number
      }
      mark_support_messages_as_seen: {
        Args: { p_thread_id: string }
        Returns: undefined
      }
      mark_upi_payout_uncertain: {
        Args: { _detail: string; _payout_id: string }
        Returns: undefined
      }
      mark_worker_payout_failed: {
        Args: {
          p_admin_notes?: string
          p_failure_reason: string
          p_payout_id: string
        }
        Returns: Json
      }
      mark_worker_payout_paid: {
        Args: {
          p_admin_notes?: string
          p_external_reference?: string
          p_payout_id: string
          p_payout_method?: string
        }
        Returns: Json
      }
      mark_worker_payout_processing: {
        Args: { p_admin_notes?: string; p_payout_id: string }
        Returns: Json
      }
      mark_worker_push_health: {
        Args: {
          p_block_reason?: string
          p_error_code?: string
          p_status: string
          p_worker_id: string
        }
        Returns: undefined
      }
      norm_phone: { Args: { p: string }; Returns: string }
      notify_next_worker: { Args: { p_booking_id: string }; Returns: Json }
      offer_generation_check_on: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      offer_generation_required: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      p2_is_reachable: {
        Args: {
          _w: Omit<
            Database["public"]["Tables"]["workers"]["Row"],
            Database["public"]["Tables"]["workers"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      p2_issue_flags: {
        Args: {
          _w: Omit<
            Database["public"]["Tables"]["workers"]["Row"],
            Database["public"]["Tables"]["workers"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      p2_request_delivery_stage: {
        Args: {
          _r: Omit<
            Database["public"]["Tables"]["booking_requests"]["Row"],
            Database["public"]["Tables"]["booking_requests"]["ComputedFields"]
          >
        }
        Returns: string
      }
      p2_worker_status: {
        Args: {
          _w: Omit<
            Database["public"]["Tables"]["workers"]["Row"],
            Database["public"]["Tables"]["workers"]["ComputedFields"]
          >
        }
        Returns: string
      }
      p2_worker_status_reason: {
        Args: {
          _w: Omit<
            Database["public"]["Tables"]["workers"]["Row"],
            Database["public"]["Tables"]["workers"]["ComputedFields"]
          >
        }
        Returns: string
      }
      payment_wallet_issues_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      payout_action_required: {
        Args: Record<PropertyKey, never>
        Returns: {
          alert_type: string
          entity_id: string
          entity_type: string
          message: string
          metadata: Json
          severity: string
          title: string
        }[]
      }
      payout_bank_execution_allowed: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      payout_claim_status_checks: {
        Args: { _limit?: number }
        Returns: {
          historical_settlement_id: string
          id: string
          transfer_id: string
        }[]
      }
      payout_display_label: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["worker_payouts"]["Row"],
            Database["public"]["Tables"]["worker_payouts"]["ComputedFields"]
          >
        }
        Returns: string
      }
      payout_missing_records: {
        Args: { _since?: string }
        Returns: {
          booking_id: string
          completed_at: string
          worker_id: string
        }[]
      }
      payout_scheduler_issues: {
        Args: Record<PropertyKey, never>
        Returns: {
          job_name: string
          last_failure_at: string
          last_success_at: string
          reason: string
        }[]
      }
      pending_sla_minutes: { Args: Record<PropertyKey, never>; Returns: number }
      pg_advisory_unlock_booking: {
        Args: { p_booking_id: string }
        Returns: boolean
      }
      pg_advisory_unlock_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      pg_try_advisory_lock_booking: {
        Args: { p_booking_id: string }
        Returns: boolean
      }
      pg_try_advisory_lock_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      prepare_daily_settlement: { Args: { _batch_date: string }; Returns: Json }
      prepare_due_daily_settlement: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      prepare_upi_daily_settlement: {
        Args: { _batch_date: string }
        Returns: Json
      }
      preview_worker_update_impact: {
        Args: { p_min_version_name: string }
        Returns: {
          blocked_workers: number
          total_workers: number
          unknown_version_workers: number
        }[]
      }
      process_late_start_penalties: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      prune_dispatch_reachability_audit: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      pushcut_notify_support:
        | {
            Args: {
              p_community: string
              p_message_id: number
              p_preview: string
              p_service: string
              p_thread_id: string
              p_user_name: string
              p_user_phone: string
            }
            Returns: undefined
          }
        | {
            Args: {
              p_community: string
              p_message_id: string
              p_preview: string
              p_service: string
              p_thread_id: string
              p_user_name: string
              p_user_phone: string
            }
            Returns: undefined
          }
      pushcut_notify_support_direct: {
        Args: {
          p_message_id: string
          p_open_url: string
          p_text: string
          p_thread_id: string
          p_title: string
        }
        Returns: undefined
      }
      raise_stuck_pending_booking_alerts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      recalc_worker_priority_score_one: {
        Args: { p_worker_id: string }
        Returns: undefined
      }
      recalc_worker_priority_scores: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      recalc_worker_rating: {
        Args: { p_worker_id: string }
        Returns: undefined
      }
      recompute_all_workers_notification_health: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      recompute_worker_busy: {
        Args: { p_booking_id?: string; p_source?: string; p_worker_id: string }
        Returns: undefined
      }
      recompute_worker_notification_health: {
        Args: { p_worker_id: string }
        Returns: undefined
      }
      record_confirmed_failed_attempt: {
        Args: { _attempt_id: string; _evidence: Json }
        Returns: boolean
      }
      record_imps_instant_outcome: {
        Args: {
          _outcome: string
          _payout_id: string
          _transfer_ref: string
          _worker_id: string
        }
        Returns: Json
      }
      record_offer_ack: {
        Args: {
          p_event: string
          p_now?: string
          p_request_id: string
          p_worker_id: string
        }
        Returns: Json
      }
      record_offer_ack_v2: {
        Args: {
          p_event: string
          p_now?: string
          p_offer_generation: number
          p_request_id: string
          p_worker_id: string
        }
        Returns: Json
      }
      record_offer_failure_v2: {
        Args: {
          p_event: string
          p_now?: string
          p_offer_generation: number
          p_request_id: string
          p_worker_id: string
        }
        Returns: Json
      }
      record_payout_attempt_outcome: {
        Args: {
          _attempt_id: string
          _confirmed_not_paid: boolean
          _evidence: Json
          _outcome: string
          _provider: string
          _provider_reference: string
        }
        Returns: string
      }
      record_practice_push_outcome: {
        Args: { p_outcome: string; p_practice_id: string; p_user_id: string }
        Returns: undefined
      }
      record_reel_watch: {
        Args: { p_delta_ms: number; p_reel_id: string; p_user_id: string }
        Returns: {
          first_viewed_at: string
          last_viewed_at: string
          reel_id: string
          user_id: string
          visible_duration_ms: number
          watched_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "reel_watch_history"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_verified_app_open: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      redispatch_booking: { Args: { p_booking_id: string }; Returns: undefined }
      reels_unread_count: { Args: { p_user_id: string }; Returns: number }
      refresh_community_hourly_availability: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_start_otp_flags: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      register_worker: {
        Args: {
          p_community: string
          p_full_name: string
          p_phone: string
          p_service_types: string[]
          p_upi_id: string
        }
        Returns: Json
      }
      register_worker_bulkpe: {
        Args: {
          p_account_holder: string
          p_account_number: string
          p_bank_name: string
          p_community: string
          p_full_name: string
          p_ifsc: string
          p_phone: string
          p_request: string
          p_service_types: string[]
        }
        Returns: Json
      }
      register_worker_request: {
        Args: {
          p_community: string
          p_full_name: string
          p_phone: string
          p_service_types: string[]
          p_upi_id: string
        }
        Returns: Json
      }
      register_worker_v2: {
        Args: {
          p_account_holder: string
          p_account_number: string
          p_bank_name: string
          p_community: string
          p_confirm_account_number: string
          p_full_name: string
          p_ifsc: string
          p_phone: string
          p_service_types: string[]
          p_upi_id?: string
        }
        Returns: Json
      }
      reject_booking_offer: { Args: { p_booking_id: string }; Returns: Json }
      reject_booking_offer_v2: {
        Args: {
          p_booking_id: string
          p_booking_request_id: string
          p_offer_generation: number
        }
        Returns: Json
      }
      reject_booking_request: {
        Args: { p_booking_id: string; p_worker_id: string }
        Returns: Json
      }
      release_failed_payout_for_retry: {
        Args: { _payout_id: string; _reason: string }
        Returns: boolean
      }
      release_worker_payout: {
        Args: { p_admin_notes?: string; p_payout_id: string }
        Returns: Json
      }
      repair_scheduled_dispatch_windows: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      repair_worker_push_health: {
        Args: { p_new_token: string; p_worker_id: string }
        Returns: undefined
      }
      report_app_client_event: {
        Args: {
          _app: string
          _app_version: string
          _build: number
          _details?: Json
          _event: string
          _install_id: string
          _platform: string
        }
        Returns: Json
      }
      reserve_imps_instant_slot: {
        Args: { _worker_id: string }
        Returns: string
      }
      respond_to_booking_assignment: {
        Args: { p_assignment_id: string; p_response: string }
        Returns: {
          booking_id: string
          message: string
          success: boolean
          worker_id: string
        }[]
      }
      retry_cancellation_refunds: { Args: { p_limit?: number }; Returns: Json }
      retry_open_cancellation_refunds: {
        Args: { p_limit?: number }
        Returns: Json
      }
      run_scheduled_prealerts: {
        Args: { p_window_minutes?: number }
        Returns: undefined
      }
      run_sla_with_secret: { Args: { p_secret: string }; Returns: undefined }
      safe_wallet_increment: {
        Args: {
          p_amount_delta: number
          p_min_balance?: number
          p_user_id: string
        }
        Returns: Json
      }
      save_my_payout_details: {
        Args: {
          p_account_holder_name?: string
          p_account_number?: string
          p_account_number_confirm?: string
          p_bank_name?: string
          p_ifsc?: string
          p_upi_id?: string
        }
        Returns: Json
      }
      save_my_payout_upi: { Args: { p_upi_id: string }; Returns: Json }
      schedule_assignment_timeout: {
        Args: { p_assignment_id: string; p_expires_at: string }
        Returns: undefined
      }
      seed_worker_availability: {
        Args: { p_worker_id: string }
        Returns: undefined
      }
      semver_lt: { Args: { a: string; b: string }; Returns: boolean }
      send_demo_notification: {
        Args: {
          p_customer_name?: string
          p_location?: string
          p_service_type?: string
        }
        Returns: {
          message: string
          notification_data: Json
          success: boolean
        }[]
      }
      send_fcm_notification: {
        Args: {
          p_body: string
          p_booking_id: string
          p_data: Json
          p_notification_type: string
          p_title: string
          p_worker_id: string
        }
        Returns: Json
      }
      send_fcm_to_worker: {
        Args: {
          p_booking_id: string
          p_community: string
          p_customer_name: string
          p_fcm_token: string
          p_flat_no: string
          p_service_type: string
        }
        Returns: boolean
      }
      send_real_fcm_notification: {
        Args: {
          p_body?: string
          p_data?: Json
          p_title?: string
          p_worker_id: string
        }
        Returns: Json
      }
      service_finish_worker_auth_reset: {
        Args: { p_operation_id: string }
        Returns: Json
      }
      service_get_start_otp: {
        Args: { p_booking_id: string; p_profile_id: string }
        Returns: Json
      }
      set_my_notification_language: {
        Args: { p_lang: string }
        Returns: string
      }
      set_reconnect_pause: { Args: { _paused: boolean }; Returns: Json }
      set_worker_availability: {
        Args: {
          p_changed_by?: string
          p_is_available: boolean
          p_reason?: string
          p_source: string
          p_worker_id: string
        }
        Returns: undefined
      }
      set_worker_availability_manual: {
        Args: {
          p_is_available: boolean
          p_reason?: string
          p_source?: string
          p_worker_id: string
        }
        Returns: Json
      }
      settlement_cutoff: { Args: { _batch_date: string }; Returns: string }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      simple_assign_to_next_worker: {
        Args: { p_booking_id: string }
        Returns: Json
      }
      start_booking_tip: {
        Args: {
          p_booking_id: string
          p_idempotency_key: string
          p_increment_inr: number
        }
        Returns: Json
      }
      start_daily_duty: {
        Args: { _worker_user_id: string }
        Returns: {
          started_at: string
          streak: number
        }[]
      }
      submit_academy_lesson_quiz: {
        Args: { p_answers: Json; p_lesson_id: string }
        Returns: Json
      }
      submit_my_bank_details: {
        Args: {
          p_account_holder_name: string
          p_account_number: string
          p_account_number_confirm: string
          p_bank_name: string
          p_ifsc: string
        }
        Returns: Json
      }
      submit_worker_rating_verified: {
        Args: {
          p_booking_id: string
          p_comment?: string
          p_intent?: string
          p_profile_id: string
          p_rating?: number
          p_tags?: string[]
        }
        Returns: Json
      }
      support_get_or_create_thread: {
        Args: { p_booking_id?: string }
        Returns: {
          booking_id: string | null
          created_at: string
          id: string
          last_message: string | null
          last_sender: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "support_threads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      support_mark_seen: { Args: { p_thread: string }; Returns: undefined }
      sweep_preferred_timeouts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      test_booking_assignment_system: {
        Args: {
          p_community?: string
          p_customer_name?: string
          p_service_type?: string
        }
        Returns: Json
      }
      test_complete_booking_system: {
        Args: {
          p_community?: string
          p_customer_name?: string
          p_service_type?: string
        }
        Returns: Json
      }
      test_fcm_notification: {
        Args: { p_body?: string; p_title?: string; p_worker_id?: string }
        Returns: Json
      }
      test_worker_notification: {
        Args: {
          p_customer_name?: string
          p_location?: string
          p_service_type?: string
        }
        Returns: {
          assignment_id: string
          booking_id: string
          message: string
          worker_name: string
        }[]
      }
      text_to_bytea: { Args: { data: string }; Returns: string }
      timeout_expired_booking_requests: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      try_accept_booking: { Args: { p_booking_id: string }; Returns: Json }
      try_accept_booking_v2: {
        Args: {
          p_booking_id: string
          p_booking_request_id: string
          p_offer_generation: number
        }
        Returns: Json
      }
      try_accept_pending: {
        Args: { p_booking_id: string }
        Returns: {
          accepted_at: string | null
          assigned_at: string | null
          assigned_by_admin: boolean
          assignment_method: string
          assignment_reason: string | null
          auto_complete_after_minutes: number | null
          auto_complete_at: string | null
          base_price_inr: number | null
          bathroom_count: number | null
          booking_type: string
          building_name: string | null
          can_cancel_until: string | null
          cancel_fault_party: string | null
          cancel_reason: string | null
          cancel_reason_code: string | null
          cancel_source: string | null
          cancelled_at: string | null
          community: string
          completed_at: string | null
          completed_by: string | null
          completed_count_at_booking: number | null
          completion_otp: string | null
          completion_source: string | null
          confirmed_at: string | null
          cook_cuisine_pref: string | null
          cook_gender_pref: string | null
          created_at: string
          cust_name: string
          cust_phone: string
          discount_inr: number
          discount_reason: string | null
          dish_intensity: string | null
          dish_intensity_extra_inr: number | null
          dispatch_anomaly: string | null
          dispatch_anomaly_at: string | null
          dispatch_attempts: number
          dispatch_expires_at: string | null
          dispatch_lock_until: string | null
          dispatch_started_at: string | null
          dispatch_status: string
          family_count: number | null
          flat_no: string
          flat_size: string | null
          food_pref: string | null
          glass_partition_fee: number | null
          has_glass_partition: boolean | null
          id: string
          is_demo: boolean
          last_dispatch_at: string | null
          loyalty_surcharge_inr: number
          loyalty_surge_amount: number
          loyalty_tier_id: string | null
          maid_tasks: Database["public"]["Enums"]["maid_task"][] | null
          manual_assignment_reason: string | null
          manual_assignment_required: boolean
          manual_assignment_required_at: string | null
          notes: string | null
          on_the_way_at: string | null
          otp_verified_at: string | null
          paid_at: string | null
          paid_confirmed_at: string | null
          paid_confirmed_by_user: boolean | null
          pay_enabled_at: string | null
          payment_amount_inr: number | null
          payment_method: string | null
          payment_status: string | null
          payout_amount: number | null
          prealert_sent: boolean
          preferred_worker_id: string | null
          previous_booking_id: string | null
          price_inr: number | null
          razorpay_order_id: string | null
          razorpay_paid_amount: number | null
          razorpay_payment_id: string | null
          razorpay_signature: string | null
          reach_confirmed_at: string | null
          reach_confirmed_by: string | null
          reach_status: string | null
          request_id: string | null
          scheduled_date: string | null
          scheduled_time: string | null
          service_type: string
          slot_surge_amount: number
          slot_surge_time: string | null
          start_otp_required: boolean
          started_at: string | null
          status: string
          surcharge_amount: number | null
          surcharge_reason: string | null
          updated_at: string
          user_id: string
          user_marked_paid_at: string | null
          user_payment_utr: string | null
          user_reminder_sent: boolean | null
          waiting_busy_worker_count: number | null
          waiting_started_at: string | null
          waiting_until: string | null
          wallet_used_amount: number | null
          worker_collected_at: string | null
          worker_collected_payment: boolean | null
          worker_collection_method: string | null
          worker_id: string | null
          worker_name: string | null
          worker_phone: string | null
          worker_photo_url: string | null
          worker_rejected_count: number
          worker_upi: string | null
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      try_enter_waiting_for_worker: {
        Args: { p_booking_id: string; p_max_wait_minutes?: number }
        Returns: {
          busy_count: number
          entered: boolean
          waiting_until: string
        }[]
      }
      update_booking_status: {
        Args: { p_booking_id: string; p_status: string }
        Returns: Json
      }
      update_expert_availability: {
        Args: {
          p_availability_status: string
          p_expert_id: string
          p_is_available?: boolean
        }
        Returns: Json
      }
      update_worker_availability:
        | { Args: { p_is_available: boolean }; Returns: Json }
        | {
            Args: { is_available_param: boolean; worker_id_param: string }
            Returns: boolean
          }
      update_worker_fcm_token: {
        Args: { p_fcm_token: string; p_worker_id: string }
        Returns: Json
      }
      update_worker_location: {
        Args: { p_lat: number; p_lng: number }
        Returns: Json
      }
      upi_execution_allowed: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      upi_kick_unclaimed: { Args: { _limit?: number }; Returns: number }
      upsert_payment_wallet_resolution: {
        Args: {
          p_booking_id: string
          p_internal_notes?: string
          p_issue_type: string
          p_resolution_status: string
        }
        Returns: string
      }
      upsert_worker_diagnostic_status: {
        Args: {
          p_fields: Json
          p_logout: boolean
          p_observed_at: string
          p_worker_id: string
        }
        Returns: undefined
      }
      urlencode:
        | { Args: { data: Json }; Returns: string }
        | {
            Args: { string: string }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.urlencode(string => bytea), public.urlencode(string => varchar). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
        | {
            Args: { string: string }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.urlencode(string => bytea), public.urlencode(string => varchar). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
      user_can_see_booking: {
        Args: {
          booking_row: Omit<
            Database["public"]["Tables"]["bookings"]["Row"],
            Database["public"]["Tables"]["bookings"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      user_cancel_booking: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: undefined
      }
      verified_worker_phone_matches: {
        Args: { _phone: string }
        Returns: boolean
      }
      verify_dispatch_internal_key: {
        Args: { p_token: string }
        Returns: boolean
      }
      verify_payout_internal_key: {
        Args: { p_token: string }
        Returns: boolean
      }
      verify_start_otp: {
        Args: { p_booking_id: string; p_otp: string }
        Returns: Json
      }
      vr_boundary_math: { Args: Record<PropertyKey, never>; Returns: Json }
      vr_cleanup: { Args: Record<PropertyKey, never>; Returns: Json }
      vr_dup_guard: {
        Args: { p_booking: string; p_worker: string }
        Returns: string
      }
      vr_make_cancelled: {
        Args: {
          p_community: string
          p_sched_date?: string
          p_sched_time?: string
          p_type: string
        }
        Returns: string
      }
      vr_recreate_as_admin: { Args: { p_booking_id: string }; Returns: Json }
      vr_run_all: { Args: Record<PropertyKey, never>; Returns: Json }
      vr_setup: { Args: Record<PropertyKey, never>; Returns: Json }
      watchdog_restore_worker_if_unchanged: {
        Args: { p_expected_source: string; p_worker_id: string }
        Returns: boolean
      }
      worker_approval_allows_online: {
        Args: { p_requires: boolean; p_status: string }
        Returns: boolean
      }
      worker_auth_cleanup_shared: {
        Args: { p_worker_id: string }
        Returns: boolean
      }
      worker_auth_reset_complete: {
        Args: { _user_id: string }
        Returns: boolean
      }
      worker_bank_fields_valid: {
        Args: {
          _account: string
          _bank: string
          _holder: string
          _ifsc: string
        }
        Returns: boolean
      }
      worker_booking_bank_allowed: {
        Args: { _worker_id: string }
        Returns: boolean
      }
      worker_bulkpe_apply_current: {
        Args: { p_request: string }
        Returns: Json
      }
      worker_bulkpe_authorize: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      worker_bulkpe_claim: {
        Args: { p_actor: string; p_consent_version: string; p_session: string }
        Returns: Json
      }
      worker_bulkpe_confirm: {
        Args: { p_actor: string; p_request: string; p_session: string }
        Returns: Json
      }
      worker_bulkpe_confirm_current: {
        Args: { p_request: string }
        Returns: Json
      }
      worker_bulkpe_finish: {
        Args: {
          p_actor: string
          p_link: string
          p_reference: string
          p_request: string
          p_session: string
          p_transaction: string
        }
        Returns: boolean
      }
      worker_bulkpe_get: {
        Args: { p_actor: string; p_session: string }
        Returns: Json
      }
      worker_bulkpe_lookup: { Args: { p_reference: string }; Returns: Json }
      worker_bulkpe_record: {
        Args: {
          p_charge: number
          p_credit_amount: number
          p_envelope: Json
          p_event_at: string
          p_evidence_source: string
          p_gst: number
          p_masked_account: string
          p_masked_ifsc: string
          p_masked_name: string
          p_reference: string
          p_transaction: string
          p_utr: string
        }
        Returns: boolean
      }
      worker_collect_payment: {
        Args: { p_booking_id: string; p_method: string }
        Returns: Json
      }
      worker_connection_fresh: {
        Args: { p_last_heartbeat: string; p_last_seen: string }
        Returns: boolean
      }
      worker_connection_fresh_by_id: {
        Args: { p_worker_id: string }
        Returns: boolean
      }
      worker_core_protected_columns: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      worker_has_booking_slot: {
        Args: { p_booking_id: string; p_worker_id: string }
        Returns: boolean
      }
      worker_has_valid_payout_details: {
        Args: {
          _account_holder_name: string
          _bank_account_number: string
          _ifsc_code: string
        }
        Returns: boolean
      }
      worker_id_for_login: { Args: Record<PropertyKey, never>; Returns: string }
      worker_notification_token_allowed: {
        Args: { p_token: string; p_worker_id: string }
        Returns: boolean
      }
      worker_payout_readiness_core: {
        Args: { p_worker_id: string }
        Returns: Json
      }
      worker_phone_exists: { Args: { _phone: string }; Returns: boolean }
      worker_protected_columns: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      worker_respond_to_booking: {
        Args: {
          p_assignment_id: string
          p_response: string
          p_worker_id: string
        }
        Returns: Json
      }
      worker_set_booking_status: {
        Args: { p_booking_id: string; p_new_status: string }
        Returns: Json
      }
      worker_system_payout_email: {
        Args: { worker_uuid: string }
        Returns: string
      }
    }
    Enums: {
      academy_difficulty: "beginner" | "intermediate" | "advanced"
      academy_progress_status: "started" | "completed"
      academy_status: "active" | "inactive"
      academy_target_type: "all" | "service" | "community" | "worker" | "city"
      app_role: "admin" | "worker" | "customer"
      maid_task: "floor_cleaning" | "dish_washing"
      payment_status: "pending" | "paid" | "partial" | "overdue" | "cancelled"
      user_role: "admin" | "staff" | "landlord"
      vm_business_type:
        | "restaurant"
        | "hotel"
        | "cloud_kitchen"
        | "caterer"
        | "other"
      vm_order_status:
        | "pending"
        | "confirmed"
        | "packed"
        | "out_for_delivery"
        | "delivered"
        | "cancelled"
      vm_payment_method: "cod" | "pay_later" | "online_transfer"
    }
    CompositeTypes: {
      http_header: {
        field: string | null
        value: string | null
      }
      http_request: {
        method: unknown
        uri: string | null
        headers: Database["public"]["CompositeTypes"]["http_header"][] | null
        content_type: string | null
        content: string | null
      }
      http_response: {
        status: number | null
        content_type: string | null
        headers: Database["public"]["CompositeTypes"]["http_header"][] | null
        content: string | null
      }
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
      academy_difficulty: ["beginner", "intermediate", "advanced"],
      academy_progress_status: ["started", "completed"],
      academy_status: ["active", "inactive"],
      academy_target_type: ["all", "service", "community", "worker", "city"],
      app_role: ["admin", "worker", "customer"],
      maid_task: ["floor_cleaning", "dish_washing"],
      payment_status: ["pending", "paid", "partial", "overdue", "cancelled"],
      user_role: ["admin", "staff", "landlord"],
      vm_business_type: [
        "restaurant",
        "hotel",
        "cloud_kitchen",
        "caterer",
        "other",
      ],
      vm_order_status: [
        "pending",
        "confirmed",
        "packed",
        "out_for_delivery",
        "delivered",
        "cancelled",
      ],
      vm_payment_method: ["cod", "pay_later", "online_transfer"],
    },
  },
} as const
