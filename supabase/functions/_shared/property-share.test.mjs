import assert from 'node:assert/strict';
import test from 'node:test';
import { canManagePropertyShare, createShareToken, hashToken, isActiveShare, isShareToken, safePhotoPaths, toPublicProperty } from './property-share.js';

const propertyId = 'c0d43686-aafd-4aa2-9547-8b95db2846e5';

test('share tokens contain 256 bits of unguessable hex material', () => {
  const token = createShareToken();
  assert.match(token, /^[a-f0-9]{64}$/);
});

test('tokens are stored as one-way SHA-256 hashes', async () => {
  assert.equal(await hashToken('hello'), '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
});

test('public resolution accepts only opaque 256-bit tokens', () => {
  assert.equal(isShareToken('a'.repeat(64)), true);
  assert.equal(isShareToken('a'.repeat(63)), false);
  assert.equal(isShareToken('z'.repeat(64)), false);
});

test('photo paths are unique and confined to the shared property folder', () => {
  const valid = `${propertyId}/47b063db-75c2-4933-a4d6-91cf4f03b966.jpg`;
  const other = 'cd1a731a-924d-45fa-8408-a251000c0fe3/46dcf7fc-051d-4cc5-a121-f617fc2477c1.jpg';
  assert.deepEqual(safePhotoPaths(propertyId, [valid, valid, other, 'https://example.com/photo.jpg']), [valid]);
});

test('public projection omits exact address, internal ids, and construction materials', () => {
  const property = {
    id: propertyId, titulo: 'Apartamento Praia da Costa', finalidade: 'Venda', tipo: 'Apartamento',
    preco: 850000, cidade: 'Vila Velha', bairro: 'Praia da Costa', quartos: 3, suites: 1,
    vagas: 2, area_util: 110, caracteristicas: ['Piscina'], endereco: 'Rua secreta, 123',
    unidade: 'Apto 402', coordenadas: { lat: 0, lng: 0 }, descricao: 'Anotação interna',
    construtora_id: 'private-builder-id', fotos: [], foto_principal: ''
  };
  const result = toPublicProperty(property, []);
  assert.deepEqual(result, {
    title: 'Apartamento Praia da Costa', purpose: 'Venda', type: 'Apartamento', price: 850000,
    city: 'Vila Velha', neighborhood: 'Praia da Costa', bedrooms: 3, suites: 1,
    parking: 2, areaM2: 110, features: ['Piscina'], photos: []
  });
});

test('only an owner with property edit access can create a public share', () => {
  const property = { corretor_id: 'owner-id', visibilidade: 'Agencia', status: 'Disponível' };
  assert.equal(canManagePropertyShare('owner-id', 'Dono', property), true);
  assert.equal(canManagePropertyShare('owner-id', 'Parceiro', property), false);
  assert.equal(canManagePropertyShare('other-id', 'Colaborador', property), true);
  assert.equal(canManagePropertyShare('other-id', 'Parceiro', property), false);
});

test('expired and revoked shares are inactive', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  assert.equal(isActiveShare({ expires_at: '2026-12-09T12:00:00Z', revoked_at: null }, now), true);
  assert.equal(isActiveShare({ expires_at: '2026-12-07T12:00:00Z', revoked_at: null }, now), false);
  assert.equal(isActiveShare({ expires_at: '2026-12-09T12:00:00Z', revoked_at: '2026-12-08T11:00:00Z' }, now), false);
});
