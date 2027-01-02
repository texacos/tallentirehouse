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
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_label: string
          created_at: string
          details: NonNullable<Json>
          entity: string
          entity_id: string | null
          id: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_label?: string
          created_at?: string
          details?: NonNullable<Json>
          entity?: string
          entity_id?: string | null
          id?: string
          summary?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_label?: string
          created_at?: string
          details?: NonNullable<Json>
          entity?: string
          entity_id?: string | null
          id?: string
          summary?: string
        }
        Relationships: []
      }
      admin_preferences: {
        Row: {
          created_at: string
          favourites: string[]
          page_size: number
          recent_products: string[]
          saved_filters: NonNullable<Json>
          updated_at: string
          user_id: string
          variant_columns: string[]
          visible_columns: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          favourites?: string[]
          page_size?: number
          recent_products?: string[]
          saved_filters?: NonNullable<Json>
          updated_at?: string
          user_id: string
          variant_columns?: string[]
          visible_columns?: string[]
        }
        Update: {
          created_at?: string
          favourites?: string[]
          page_size?: number
          recent_products?: string[]
          saved_filters?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          variant_columns?: string[]
          visible_columns?: string[]
        }
        Relationships: []
      }
      aramex_domestic_cities: {
        Row: {
          city: string
          city_key: string
          created_at: string
          district: string
          id: string
          locality: string
          rate_group: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city: string
          city_key: string
          created_at?: string
          district: string
          id?: string
          locality: string
          rate_group: string
          updated_at?: string
        }
        Update: {
          city?: string
          city_key?: string
          created_at?: string
          district?: string
          id?: string
          locality?: string
          rate_group?: string
          updated_at?: string
        }
        Relationships: []
      }
      aramex_domestic_rate_versions: {
        Row: {
          actor_id: string | null
          actor_label: string
          calculated_at: string | null
          created_at: string
          exchange_rate: number | null
          exchange_rate_date: string | null
          exchange_rate_fetched_at: string | null
          exchange_rate_id: string | null
          id: string
          initiated_by: string
          rounding_mode: string | null
          rounding_setting: number | null
          source_filename: string
          status: string
          updated_at: string
          weight_limits: number[]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_label?: string
          calculated_at?: string | null
          created_at?: string
          exchange_rate?: number | null
          exchange_rate_date?: string | null
          exchange_rate_fetched_at?: string | null
          exchange_rate_id?: string | null
          id?: string
          initiated_by?: string
          rounding_mode?: string | null
          rounding_setting?: number | null
          source_filename?: string
          status?: string
          updated_at?: string
          weight_limits: number[]
        }
        Update: {
          actor_id?: string | null
          actor_label?: string
          calculated_at?: string | null
          created_at?: string
          exchange_rate?: number | null
          exchange_rate_date?: string | null
          exchange_rate_fetched_at?: string | null
          exchange_rate_id?: string | null
          id?: string
          initiated_by?: string
          rounding_mode?: string | null
          rounding_setting?: number | null
          source_filename?: string
          status?: string
          updated_at?: string
          weight_limits?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "aramex_domestic_rate_versions_exchange_rate_id_fkey"
            columns: ["exchange_rate_id"]
            isOneToOne: false
            referencedRelation: "currency_rates"
            referencedColumns: ["id"]
          },
        ]
      }
      aramex_domestic_rates: {
        Row: {
          created_at: string
          id: string
          lkr_rate: number
          rate_group: string
          unrounded_usd: number | null
          usd_rate: number | null
          version_id: string
          weight_limit_kg: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lkr_rate: number
          rate_group: string
          unrounded_usd?: number | null
          usd_rate?: number | null
          version_id: string
          weight_limit_kg: number
        }
        Update: {
          created_at?: string
          id?: string
          lkr_rate?: number
          rate_group?: string
          unrounded_usd?: number | null
          usd_rate?: number | null
          version_id?: string
          weight_limit_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "aramex_domestic_rates_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "aramex_domestic_rate_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      aramex_domestic_settings: {
        Row: {
          cities_imported_at: string | null
          cities_source_filename: string
          created_at: string
          id: boolean
          last_error: string | null
          last_run_at: string | null
          last_run_kind: string
          last_status: string
          rounding_changed_at: string | null
          rounding_decimals: number
          rounding_increment: number
          rounding_mode: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cities_imported_at?: string | null
          cities_source_filename?: string
          created_at?: string
          id?: boolean
          last_error?: string | null
          last_run_at?: string | null
          last_run_kind?: string
          last_status?: string
          rounding_changed_at?: string | null
          rounding_decimals?: number
          rounding_increment?: number
          rounding_mode?: string
          updated_at?: string
        }
        Update: {
          cities_imported_at?: string | null
          cities_source_filename?: string
          created_at?: string
          id?: boolean
          last_error?: string | null
          last_run_at?: string | null
          last_run_kind?: string
          last_status?: string
          rounding_changed_at?: string | null
          rounding_decimals?: number
          rounding_increment?: number
          rounding_mode?: string
          updated_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          id: string
          image_url: string | null
          is_active: boolean
          label: string
          parent_id: string | null
          slug: string
          sort_order: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          label: string
          parent_id?: string | null
          slug: string
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          label?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          attempts: number
          created_at: string
          delivered_at: string | null
          email: string
          email_error: string | null
          email_status: string
          id: string
          ip: string | null
          message: string
          name: string
          phone: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          email: string
          email_error?: string | null
          email_status?: string
          id?: string
          ip?: string | null
          message: string
          name: string
          phone?: string | null
          user_agent?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          email?: string
          email_error?: string | null
          email_status?: string
          id?: string
          ip?: string | null
          message?: string
          name?: string
          phone?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      credit_movements: {
        Row: {
          actor_id: string | null
          amount: number
          balance_after: number
          created_at: string
          customer_id: string
          id: string
          kind: string
          note: string
          refund_id: string | null
          sale_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount: number
          balance_after: number
          created_at?: string
          customer_id: string
          id?: string
          kind: string
          note?: string
          refund_id?: string | null
          sale_id?: string | null
        }
        Update: {
          actor_id?: string | null
          amount?: number
          balance_after?: number
          created_at?: string
          customer_id?: string
          id?: string
          kind?: string
          note?: string
          refund_id?: string | null
          sale_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_movements_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_movements_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "till_refunds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_movements_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "till_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      currency_rates: {
        Row: {
          base: string
          created_at: string
          fetched_at: string
          id: string
          inverse_rate: number | null
          quote: string
          rate: number
          rate_date: string
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base?: string
          created_at?: string
          fetched_at?: string
          id?: string
          inverse_rate?: number | null
          quote?: string
          rate: number
          rate_date: string
          source?: string
          updated_at?: string
        }
        Update: {
          base?: string
          created_at?: string
          fetched_at?: string
          id?: string
          inverse_rate?: number | null
          quote?: string
          rate?: number
          rate_date?: string
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      currency_rounding: {
        Row: {
          currency: string
          increment: number
          mode: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          currency: string
          increment: number
          mode?: string
          updated_at?: string
        }
        Update: {
          currency?: string
          increment?: number
          mode?: string
          updated_at?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          company_name: string
          created_at: string
          credit_lkr: number
          email: string
          family_name: string
          first_name: string
          id: string
          name: string
          notes: string
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_name?: string
          created_at?: string
          credit_lkr?: number
          email?: string
          family_name?: string
          first_name?: string
          id?: string
          name: string
          notes?: string
          phone?: string
          updated_at?: string
        }
        Update: {
          company_name?: string
          created_at?: string
          credit_lkr?: number
          email?: string
          family_name?: string
          first_name?: string
          id?: string
          name?: string
          notes?: string
          phone?: string
          updated_at?: string
        }
        Relationships: []
      }
      garment_styles: {
        Row: {
          category_slugs: string[]
          created_at: string
          description: string
          id: string
          image_url: string
          is_active: boolean
          measurements: NonNullable<Json>
          name: string
          name_story: string
          size_fit: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_slugs?: string[]
          created_at?: string
          description?: string
          id?: string
          image_url?: string
          is_active?: boolean
          measurements?: NonNullable<Json>
          name: string
          name_story?: string
          size_fit?: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category_slugs?: string[]
          created_at?: string
          description?: string
          id?: string
          image_url?: string
          is_active?: boolean
          measurements?: NonNullable<Json>
          name?: string
          name_story?: string
          size_fit?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      gift_vouchers: {
        Row: {
          amount_lkr: number
          balance_lkr: number
          code: string
          created_at: string
          customer_id: string | null
          id: string
          issued_by: string | null
          note: string
          sale_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_lkr: number
          balance_lkr: number
          code: string
          created_at?: string
          customer_id?: string | null
          id?: string
          issued_by?: string | null
          note?: string
          sale_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_lkr?: number
          balance_lkr?: number
          code?: string
          created_at?: string
          customer_id?: string | null
          id?: string
          issued_by?: string | null
          note?: string
          sale_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_vouchers_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      hero_slides: {
        Row: {
          alt_text: string
          base_path: string
          created_at: string
          display_duration: number | null
          file_size: number
          height: number
          id: string
          is_active: boolean
          master_path: string
          mime_type: string
          original_filename: string | null
          sort_order: number
          title: string
          transition: string | null
          updated_at: string
          variants: NonNullable<Json>
          width: number
        }
        ComputedFields: never
        Insert: {
          alt_text?: string
          base_path: string
          created_at?: string
          display_duration?: number | null
          file_size: number
          height: number
          id?: string
          is_active?: boolean
          master_path: string
          mime_type: string
          original_filename?: string | null
          sort_order?: number
          title?: string
          transition?: string | null
          updated_at?: string
          variants?: NonNullable<Json>
          width: number
        }
        Update: {
          alt_text?: string
          base_path?: string
          created_at?: string
          display_duration?: number | null
          file_size?: number
          height?: number
          id?: string
          is_active?: boolean
          master_path?: string
          mime_type?: string
          original_filename?: string | null
          sort_order?: number
          title?: string
          transition?: string | null
          updated_at?: string
          variants?: NonNullable<Json>
          width?: number
        }
        Relationships: []
      }
      inventory_levels: {
        Row: {
          damaged: number
          location_id: string
          on_hand: number
          reserved: number
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          damaged?: number
          location_id: string
          on_hand?: number
          reserved?: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          damaged?: number
          location_id?: string
          on_hand?: number
          reserved?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_levels_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_levels_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          kind: string
          location_id: string
          note: string
          quantity: number
          reference_id: string | null
          reference_type: string | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind: string
          location_id: string
          note?: string
          quantity: number
          reference_id?: string | null
          reference_type?: string | null
          variant_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          location_id?: string
          note?: string
          quantity?: number
          reference_id?: string | null
          reference_type?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      label_print_jobs: {
        Row: {
          id: string
          items: NonNullable<Json>
          printed_at: string
          printed_by: string | null
          template_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          items?: NonNullable<Json>
          printed_at?: string
          printed_by?: string | null
          template_id?: string | null
        }
        Update: {
          id?: string
          items?: NonNullable<Json>
          printed_at?: string
          printed_by?: string | null
          template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "label_print_jobs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "label_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      label_templates: {
        Row: {
          created_at: string
          height_mm: number
          id: string
          is_default: boolean
          name: string
          offset_x_mm: number
          offset_y_mm: number
          settings: NonNullable<Json>
          updated_at: string
          width_mm: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height_mm?: number
          id?: string
          is_default?: boolean
          name: string
          offset_x_mm?: number
          offset_y_mm?: number
          settings?: NonNullable<Json>
          updated_at?: string
          width_mm?: number
        }
        Update: {
          created_at?: string
          height_mm?: number
          id?: string
          is_default?: boolean
          name?: string
          offset_x_mm?: number
          offset_y_mm?: number
          settings?: NonNullable<Json>
          updated_at?: string
          width_mm?: number
        }
        Relationships: []
      }
      locations: {
        Row: {
          address: string
          code: string
          created_at: string
          fulfils_online: boolean
          id: string
          is_active: boolean
          name: string
          sells_in_person: boolean
          stock_counts_online: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          code: string
          created_at?: string
          fulfils_online?: boolean
          id?: string
          is_active?: boolean
          name: string
          sells_in_person?: boolean
          stock_counts_online?: boolean
          updated_at?: string
        }
        Update: {
          address?: string
          code?: string
          created_at?: string
          fulfils_online?: boolean
          id?: string
          is_active?: boolean
          name?: string
          sells_in_person?: boolean
          stock_counts_online?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      media_aliases: {
        Row: {
          asset_id: string
          id: string
          kind: string
          value: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          id?: string
          kind: string
          value: string
        }
        Update: {
          asset_id?: string
          id?: string
          kind?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_aliases_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_aliases_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_aliases_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_members"
            referencedColumns: ["id"]
          },
        ]
      }
      media_assets: {
        Row: {
          alt_text: string
          created_at: string
          created_by: string | null
          description: string
          grouping_excluded: boolean
          grouping_reason: string
          id: string
          kind: string
          name: string
          name_source: string
          protected: boolean
          protection_reason: string
          provenance: string
          recycled_at: string | null
          registration_key: string | null
          registration_visible: boolean
          search_text: string
          state: string
          tags: string[]
          visual_group_id: string | null
        }
        ComputedFields: never
        Insert: {
          alt_text?: string
          created_at?: string
          created_by?: string | null
          description?: string
          grouping_excluded?: boolean
          grouping_reason?: string
          id?: string
          kind: string
          name: string
          name_source?: string
          protected?: boolean
          protection_reason?: string
          provenance?: string
          recycled_at?: string | null
          registration_key?: string | null
          registration_visible?: boolean
          search_text?: string
          state?: string
          tags?: string[]
          visual_group_id?: string | null
        }
        Update: {
          alt_text?: string
          created_at?: string
          created_by?: string | null
          description?: string
          grouping_excluded?: boolean
          grouping_reason?: string
          id?: string
          kind?: string
          name?: string
          name_source?: string
          protected?: boolean
          protection_reason?: string
          provenance?: string
          recycled_at?: string | null
          registration_key?: string | null
          registration_visible?: boolean
          search_text?: string
          state?: string
          tags?: string[]
          visual_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "media_assets_visual_group_id_fkey"
            columns: ["visual_group_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_visual_group_id_fkey"
            columns: ["visual_group_id"]
            isOneToOne: false
            referencedRelation: "media_visual_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_visual_group_id_fkey"
            columns: ["visual_group_id"]
            isOneToOne: false
            referencedRelation: "media_visual_members"
            referencedColumns: ["id"]
          },
        ]
      }
      media_browser_preferences: {
        Row: {
          preferences: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          preferences?: NonNullable<Json>
          user_id: string
        }
        Update: {
          preferences?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      media_derivatives: {
        Row: {
          bucket_id: string | null
          bytes: number | null
          height: number | null
          id: string
          mime_type: string | null
          object_path: string | null
          role: string
          sha256: string | null
          url: string
          version_id: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          bucket_id?: string | null
          bytes?: number | null
          height?: number | null
          id?: string
          mime_type?: string | null
          object_path?: string | null
          role: string
          sha256?: string | null
          url: string
          version_id: string
          width?: number | null
        }
        Update: {
          bucket_id?: string | null
          bytes?: number | null
          height?: number | null
          id?: string
          mime_type?: string | null
          object_path?: string | null
          role?: string
          sha256?: string | null
          url?: string
          version_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "media_derivatives_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "media_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      media_dimension_import: {
        Row: {
          height: number
          mime: string
          sha256: string
          url: string
          width: number
        }
        ComputedFields: never
        Insert: {
          height: number
          mime: string
          sha256: string
          url: string
          width: number
        }
        Update: {
          height?: number
          mime?: string
          sha256?: string
          url?: string
          width?: number
        }
        Relationships: []
      }
      media_folder_assets: {
        Row: {
          asset_id: string
          folder_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          folder_id: string
        }
        Update: {
          asset_id?: string
          folder_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_folder_assets_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_folder_assets_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_folder_assets_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_folder_assets_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "media_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      media_folders: {
        Row: {
          created_at: string
          id: string
          name: string
          parent_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          parent_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          parent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "media_folders_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "media_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      media_group_reviews: {
        Row: {
          actor: string
          asset_id: string
          decision: string
          reason: string
          reviewed_at: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          asset_id: string
          decision: string
          reason: string
          reviewed_at?: string
        }
        Update: {
          actor?: string
          asset_id?: string
          decision?: string
          reason?: string
          reviewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_group_reviews_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: true
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_group_reviews_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: true
            referencedRelation: "media_visual_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_group_reviews_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: true
            referencedRelation: "media_visual_members"
            referencedColumns: ["id"]
          },
        ]
      }
      media_migration_items: {
        Row: {
          asset_id: string | null
          details: NonNullable<Json>
          id: string
          run_id: string
          source_key: string
          state: string
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          details?: NonNullable<Json>
          id?: string
          run_id: string
          source_key: string
          state: string
        }
        Update: {
          asset_id?: string | null
          details?: NonNullable<Json>
          id?: string
          run_id?: string
          source_key?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_migration_items_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_migration_items_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_migration_items_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_migration_items_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "media_migration_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      media_migration_runs: {
        Row: {
          checkpoint: NonNullable<Json>
          completed_at: string | null
          created_at: string
          created_by: string | null
          id: string
          mode: string
          state: string
          summary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          checkpoint?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          mode: string
          state?: string
          summary?: NonNullable<Json>
        }
        Update: {
          checkpoint?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          mode?: string
          state?: string
          summary?: NonNullable<Json>
        }
        Relationships: []
      }
      media_registration_staging: {
        Row: {
          payload: NonNullable<Json>
          source_key: string
        }
        ComputedFields: never
        Insert: {
          payload: NonNullable<Json>
          source_key: string
        }
        Update: {
          payload?: NonNullable<Json>
          source_key?: string
        }
        Relationships: []
      }
      media_rollout: {
        Row: {
          automatic_purge_enabled: boolean
          consolidation_enabled: boolean
          id: boolean
          permanent_delete_enabled: boolean
          previous_version_retention_days: number | null
          retention_approved_at: string | null
          shared_reuse_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          automatic_purge_enabled?: boolean
          consolidation_enabled?: boolean
          id?: boolean
          permanent_delete_enabled?: boolean
          previous_version_retention_days?: number | null
          retention_approved_at?: string | null
          shared_reuse_enabled?: boolean
        }
        Update: {
          automatic_purge_enabled?: boolean
          consolidation_enabled?: boolean
          id?: boolean
          permanent_delete_enabled?: boolean
          previous_version_retention_days?: number | null
          retention_approved_at?: string | null
          shared_reuse_enabled?: boolean
        }
        Relationships: []
      }
      media_safety_snapshots: {
        Row: {
          created_at: string
          id: string
          reason: string
          row_data: NonNullable<Json>
          source_key: string
          source_table: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason: string
          row_data: NonNullable<Json>
          source_key: string
          source_table: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          row_data?: NonNullable<Json>
          source_key?: string
          source_table?: string
        }
        Relationships: []
      }
      media_upload_checkpoints: {
        Row: {
          actor_id: string
          batch_key: string
          content_hash: string
          details: NonNullable<Json>
          item_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          batch_key: string
          content_hash?: string
          details: NonNullable<Json>
          item_key: string
          updated_at?: string
        }
        Update: {
          actor_id?: string
          batch_key?: string
          content_hash?: string
          details?: NonNullable<Json>
          item_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      media_upload_leases: {
        Row: {
          actor_id: string
          expires_at: string
          token: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          expires_at: string
          token: string
          version_id: string
        }
        Update: {
          actor_id?: string
          expires_at?: string
          token?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_upload_leases_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: true
            referencedRelation: "media_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      media_upload_operations: {
        Row: {
          actor_id: string
          created_at: string
          input: NonNullable<Json>
          operation_key: string
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          input: NonNullable<Json>
          operation_key: string
          result: NonNullable<Json>
        }
        Update: {
          actor_id?: string
          created_at?: string
          input?: NonNullable<Json>
          operation_key?: string
          result?: NonNullable<Json>
        }
        Relationships: []
      }
      media_usages: {
        Row: {
          alt_override: string | null
          asset_id: string
          context_id: string
          context_type: string
          created_at: string
          id: string
          legacy_url: string
          position: number
          slot: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          alt_override?: string | null
          asset_id: string
          context_id: string
          context_type: string
          created_at?: string
          id?: string
          legacy_url: string
          position?: number
          slot: string
          version_id: string
        }
        Update: {
          alt_override?: string | null
          asset_id?: string
          context_id?: string
          context_type?: string
          created_at?: string
          id?: string
          legacy_url?: string
          position?: number
          slot?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_usages_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_usages_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_usages_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_usages_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "media_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      media_versions: {
        Row: {
          asset_id: string
          bucket_id: string | null
          bytes: number | null
          created_at: string
          created_by: string | null
          delivery_manifest_version: string | null
          duration_seconds: number | null
          height: number | null
          id: string
          mime_type: string | null
          object_path: string | null
          original_available: boolean
          original_filename: string | null
          original_url: string
          relative_path: string | null
          sha256: string | null
          upload_state: string
          version: number
          width: number | null
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          bucket_id?: string | null
          bytes?: number | null
          created_at?: string
          created_by?: string | null
          delivery_manifest_version?: string | null
          duration_seconds?: number | null
          height?: number | null
          id?: string
          mime_type?: string | null
          object_path?: string | null
          original_available?: boolean
          original_filename?: string | null
          original_url: string
          relative_path?: string | null
          sha256?: string | null
          upload_state?: string
          version: number
          width?: number | null
        }
        Update: {
          asset_id?: string
          bucket_id?: string | null
          bytes?: number | null
          created_at?: string
          created_by?: string | null
          delivery_manifest_version?: string | null
          duration_seconds?: number | null
          height?: number | null
          id?: string
          mime_type?: string | null
          object_path?: string | null
          original_available?: boolean
          original_filename?: string | null
          original_url?: string
          relative_path?: string | null
          sha256?: string | null
          upload_state?: string
          version?: number
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "media_versions_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_versions_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_versions_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_members"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          line_total: number
          order_id: string
          product_id: string | null
          product_name: string
          product_slug: string
          qty: number
          size: string
          sku: string
          unit_price: number
          variant_id: string | null
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          line_total?: number
          order_id: string
          product_id?: string | null
          product_name?: string
          product_slug?: string
          qty?: number
          size?: string
          sku?: string
          unit_price?: number
          variant_id?: string | null
          weight_kg?: number
        }
        Update: {
          created_at?: string
          id?: string
          line_total?: number
          order_id?: string
          product_id?: string | null
          product_name?: string
          product_slug?: string
          qty?: number
          size?: string
          sku?: string
          unit_price?: number
          variant_id?: string | null
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          access_token: string
          billing_address: NonNullable<Json>
          created_at: string
          currency: string
          customer_name: string
          delivery_address: NonNullable<Json>
          email: string
          email_attempts: number
          email_error: string | null
          email_sent_at: string | null
          email_status: string
          fulfilment_status: string
          id: string
          internal_note: string
          is_test: boolean
          items: NonNullable<Json>
          items_count: number
          order_number: string
          paid_at: string | null
          payment_intent_id: string | null
          payment_provider: string
          payment_redirect_url: string | null
          phone: string
          shipping_amount: number
          shipping_carrier_code: string
          shipping_carrier_name: string
          shipping_snapshot: NonNullable<Json>
          status: string
          stock_applied: boolean
          subtotal: number
          total: number
          total_weight_kg: number
          tracking_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string
          billing_address?: NonNullable<Json>
          created_at?: string
          currency?: string
          customer_name?: string
          delivery_address?: NonNullable<Json>
          email?: string
          email_attempts?: number
          email_error?: string | null
          email_sent_at?: string | null
          email_status?: string
          fulfilment_status?: string
          id?: string
          internal_note?: string
          is_test?: boolean
          items?: NonNullable<Json>
          items_count?: number
          order_number: string
          paid_at?: string | null
          payment_intent_id?: string | null
          payment_provider?: string
          payment_redirect_url?: string | null
          phone?: string
          shipping_amount?: number
          shipping_carrier_code?: string
          shipping_carrier_name?: string
          shipping_snapshot?: NonNullable<Json>
          status?: string
          stock_applied?: boolean
          subtotal?: number
          total?: number
          total_weight_kg?: number
          tracking_number?: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          billing_address?: NonNullable<Json>
          created_at?: string
          currency?: string
          customer_name?: string
          delivery_address?: NonNullable<Json>
          email?: string
          email_attempts?: number
          email_error?: string | null
          email_sent_at?: string | null
          email_status?: string
          fulfilment_status?: string
          id?: string
          internal_note?: string
          is_test?: boolean
          items?: NonNullable<Json>
          items_count?: number
          order_number?: string
          paid_at?: string | null
          payment_intent_id?: string | null
          payment_provider?: string
          payment_redirect_url?: string | null
          phone?: string
          shipping_amount?: number
          shipping_carrier_code?: string
          shipping_carrier_name?: string
          shipping_snapshot?: NonNullable<Json>
          status?: string
          stock_applied?: boolean
          subtotal?: number
          total?: number
          total_weight_kg?: number
          tracking_number?: string
          updated_at?: string
        }
        Relationships: []
      }
      product_import_batches: {
        Row: {
          created_at: string
          id: string
          imported_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          imported_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          imported_by?: string | null
        }
        Relationships: []
      }
      product_photo_imports: {
        Row: {
          actor_id: string
          created_at: string
          filename: string
          id: string
          image_id: string
          image_url: string
          kind: string
          linked_at: string | null
          product_id: string
          sequence: number
          sku: string
          source_hash: string
          state: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          filename: string
          id?: string
          image_id: string
          image_url: string
          kind: string
          linked_at?: string | null
          product_id: string
          sequence: number
          sku: string
          source_hash: string
          state?: string
          target_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          filename?: string
          id?: string
          image_id?: string
          image_url?: string
          kind?: string
          linked_at?: string | null
          product_id?: string
          sequence?: number
          sku?: string
          source_hash?: string
          state?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_photo_imports_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_revisions: {
        Row: {
          action: string
          actor_id: string | null
          actor_label: string
          changed_fields: string[]
          created_at: string
          id: string
          product_id: string
          product_slug: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action?: string
          actor_id?: string | null
          actor_label?: string
          changed_fields?: string[]
          created_at?: string
          id?: string
          product_id: string
          product_slug: string
          snapshot: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_label?: string
          changed_fields?: string[]
          created_at?: string
          id?: string
          product_id?: string
          product_slug?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: []
      }
      product_variants: {
        Row: {
          attributes: NonNullable<Json>
          barcode: string
          colour: string
          created_at: string
          id: string
          image: string
          is_active: boolean
          is_default: boolean
          label_printed_at: string | null
          label_reprint_needed: boolean
          material: string
          price_usd: number
          product_id: string
          size: string
          sku: string
          sort_order: number
          unit: string
          updated_at: string
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          attributes?: NonNullable<Json>
          barcode?: string
          colour?: string
          created_at?: string
          id?: string
          image?: string
          is_active?: boolean
          is_default?: boolean
          label_printed_at?: string | null
          label_reprint_needed?: boolean
          material?: string
          price_usd: number
          product_id: string
          size?: string
          sku: string
          sort_order?: number
          unit?: string
          updated_at?: string
          weight_kg?: number
        }
        Update: {
          attributes?: NonNullable<Json>
          barcode?: string
          colour?: string
          created_at?: string
          id?: string
          image?: string
          is_active?: boolean
          is_default?: boolean
          label_printed_at?: string | null
          label_reprint_needed?: boolean
          material?: string
          price_usd?: number
          product_id?: string
          size?: string
          sku?: string
          sort_order?: number
          unit?: string
          updated_at?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          backorders: boolean
          barcode: string
          brand: string
          care_instructions: string
          categories: string[]
          collection: string
          colour: string
          cost_price: number | null
          created_at: string
          description: string
          dimensions: string
          garment_style_id: string | null
          how_we_make_it: string
          id: string
          image_alts: string[]
          images: string[]
          import_batch_id: string | null
          location: string
          name: string
          price: number
          price_mode: string
          published_at: string | null
          reorder_level: number
          sale_price: number | null
          sell_online: boolean
          seo_description: string
          seo_title: string
          sku: string
          slug: string
          status: string
          stock: number
          stock_exact: number | null
          supplier: string
          tags: string[]
          textile_technique: string
          total_stock: number
          track_inventory: boolean
          updated_at: string
          variants: NonNullable<Json>
          weight_kg: number
          weight_mode: string
        }
        ComputedFields: never
        Insert: {
          backorders?: boolean
          barcode?: string
          brand?: string
          care_instructions?: string
          categories?: string[]
          collection?: string
          colour?: string
          cost_price?: number | null
          created_at?: string
          description?: string
          dimensions?: string
          garment_style_id?: string | null
          how_we_make_it?: string
          id?: string
          image_alts?: string[]
          images?: string[]
          import_batch_id?: string | null
          location?: string
          name: string
          price?: number
          price_mode?: string
          published_at?: string | null
          reorder_level?: number
          sale_price?: number | null
          sell_online?: boolean
          seo_description?: string
          seo_title?: string
          sku?: string
          slug: string
          status?: string
          stock?: number
          stock_exact?: number | null
          supplier?: string
          tags?: string[]
          textile_technique?: string
          total_stock?: number
          track_inventory?: boolean
          updated_at?: string
          variants?: NonNullable<Json>
          weight_kg?: number
          weight_mode?: string
        }
        Update: {
          backorders?: boolean
          barcode?: string
          brand?: string
          care_instructions?: string
          categories?: string[]
          collection?: string
          colour?: string
          cost_price?: number | null
          created_at?: string
          description?: string
          dimensions?: string
          garment_style_id?: string | null
          how_we_make_it?: string
          id?: string
          image_alts?: string[]
          images?: string[]
          import_batch_id?: string | null
          location?: string
          name?: string
          price?: number
          price_mode?: string
          published_at?: string | null
          reorder_level?: number
          sale_price?: number | null
          sell_online?: boolean
          seo_description?: string
          seo_title?: string
          sku?: string
          slug?: string
          status?: string
          stock?: number
          stock_exact?: number | null
          supplier?: string
          tags?: string[]
          textile_technique?: string
          total_stock?: number
          track_inventory?: boolean
          updated_at?: string
          variants?: NonNullable<Json>
          weight_kg?: number
          weight_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_garment_style_id_fkey"
            columns: ["garment_style_id"]
            isOneToOne: false
            referencedRelation: "garment_styles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      receipt_templates: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          logo_path: string
          name: string
          paper_width_mm: number
          settings: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          logo_path?: string
          name?: string
          paper_width_mm?: number
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          logo_path?: string
          name?: string
          paper_width_mm?: number
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      registers: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          location_id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          location_id: string
          name: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          location_id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "registers_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      restock_requests: {
        Row: {
          created_at: string
          email: string
          id: string
          product_name: string
          product_slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          product_name: string
          product_slug: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          product_name?: string
          product_slug?: string
        }
        Relationships: []
      }
      shipping_carriers: {
        Row: {
          code: string
          created_at: string
          currency: string
          free_shipping_threshold: number | null
          id: string
          is_active: boolean
          is_default: boolean
          max_weight_kg: number
          name: string
          origin_country: string
          round_weight: boolean
          settings: NonNullable<Json>
          sort_order: number
          updated_at: string
          weight_interval_kg: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          currency?: string
          free_shipping_threshold?: number | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          max_weight_kg?: number
          name: string
          origin_country?: string
          round_weight?: boolean
          settings?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
          weight_interval_kg?: number
        }
        Update: {
          code?: string
          created_at?: string
          currency?: string
          free_shipping_threshold?: number | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          max_weight_kg?: number
          name?: string
          origin_country?: string
          round_weight?: boolean
          settings?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
          weight_interval_kg?: number
        }
        Relationships: []
      }
      shipping_country_rules: {
        Row: {
          carrier_id: string
          country: string
          country_code: string | null
          created_at: string
          id: string
          rate_group_id: string | null
          status: Database["public"]["Enums"]["shipping_service_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carrier_id: string
          country: string
          country_code?: string | null
          created_at?: string
          id?: string
          rate_group_id?: string | null
          status?: Database["public"]["Enums"]["shipping_service_status"]
          updated_at?: string
        }
        Update: {
          carrier_id?: string
          country?: string
          country_code?: string | null
          created_at?: string
          id?: string
          rate_group_id?: string | null
          status?: Database["public"]["Enums"]["shipping_service_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_country_rules_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "shipping_carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipping_country_rules_rate_group_id_fkey"
            columns: ["rate_group_id"]
            isOneToOne: false
            referencedRelation: "shipping_rate_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_import_batches: {
        Row: {
          carrier_id: string | null
          created_at: string
          file_name: string | null
          id: string
          kind: string
          rolled_back_at: string | null
          rows_created: number
          rows_skipped: number
          rows_total: number
          rows_updated: number
          snapshot: NonNullable<Json>
          user_id: string | null
          user_label: string | null
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          carrier_id?: string | null
          created_at?: string
          file_name?: string | null
          id?: string
          kind: string
          rolled_back_at?: string | null
          rows_created?: number
          rows_skipped?: number
          rows_total?: number
          rows_updated?: number
          snapshot?: NonNullable<Json>
          user_id?: string | null
          user_label?: string | null
          warnings?: NonNullable<Json>
        }
        Update: {
          carrier_id?: string | null
          created_at?: string
          file_name?: string | null
          id?: string
          kind?: string
          rolled_back_at?: string | null
          rows_created?: number
          rows_skipped?: number
          rows_total?: number
          rows_updated?: number
          snapshot?: NonNullable<Json>
          user_id?: string | null
          user_label?: string | null
          warnings?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "shipping_import_batches_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "shipping_carriers"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_messages: {
        Row: {
          body_html: string
          carrier_id: string | null
          created_at: string
          id: string
          locale: string
          status: Database["public"]["Enums"]["shipping_service_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_html?: string
          carrier_id?: string | null
          created_at?: string
          id?: string
          locale?: string
          status: Database["public"]["Enums"]["shipping_service_status"]
          updated_at?: string
        }
        Update: {
          body_html?: string
          carrier_id?: string | null
          created_at?: string
          id?: string
          locale?: string
          status?: Database["public"]["Enums"]["shipping_service_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_messages_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "shipping_carriers"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_rate_groups: {
        Row: {
          carrier_id: string
          code: string
          created_at: string
          id: string
          label: string | null
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carrier_id: string
          code: string
          created_at?: string
          id?: string
          label?: string | null
          notes?: string | null
          updated_at?: string
        }
        Update: {
          carrier_id?: string
          code?: string
          created_at?: string
          id?: string
          label?: string | null
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_rate_groups_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "shipping_carriers"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_rate_tiers: {
        Row: {
          created_at: string
          id: string
          max_weight_kg: number
          price: number
          rate_group_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          max_weight_kg: number
          price: number
          rate_group_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          max_weight_kg?: number
          price?: number
          rate_group_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_rate_tiers_rate_group_id_fkey"
            columns: ["rate_group_id"]
            isOneToOne: false
            referencedRelation: "shipping_rate_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_surcharges: {
        Row: {
          amount: number
          calc: Database["public"]["Enums"]["shipping_surcharge_calc"]
          carrier_id: string
          country: string | null
          created_at: string
          ends_at: string | null
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["shipping_surcharge_kind"]
          label: string
          starts_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          calc?: Database["public"]["Enums"]["shipping_surcharge_calc"]
          carrier_id: string
          country?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["shipping_surcharge_kind"]
          label: string
          starts_at?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          calc?: Database["public"]["Enums"]["shipping_surcharge_calc"]
          carrier_id?: string
          country?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["shipping_surcharge_kind"]
          label?: string
          starts_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_surcharges_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "shipping_carriers"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      staff_profiles: {
        Row: {
          created_at: string
          display_name: string
          failed_pin_attempts: number
          home_location_id: string | null
          is_active: boolean
          locked_until: string | null
          pin_hash: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          failed_pin_attempts?: number
          home_location_id?: string | null
          is_active?: boolean
          locked_until?: string | null
          pin_hash?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          failed_pin_attempts?: number
          home_location_id?: string | null
          is_active?: boolean
          locked_until?: string | null
          pin_hash?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_profiles_home_location_id_fkey"
            columns: ["home_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_holds: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          location_id: string
          order_id: string
          quantity: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          location_id: string
          order_id: string
          quantity: number
          variant_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          location_id?: string
          order_id?: string
          quantity?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_holds_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_holds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_holds_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      till_approvals: {
        Row: {
          action: string
          created_at: string
          expires_at: string
          host_user_id: string
          staff_user_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          expires_at: string
          host_user_id: string
          staff_user_id: string
          token_hash: string
        }
        Update: {
          action?: string
          created_at?: string
          expires_at?: string
          host_user_id?: string
          staff_user_id?: string
          token_hash?: string
        }
        Relationships: []
      }
      till_currencies: {
        Row: {
          code: string
          created_at: string
          is_active: boolean
          is_builtin: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          is_active?: boolean
          is_builtin?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          is_active?: boolean
          is_builtin?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      till_days: {
        Row: {
          approver_name: string
          approver_user_id: string | null
          card_terminal_total: number | null
          cash_banked: NonNullable<Json>
          closed_at: string | null
          closed_by: string | null
          closed_by_name: string
          counted_cash: NonNullable<Json>
          created_at: string
          differences: NonNullable<Json>
          expected: NonNullable<Json>
          float_kept: NonNullable<Json>
          id: string
          note: string
          opened_at: string
          opened_by: string
          opened_by_name: string
          opening_float: NonNullable<Json>
          register_id: string
          status: string
          summary: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approver_name?: string
          approver_user_id?: string | null
          card_terminal_total?: number | null
          cash_banked?: NonNullable<Json>
          closed_at?: string | null
          closed_by?: string | null
          closed_by_name?: string
          counted_cash?: NonNullable<Json>
          created_at?: string
          differences?: NonNullable<Json>
          expected?: NonNullable<Json>
          float_kept?: NonNullable<Json>
          id?: string
          note?: string
          opened_at?: string
          opened_by: string
          opened_by_name?: string
          opening_float?: NonNullable<Json>
          register_id: string
          status?: string
          summary?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          approver_name?: string
          approver_user_id?: string | null
          card_terminal_total?: number | null
          cash_banked?: NonNullable<Json>
          closed_at?: string | null
          closed_by?: string | null
          closed_by_name?: string
          counted_cash?: NonNullable<Json>
          created_at?: string
          differences?: NonNullable<Json>
          expected?: NonNullable<Json>
          float_kept?: NonNullable<Json>
          id?: string
          note?: string
          opened_at?: string
          opened_by?: string
          opened_by_name?: string
          opening_float?: NonNullable<Json>
          register_id?: string
          status?: string
          summary?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "till_days_register_id_fkey"
            columns: ["register_id"]
            isOneToOne: false
            referencedRelation: "registers"
            referencedColumns: ["id"]
          },
        ]
      }
      till_held_baskets: {
        Row: {
          bill_discount: Json | null
          created_at: string
          id: string
          lines: NonNullable<Json>
          name: string
          register_id: string
          staff_user_id: string
        }
        ComputedFields: never
        Insert: {
          bill_discount?: Json | null
          created_at?: string
          id?: string
          lines: NonNullable<Json>
          name: string
          register_id: string
          staff_user_id: string
        }
        Update: {
          bill_discount?: Json | null
          created_at?: string
          id?: string
          lines?: NonNullable<Json>
          name?: string
          register_id?: string
          staff_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "till_held_baskets_register_id_fkey"
            columns: ["register_id"]
            isOneToOne: false
            referencedRelation: "registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_held_baskets_staff_user_id_fkey"
            columns: ["staff_user_id"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      till_refunds: {
        Row: {
          approver_name: string
          approver_user_id: string | null
          card_fee: number
          created_at: string
          credit_lkr: number
          currency: string
          customer_id: string | null
          destination: string
          id: string
          lines: NonNullable<Json>
          location_id: string
          method: string
          note: string
          receipt_no: string
          refund_no: string
          register_id: string
          restock: string
          sale_id: string | null
          staff_name: string
          staff_user_id: string
          till_day_id: string | null
          total: number
          vat_amount: number
          vat_applied: boolean
          vat_base: number
        }
        ComputedFields: never
        Insert: {
          approver_name?: string
          approver_user_id?: string | null
          card_fee?: number
          created_at?: string
          credit_lkr?: number
          currency: string
          customer_id?: string | null
          destination: string
          id: string
          lines: NonNullable<Json>
          location_id: string
          method: string
          note?: string
          receipt_no?: string
          refund_no: string
          register_id: string
          restock?: string
          sale_id?: string | null
          staff_name?: string
          staff_user_id: string
          till_day_id?: string | null
          total: number
          vat_amount?: number
          vat_applied?: boolean
          vat_base?: number
        }
        Update: {
          approver_name?: string
          approver_user_id?: string | null
          card_fee?: number
          created_at?: string
          credit_lkr?: number
          currency?: string
          customer_id?: string | null
          destination?: string
          id?: string
          lines?: NonNullable<Json>
          location_id?: string
          method?: string
          note?: string
          receipt_no?: string
          refund_no?: string
          register_id?: string
          restock?: string
          sale_id?: string | null
          staff_name?: string
          staff_user_id?: string
          till_day_id?: string | null
          total?: number
          vat_amount?: number
          vat_applied?: boolean
          vat_base?: number
        }
        Relationships: [
          {
            foreignKeyName: "till_refunds_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_refunds_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_refunds_register_id_fkey"
            columns: ["register_id"]
            isOneToOne: false
            referencedRelation: "registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_refunds_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "till_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_refunds_till_day_id_fkey"
            columns: ["till_day_id"]
            isOneToOne: false
            referencedRelation: "till_days"
            referencedColumns: ["id"]
          },
        ]
      }
      till_sales: {
        Row: {
          bill_discount: Json | null
          card_fee: number
          change_currency: string | null
          change_due: number | null
          created_at: string
          currency: string
          customer_id: string | null
          customer_name: string
          discount_total: number
          id: string
          lines: NonNullable<Json>
          location_id: string
          payment_method: string
          payment_reference: string
          payments: NonNullable<Json>
          receipt_no: string
          register_id: string
          staff_name: string
          staff_user_id: string
          tendered: number | null
          till_day_id: string | null
          total: number
          vat_amount: number
          vat_applied: boolean
          vat_base: number
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          bill_discount?: Json | null
          card_fee?: number
          change_currency?: string | null
          change_due?: number | null
          created_at?: string
          currency: string
          customer_id?: string | null
          customer_name?: string
          discount_total?: number
          id: string
          lines: NonNullable<Json>
          location_id: string
          payment_method: string
          payment_reference?: string
          payments?: NonNullable<Json>
          receipt_no: string
          register_id: string
          staff_name?: string
          staff_user_id: string
          tendered?: number | null
          till_day_id?: string | null
          total: number
          vat_amount?: number
          vat_applied?: boolean
          vat_base?: number
          vat_rate?: number
        }
        Update: {
          bill_discount?: Json | null
          card_fee?: number
          change_currency?: string | null
          change_due?: number | null
          created_at?: string
          currency?: string
          customer_id?: string | null
          customer_name?: string
          discount_total?: number
          id?: string
          lines?: NonNullable<Json>
          location_id?: string
          payment_method?: string
          payment_reference?: string
          payments?: NonNullable<Json>
          receipt_no?: string
          register_id?: string
          staff_name?: string
          staff_user_id?: string
          tendered?: number | null
          till_day_id?: string | null
          total?: number
          vat_amount?: number
          vat_applied?: boolean
          vat_base?: number
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "till_sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_sales_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_sales_register_id_fkey"
            columns: ["register_id"]
            isOneToOne: false
            referencedRelation: "registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_sales_till_day_id_fkey"
            columns: ["till_day_id"]
            isOneToOne: false
            referencedRelation: "till_days"
            referencedColumns: ["id"]
          },
        ]
      }
      till_unlock_sessions: {
        Row: {
          created_at: string
          expires_at: string
          host_user_id: string
          register_id: string
          staff_user_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          host_user_id: string
          register_id: string
          staff_user_id: string
          token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          host_user_id?: string
          register_id?: string
          staff_user_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "till_unlock_sessions_register_id_fkey"
            columns: ["register_id"]
            isOneToOne: false
            referencedRelation: "registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_unlock_sessions_staff_user_id_fkey"
            columns: ["staff_user_id"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      till_voucher_sales: {
        Row: {
          amount_lkr: number
          card_fee: number
          change_currency: string | null
          change_due: number | null
          code: string
          created_at: string
          currency: string
          customer_id: string | null
          id: string
          location_id: string
          payment_method: string
          payments: NonNullable<Json>
          receipt_no: string
          register_id: string
          staff_name: string
          staff_user_id: string
          tendered: number | null
          till_day_id: string | null
          vat_amount: number
          vat_applied: boolean
          vat_base: number
        }
        ComputedFields: never
        Insert: {
          amount_lkr: number
          card_fee?: number
          change_currency?: string | null
          change_due?: number | null
          code: string
          created_at?: string
          currency: string
          customer_id?: string | null
          id: string
          location_id: string
          payment_method: string
          payments?: NonNullable<Json>
          receipt_no: string
          register_id: string
          staff_name?: string
          staff_user_id: string
          tendered?: number | null
          till_day_id?: string | null
          vat_amount?: number
          vat_applied?: boolean
          vat_base?: number
        }
        Update: {
          amount_lkr?: number
          card_fee?: number
          change_currency?: string | null
          change_due?: number | null
          code?: string
          created_at?: string
          currency?: string
          customer_id?: string | null
          id?: string
          location_id?: string
          payment_method?: string
          payments?: NonNullable<Json>
          receipt_no?: string
          register_id?: string
          staff_name?: string
          staff_user_id?: string
          tendered?: number | null
          till_day_id?: string | null
          vat_amount?: number
          vat_applied?: boolean
          vat_base?: number
        }
        Relationships: [
          {
            foreignKeyName: "till_voucher_sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_voucher_sales_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_voucher_sales_register_id_fkey"
            columns: ["register_id"]
            isOneToOne: false
            referencedRelation: "registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "till_voucher_sales_till_day_id_fkey"
            columns: ["till_day_id"]
            isOneToOne: false
            referencedRelation: "till_days"
            referencedColumns: ["id"]
          },
        ]
      }
      uae_vat_alerts: {
        Row: {
          id: string
          sent_at: string
          threshold_usd: number
          total_usd: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          sent_at?: string
          threshold_usd: number
          total_usd: number
        }
        Update: {
          id?: string
          sent_at?: string
          threshold_usd?: number
          total_usd?: number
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
      variant_abbreviations: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          kind: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          kind: string
          updated_at?: string
          value: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      variant_barcode_aliases: {
        Row: {
          code: string
          retired_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          retired_at?: string
          variant_id: string
        }
        Update: {
          code?: string
          retired_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "variant_barcode_aliases_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      variant_templates: {
        Row: {
          category_slugs: string[]
          created_at: string
          created_by: string | null
          id: string
          inherit_image: boolean
          is_archived: boolean
          name: string
          rows: NonNullable<Json>
          sku_attributes: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_slugs?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          inherit_image?: boolean
          is_archived?: boolean
          name: string
          rows?: NonNullable<Json>
          sku_attributes?: string[]
          updated_at?: string
        }
        Update: {
          category_slugs?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          inherit_image?: boolean
          is_archived?: boolean
          name?: string
          rows?: NonNullable<Json>
          sku_attributes?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      voucher_movements: {
        Row: {
          actor_id: string | null
          amount: number
          balance_after: number
          created_at: string
          id: string
          kind: string
          note: string
          sale_id: string | null
          voucher_id: string
          voucher_sale_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount: number
          balance_after: number
          created_at?: string
          id?: string
          kind: string
          note?: string
          sale_id?: string | null
          voucher_id: string
          voucher_sale_id?: string | null
        }
        Update: {
          actor_id?: string | null
          amount?: number
          balance_after?: number
          created_at?: string
          id?: string
          kind?: string
          note?: string
          sale_id?: string | null
          voucher_id?: string
          voucher_sale_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "voucher_movements_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "till_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voucher_movements_voucher_id_fkey"
            columns: ["voucher_id"]
            isOneToOne: false
            referencedRelation: "gift_vouchers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voucher_movements_voucher_sale_id_fkey"
            columns: ["voucher_sale_id"]
            isOneToOne: false
            referencedRelation: "till_voucher_sales"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      media_current_references: {
        Row: {
          context_id: string | null
          context_type: string | null
          legacy_url: string | null
          position: number | null
          slot: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      media_human_usages: {
        Row: {
          asset_id: string | null
          context_id: string | null
          context_type: string | null
          label: string | null
          logical_key: string | null
          position: number | null
          product_id: string | null
          product_sku: string | null
          title: string | null
          variant_name: string | null
          variant_sku: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      media_logical_usages: {
        Row: {
          alt_override: string | null
          asset_id: string | null
          context_id: string | null
          context_type: string | null
          created_at: string | null
          entity_name: string | null
          id: string | null
          label: string | null
          legacy_url: string | null
          logical_key: string | null
          position: number | null
          product_id: string | null
          product_name: string | null
          product_sku: string | null
          slot: string | null
          title: string | null
          variant_name: string | null
          variant_sku: string | null
          version_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "media_usages_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_usages_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_usages_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "media_visual_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_usages_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "media_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      media_visual_documents: {
        Row: {
          aliases: Json | null
          alt_text: string | null
          automatically_named: boolean | null
          category_ids: Json | null
          created_at: string | null
          created_by: string | null
          derivatives: Json | null
          description: string | null
          display_name: string | null
          file_bytes: number | null
          folders: Json | null
          group_kind: string | null
          group_protected: boolean | null
          grouping_excluded: boolean | null
          grouping_reason: string | null
          id: string | null
          kind: string | null
          logical_usages: Json | null
          member_count: number | null
          member_ids: string[] | null
          name: string | null
          name_source: string | null
          needs_review: boolean | null
          protected: boolean | null
          protection_reason: string | null
          provenance: string | null
          recycled_at: string | null
          registration_key: string | null
          registration_visible: boolean | null
          search_text: string | null
          state: string | null
          tags: string[] | null
          usage_count: number | null
          usages: Json | null
          versions: Json | null
          visual_group_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "media_assets_visual_group_id_fkey"
            columns: ["visual_group_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_visual_group_id_fkey"
            columns: ["visual_group_id"]
            isOneToOne: false
            referencedRelation: "media_visual_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_visual_group_id_fkey"
            columns: ["visual_group_id"]
            isOneToOne: false
            referencedRelation: "media_visual_members"
            referencedColumns: ["id"]
          },
        ]
      }
      media_visual_members: {
        Row: {
          id: string | null
          sha256: string | null
          visual_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      adjust_variant_stock: {
        Args: {
          p_location: string
          p_note: string
          p_quantity: number
          p_variant: string
        }
        Returns: undefined
      }
      aramex_activate_rate_version: {
        Args: { _version_id: string }
        Returns: undefined
      }
      attach_product_photos: {
        Args: { p_expected: Json; p_ids: string[]; p_replace: boolean }
        Returns: Json
      }
      catalog_availability: {
        Args: Record<PropertyKey, never>
        Returns: {
          available: number
          is_default: boolean
          product_id: string
          sku: string
        }[]
      }
      catalog_variant_identities: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          product_id: string
          sku: string
        }[]
      }
      finish_till_approval_attempt: {
        Args: {
          p_action: string
          p_expected_hash: string
          p_host: string
          p_staff: string
          p_token_hash: string
          p_verified: boolean
        }
        Returns: string
      }
      finish_till_pin_attempt: {
        Args: {
          p_expected_hash: string
          p_host: string
          p_register: string
          p_staff: string
          p_token_hash: string
          p_verified: boolean
        }
        Returns: string
      }
      held_stock: {
        Args: { p_except?: string; p_location: string; p_variant: string }
        Returns: number
      }
      hold_order_stock: {
        Args: { p_minutes?: number; p_order: string }
        Returns: string
      }
      media_apply_association_names: { Args: { p_items: Json }; Returns: Json }
      media_attach_upload_once: {
        Args: {
          p_actor: string
          p_expected: Json
          p_ids: string[]
          p_key: string
          p_replace: boolean
        }
        Returns: Json
      }
      media_browse: { Args: { p?: Json }; Returns: Json }
      media_claim_upload: {
        Args: { p_actor: string; p_token?: string; p_version: string }
        Returns: string
      }
      media_describe_urls: { Args: { p_urls: string[] }; Returns: Json }
      media_edit_visual_members: {
        Args: {
          p_folder?: string
          p_ids: string[]
          p_move_from?: string
          p_remove?: boolean
          p_tag?: string
        }
        Returns: undefined
      }
      media_ensure_upload_folder: {
        Args: { p_actor: string; p_name: string; p_parent: string }
        Returns: string
      }
      media_finish_upload: {
        Args: { p_actor: string; p_token: string; p_version: string }
        Returns: boolean
      }
      media_library_list: {
        Args: {
          p_folder?: string
          p_kind?: string
          p_page?: number
          p_protected?: boolean
          p_query?: string
          p_size?: number
          p_sort?: string
          p_usage?: string
        }
        Returns: Json
      }
      media_navigation: { Args: Record<PropertyKey, never>; Returns: Json }
      media_registration_visibility: {
        Args: { p_run: string; p_visible: boolean }
        Returns: number
      }
      media_remove_virtual_folder: {
        Args: { p_id: string }
        Returns: undefined
      }
      media_reserve_upload: {
        Args: {
          p_actor: string
          p_filename: string
          p_hash: string
          p_kind: string
          p_profile: string
          p_relative: string
        }
        Returns: Json
      }
      media_resolve_reference: { Args: { p_reference: string }; Returns: Json }
      media_review_group: {
        Args: {
          p_actor: string
          p_decision: string
          p_ids: string[]
          p_reason: string
        }
        Returns: undefined
      }
      media_set_visual_tags: {
        Args: { p_ids: string[]; p_tags: string[] }
        Returns: undefined
      }
      media_storage_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      post_gift_voucher_sale: { Args: { p_sale: Json }; Returns: Json }
      post_online_order_stock: { Args: { p_order: string }; Returns: undefined }
      post_till_refund: { Args: { p_refund: Json }; Returns: string }
      post_till_sale: { Args: { p_sale: Json }; Returns: string }
      register_product_photo: { Args: { p_data: Json }; Returns: Json }
      release_order_holds: { Args: { p_order: string }; Returns: undefined }
      till_catalog: {
        Args: {
          p_categories?: string[]
          p_ids?: string[]
          p_include_unstocked?: boolean
          p_page?: number
          p_search?: string
          p_shop: string
        }
        Returns: Json
      }
      transfer_product_stock: {
        Args: { p_from: string; p_quantity: number; p_variant: string }
        Returns: undefined
      }
      variant_price_valid: { Args: { v: Json }; Returns: boolean }
    }
    Enums: {
      app_role:
        | "admin"
        | "user"
        | "owner"
        | "manager"
        | "accountant"
        | "assistant"
      shipping_service_status: "rated" | "no_rate" | "no_service"
      shipping_surcharge_calc: "percent" | "fixed"
      shipping_surcharge_kind: "fuel" | "remote_area" | "peak_season" | "custom"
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
        "owner",
        "manager",
        "accountant",
        "assistant",
      ],
      shipping_service_status: ["rated", "no_rate", "no_service"],
      shipping_surcharge_calc: ["percent", "fixed"],
      shipping_surcharge_kind: ["fuel", "remote_area", "peak_season", "custom"],
    },
  },
} as const
