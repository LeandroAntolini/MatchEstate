import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../integrations/supabase/client';

export const MAX_PROPERTY_PHOTOS = 20;
export function isPropertyPhotoPath(path: string, propertyId?: string) {
  const valid = /^[0-9a-f-]{36}\/[0-9a-f-]+\.(jpg|png|webp)$/.test(path);
  return valid && (!propertyId || path.startsWith(propertyId + '/'));
}
export function photoBlob(data: string) {
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(data);
  if (!match) throw new Error('Formato de foto inválido. Adicione a imagem novamente.');
  const binary = atob(match[1]);
  if (binary.length > 10 * 1024 * 1024) throw new Error('A foto excede 10 MB.');
  return new Blob([Uint8Array.from(binary, c => c.charCodeAt(0))], { type: 'image/jpeg' });
}

export async function savePropertyWithPhotos(
  input: { id?: string; expectedVersion?: number; values: Record<string, unknown>; photos: string[]; main: string },
  client: SupabaseClient = supabase,
) {
  const photos = [...new Set(input.photos)];
  if (photos.length > MAX_PROPERTY_PHOTOS) throw new Error('Limite de 20 fotos por imóvel.');
  if (input.main && !photos.includes(input.main)) throw new Error('Selecione uma foto principal da galeria.');
  if (input.id && (!Number.isInteger(input.expectedVersion) || input.expectedVersion < 1)) throw new Error('Atualize o imóvel antes de salvar.');
  // Validate the entire batch before creating a row or starting an upload.
  const blobs = new Map<string, Blob>();
  for (const photo of photos) {
    if (photo.startsWith('data:')) blobs.set(photo, photoBlob(photo));
    else if (!input.id || !isPropertyPhotoPath(photo, input.id)) throw new Error('Foto não pertence a este imóvel.');
  }
  let id = input.id;
  let created = false;
  const version = input.expectedVersion ?? 1;
  const storage = client.storage.from('property-media');
  try {
    if (!id) {
      const { data, error } = await client.from('properties').insert({ ...input.values, status: 'Inativo', fotos: [], foto_principal: '' }).select('id,version').single();
      if (error) throw error;
      id = data.id;
      created = true;
    }
    const paths = new Map<string, string>();
    for (const photo of photos) {
      const blob = blobs.get(photo);
      if (!blob) { paths.set(photo, photo); continue; }
      const path = id + '/' + crypto.randomUUID() + '.jpg';
      const { error } = await storage.upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '60' });
      if (error) throw error;
      paths.set(photo, path);
    }
    const savedPhotos = photos.map(photo => paths.get(photo)!);
    const mutableValues = Object.fromEntries(Object.entries(input.values).filter(([key]) => key !== 'corretor_id'));
    const { error } = await client.from('properties').update({ ...mutableValues, fotos: savedPhotos, foto_principal: paths.get(input.main) ?? savedPhotos[0] ?? '' })
      .eq('id', id).eq('version', version).select('id').single();
    if (error) throw error;
    return { id };
  } catch (error: any) {
    // A timeout may hide a committed write. Never delete a row or file in response
    // to an uncertain result. Superseded media stays private until managed GC.
    const message = error?.code === 'PGRST116'
      ? 'O imóvel foi alterado por outra pessoa. Atualize a página antes de salvar novamente.'
      : (created ? 'O imóvel foi preservado como rascunho. Revise as fotos e salve novamente. ' : 'Não foi possível confirmar a gravação. Atualize a página antes de tentar novamente. ') + (error?.message || '');
    throw Object.assign(new Error(message, { cause: error }), { propertyId: created ? id : undefined });
  }
}
