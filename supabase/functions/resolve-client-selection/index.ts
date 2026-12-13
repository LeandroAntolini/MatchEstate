import { withSupabase } from '@supabase/server';
import {
  hashToken,
  isActiveShare,
  isShareToken,
  PROPERTY_PHOTO_URL_SECONDS,
  safePhotoPaths,
  toPublicProperty,
} from './_shared/property-share.js';

const json = (body: Record<string, unknown>, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});
const unavailable = () => json({ error: 'Esta seleção não está disponível.' }, 404);

export default {
  fetch: withSupabase({ auth: 'none' }, async (request, context) => {
    if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);
    let body: { token?: unknown };
    try { body = await request.json(); } catch { return unavailable(); }
    if (!isShareToken(body.token)) return unavailable();

    const { data: selection, error: selectionError } = await context.supabaseAdmin
      .from('client_public_selections')
      .select('id,client_id,property_ids,created_at,expires_at,revoked_at')
      .eq('token_hash', await hashToken(body.token))
      .maybeSingle();
    if (selectionError) return json({ error: 'Não foi possível abrir esta seleção.' }, 500);
    if (!selection || !isActiveShare(selection)) return unavailable();

    const { data: client, error: clientError } = await context.supabaseAdmin
      .from('clients').select('corretor_id').eq('id', selection.client_id).maybeSingle();
    if (clientError || !client) return json({ error: 'Não foi possível validar a corretora desta seleção.' }, 500);
    const { data: broker, error: brokerError } = await context.supabaseAdmin
      .from('profiles').select('full_name,telefone').eq('id', client.corretor_id).maybeSingle();
    if (brokerError || !broker) return json({ error: 'Não foi possível carregar o contato da corretora.' }, 500);

    const { data: properties, error: propertiesError } = await context.supabaseAdmin
      .from('properties')
      .select('id,titulo,finalidade,tipo,preco,cidade,bairro,quartos,suites,vagas,area_util,caracteristicas,foto_principal,fotos')
      .in('id', selection.property_ids)
      .eq('status', 'Disponível');
    if (propertiesError) return json({ error: 'Não foi possível carregar os imóveis.' }, 500);
    const propertyById = new Map<string, any>((properties || []).map(property => [property.id, property] as [string, any]));
    const orderedProperties = selection.property_ids
      .map(id => propertyById.get(id))
      .filter((property): property is any => Boolean(property));

    const output: ReturnType<typeof toPublicProperty>[] = [];
    for (const property of orderedProperties) {
      const paths = safePhotoPaths(property.id, property.fotos, property.foto_principal);
      let signedPhotos: Array<{ path: string; signedUrl: string }> = [];
      if (paths.length) {
        const { data, error } = await context.supabaseAdmin.storage
          .from('property-media').createSignedUrls(paths, PROPERTY_PHOTO_URL_SECONDS);
        if (error) return json({ error: 'Não foi possível carregar as fotos.' }, 500);
        signedPhotos = (data || [])
          .filter(photo => typeof photo.signedUrl === 'string')
          .map(photo => ({ path: photo.path, signedUrl: photo.signedUrl }));
      }
      output.push(toPublicProperty(property, signedPhotos));
    }

    const viewedAt = new Date().toISOString();
    const { error: viewError } = await context.supabaseAdmin.from('client_public_selection_views')
      .insert({ selection_id: selection.id, viewed_at: viewedAt });
    if (viewError) return json({ error: 'Não foi possível registrar a visualização.' }, 500);
    const { error: lastViewedError } = await context.supabaseAdmin.from('client_public_selections')
      .update({ last_viewed_at: viewedAt }).eq('id', selection.id);
    if (lastViewedError) return json({ error: 'Não foi possível atualizar a visualização.' }, 500);

    return json({
      selection: { createdAt: selection.created_at, expiresAt: selection.expires_at },
      broker: { name: broker.full_name || 'Corretora', phone: typeof broker.telefone === 'string' ? broker.telefone.replace(/\D/g, '') : '' },
      properties: output,
    });
  }),
};
