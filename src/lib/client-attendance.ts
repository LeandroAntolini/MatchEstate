import { supabase } from '../integrations/supabase/client';
import type { ClientFollowup } from './client-followups';

function attendanceError(error: { message?: string; code?: string }) {
  if (error.message?.includes('alterada')) return new Error('Este retorno foi alterado em outra tela. Seu texto foi mantido; feche e reabra para conferir a versão atual.');
  return new Error('Não foi possível confirmar o salvamento. Seu texto foi mantido. Tente novamente; o mesmo atendimento não será duplicado.');
}
export async function saveFollowup(clientId: string, action: string, dueOn: string | null, version: number) {
  const { error } = await supabase.rpc('save_client_followup', { p_client_id: clientId, p_action: action.trim(), p_due_on: dueOn, p_expected_version: version });
  if (error) throw attendanceError(error);
}
export async function registerContact(input: {clientId: string; description: string; action: string | null; dueOn: string | null; version: number; requestId: string; attendanceStatus: 'Em atendimento' | 'Aguardando cliente'}) {
  const { error } = await supabase.rpc('register_client_contact', {
    p_client_id: input.clientId, p_description: input.description.trim(), p_next_action: input.action,
    p_due_on: input.dueOn, p_expected_version: input.version, p_request_id: input.requestId,
    p_attendance_status: input.attendanceStatus,
  });
  if (error) throw attendanceError(error);
}
export async function getFollowup(clientId: string): Promise<ClientFollowup | null> {
  const { data, error } = await supabase.from('client_followups').select('*').eq('client_id', clientId).maybeSingle();
  if (error) throw error;
  return data;
}
export interface DuplicateClient { id: string; nome: string; status: string }
export async function findDuplicateClients(phone: string, email: string, excludeId?: string): Promise<DuplicateClient[]> {
  const { data, error } = await supabase.rpc('find_duplicate_clients', { p_phone: phone, p_email: email, p_exclude_id: excludeId ?? null });
  if (error) throw new Error('Não foi possível verificar possíveis duplicados. Tente salvar novamente.');
  return data ?? [];
}
export async function confirmDuplicateClient(phone: string, email: string, excludeId?: string) {
  const duplicates = await findDuplicateClients(phone, email, excludeId);
  return !duplicates.length || window.confirm(`Já existe cadastro com este telefone ou email: ${duplicates.map(c => c.nome).join(', ')}. Deseja salvar mesmo assim?`);
}

