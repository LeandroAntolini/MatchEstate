import { withSupabase } from '@supabase/server';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHOTO_PATTERN = /^[0-9a-f-]{36}\/[0-9a-f-]+\.(jpg|png|webp)$/i;
const json = (body: Record<string, unknown>, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

const PROPERTY_FIELDS = [
  'titulo', 'unidade', 'descricao', 'tipo', 'finalidade', 'origem', 'status', 'preco',
  'condominio', 'iptu', 'endereco', 'bairro', 'cidade', 'estado', 'quartos', 'suites',
  'vagas', 'area_util', 'sol', 'andar', 'lazer_localizacao', 'coordenadas', 'caracteristicas',
  'permitir_match', 'exclusivo', 'comissao_percentual', 'availability_confirmed_at',
] as const;

export default {
  fetch: withSupabase({ auth: 'user' }, async (request, context) => {
    if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);
    let body: { propertyIds?: unknown; direction?: unknown };
    try { body = await request.json(); } catch { return json({ error: 'Solicitação inválida.' }, 400); }
    if (!Array.isArray(body.propertyIds) || body.propertyIds.length < 1 || body.propertyIds.length > 50 || body.propertyIds.some(id => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
      return json({ error: 'Selecione de 1 a 50 imóveis válidos por vez.' }, 400);
    }
    if (body.direction !== 'to_agency' && body.direction !== 'to_me') return json({ error: 'Destino inválido.' }, 400);

    const userId = context.userClaims?.id;
    if (!userId) return json({ error: 'Sessão inválida.' }, 401);
    const propertyIds = [...new Set(body.propertyIds as string[])];
    const { data: membership, error: membershipError } = await context.supabase
      .from('agency_members').select('agency_id,role').eq('user_id', userId).maybeSingle();
    if (membershipError) return json({ error: 'Não foi possível validar o vínculo com a imobiliária.' }, 500);
    if (!membership) return json({ error: 'Você não está vinculado a uma imobiliária.' }, 403);

    let agencyCreatorId: string | null = null;
    if (body.direction === 'to_me') {
      if (!['Dono', 'Colaborador'].includes(membership.role)) return json({ error: 'Somente membros da equipe podem copiar imóveis para Meus.' }, 403);
      const { data: agency, error } = await context.supabase.from('agencies').select('created_by').eq('id', membership.agency_id).maybeSingle();
      if (error) return json({ error: 'Não foi possível validar a titularidade da imobiliária.' }, 500);
      agencyCreatorId = agency?.created_by ?? null;
    } else if (!['Dono', 'Colaborador'].includes(membership.role)) {
      return json({ error: 'Somente membros da equipe podem copiar imóveis para a Agência.' }, 403);
    }

    const { data: sourceProperties, error: sourceError } = await context.supabase
      .from('properties').select('*').in('id', propertyIds);
    if (sourceError) return json({ error: 'Não foi possível carregar os imóveis selecionados.' }, 500);
    if ((sourceProperties ?? []).length !== propertyIds.length) return json({ error: 'Um ou mais imóveis não existem ou não estão disponíveis para você.' }, 404);

    const targetScope = body.direction === 'to_agency' ? 'Agencia' : 'Privado';
    const targetId = body.direction === 'to_agency' ? membership.agency_id : userId;
    const isValidSource = (property: any) => body.direction === 'to_agency'
      ? property.corretor_id === userId && property.visibilidade === 'Privado' && property.agency_id === null
      : property.visibilidade === 'Agencia' && property.agency_id === membership.agency_id
        && (agencyCreatorId === userId || property.corretor_id === userId);
    if ((sourceProperties ?? []).some(property => !isValidSource(property))) {
      return json({ error: body.direction === 'to_agency'
        ? 'Só é possível copiar para a Agência imóveis privados cadastrados por você.'
        : 'Para copiar da Agência para Meus, o imóvel precisa ter sido captado por você ou você precisa ser quem criou a imobiliária.' }, 403);
    }

    const storage = context.supabaseAdmin.storage.from('property-media');
    let copied = 0;
    let skipped = 0;
    const errors: Array<{ propertyId: string; message: string }> = [];

    for (const source of sourceProperties ?? []) {
      const { data: existing, error: lookupError } = await context.supabaseAdmin.from('property_clone_links')
        .select('clone_property_id').eq('source_property_id', source.id).eq('target_scope', targetScope).eq('target_id', targetId).maybeSingle();
      if (lookupError) { errors.push({ propertyId: source.id, message: 'Não foi possível verificar se este imóvel já foi copiado.' }); continue; }
      if (existing) { skipped++; continue; }

      const cloneId = crypto.randomUUID();
      const photoPaths = [...new Set([...(Array.isArray(source.fotos) ? source.fotos : []), source.foto_principal].filter((value): value is string => typeof value === 'string' && !!value))];
      const copiedPaths = new Map<string, string>();
      let rowCreated = false;
      const cleanup = async () => {
        const destinations = [...copiedPaths.values()];
        if (destinations.length) await storage.remove(destinations);
        if (rowCreated) await context.supabaseAdmin.from('properties').delete().eq('id', cloneId);
      };
      try {
        const row: Record<string, unknown> = {
          id: cloneId,
          corretor_id: userId,
          agency_id: body.direction === 'to_agency' ? membership.agency_id : null,
          visibilidade: targetScope,
          construtora_id: null,
          fotos: [],
          foto_principal: '',
        };
        for (const field of PROPERTY_FIELDS) row[field] = source[field];
        const { error: insertError } = await context.supabase.from('properties').insert(row);
        if (insertError) throw new Error('Não foi possível criar a cópia. Verifique as permissões e tente novamente.');
        rowCreated = true;

        const remapPhoto = async (photo: string) => {
          if (!PHOTO_PATTERN.test(photo) || !photo.startsWith(`${source.id}/`)) return photo;
          if (copiedPaths.has(photo)) return copiedPaths.get(photo)!;
          const extension = photo.split('.').pop()!.toLowerCase();
          const destination = `${cloneId}/${crypto.randomUUID()}.${extension}`;
          const { error } = await storage.copy(photo, destination);
          if (error) throw new Error('Não foi possível copiar uma das fotos para a Storage.');
          copiedPaths.set(photo, destination);
          return destination;
        };
        const clonedPhotos = (await Promise.all((Array.isArray(source.fotos) ? source.fotos : []).map((photo: unknown) => typeof photo === 'string' ? remapPhoto(photo) : Promise.resolve('')))).filter(Boolean);
        const clonedMain = typeof source.foto_principal === 'string' && source.foto_principal ? await remapPhoto(source.foto_principal) : (clonedPhotos[0] ?? '');
        const { error: mediaError } = await context.supabase.from('properties').update({ fotos: clonedPhotos, foto_principal: clonedMain }).eq('id', cloneId);
        if (mediaError) throw new Error('Não foi possível salvar as novas referências das fotos.');

        const { error: mapError } = await context.supabaseAdmin.from('property_clone_links').insert({
          source_property_id: source.id,
          clone_property_id: cloneId,
          target_scope: targetScope,
          target_id: targetId,
          cloned_by: userId,
        });
        if (mapError) {
          const { data: raceWinner } = await context.supabaseAdmin.from('property_clone_links').select('clone_property_id')
            .eq('source_property_id', source.id).eq('target_scope', targetScope).eq('target_id', targetId).maybeSingle();
          await cleanup();
          if (raceWinner) skipped++;
          else throw new Error('Não foi possível registrar a cópia.');
        } else copied++;
      } catch (error) {
        await cleanup();
        errors.push({ propertyId: source.id, message: error instanceof Error ? error.message : 'Falha inesperada ao copiar o imóvel.' });
      }
    }

    return json({ copied, skipped, errors });
  }),
};

