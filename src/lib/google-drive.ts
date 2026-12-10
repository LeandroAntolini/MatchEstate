import { supabase } from '../integrations/supabase/client';

export type GoogleDriveSearchImage = { title: string; dataUrl: string; url: string };
export type GoogleDriveSearchResult = {
  id: string;
  title: string;
  company: string;
  mimeType: string;
  modifiedTime?: string;
  url: string;
  snippet: string;
  images: GoogleDriveSearchImage[];
};
export type GoogleDriveSearchResponse = { results: GoogleDriveSearchResult[]; truncated: boolean; reason?: string | null };

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Integração com o Supabase indisponível.');
  const { data, error } = await supabase.functions.invoke('google-drive-search', { body });
  if (error) throw new Error('Não foi possível consultar o Google Drive.');
  if (data?.error) {
    if (data.error === 'drive_not_connected') throw new Error('Google Drive desconectado.');
    if (data.error === 'drive_not_configured') throw new Error('Busca no Drive ainda não configurada.');
    throw new Error('Não foi possível consultar o Google Drive.');
  }
  return data as T;
}

export function googleDriveStatus() {
  return invoke<{ connected: boolean; connectedAt: string | null }>({ action: 'status' });
}
export async function startGoogleDriveConnection() {
  const data = await invoke<{ authorizationUrl: string }>({ action: 'authorize' });
  return data.authorizationUrl;
}
export async function disconnectGoogleDrive() {
  await invoke<{ connected: false }>({ action: 'unlink' });
}
export function searchGoogleDrive(query: string) {
  return invoke<GoogleDriveSearchResponse>({ action: 'search', query });
}
