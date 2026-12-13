import { withSupabase } from '@supabase/server';
import { canManagePropertyShare, PROPERTY_PHOTO_URL_SECONDS, safePhotoPaths, toPublicProperty } from './_shared/property-share.js';

const json = (body: Record<string, unknown>, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});
const unavailable = () => json({ error: 'Esta página não está disponível.' }, 404);
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PROPERTY_COLUMNS = 'id,titulo,finalidade,tipo,preco,cidade,bairro,quartos,suites,vagas,area_util,caracteristicas,foto_principal,fotos,status,corretor_id,visibilidade';
const visibleCreci = (value: unknown) => {
  const creci = typeof value === 'string' ? value.trim() : '';
  return /^(?:ES\s*[-/]?\s*)?1234$/i.test(creci) ? '' : creci;
};

export default {
  fetch: withSupabase({ auth: 'none' }, async (request, context) => {
    if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);
    let body: { slug?: unknown };
    try { body = await request.json(); } catch { return unavailable(); }
    if (typeof body.slug !== 'string' || body.slug.length > 60 || !SLUG_PATTERN.test(body.slug)) return unavailable();

    const { data: page, error: pageError } = await context.supabaseAdmin
      .from('broker_landing_pages')
      .select('broker_id,slug,headline,intro,whatsapp,property_ids,published,pixel_id')
      .eq('slug', body.slug)
      .eq('published', true)
      .maybeSingle();
    if (pageError) return json({ error: 'Não foi possível carregar esta página.' }, 500);
    if (!page || !Array.isArray(page.property_ids) || page.property_ids.length > 12) return unavailable();

    const [profileResult, memberResult] = await Promise.all([
      context.supabaseAdmin.from('profiles').select('full_name,creci').eq('id', page.broker_id).maybeSingle(),
      context.supabaseAdmin.from('agency_members').select('role,agency_id').eq('user_id', page.broker_id).maybeSingle(),
    ]);
    if (profileResult.error || memberResult.error) return json({ error: 'Não foi possível carregar esta página.' }, 500);
    if (!profileResult.data) return unavailable();

    const membership = memberResult.data;
    let agencyName = '';
    if (membership?.agency_id) {
      const { data: agency, error } = await context.supabaseAdmin.from('agencies').select('nome').eq('id', membership.agency_id).maybeSingle();
      if (error) return json({ error: 'Não foi possível carregar esta página.' }, 500);
      agencyName = agency?.nome || '';
    }

    let properties: Array<Record<string, any>> = [];
    if (page.property_ids.length) {
      const { data, error } = await context.supabaseAdmin.from('properties')
        .select(PROPERTY_COLUMNS)
        .in('id', page.property_ids)
        .eq('status', 'Disponível');
      if (error) return json({ error: 'Não foi possível carregar os imóveis.' }, 500);

      const safeProperties = (data || []).filter(property =>
        canManagePropertyShare(page.broker_id, membership?.role, property)
      );
      const mapped = await Promise.all(safeProperties.map(async property => {
        const paths = safePhotoPaths(property.id, property.fotos, property.foto_principal);
        let signedPhotos: Array<{ path: string; signedUrl: string }> = [];
        if (paths.length) {
          const { data: signed, error: signedError } = await context.supabaseAdmin.storage
            .from('property-media')
            .createSignedUrls(paths, PROPERTY_PHOTO_URL_SECONDS);
          if (signedError) throw signedError;
          signedPhotos = (signed || []).filter(photo => typeof photo.signedUrl === 'string')
            .map(photo => ({ path: photo.path, signedUrl: photo.signedUrl! }));
        }
        return { id: property.id, ...toPublicProperty(property, signedPhotos) };
      }));
      const byId = new Map(mapped.map(property => [property.id, property]));
      properties = page.property_ids.map(id => byId.get(id)).filter(Boolean) as Array<Record<string, any>>;
    }

    return json({
      page: {
        slug: page.slug,
        headline: page.headline,
        intro: page.intro,
        whatsapp: typeof page.whatsapp === 'string' ? page.whatsapp.replace(/\D/g, '') : '',
        published: true,
        brokerName: profileResult.data.full_name || 'Corretor',
        creci: visibleCreci(profileResult.data.creci),
        agencyName,
        pixelId: page.pixel_id || '',
        properties,
      },
    });
  }),
};
