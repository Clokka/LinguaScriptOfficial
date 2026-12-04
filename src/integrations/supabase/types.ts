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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      activity_log: {
        Row: {
          created_at: string
          date: string
          goal_met: boolean
          id: string
          language: string
          minutes_watched: number | null
          user_id: string
          videos_watched: number | null
          words_learned: number | null
          words_reviewed: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date?: string
          goal_met?: boolean
          id?: string
          language?: string
          minutes_watched?: number | null
          user_id: string
          videos_watched?: number | null
          words_learned?: number | null
          words_reviewed?: number
        }
        Update: {
          created_at?: string
          date?: string
          goal_met?: boolean
          id?: string
          language?: string
          minutes_watched?: number | null
          user_id?: string
          videos_watched?: number | null
          words_learned?: number | null
          words_reviewed?: number
        }
        Relationships: []
      }
      blog_posts: {
        Row: {
          author_id: string | null
          author_name: string | null
          body: string
          cover_image_url: string | null
          created_at: string
          excerpt: string | null
          id: string
          meta_description: string | null
          meta_title: string | null
          published_at: string | null
          slug: string
          status: string
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          meta_description?: string | null
          meta_title?: string | null
          published_at?: string | null
          slug: string
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          meta_description?: string | null
          meta_title?: string | null
          published_at?: string | null
          slug?: string
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      calendar_feed_tokens: {
        Row: {
          created_at: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      catalog_row_films: {
        Row: {
          created_at: string
          film_id: string
          id: string
          row_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          film_id: string
          id?: string
          row_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          film_id?: string
          id?: string
          row_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "catalog_row_films_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_row_films_row_id_fkey"
            columns: ["row_id"]
            isOneToOne: false
            referencedRelation: "catalog_rows"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_rows: {
        Row: {
          created_at: string
          id: string
          language: string | null
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          language?: string | null
          sort_order?: number
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          language?: string | null
          sort_order?: number
          title?: string
        }
        Relationships: []
      }
      class_assignments: {
        Row: {
          created_at: string
          created_by: string
          due_at: string | null
          film_id: string
          id: string
          note: string | null
          school_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          due_at?: string | null
          film_id: string
          id?: string
          note?: string | null
          school_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          due_at?: string | null
          film_id?: string
          id?: string
          note?: string | null
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_assignments_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_assignments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      commissions: {
        Row: {
          available_at: string
          commission_amount: number
          created_at: string
          currency: string
          gross_amount: number
          id: string
          partner_id: string
          status: string
          stripe_payment_intent: string | null
          stripe_ref: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          available_at?: string
          commission_amount: number
          created_at?: string
          currency?: string
          gross_amount: number
          id?: string
          partner_id: string
          status?: string
          stripe_payment_intent?: string | null
          stripe_ref: string
          user_id?: string | null
        }
        Update: {
          available_at?: string
          commission_amount?: number
          created_at?: string
          currency?: string
          gross_amount?: number
          id?: string
          partner_id?: string
          status?: string
          stripe_payment_intent?: string | null
          stripe_ref?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commissions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      comprehension_snapshots: {
        Row: {
          created_at: string
          green_count: number
          id: string
          language: string
          orange_count: number
          red_count: number
          score: number
          title: string | null
          total_words: number
          unique_words: number
          user_id: string
          video_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          green_count?: number
          id?: string
          language: string
          orange_count?: number
          red_count?: number
          score: number
          title?: string | null
          total_words?: number
          unique_words?: number
          user_id: string
          video_id: string
        }
        Update: {
          created_at?: string
          green_count?: number
          id?: string
          language?: string
          orange_count?: number
          red_count?: number
          score?: number
          title?: string | null
          total_words?: number
          unique_words?: number
          user_id?: string
          video_id?: string
        }
        Relationships: []
      }
      core_vocabulary: {
        Row: {
          audio_url: string | null
          cefr_level: string | null
          created_at: string
          example_en: string | null
          example_fr: string | null
          frequency_weight: number
          id: string
          image_url: string | null
          language: string
          lemma: string
          pos: string | null
          rank: number
          topic: string | null
          translation: string
          updated_at: string
          word: string
        }
        ComputedFields: never
        Insert: {
          audio_url?: string | null
          cefr_level?: string | null
          created_at?: string
          example_en?: string | null
          example_fr?: string | null
          frequency_weight?: number
          id?: string
          image_url?: string | null
          language?: string
          lemma: string
          pos?: string | null
          rank: number
          topic?: string | null
          translation: string
          updated_at?: string
          word: string
        }
        Update: {
          audio_url?: string | null
          cefr_level?: string | null
          created_at?: string
          example_en?: string | null
          example_fr?: string | null
          frequency_weight?: number
          id?: string
          image_url?: string | null
          language?: string
          lemma?: string
          pos?: string | null
          rank?: number
          topic?: string | null
          translation?: string
          updated_at?: string
          word?: string
        }
        Relationships: []
      }
      device_tokens: {
        Row: {
          created_at: string
          expo_push_token: string
          id: string
          last_seen_at: string
          platform: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expo_push_token: string
          id?: string
          last_seen_at?: string
          platform: string
          user_id: string
        }
        Update: {
          created_at?: string
          expo_push_token?: string
          id?: string
          last_seen_at?: string
          platform?: string
          user_id?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_signups: {
        Row: {
          created_at: string
          email: string
          id: string
          source: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          source?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          source?: string | null
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      experiment_events: {
        Row: {
          created_at: string
          event: string
          experiment_key: string
          id: string
          segment: NonNullable<Json>
          user_id: string | null
          variant: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          experiment_key: string
          id?: string
          segment?: NonNullable<Json>
          user_id?: string | null
          variant: string
          visitor_id: string
        }
        Update: {
          created_at?: string
          event?: string
          experiment_key?: string
          id?: string
          segment?: NonNullable<Json>
          user_id?: string | null
          variant?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "experiment_events_experiment_key_fkey"
            columns: ["experiment_key"]
            isOneToOne: false
            referencedRelation: "experiments"
            referencedColumns: ["key"]
          },
        ]
      }
      experiments: {
        Row: {
          ai_summary: string | null
          created_at: string
          key: string
          name: string
          status: string
          updated_at: string
          variants: string[]
          winner: string | null
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string | null
          created_at?: string
          key: string
          name: string
          status?: string
          updated_at?: string
          variants: string[]
          winner?: string | null
        }
        Update: {
          ai_summary?: string | null
          created_at?: string
          key?: string
          name?: string
          status?: string
          updated_at?: string
          variants?: string[]
          winner?: string | null
        }
        Relationships: []
      }
      films: {
        Row: {
          category: string | null
          cefr_level: string | null
          created_at: string
          created_by: string | null
          description: string | null
          difficulty: number | null
          duration_seconds: number | null
          id: string
          is_public: boolean
          language: string | null
          tags: string[] | null
          thumbnail_url: string | null
          title: string
          url: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          cefr_level?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty?: number | null
          duration_seconds?: number | null
          id?: string
          is_public?: boolean
          language?: string | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title: string
          url: string
        }
        Update: {
          category?: string | null
          cefr_level?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty?: number | null
          duration_seconds?: number | null
          id?: string
          is_public?: boolean
          language?: string | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title?: string
          url?: string
        }
        Relationships: []
      }
      friend_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          read_at: string | null
          recipient_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_id: string
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_id?: string
          sender_id?: string
        }
        Relationships: []
      }
      friendship_events: {
        Row: {
          actor_id: string
          created_at: string
          email_sent_at: string | null
          id: string
          kind: string
          push_sent_at: string | null
          recipient_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          email_sent_at?: string | null
          id?: string
          kind: string
          push_sent_at?: string | null
          recipient_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          email_sent_at?: string | null
          id?: string
          kind?: string
          push_sent_at?: string | null
          recipient_id?: string
        }
        Relationships: []
      }
      friendships: {
        Row: {
          created_at: string
          friend_id: string
          id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          friend_id: string
          id?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          friend_id?: string
          id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      google_calendar_connections: {
        Row: {
          access_token: string
          created_at: string
          expires_at: string
          refresh_token: string | null
          scope: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          expires_at: string
          refresh_token?: string | null
          scope?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          created_at?: string
          expires_at?: string
          refresh_token?: string | null
          scope?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      hobby_video_catalog: {
        Row: {
          audio_language: string
          channel: string
          duration_seconds: number
          hobby: string
          language: string
          like_count: number | null
          stats_checked_at: string
          thumbnail_url: string | null
          title: string
          video_id: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          audio_language: string
          channel?: string
          duration_seconds: number
          hobby: string
          language: string
          like_count?: number | null
          stats_checked_at?: string
          thumbnail_url?: string | null
          title: string
          video_id: string
          view_count?: number
        }
        Update: {
          audio_language?: string
          channel?: string
          duration_seconds?: number
          hobby?: string
          language?: string
          like_count?: number | null
          stats_checked_at?: string
          thumbnail_url?: string | null
          title?: string
          video_id?: string
          view_count?: number
        }
        Relationships: []
      }
      language_profiles: {
        Row: {
          cefr_level: string
          created_at: string
          daily_video_goal: number
          daily_word_goal: number
          id: string
          interests: string[]
          language: string
          last_active_at: string
          mode: string
          seeded_level: string | null
          seeded_mode: string | null
          understanding_score: number
          updated_at: string
          user_id: string
          words_known: number
        }
        ComputedFields: never
        Insert: {
          cefr_level?: string
          created_at?: string
          daily_video_goal?: number
          daily_word_goal?: number
          id?: string
          interests?: string[]
          language: string
          last_active_at?: string
          mode?: string
          seeded_level?: string | null
          seeded_mode?: string | null
          understanding_score?: number
          updated_at?: string
          user_id: string
          words_known?: number
        }
        Update: {
          cefr_level?: string
          created_at?: string
          daily_video_goal?: number
          daily_word_goal?: number
          id?: string
          interests?: string[]
          language?: string
          last_active_at?: string
          mode?: string
          seeded_level?: string | null
          seeded_mode?: string | null
          understanding_score?: number
          updated_at?: string
          user_id?: string
          words_known?: number
        }
        Relationships: []
      }
      linguascript_reviews: {
        Row: {
          ai_feedback: string | null
          created_at: string | null
          first_try_correct: boolean | null
          id: string
          linguascript_id: string
          method_used: string
          performance: number
          response_time_ms: number | null
          session_id: string | null
          updated_at: string | null
          user_id: string
          user_text: string | null
        }
        ComputedFields: never
        Insert: {
          ai_feedback?: string | null
          created_at?: string | null
          first_try_correct?: boolean | null
          id?: string
          linguascript_id: string
          method_used: string
          performance?: number
          response_time_ms?: number | null
          session_id?: string | null
          updated_at?: string | null
          user_id: string
          user_text?: string | null
        }
        Update: {
          ai_feedback?: string | null
          created_at?: string | null
          first_try_correct?: boolean | null
          id?: string
          linguascript_id?: string
          method_used?: string
          performance?: number
          response_time_ms?: number | null
          session_id?: string | null
          updated_at?: string | null
          user_id?: string
          user_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "linguascript_reviews_linguascript_id_fkey"
            columns: ["linguascript_id"]
            isOneToOne: false
            referencedRelation: "linguascripts"
            referencedColumns: ["id"]
          },
        ]
      }
      linguascripts: {
        Row: {
          attempts: number | null
          audio_url: string | null
          combo_multiplier: number | null
          completed_at: string | null
          correct: boolean | null
          created_at: string | null
          gap_answer: string | null
          gap_options: Json | null
          gap_position: number | null
          id: string
          interest: string | null
          language: string
          mcq_answer: number | null
          mcq_options: Json | null
          pattern_id: string | null
          saved_word_id: string | null
          scheduled_for: string
          scheduled_to_srs: boolean | null
          sentence: string
          speaking_answer: string | null
          stage: number
          status: string | null
          target_word: string
          time_spent_ms: number | null
          translation: string
          updated_at: string | null
          user_id: string
          word_state: string
          xp_earned: number | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          audio_url?: string | null
          combo_multiplier?: number | null
          completed_at?: string | null
          correct?: boolean | null
          created_at?: string | null
          gap_answer?: string | null
          gap_options?: Json | null
          gap_position?: number | null
          id?: string
          interest?: string | null
          language?: string
          mcq_answer?: number | null
          mcq_options?: Json | null
          pattern_id?: string | null
          saved_word_id?: string | null
          scheduled_for?: string
          scheduled_to_srs?: boolean | null
          sentence: string
          speaking_answer?: string | null
          stage?: number
          status?: string | null
          target_word: string
          time_spent_ms?: number | null
          translation: string
          updated_at?: string | null
          user_id: string
          word_state?: string
          xp_earned?: number | null
        }
        Update: {
          attempts?: number | null
          audio_url?: string | null
          combo_multiplier?: number | null
          completed_at?: string | null
          correct?: boolean | null
          created_at?: string | null
          gap_answer?: string | null
          gap_options?: Json | null
          gap_position?: number | null
          id?: string
          interest?: string | null
          language?: string
          mcq_answer?: number | null
          mcq_options?: Json | null
          pattern_id?: string | null
          saved_word_id?: string | null
          scheduled_for?: string
          scheduled_to_srs?: boolean | null
          sentence?: string
          speaking_answer?: string | null
          stage?: number
          status?: string | null
          target_word?: string
          time_spent_ms?: number | null
          translation?: string
          updated_at?: string | null
          user_id?: string
          word_state?: string
          xp_earned?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "linguascripts_pattern_id_fkey"
            columns: ["pattern_id"]
            isOneToOne: false
            referencedRelation: "sentence_patterns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "linguascripts_saved_word_id_fkey"
            columns: ["saved_word_id"]
            isOneToOne: false
            referencedRelation: "saved_words"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          daily_reminder_enabled: boolean
          daily_reminder_time: string
          flashcards_due: boolean
          friend_activity: boolean
          streak_nudges: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          daily_reminder_enabled?: boolean
          daily_reminder_time?: string
          flashcards_due?: boolean
          friend_activity?: boolean
          streak_nudges?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          daily_reminder_enabled?: boolean
          daily_reminder_time?: string
          flashcards_due?: boolean
          friend_activity?: boolean
          streak_nudges?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      partners: {
        Row: {
          brand_logo_url: string | null
          code: string
          commission_months: number
          commission_rate: number
          created_at: string
          display_name: string
          id: string
          logo_approved: boolean
          payout_details: string | null
          socials: NonNullable<Json>
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          brand_logo_url?: string | null
          code: string
          commission_months?: number
          commission_rate?: number
          created_at?: string
          display_name?: string
          id?: string
          logo_approved?: boolean
          payout_details?: string | null
          socials?: NonNullable<Json>
          status?: string
          user_id?: string | null
        }
        Update: {
          brand_logo_url?: string | null
          code?: string
          commission_months?: number
          commission_rate?: number
          created_at?: string
          display_name?: string
          id?: string
          logo_approved?: boolean
          payout_details?: string | null
          socials?: NonNullable<Json>
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      payment_plans: {
        Row: {
          enabled: boolean
          label: string
          plan_key: string
          price_display: string
          price_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          label: string
          plan_key: string
          price_display: string
          price_id?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          label?: string
          plan_key?: string
          price_display?: string
          price_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      payouts: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          method: string
          partner_id: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          id?: string
          method?: string
          partner_id: string
          reference?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          method?: string
          partner_id?: string
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payouts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      pet_collection: {
        Row: {
          gifted_from: string | null
          id: string
          pet_id: string
          unlocked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          gifted_from?: string | null
          id?: string
          pet_id: string
          unlocked_at?: string | null
          user_id: string
        }
        Update: {
          gifted_from?: string | null
          id?: string
          pet_id?: string
          unlocked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      pet_equipment: {
        Row: {
          accessory_id: string
          created_at: string | null
          equipped: boolean
          id: string
          pet_id: string
          slot: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accessory_id: string
          created_at?: string | null
          equipped?: boolean
          id?: string
          pet_id: string
          slot: string
          user_id: string
        }
        Update: {
          accessory_id?: string
          created_at?: string | null
          equipped?: boolean
          id?: string
          pet_id?: string
          slot?: string
          user_id?: string
        }
        Relationships: []
      }
      pet_gift_links: {
        Row: {
          accessories: string[] | null
          claimed_at: string | null
          claimed_by: string | null
          created_at: string | null
          expires_at: string | null
          id: string
          pet_id: string
          sender_id: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          accessories?: string[] | null
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          pet_id: string
          sender_id?: string | null
          token?: string
        }
        Update: {
          accessories?: string[] | null
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          pet_id?: string
          sender_id?: string | null
          token?: string
        }
        Relationships: []
      }
      pet_gifts: {
        Row: {
          id: string
          pet_id: string
          recipient_id: string
          sender_id: string | null
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          pet_id: string
          recipient_id: string
          sender_id?: string | null
          sent_at?: string | null
        }
        Update: {
          id?: string
          pet_id?: string
          recipient_id?: string
          sender_id?: string | null
          sent_at?: string | null
        }
        Relationships: []
      }
      pro_chameleon_claims: {
        Row: {
          created_at: string
          email: string | null
          id: string
          link_id: string
          pet_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          link_id: string
          pet_id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          link_id?: string
          pet_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_chameleon_claims_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "pro_chameleon_links"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_chameleon_links: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          id: string
          label: string | null
          pet_id: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          pet_id?: string
          token: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          pet_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      pro_gift_links: {
        Row: {
          claimed_at: string | null
          claimed_by: string | null
          created_at: string
          created_by: string | null
          days: number | null
          expires_at: string
          id: string
          note: string | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          created_by?: string | null
          days?: number | null
          expires_at?: string
          id?: string
          note?: string | null
          token: string
          updated_at?: string
        }
        Update: {
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          created_by?: string | null
          days?: number | null
          expires_at?: string
          id?: string
          note?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active_pet: string | null
          avatar_url: string | null
          cef_level: string | null
          created_at: string
          daily_video_goal: number
          daily_word_goal: number
          discoverable_by_search: boolean
          display_name: string | null
          email_prefs: NonNullable<Json>
          friend_code: string | null
          id: string
          interests: string[]
          is_pro: boolean
          is_public: boolean
          language_switches_used: number
          last_flashcard_push_at: string | null
          last_friend_email_at: string | null
          last_goal_nudge_at: string | null
          last_goal_push_at: string | null
          last_monthly_email_at: string | null
          last_review_email_at: string | null
          last_streak_date: string | null
          last_streak_push_at: string | null
          last_streak_rescue_email_at: string | null
          last_video_id: string | null
          last_weekly_email_at: string | null
          learning_goal: string | null
          learning_language: string | null
          native_language: string | null
          onboarded: boolean
          pro_expires_at: string | null
          pro_granted_at: string | null
          pro_granted_by: string | null
          pro_source: string
          review_emails_week_count: number
          review_emails_week_start: string | null
          school: string | null
          show_daily_briefing: boolean
          show_on_global_leaderboard: boolean
          streak_count: number
          streak_rescue_for_streak: number | null
          timezone: string
          updated_at: string
          user_id: string
          username: string | null
          video_credit_date: string | null
          video_credit_remaining: number
          watch_progress: NonNullable<Json>
          xp_level: number
          xp_total: number
        }
        ComputedFields: never
        Insert: {
          active_pet?: string | null
          avatar_url?: string | null
          cef_level?: string | null
          created_at?: string
          daily_video_goal?: number
          daily_word_goal?: number
          discoverable_by_search?: boolean
          display_name?: string | null
          email_prefs?: NonNullable<Json>
          friend_code?: string | null
          id?: string
          interests?: string[]
          is_pro?: boolean
          is_public?: boolean
          language_switches_used?: number
          last_flashcard_push_at?: string | null
          last_friend_email_at?: string | null
          last_goal_nudge_at?: string | null
          last_goal_push_at?: string | null
          last_monthly_email_at?: string | null
          last_review_email_at?: string | null
          last_streak_date?: string | null
          last_streak_push_at?: string | null
          last_streak_rescue_email_at?: string | null
          last_video_id?: string | null
          last_weekly_email_at?: string | null
          learning_goal?: string | null
          learning_language?: string | null
          native_language?: string | null
          onboarded?: boolean
          pro_expires_at?: string | null
          pro_granted_at?: string | null
          pro_granted_by?: string | null
          pro_source?: string
          review_emails_week_count?: number
          review_emails_week_start?: string | null
          school?: string | null
          show_daily_briefing?: boolean
          show_on_global_leaderboard?: boolean
          streak_count?: number
          streak_rescue_for_streak?: number | null
          timezone?: string
          updated_at?: string
          user_id: string
          username?: string | null
          video_credit_date?: string | null
          video_credit_remaining?: number
          watch_progress?: NonNullable<Json>
          xp_level?: number
          xp_total?: number
        }
        Update: {
          active_pet?: string | null
          avatar_url?: string | null
          cef_level?: string | null
          created_at?: string
          daily_video_goal?: number
          daily_word_goal?: number
          discoverable_by_search?: boolean
          display_name?: string | null
          email_prefs?: NonNullable<Json>
          friend_code?: string | null
          id?: string
          interests?: string[]
          is_pro?: boolean
          is_public?: boolean
          language_switches_used?: number
          last_flashcard_push_at?: string | null
          last_friend_email_at?: string | null
          last_goal_nudge_at?: string | null
          last_goal_push_at?: string | null
          last_monthly_email_at?: string | null
          last_review_email_at?: string | null
          last_streak_date?: string | null
          last_streak_push_at?: string | null
          last_streak_rescue_email_at?: string | null
          last_video_id?: string | null
          last_weekly_email_at?: string | null
          learning_goal?: string | null
          learning_language?: string | null
          native_language?: string | null
          onboarded?: boolean
          pro_expires_at?: string | null
          pro_granted_at?: string | null
          pro_granted_by?: string | null
          pro_source?: string
          review_emails_week_count?: number
          review_emails_week_start?: string | null
          school?: string | null
          show_daily_briefing?: boolean
          show_on_global_leaderboard?: boolean
          streak_count?: number
          streak_rescue_for_streak?: number | null
          timezone?: string
          updated_at?: string
          user_id?: string
          username?: string | null
          video_credit_date?: string | null
          video_credit_remaining?: number
          watch_progress?: NonNullable<Json>
          xp_level?: number
          xp_total?: number
        }
        Relationships: []
      }
      referral_clicks: {
        Row: {
          channel: string
          created_at: string
          device: string | null
          id: number
          landing_path: string | null
          partner_id: string
          region: string | null
          visitor_hash: string | null
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          device?: string | null
          id?: number
          landing_path?: string | null
          partner_id: string
          region?: string | null
          visitor_hash?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          device?: string | null
          id?: number
          landing_path?: string | null
          partner_id?: string
          region?: string | null
          visitor_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referral_clicks_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          channel: string
          partner_id: string
          signed_up_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          partner_id: string
          signed_up_at?: string
          user_id: string
        }
        Update: {
          channel?: string
          partner_id?: string
          signed_up_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_words: {
        Row: {
          appearance_count: number | null
          context: string | null
          context_phrase: string | null
          context_translation: string | null
          created_at: string
          ease_factor: number
          film_id: string | null
          frequency_level: string | null
          frequency_rank: number | null
          gold_seen_count: number
          grammar_note: string | null
          green_revealed_at: string | null
          id: string
          image_attribution: string | null
          image_url: string | null
          interval_days: number
          ipa: string
          is_inflected: boolean | null
          is_phrase: boolean
          language: string
          last_correct_at: string | null
          last_reviewed_at: string | null
          lemma: string | null
          lemma_translation: string | null
          next_review: string
          next_review_at: string | null
          pos: string | null
          pronunciation: string
          review_count: number
          state: string
          state_changed_at: string | null
          times_correct: number
          translation: string
          user_id: string
          video_saved_at: string | null
          word: string
          word_form_id: string | null
        }
        ComputedFields: never
        Insert: {
          appearance_count?: number | null
          context?: string | null
          context_phrase?: string | null
          context_translation?: string | null
          created_at?: string
          ease_factor?: number
          film_id?: string | null
          frequency_level?: string | null
          frequency_rank?: number | null
          gold_seen_count?: number
          grammar_note?: string | null
          green_revealed_at?: string | null
          id?: string
          image_attribution?: string | null
          image_url?: string | null
          interval_days?: number
          ipa?: string
          is_inflected?: boolean | null
          is_phrase?: boolean
          language?: string
          last_correct_at?: string | null
          last_reviewed_at?: string | null
          lemma?: string | null
          lemma_translation?: string | null
          next_review?: string
          next_review_at?: string | null
          pos?: string | null
          pronunciation?: string
          review_count?: number
          state?: string
          state_changed_at?: string | null
          times_correct?: number
          translation?: string
          user_id: string
          video_saved_at?: string | null
          word: string
          word_form_id?: string | null
        }
        Update: {
          appearance_count?: number | null
          context?: string | null
          context_phrase?: string | null
          context_translation?: string | null
          created_at?: string
          ease_factor?: number
          film_id?: string | null
          frequency_level?: string | null
          frequency_rank?: number | null
          gold_seen_count?: number
          grammar_note?: string | null
          green_revealed_at?: string | null
          id?: string
          image_attribution?: string | null
          image_url?: string | null
          interval_days?: number
          ipa?: string
          is_inflected?: boolean | null
          is_phrase?: boolean
          language?: string
          last_correct_at?: string | null
          last_reviewed_at?: string | null
          lemma?: string | null
          lemma_translation?: string | null
          next_review?: string
          next_review_at?: string | null
          pos?: string | null
          pronunciation?: string
          review_count?: number
          state?: string
          state_changed_at?: string | null
          times_correct?: number
          translation?: string
          user_id?: string
          video_saved_at?: string | null
          word?: string
          word_form_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saved_words_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_words_word_form_id_fkey"
            columns: ["word_form_id"]
            isOneToOne: false
            referencedRelation: "word_forms"
            referencedColumns: ["id"]
          },
        ]
      }
      school_enquiries: {
        Row: {
          contact_name: string
          created_at: string
          email: string
          id: string
          needs: string
          school_name: string
          status: string
          student_count: number | null
        }
        ComputedFields: never
        Insert: {
          contact_name: string
          created_at?: string
          email: string
          id?: string
          needs: string
          school_name: string
          status?: string
          student_count?: number | null
        }
        Update: {
          contact_name?: string
          created_at?: string
          email?: string
          id?: string
          needs?: string
          school_name?: string
          status?: string
          student_count?: number | null
        }
        Relationships: []
      }
      school_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          id: string
          invited_by: string
          member_role: string
          school_id: string
          status: string
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          id?: string
          invited_by: string
          member_role?: string
          school_id: string
          status?: string
          token: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          id?: string
          invited_by?: string
          member_role?: string
          school_id?: string
          status?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_invites_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_members: {
        Row: {
          id: string
          joined_at: string
          member_role: string
          school_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          member_role: string
          school_id: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          member_role?: string
          school_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_members_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      sentence_patterns: {
        Row: {
          cefr_level: string
          created_at: string
          example: string
          example_translation: string
          explanation: string
          id: string
          language: string
          slots: NonNullable<Json>
          template: string
          updated_at: string
          usage_rank: number
        }
        ComputedFields: never
        Insert: {
          cefr_level: string
          created_at?: string
          example: string
          example_translation: string
          explanation: string
          id?: string
          language: string
          slots?: NonNullable<Json>
          template: string
          updated_at?: string
          usage_rank: number
        }
        Update: {
          cefr_level?: string
          created_at?: string
          example?: string
          example_translation?: string
          explanation?: string
          id?: string
          language?: string
          slots?: NonNullable<Json>
          template?: string
          updated_at?: string
          usage_rank?: number
        }
        Relationships: []
      }
      site_drafts: {
        Row: {
          config: NonNullable<Json>
          id: string
          name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          id?: string
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          config?: NonNullable<Json>
          id?: string
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "site_drafts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      site_publishes: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          id: number
          note: string | null
          published_by: string | null
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          created_at?: string
          id?: number
          note?: string | null
          published_by?: string | null
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          id?: number
          note?: string | null
          published_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "site_publishes_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      starter_deck_cards: {
        Row: {
          created_at: string
          deck_id: string
          id: string
          ipa: string
          position: number
          reading: string
          translation: string
          word: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deck_id: string
          id?: string
          ipa?: string
          position?: number
          reading?: string
          translation: string
          word: string
        }
        Update: {
          created_at?: string
          deck_id?: string
          id?: string
          ipa?: string
          position?: number
          reading?: string
          translation?: string
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "starter_deck_cards_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "starter_decks"
            referencedColumns: ["id"]
          },
        ]
      }
      starter_decks: {
        Row: {
          created_at: string
          description: string
          emoji: string
          id: string
          language: string
          name: string
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          emoji?: string
          id?: string
          language: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string
          emoji?: string
          id?: string
          language?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          environment: string
          id: string
          price_id: string | null
          product_id: string | null
          status: string
          stripe_customer_id: string
          stripe_subscription_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          price_id?: string | null
          product_id?: string | null
          status?: string
          stripe_customer_id: string
          stripe_subscription_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          price_id?: string | null
          product_id?: string | null
          status?: string
          stripe_customer_id?: string
          stripe_subscription_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subtitles: {
        Row: {
          created_at: string
          end_time: number
          film_id: string
          id: string
          language: string
          sort_order: number
          start_time: number
          text: string
          translation: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: number
          film_id: string
          id?: string
          language?: string
          sort_order?: number
          start_time: number
          text: string
          translation?: string | null
        }
        Update: {
          created_at?: string
          end_time?: number
          film_id?: string
          id?: string
          language?: string
          sort_order?: number
          start_time?: number
          text?: string
          translation?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subtitles_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      user_interest_signals: {
        Row: {
          id: string
          interest_id: string
          language: string
          last_picked_at: string | null
          picks: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          interest_id: string
          language: string
          last_picked_at?: string | null
          picks?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: string
          interest_id?: string
          language?: string
          last_picked_at?: string | null
          picks?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_lessons: {
        Row: {
          created_at: string
          duration_seconds: number | null
          id: string
          last_watched_at: string | null
          original_language: string | null
          progress_percent: number | null
          thumbnail_url: string | null
          title: string
          user_id: string
          youtube_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number | null
          id?: string
          last_watched_at?: string | null
          original_language?: string | null
          progress_percent?: number | null
          thumbnail_url?: string | null
          title: string
          user_id: string
          youtube_id: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number | null
          id?: string
          last_watched_at?: string | null
          original_language?: string | null
          progress_percent?: number | null
          thumbnail_url?: string | null
          title?: string
          user_id?: string
          youtube_id?: string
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
      user_vocabulary_state: {
        Row: {
          created_at: string
          first_seen_at: string
          id: string
          promoted_at: string | null
          state: Database["public"]["Enums"]["vocab_state"]
          times_correct: number
          times_seen: number
          updated_at: string
          user_id: string
          word_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_seen_at?: string
          id?: string
          promoted_at?: string | null
          state?: Database["public"]["Enums"]["vocab_state"]
          times_correct?: number
          times_seen?: number
          updated_at?: string
          user_id: string
          word_id: string
        }
        Update: {
          created_at?: string
          first_seen_at?: string
          id?: string
          promoted_at?: string | null
          state?: Database["public"]["Enums"]["vocab_state"]
          times_correct?: number
          times_seen?: number
          updated_at?: string
          user_id?: string
          word_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_vocabulary_state_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "core_vocabulary"
            referencedColumns: ["id"]
          },
        ]
      }
      video_comprehension: {
        Row: {
          best_score: number | null
          content_id: string
          content_type: string
          created_at: string
          first_score: number
          first_watched_at: string
          green_count: number
          id: string
          language: string
          last_watched_at: string
          latest_score: number
          orange_count: number
          red_count: number
          total_minutes: number
          total_tokens: number
          updated_at: string
          user_id: string
          watch_count: number
        }
        ComputedFields: never
        Insert: {
          best_score?: number | null
          content_id: string
          content_type: string
          created_at?: string
          first_score: number
          first_watched_at?: string
          green_count?: number
          id?: string
          language: string
          last_watched_at?: string
          latest_score: number
          orange_count?: number
          red_count?: number
          total_minutes?: number
          total_tokens?: number
          updated_at?: string
          user_id: string
          watch_count?: number
        }
        Update: {
          best_score?: number | null
          content_id?: string
          content_type?: string
          created_at?: string
          first_score?: number
          first_watched_at?: string
          green_count?: number
          id?: string
          language?: string
          last_watched_at?: string
          latest_score?: number
          orange_count?: number
          red_count?: number
          total_minutes?: number
          total_tokens?: number
          updated_at?: string
          user_id?: string
          watch_count?: number
        }
        Relationships: []
      }
      vocab_translations: {
        Row: {
          created_at: string
          id: string
          language: string
          native_language: string
          translation: string
          word: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          language: string
          native_language: string
          translation: string
          word: string
        }
        Update: {
          created_at?: string
          id?: string
          language?: string
          native_language?: string
          translation?: string
          word?: string
        }
        Relationships: []
      }
      watch_history: {
        Row: {
          completion_pct: number
          created_at: string
          duration_seconds: number
          film_id: string | null
          id: string
          language: string | null
          position_seconds: number
          thumbnail_url: string | null
          title: string | null
          updated_at: string
          user_id: string
          video_id: string
          watched_at: string
        }
        ComputedFields: never
        Insert: {
          completion_pct?: number
          created_at?: string
          duration_seconds?: number
          film_id?: string | null
          id?: string
          language?: string | null
          position_seconds?: number
          thumbnail_url?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
          video_id: string
          watched_at?: string
        }
        Update: {
          completion_pct?: number
          created_at?: string
          duration_seconds?: number
          film_id?: string | null
          id?: string
          language?: string | null
          position_seconds?: number
          thumbnail_url?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
          video_id?: string
          watched_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "watch_history_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
        ]
      }
      watch_sessions: {
        Row: {
          completion_pct: number
          comprehension_pct: number
          created_at: string
          delta: number
          duration_watched_seconds: number
          film_id: string
          green_count: number
          id: string
          language: string
          orange_count: number
          prev_comprehension_pct: number | null
          red_count: number
          total_tokens: number
          user_id: string
          watch_number: number
          watched_at: string
        }
        ComputedFields: never
        Insert: {
          completion_pct?: number
          comprehension_pct: number
          created_at?: string
          delta?: number
          duration_watched_seconds?: number
          film_id: string
          green_count?: number
          id?: string
          language: string
          orange_count?: number
          prev_comprehension_pct?: number | null
          red_count?: number
          total_tokens?: number
          user_id: string
          watch_number: number
          watched_at?: string
        }
        Update: {
          completion_pct?: number
          comprehension_pct?: number
          created_at?: string
          delta?: number
          duration_watched_seconds?: number
          film_id?: string
          green_count?: number
          id?: string
          language?: string
          orange_count?: number
          prev_comprehension_pct?: number | null
          red_count?: number
          total_tokens?: number
          user_id?: string
          watch_number?: number
          watched_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "watch_sessions_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
        ]
      }
      word_forms: {
        Row: {
          created_at: string
          form: string | null
          id: string
          language: string
          lemma: string
          mood: string | null
          number: string | null
          person: string | null
          pos: string
          source: string
          surface: string
          tense: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form?: string | null
          id?: string
          language: string
          lemma: string
          mood?: string | null
          number?: string | null
          person?: string | null
          pos: string
          source?: string
          surface: string
          tense?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          form?: string | null
          id?: string
          language?: string
          lemma?: string
          mood?: string | null
          number?: string | null
          person?: string | null
          pos?: string
          source?: string
          surface?: string
          tense?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      xp_events: {
        Row: {
          action: string
          amount: number
          created_at: string
          id: string
          meta: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          amount: number
          created_at?: string
          id?: string
          meta?: Json | null
          user_id: string
        }
        Update: {
          action?: string
          amount?: number
          created_at?: string
          id?: string
          meta?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      youtube_search_cache: {
        Row: {
          cache_key: string
          created_at: string
          hit_count: number
          items: NonNullable<Json>
          language: string | null
          query: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          hit_count?: number
          items?: NonNullable<Json>
          language?: string | null
          query?: string | null
          updated_at?: string
        }
        Update: {
          cache_key?: string
          created_at?: string
          hit_count?: number
          items?: NonNullable<Json>
          language?: string | null
          query?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_friend_request: { Args: { _other: string }; Returns: boolean }
      accept_school_invite: { Args: { _token: string }; Returns: string }
      add_friend_by_code: { Args: { _code: string }; Returns: string }
      add_friend_by_user_id: { Args: { _target: string }; Returns: string }
      admin_approve_logo: {
        Args: { _ok: boolean; _partner_id: string }
        Returns: boolean
      }
      admin_fill_vocab_translations: { Args: { _rows: Json }; Returns: number }
      admin_grant_pro: {
        Args: { _days?: number; _user_id: string }
        Returns: boolean
      }
      admin_list_pro_chameleon_claims: {
        Args: Record<PropertyKey, never>
        Returns: {
          claimed_at: string
          display_name: string
          email: string
          is_pro: boolean
          link_label: string
          user_id: string
          username: string
        }[]
      }
      admin_list_pro_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
          email: string
          pro_expires_at: string
          pro_granted_at: string
          pro_source: string
          user_id: string
          username: string
        }[]
      }
      admin_mark_commissions_paid: {
        Args: { _partner_id: string; _reference?: string }
        Returns: number
      }
      admin_partner_payout_details: {
        Args: { _partner_id: string }
        Returns: string
      }
      admin_revoke_pro: { Args: { _user_id: string }; Returns: boolean }
      admin_search_users: {
        Args: { _q: string }
        Returns: {
          display_name: string
          email: string
          is_pro: boolean
          pro_expires_at: string
          pro_source: string
          user_id: string
          username: string
        }[]
      }
      admin_set_team_role: {
        Args: {
          _email: string
          _grant?: boolean
          _role: Database["public"]["Enums"]["app_role"]
        }
        Returns: boolean
      }
      admin_team_members: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          roles: string[]
        }[]
      }
      admin_upsert_partner: {
        Args: {
          _code: string
          _display_name: string
          _email: string
          _months?: number
          _rate?: number
          _status?: string
        }
        Returns: string
      }
      approve_due_commissions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      are_friends: { Args: { _a: string; _b: string }; Returns: boolean }
      bulk_invite_students: {
        Args: { _emails: string[]; _school_id: string }
        Returns: number
      }
      cefr_cumulative_target: { Args: { _level: string }; Returns: number }
      cefr_level_progress: {
        Args: { _language: string }
        Returns: {
          can_advance: boolean
          known_words: number
          level: string
          next_level: string
          total_words: number
        }[]
      }
      check_achievements: { Args: { p_language?: string }; Returns: Json }
      claim_free_pet: { Args: { p_pet_id: string }; Returns: Json }
      claim_gift_link: { Args: { p_token: string }; Returns: Json }
      claim_pet_milestones: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      claim_pro_chameleon_link: { Args: { _token: string }; Returns: Json }
      claim_pro_gift_link: { Args: { _token: string }; Returns: Json }
      claim_referral: {
        Args: { _channel?: string; _code: string }
        Returns: boolean
      }
      claim_return_gift: { Args: Record<PropertyKey, never>; Returns: Json }
      class_assignment_progress: {
        Args: { _school_id: string }
        Returns: {
          assignment_id: string
          green_pct: number
          last_watched_at: string
          user_id: string
          watch_count: number
          watched_pct: number
        }[]
      }
      create_class_assignment: {
        Args: {
          _due_at: string
          _film_id: string
          _note: string
          _school_id: string
        }
        Returns: string
      }
      create_daily_linguascript: {
        Args: {
          p_gap_options: Json
          p_gap_position: number
          p_interest: string
          p_language: string
          p_mcq_options: Json
          p_sentence: string
          p_target_word: string
          p_translation: string
          p_user_id: string
        }
        Returns: string
      }
      create_gift_link: {
        Args: { p_accessories?: string[]; p_pet_id: string }
        Returns: Json
      }
      create_linguascript_from_saved_word: {
        Args: {
          p_context: string
          p_gap_options: Json
          p_language: string
          p_mcq_options: Json
          p_saved_word_id: string
          p_translation: string
          p_user_id: string
          p_word: string
        }
        Returns: string
      }
      create_pro_chameleon_link: { Args: { _label?: string }; Returns: Json }
      create_pro_gift_link: {
        Args: { _days?: number; _note?: string }
        Returns: Json
      }
      create_school: { Args: { _name: string; _slug: string }; Returns: string }
      delete_class_assignment: {
        Args: { _assignment_id: string }
        Returns: undefined
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      downgrade_seeded_vocabulary: {
        Args: { _language: string; _level: string; _mode?: string }
        Returns: number
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      email_signup_count: { Args: Record<PropertyKey, never>; Returns: number }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      experiment_results: {
        Args: { _dimension?: string; _key: string }
        Returns: {
          ctas: number
          segment_value: string
          signups: number
          variant: string
          views: number
        }[]
      }
      expire_lapsed_pro: { Args: Record<PropertyKey, never>; Returns: number }
      forget_video: {
        Args: { _film_id: string; _video_id: string }
        Returns: undefined
      }
      frequency_coverage: {
        Args: { _language: string }
        Returns: {
          assumed_words: number
          band: number
          known_words: number
          pct: number
          total_words: number
        }[]
      }
      frequency_reviewing: {
        Args: { _language: string }
        Returns: {
          band: number
          reviewing_words: number
        }[]
      }
      gen_friend_code: { Args: Record<PropertyKey, never>; Returns: string }
      get_daily_linguascripts: {
        Args: { p_language: string; p_user_id: string }
        Returns: {
          attempts: number
          audio_url: string
          combo_multiplier: number
          completed_at: string
          correct: boolean
          created_at: string
          gap_answer: string
          gap_options: Json
          gap_position: number
          id: string
          interest: string
          language: string
          mcq_answer: number
          mcq_options: Json
          scheduled_to_srs: boolean
          sentence: string
          speaking_answer: string
          status: string
          target_word: string
          time_spent_ms: number
          translation: string
          user_id: string
          xp_earned: number
        }[]
      }
      get_friends_leaderboard: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          display_name: string
          is_self: boolean
          streak_count: number
          user_id: string
          username: string
          xp_level: number
          xp_total: number
        }[]
      }
      get_gift_link_preview: { Args: { p_token: string }; Returns: Json }
      get_global_leaderboard: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          display_name: string
          is_self: boolean
          user_id: string
          username: string
          xp_level: number
          xp_total: number
        }[]
      }
      get_live_site: { Args: Record<PropertyKey, never>; Returns: Json }
      get_unread_message_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_words_needing_review: {
        Args: { p_language: string; p_limit?: number; p_user_id: string }
        Returns: {
          context: string
          id: string
          next_review: string
          review_count: number
          state: string
          times_correct: number
          translation: string
          word: string
        }[]
      }
      gift_pet: {
        Args: { p_pet_id: string; p_recipient_username: string }
        Returns: Json
      }
      grant_xp: {
        Args: {
          p_action: string
          p_amount: number
          p_level: number
          p_meta?: Json
        }
        Returns: Json
      }
      growth_partners_overview: {
        Args: { _days?: number }
        Returns: {
          approved: number
          clicks: number
          code: string
          commission_rate: number
          display_name: string
          id: string
          paid: number
          pending: number
          sales: number
          signups: number
          status: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_growth_team: { Args: { _uid: string }; Returns: boolean }
      is_my_class_film: { Args: { _film_id: string }; Returns: boolean }
      is_school_staff: {
        Args: { _school_id: string; _user_id: string }
        Returns: boolean
      }
      is_site_team: { Args: { _uid: string }; Returns: boolean }
      keep_streak: { Args: Record<PropertyKey, never>; Returns: Json }
      leave_school: { Args: { _school_id: string }; Returns: undefined }
      local_midnight: { Args: { _uid: string }; Returns: string }
      local_today: { Args: { _uid: string }; Returns: string }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_calendar_feed_token: { Args: { _reset?: boolean }; Returns: string }
      my_class_tasks: {
        Args: Record<PropertyKey, never>
        Returns: {
          assignment_id: string
          created_at: string
          due_at: string
          film_id: string
          note: string
          school_id: string
          school_name: string
          thumbnail_url: string
          title: string
        }[]
      }
      my_schools: {
        Args: Record<PropertyKey, never>
        Returns: {
          member_role: string
          name: string
          school_id: string
          slug: string
        }[]
      }
      partner_dashboard: {
        Args: { _days?: number; _partner_id?: string }
        Returns: Json
      }
      preview_pro_chameleon_link: { Args: { _token: string }; Returns: Json }
      preview_pro_gift_link: { Args: { _token: string }; Returns: Json }
      publish_site: { Args: { _config: Json; _note?: string }; Returns: number }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      record_experiment_event: {
        Args: {
          _event: string
          _key: string
          _segment: Json
          _variant: string
          _visitor: string
        }
        Returns: undefined
      }
      record_feed_event: {
        Args: { _interest_id: string; _kind: string; _language: string }
        Returns: undefined
      }
      record_referral_click: {
        Args: {
          _channel?: string
          _code: string
          _device?: string
          _path?: string
          _region?: string
          _visitor?: string
        }
        Returns: boolean
      }
      record_watch_session: {
        Args: {
          _completion_pct?: number
          _comprehension: number
          _duration_seconds?: number
          _film_id: string
          _green: number
          _language: string
          _orange: number
          _red: number
          _total_tokens: number
        }
        Returns: {
          best_pct: number
          delta: number
          first_pct: number
          new_pct: number
          prev_pct: number
          watch_number: number
        }[]
      }
      reset_to_absolute_beginner: {
        Args: { _language: string }
        Returns: number
      }
      reveal_green_word: { Args: { p_word_id: string }; Returns: Json }
      safe_display_name: {
        Args: { _display: string; _user_id: string; _username: string }
        Returns: string
      }
      schedule_linguascript_to_srs: {
        Args: { p_linguascript_id: string; p_user_id: string }
        Returns: undefined
      }
      school_class_progress: {
        Args: { _school_id: string }
        Returns: {
          display_name: string
          email: string
          joined_at: string
          last_task_activity: string
          tasks_done: number
          tasks_set: number
          tasks_started: number
          user_id: string
        }[]
      }
      seed_known_vocabulary:
        | { Args: { _language: string; _level: string }; Returns: number }
        | {
            Args: { _language: string; _level: string; _mode?: string }
            Returns: number
          }
      set_username: { Args: { _username: string }; Returns: string }
      site_publish_history: {
        Args: { _limit?: number }
        Returns: {
          config: Json
          created_at: string
          id: number
          note: string
          published_by_email: string
        }[]
      }
      submit_school_enquiry: {
        Args: {
          _email: string
          _name: string
          _needs: string
          _school: string
          _students: number
        }
        Returns: string
      }
      touch_gold_word: {
        Args: { p_decay_at?: number; p_word_id: string }
        Returns: Json
      }
      update_email_prefs: { Args: { _prefs: Json }; Returns: Json }
      update_my_partner_profile: {
        Args: {
          _brand_logo_url: string
          _display_name: string
          _payout_details: string
          _socials: Json
        }
        Returns: boolean
      }
      update_privacy_settings: {
        Args: { _discoverable: boolean; _show_on_leaderboard: boolean }
        Returns: undefined
      }
      update_srs_after_linguascript: {
        Args: {
          p_correct: boolean
          p_linguascript_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      user_learning_rate: { Args: { _language: string }; Returns: number }
      user_progress_stats:
        | {
            Args: Record<PropertyKey, never>
            Returns: {
              avg_comprehension: number
              avg_gain_per_watch: number
              highest_comprehension: number
              total_minutes: number
              videos_in_progress: number
              videos_mastered: number
              vocab_learned: number
            }[]
          }
        | {
            Args: { _language?: string }
            Returns: {
              avg_comprehension: number
              avg_gain_per_watch: number
              highest_comprehension: number
              total_minutes: number
              videos_in_progress: number
              videos_mastered: number
              vocab_learned: number
            }[]
          }
      valid_site_page: { Args: { _page: Json }; Returns: boolean }
    }
    Enums: {
      app_role:
        | "admin"
        | "user"
        | "teacher"
        | "student"
        | "marketer"
        | "partner"
        | "engineer"
      vocab_state: "red" | "orange" | "green"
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
      app_role: [
        "admin",
        "user",
        "teacher",
        "student",
        "marketer",
        "partner",
        "engineer",
      ],
      vocab_state: ["red", "orange", "green"],
    },
  },
} as const
