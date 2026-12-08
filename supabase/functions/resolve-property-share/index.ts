import { withSupabase } from '@supabase/server';
import {
  hashToken,
  isActiveShare,
  isShareToken,
  PROPERTY_PHOTO_URL_SECONDS,
  safePhotoPaths,
  toPublicProperty,
} from '../_shared/property-share.js';

const json = (body: Record<string, unknown>, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

const unavailable = () => json({ error: 'Este link não está disponível.' }, 404);

export default {
  fetch: withSupabase({ auth: 'none' }, async (request, context) => {
    if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

    let body: { token?: unknown };
    try {
      body = await request.json();
    } catch {
      return unavailable();
    }
    if (!isShareToken(body.token)) return unavailable();

    const tokenHash = await hashToken(body.token);
    const { data: share, error: shareError } = await context.supabaseAdmin
      .from('property_public_shares')
      .select('property_id,expires_at,revoked_at')
      .eq('token_hash', tokenHash)
      .maybeSingle();
    if (shareError) return json({ error: 'Não foi possível abrir este link.' }, 500);
    if (!share || !isActiveShare(share)) return unavailable();

    const { data: property, error: propertyError } = await context.supabaseAdmin
      .from('properties')
      .select('id,titulo,finalidade,tipo,preco,cidade,bairro,quartos,suites,vagas,area_util,caracteristicas,foto_principal,fotos')
      .eq('id', share.property_id)
      .eq('status', 'Disponível')
      .maybeSingle();
    if (propertyError) return json({ error: 'Não foi possível abrir este link.' }, 500);
    if (!property) return unavailable();

    const paths = safePhotoPaths(property.id, property.fotos, property.foto_principal);
    let signedPhotos: Array<{ path: string; signedUrl: string }> = [];
    if (paths.length) {
      const { data, error } = await context.supabaseAdmin.storage
        .from('property-media')
        .createSignedUrls(paths, PROPERTY_PHOTO_URL_SECONDS);
      if (error) return json({ error: 'Não foi possível carregar as fotos.' }, 500);
      signedPhotos = (data || [])
        .filter(photo => typeof photo.signedUrl === 'string')
        .map(photo => ({ path: photo.path, signedUrl: photo.signedUrl }));
    }

    return json({ property: toPublicProperty(property, signedPhotos) });
  }),
};
