const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHOTO_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

export const PROPERTY_SHARE_DAYS = 30;
export const PROPERTY_PHOTO_URL_SECONDS = 60 * 60;

export function createShareToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function hashToken(token) {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function isShareToken(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}

export function canManagePropertyShare(userId, agencyRole, property) {
  if (!userId || !property || property.status !== 'Disponível') return false;
  const canEditAgencyProperty = agencyRole === 'Dono' || agencyRole === 'Colaborador';
  const isOwner = property.corretor_id === userId;
  return (isOwner && (property.visibilidade === 'Privado' || canEditAgencyProperty))
    || (property.visibilidade === 'Agencia' && canEditAgencyProperty);
}

export function isActiveShare(share, now = Date.now()) {
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const expiryMs = Date.parse(share?.expires_at || '');
  return share?.revoked_at == null && Number.isFinite(expiryMs) && expiryMs > nowMs;
}

export function safePhotoPaths(propertyId, paths = [], mainPath = '') {
  if (!UUID_PATTERN.test(propertyId)) return [];
  const prefix = propertyId.toLowerCase() + '/';
  return [...new Set([mainPath, ...paths]
    .filter(path => typeof path === 'string' && path.toLowerCase().startsWith(prefix))
    .filter(path => PHOTO_PATTERN.test(path.slice(prefix.length)))
    .map(path => path.toLowerCase()))];
}

export function toPublicProperty(property, signedPhotos = []) {
  return {
    title: property.titulo,
    purpose: property.finalidade,
    type: property.tipo,
    price: Number(property.preco),
    city: property.cidade,
    neighborhood: property.bairro,
    bedrooms: Number(property.quartos),
    suites: Number(property.suites),
    parking: Number(property.vagas),
    areaM2: Number(property.area_util),
    features: Array.isArray(property.caracteristicas) ? property.caracteristicas.filter(value => typeof value === 'string') : [],
    photos: signedPhotos.filter(photo => typeof photo.signedUrl === 'string' && photo.signedUrl.startsWith('https://'))
      .map(photo => ({ url: photo.signedUrl, isPrimary: photo.path === property.foto_principal }))
  };
}
