export function readSupabaseConfig(env: Record<string, string | undefined>) {
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return { config: null, error: 'Configure o endereço e a chave pública do Supabase.' };

  try {
    const parsed = new URL(url);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
    if (parsed.username || parsed.password || (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:'))) {
      throw new Error();
    }
    if (!key.startsWith('sb_publishable_')) {
      // Legacy anon JWTs remain supported for local Supabase installations.
      const payload = key.split('.')[1];
      const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
      if (claims.role !== 'anon') throw new Error();
    }
    return { config: { url, key }, error: null };
  } catch {
    return { config: null, error: 'Use uma URL válida e uma chave pública (publishable ou anon). Chaves secretas não podem ser usadas no navegador.' };
  }
}
