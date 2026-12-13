import { supabase } from '../integrations/supabase/client';

export async function recordAutomatedWhatsApp(input: { clientId: string; templateKey: string; message: string; requestId: string }) {
  const { error } = await supabase.rpc('record_automated_whatsapp', {
    p_client_id: input.clientId, p_template_key: input.templateKey,
    p_message: input.message, p_request_id: input.requestId,
  });
  if (error) throw error;
}

export async function deferClientFollowup(clientId: string, days: 1 | 3 | 7) {
  const { error } = await supabase.rpc('defer_client_followup', { p_client_id: clientId, p_days: days });
  if (error) throw error;
}

export async function completeClientFollowup(clientId: string) {
  const { error } = await supabase.rpc('complete_client_followup', { p_client_id: clientId });
  if (error) throw error;
}
