import { withSupabase } from '@supabase/server';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHOTO_NAME_PATTERN = /^[0-9a-f-]+\.(jpg|png|webp)$/i;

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
    if (typeof body.propertyId !== 'string' || !UUID_PATTERN.test(body.propertyId)) {
      return json({ error: 'Imóvel inválido.' }, 400);
    }

    const propertyId = body.propertyId;
    const { data: property, error: propertyError } = await context.supabase
      .from('properties')
      .select('id')
      .eq('id', propertyId)
      .maybeSingle();
    if (propertyError) return json({ error: 'Não foi possível validar o imóvel.' }, 500);
    if (!property) return json({ error: 'Imóvel não encontrado ou sem acesso.' }, 404);

    // Preserve visit feedback and appointment history. The FK also prevents
    // accidental deletion if a new visit is created after this preflight.
    const { count: visitCount, error: visitError } = await context.supabaseAdmin
      .from('client_visits')
      .select('id', { count: 'exact', head: true })
      .eq('property_id', propertyId);
    if (visitError) return json({ error: 'Não foi possível verificar as visitas vinculadas. Tente novamente.' }, 500);
    if ((visitCount ?? 0) > 0) {
      return json({ error: `Este imóvel tem ${visitCount} visita(s) registrada(s). Para preservar o histórico, arquive o imóvel em vez de excluí-lo.` }, 409);
    }

    const storage = context.supabaseAdmin.storage.from('property-media');
    const photoPaths: string[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data: files, error: listError } = await storage.list(propertyId, { limit: 1000, offset });
      if (listError) return json({ error: 'Não foi possível conferir as fotos na Storage. Nenhum dado foi excluído.' }, 500);
      const page = (files ?? []).filter(file => file.id && PHOTO_NAME_PATTERN.test(file.name));
      photoPaths.push(...page.map(file => `${propertyId}/${file.name}`));
      if ((files ?? []).length < 1000) break;
    }

    // Delete through the user's client so the database's RLS delete policy
    // remains the authorization boundary. Storage is cleaned after this succeeds.
    const { data: deleted, error: deleteError } = await context.supabase
      .from('properties')
      .delete()
      .eq('id', propertyId)
      .select('id')
      .maybeSingle();
    if (deleteError) {
      if (deleteError.code === '23503') return json({ error: 'Há registros vinculados a este imóvel. Arquive-o para preservar o histórico.' }, 409);
      return json({ error: 'Não foi possível excluir o imóvel. Nenhuma foto foi removida.' }, 500);
    }
    if (!deleted) return json({ error: 'Você não tem permissão para excluir este imóvel.' }, 403);

    const cleanupWarnings: string[] = [];
    let photosRemoved = true;
    for (let index = 0; index < photoPaths.length; index += 100) {
      const { error } = await storage.remove(photoPaths.slice(index, index + 100));
      if (error) {
        photosRemoved = false;
        cleanupWarnings.push('Não foi possível remover todas as fotos da Storage.');
      }
    }

    const { data: landingPages, error: landingPagesError } = await context.supabaseAdmin
      .from('broker_landing_pages')
      .select('broker_id,property_ids')
      .contains('property_ids', [propertyId]);
    if (landingPagesError) cleanupWarnings.push('Não foi possível atualizar as LandingPages relacionadas.');
    else {
      for (const page of landingPages ?? []) {
        const { error } = await context.supabaseAdmin
          .from('broker_landing_pages')
          .update({ property_ids: page.property_ids.filter((id: string) => id !== propertyId) })
          .eq('broker_id', page.broker_id);
        if (error) cleanupWarnings.push('Não foi possível atualizar todas as LandingPages relacionadas.');
      }
    }

    const { data: selections, error: selectionsError } = await context.supabaseAdmin
      .from('client_public_selections')
      .select('id')
      .contains('property_ids', [propertyId])
      .is('revoked_at', null);
    if (selectionsError) cleanupWarnings.push('Não foi possível revogar todas as seleções públicas relacionadas.');
    else if (selections?.length) {
      const { error } = await context.supabaseAdmin
        .from('client_public_selections')
        .update({ revoked_at: new Date().toISOString() })
        .in('id', selections.map(selection => selection.id));
      if (error) cleanupWarnings.push('Não foi possível revogar todas as seleções públicas relacionadas.');
    }

    return json({ deleted: true, photosRemoved, warning: cleanupWarnings[0] ?? null });
  }),
};

