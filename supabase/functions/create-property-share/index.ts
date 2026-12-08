import { withSupabase } from '@supabase/server';
import { canManagePropertyShare, createShareToken, hashToken, PROPERTY_SHARE_DAYS } from '../_shared/property-share.js';

const json = (body: Record<string, unknown>, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

export default {
  fetch: withSupabase({ auth: 'user' }, async (request, context) => {
    if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

    let body: { propertyId?: unknown };
    try {
      body = await request.json();
    } catch {
      return json({ error: 'Solicitação inválida.' }, 400);
    }

    if (typeof body.propertyId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.propertyId)) {
      return json({ error: 'Solicitação inválida.' }, 400);
    }

    const userId = context.userClaims?.id;
    if (!userId) return json({ error: 'Sessão inválida.' }, 401);

    const { data: property, error: propertyError } = await context.supabase
      .from('properties')
      .select('id,corretor_id,visibilidade,status')
      .eq('id', body.propertyId)
      .maybeSingle();
    if (propertyError) return json({ error: 'Não foi possível validar o imóvel.' }, 500);
    if (!property || property.status !== 'Disponível') return json({ error: 'Imóvel indisponível para compartilhamento.' }, 404);

    const { data: membership, error: membershipError } = await context.supabase
      .from('agency_members')
      .select('role')
      .eq('user_id', userId)
      .maybeSingle();
    if (membershipError) return json({ error: 'Não foi possível validar a permissão.' }, 500);
    if (!canManagePropertyShare(userId, membership?.role, property)) return json({ error: 'Sem permissão para compartilhar este imóvel.' }, 403);

    const token = createShareToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + PROPERTY_SHARE_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data: share, error: insertError } = await context.supabaseAdmin
      .from('property_public_shares')
      .insert({
        property_id: property.id,
        created_by: userId,
        token_hash: await hashToken(token),
        expires_at: expiresAt,
      })
      .select('id,expires_at,created_at')
      .single();
    if (insertError) return json({ error: 'Não foi possível criar o link. Tente novamente.' }, 500);

    return json({ share, token });
  }),
};
