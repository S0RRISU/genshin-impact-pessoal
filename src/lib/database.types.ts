export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        { id: string; username: string | null; display_name: string | null; created_at: string; updated_at: string },
        { id: string; username?: string | null; display_name?: string | null; created_at?: string; updated_at?: string }
      >
      game_accounts: Table<
        { id: string; user_id: string; genshin_uid: string; server_region: string; nickname: string | null; adventure_rank: number | null; is_primary: boolean; verification_status: string; created_at: string; updated_at: string },
        { id?: string; user_id: string; genshin_uid: string; server_region: string; nickname?: string | null; adventure_rank?: number | null; is_primary?: boolean; verification_status?: string; created_at?: string; updated_at?: string }
      >
      integration_status: Table<
        { id: string; game_account_id: string; source: 'hoyolab' | 'enka' | 'akasha' | 'uigf'; status: string; last_success_at: string | null; last_attempt_at: string | null; last_error_code: string | null; metadata: Json; created_at: string; updated_at: string },
        { id?: string; game_account_id: string; source: 'hoyolab' | 'enka' | 'akasha' | 'uigf'; status: string; last_success_at?: string | null; last_attempt_at?: string | null; last_error_code?: string | null; metadata?: Json; created_at?: string; updated_at?: string }
      >
      characters: Table<
        { id: string; game_account_id: string; genshin_character_id: number; name: string; element: string | null; rarity: number | null; created_at: string },
        { id?: string; game_account_id: string; genshin_character_id: number; name: string; element?: string | null; rarity?: number | null; created_at?: string }
      >
      character_source_states: Table<
        { id: string; character_id: string; game_account_id: string; source: 'hoyolab' | 'enka' | 'akasha'; availability_status: string; level: number | null; constellation: number | null; friendship_level: number | null; equipment_jsonb: Json; attributes_jsonb: Json; extra_data_jsonb: Json; source_updated_at: string; created_at: string; updated_at: string },
        { id?: string; character_id: string; game_account_id: string; source: 'hoyolab' | 'enka' | 'akasha'; availability_status?: string; level?: number | null; constellation?: number | null; friendship_level?: number | null; equipment_jsonb?: Json; attributes_jsonb?: Json; extra_data_jsonb?: Json; source_updated_at: string; created_at?: string; updated_at?: string }
      >
      character_build_snapshots: Table<
        { id: string; game_account_id: string; genshin_character_id: number; source: string; build_hash: string; equipment_snapshot: Json; attributes_snapshot: Json; captured_at: string },
        { id?: string; game_account_id: string; genshin_character_id: number; source: string; build_hash: string; equipment_snapshot: Json; attributes_snapshot: Json; captured_at?: string }
      >
      account_records: Table<
        { id: string; game_account_id: string; record_type: 'statistics' | 'exploration' | 'abyss'; period_key: string; payload_jsonb: Json; source_updated_at: string; created_at: string; updated_at: string },
        { id?: string; game_account_id: string; record_type: 'statistics' | 'exploration' | 'abyss'; period_key?: string; payload_jsonb: Json; source_updated_at: string; created_at?: string; updated_at?: string }
      >
      wish_records: Table<
        { id: string; game_account_id: string; uigf_wish_id: string; gacha_type: string; item_name: string; item_type: string; rank_type: number; pity_count: number | null; is_50_50_won: boolean | null; pulled_at: string; created_at: string },
        { id?: string; game_account_id: string; uigf_wish_id: string; gacha_type: string; item_name: string; item_type: string; rank_type: number; pity_count?: number | null; is_50_50_won?: boolean | null; pulled_at: string; created_at?: string }
      >
      sync_locks: Table<
        { user_id: string; game_account_id: string; source: string; status: 'in_progress' | 'succeeded' | 'partial' | 'failed_auth' | 'failed_upstream' | 'failed_timeout'; lock_token: string | null; lease_expires_at: string | null; cooldown_until: string | null; updated_at: string },
        { user_id: string; game_account_id: string; source: string; status: 'in_progress' | 'succeeded' | 'partial' | 'failed_auth' | 'failed_upstream' | 'failed_timeout'; lock_token?: string | null; lease_expires_at?: string | null; cooldown_until?: string | null; updated_at?: string }
      >
      hoyolab_domain_sync_status: Table<
        { game_account_id: string; source: 'hoyolab'; domain: 'account_discovery' | 'statistics' | 'exploration' | 'activities' | 'characters' | 'abyss_current' | 'abyss_previous' | 'character_detail'; status: string; last_attempt_at: string; fetched_at: string | null; retcode: number | null; error_code: string | null; item_count: number | null; updated_at: string },
        { game_account_id: string; source?: 'hoyolab'; domain: 'account_discovery' | 'statistics' | 'exploration' | 'activities' | 'characters' | 'abyss_current' | 'abyss_previous' | 'character_detail'; status: string; last_attempt_at: string; fetched_at?: string | null; retcode?: number | null; error_code?: string | null; item_count?: number | null; updated_at?: string }
      >
      hoyolab_credentials: Table<
        { game_account_id: string; user_id: string; ciphertext: string; nonce: string; auth_tag: string; updated_at: string },
        { game_account_id: string; user_id: string; ciphertext: string; nonce: string; auth_tag: string; updated_at?: string }
      >
      account_source_snapshots: Table<
        { game_account_id: string; source: 'enka' | 'akasha'; payload_jsonb: Json; fetched_at: string; expires_at: string | null; updated_at: string },
        { game_account_id: string; source: 'enka' | 'akasha'; payload_jsonb: Json; fetched_at: string; expires_at?: string | null; updated_at?: string }
      >
    }
    Views: { [_ in never]: never }
    Functions: {
      acquire_sync_lock: { Args: { p_game_account_id: string; p_source: string; p_lease_seconds?: number }; Returns: { acquired: boolean; lock_token: string | null; reason: string }[] }
      release_sync_lock: { Args: { p_game_account_id: string; p_source: string; p_lock_token: string; p_new_status: string; p_cooldown_seconds?: number }; Returns: boolean }
      save_hoyolab_credentials: { Args: { p_game_account_id: string; p_ciphertext: string; p_nonce: string; p_auth_tag: string }; Returns: boolean }
      delete_hoyolab_credentials: { Args: { p_game_account_id: string }; Returns: boolean }
      has_hoyolab_credentials: { Args: { p_game_account_id: string }; Returns: boolean }
      set_primary_game_account: { Args: { p_game_account_id: string }; Returns: boolean }
      acquire_scheduled_sync_lock: { Args: { p_user_id: string; p_game_account_id: string; p_source: string; p_lease_seconds?: number }; Returns: { acquired: boolean; lock_token: string | null; reason: string }[] }
      release_scheduled_sync_lock: { Args: { p_user_id: string; p_game_account_id: string; p_source: string; p_lock_token: string; p_new_status: string; p_cooldown_seconds?: number }; Returns: boolean }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
