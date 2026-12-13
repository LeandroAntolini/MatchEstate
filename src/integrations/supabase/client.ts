import { createClient } from '@supabase/supabase-js';
import { readSupabaseConfig } from './config';

const result = readSupabaseConfig(import.meta.env ?? {});
export const supabaseConfigurationError = result.error;
export const supabaseConfiguration = result.config;
export const supabase = result.config
  ? createClient(result.config.url, result.config.key)
  : null;
