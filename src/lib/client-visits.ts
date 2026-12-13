import { supabase } from '../integrations/supabase/client';
import { normalizeWhatsAppNumber } from './simple-client';
export const VISIT_OUTCOMES = ['Gostou', 'Descartou', 'Quer negociar', 'Aguarda retorno'] as const;
export interface ClientVisit {
  id: string; client_id: string; property_id: string; scheduled_at: string;
  status: 'Agendada' | 'Realizada' | 'Cancelada'; outcome: string; notes: string;
  feedback_reason: 'Preço' | 'Tamanho' | 'Bairro' | 'Outro' | null;
  show_only_neighborhood: boolean;
  version: number; properties?: VisitProperty | null; clients?: VisitContact | null;
}
export interface VisitProperty {
  titulo: string; bairro: string; endereco?: string | null; cidade: string; estado: string;
  coordenadas?: { google_maps_url?: string; lat?: number; lng?: number } | null;
  preco?: number; area_util?: number;
}
export interface VisitContact { nome: string; telefone: string | null }
export interface ClientVisitInput extends Omit<ClientVisit, 'version' | 'properties' | 'clients'> {}
export async function saveClientVisit(visit: ClientVisitInput, expectedVersion: number) {
  const { error } = await supabase.rpc('save_client_visit_with_feedback', {
    p_id: visit.id, p_client_id: visit.client_id, p_property_id: visit.property_id,
    p_scheduled_at: visit.scheduled_at, p_status: visit.status, p_outcome: visit.outcome,
    p_notes: visit.notes.trim(), p_feedback_reason: visit.feedback_reason,
    p_show_only_neighborhood: visit.show_only_neighborhood, p_expected_version: expectedVersion,
  });
  if (!error) return;
  if (error.message?.includes('alterada')) throw new Error('A visita foi alterada em outra tela. Suas observações foram mantidas; feche e reabra para conferir os dados atuais.');
  if (error.message?.includes('arquivado')) throw new Error('Restaure o cliente antes de alterar suas visitas.');
  throw new Error('Não foi possível confirmar o salvamento da visita. Seus dados foram mantidos; tente novamente. Repetir este salvamento não duplica a visita.');
}

export function visitConfirmationUrl(visit: ClientVisit) {
  const phone = visit.clients?.telefone ? normalizeWhatsAppNumber(visit.clients.telefone) : null;
  if (!phone) return null;
  const property = visit.properties;
  if (!property) return null;
  const location = visit.show_only_neighborhood
    ? [property.bairro, property.cidade].filter(Boolean).join(', ')
    : [property.endereco || property.bairro, property.cidade, property.estado].filter(Boolean).join(', ');
  const rawMap = property.coordenadas?.google_maps_url;
  const mapsUrl = visit.show_only_neighborhood
    ? location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([property.bairro, property.cidade].filter(Boolean).join(', '))}` : null
    : rawMap && /^https?:\/\//i.test(rawMap)
      ? rawMap
      : property.coordenadas?.lat != null && property.coordenadas?.lng != null
        ? `https://www.google.com/maps/search/?api=1&query=${property.coordenadas.lat},${property.coordenadas.lng}`
        : location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}` : null;
  const dateTime = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'full', timeStyle: 'short' }).format(new Date(visit.scheduled_at));
  const message = [
    `Oi, ${visit.clients?.nome || 'tudo bem'}! Confirmando nossa visita ao imóvel ${property.titulo}.`,
    `Data e horário: ${dateTime}.`,
    location ? `Local: ${location}.` : '',
    mapsUrl ? `Google Maps: ${mapsUrl}` : '',
    'Se precisar ajustar o horário, me avise por aqui.',
  ].filter(Boolean).join('\n');
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
