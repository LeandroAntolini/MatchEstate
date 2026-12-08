import { supabase } from '../integrations/supabase/client';

export type CalendarItemKind = 'followup' | 'visit';
export async function googleCalendarStatus() {
  const { data, error } = await supabase.functions.invoke('google-calendar', { body: { action: 'status' } });
  if (error) throw new Error('Não foi possível conferir a conexão com o Google Agenda.');
  return data as { connected: boolean; calendarName: string | null };
}
export async function googleCalendarItemStatus(kind: CalendarItemKind, recordId: string) {
  const { data, error } = await supabase.functions.invoke('google-calendar', { body: { action: 'item-status', kind, recordId } });
  if (error) throw new Error('Não foi possível conferir a sincronização desta atividade.');
  return !!(data as { synced?: boolean }).synced;
}
export async function setGoogleCalendarItem(kind: CalendarItemKind, recordId: string, enabled: boolean) {
  const { data, error } = await supabase.functions.invoke('google-calendar', { body: { action: 'sync', kind, recordId, enabled } });
  if (error) throw new Error('Não foi possível sincronizar. Confirme que o Google Agenda está conectado e tente novamente.');
  if (!data?.synced && enabled) throw new Error('A atividade foi salva, mas não apareceu no Google Agenda. Você pode tentar novamente.');
  return data as { synced: boolean };
}
export async function startGoogleCalendarConnection() {
  const { data, error } = await supabase.functions.invoke('google-calendar', { body: { action: 'authorize' } });
  if (error || typeof data?.authorizationUrl !== 'string') throw new Error('A conexão com o Google Agenda ainda não está configurada.');
  return data.authorizationUrl as string;
}
export async function disconnectGoogleCalendar() {
  const { error } = await supabase.functions.invoke('google-calendar', { body: { action: 'unlink' } });
  if (error) throw new Error('Não foi possível desconectar o Google Agenda.');
}
