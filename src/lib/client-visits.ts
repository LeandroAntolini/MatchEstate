import { supabase } from '../integrations/supabase/client';
export const VISIT_OUTCOMES = ['Gostou', 'Descartou', 'Quer negociar', 'Aguarda retorno'] as const;
export interface ClientVisit {
  id: string; client_id: string; property_id: string; scheduled_at: string;
  status: 'Agendada' | 'Realizada' | 'Cancelada'; outcome: string; notes: string;
  version: number; properties?: { titulo: string } | null;
}
export async function saveClientVisit(visit: Omit<ClientVisit, 'version' | 'properties'>, expectedVersion: number) {
  const { error } = await supabase.rpc('save_client_visit', {
    p_id: visit.id, p_client_id: visit.client_id, p_property_id: visit.property_id,
    p_scheduled_at: visit.scheduled_at, p_status: visit.status, p_outcome: visit.outcome,
    p_notes: visit.notes.trim(), p_expected_version: expectedVersion,
  });
  if (!error) return;
  if (error.message?.includes('alterada')) throw new Error('A visita foi alterada em outra tela. Suas observações foram mantidas; feche e reabra para conferir os dados atuais.');
  if (error.message?.includes('arquivado')) throw new Error('Restaure o cliente antes de alterar suas visitas.');
  throw new Error('Não foi possível confirmar o salvamento da visita. Seus dados foram mantidos; tente novamente. Repetir este salvamento não duplica a visita.');
}
