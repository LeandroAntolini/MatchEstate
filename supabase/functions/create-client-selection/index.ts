import { withSupabase } from '@supabase/server';
import { createShareToken, hashToken, PROPERTY_SHARE_DAYS } from '../_shared/property-share.js';

const json = (body: Record<string, unknown>, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default {
  fetch: withSupabase({ auth: 'user' }, async (request, context) => {
    if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);
    let body: { clientId?: unknown; propertyIds?: unknown };
    try { body = await request.json(); } catch { return json({ error: 'Solicitação inválida.' }, 400); }

    if (typeof body.clientId !== 'string' || !UUID_PATTERN.test(body.clientId)
      || !Array.isArray(body.propertyIds) || body.propertyIds.length < 3 || body.propertyIds.length > 5
      || body.propertyIds.some(id => typeof id !== 'string' || !UUID_PATTERN.test(id))
      || new Set(body.propertyIds).size !== body.propertyIds.length) {
      return json({ error: 'Selecione de 3 a 5 imóveis válidos.' }, 400);
    }

    const userId = context.userClaims?.id;
    if (!userId) return json({ error: 'Sessão inválida.' }, 401);

    const { data: client, error: clientError } = await context.supabase
      .from('clients').select('id,telefone').eq('id', body.clientId).maybeSingle();
    if (clientError) return json({ error: 'Não foi possível validar o cliente.' }, 500);
    if (!client?.telefone) return json({ error: 'Cliente não encontrado ou sem WhatsApp cadastrado.' }, 404);

    const propertyIds = body.propertyIds as string[];
    const { data: properties, error: propertiesError } = await context.supabase
      .from('properties').select('id').in('id', propertyIds).eq('status', 'Disponível').eq('permitir_match', true);
    if (propertiesError) return json({ error: 'Não foi possível validar os imóveis.' }, 500);
    if ((properties || []).length !== propertyIds.length) return json({ error: 'Um ou mais imóveis não estão disponíveis para este cliente.' }, 403);

    const token = createShareToken();
    const expiresAt = new Date(Date.now() + PROPERTY_SHARE_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data: selection, error: insertError } = await context.supabaseAdmin
      .from('client_public_selections')
      .insert({
        client_id: client.id,
        created_by: userId,
        property_ids: propertyIds,
        token_hash: await hashToken(token),
        expires_at: expiresAt,
      })
      .select('id,expires_at,created_at')
      .single();
    if (insertError) return json({ error: 'Não foi possível criar a seleção. Tente novamente.' }, 500);
    return json({ selection, token });
  }),
};
