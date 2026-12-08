import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMaterialUrl, prepareConstructionCompany, matchesConstructionSearch } from '../src/lib/construction-materials';

test('accepts Drive, Google Docs and HTTPS material links without fetching them', () => {
  for (const url of ['https://drive.google.com/drive/folders/abc?usp=sharing', 'https://docs.google.com/spreadsheets/d/example/edit#gid=0', 'https://construtora.example/materiais/tabela.pdf']) assert.equal(normalizeMaterialUrl('  ' + url + '  '), url);
});
test('rejects active schemes, HTTP and embedded credentials', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,hello', 'http://drive.google.com/x', 'https://user:password@drive.google.com/x', 'not a URL']) assert.throws(() => normalizeMaterialUrl(url));
});
test('validates every material and preserves descriptive titles', () => {
  const company = prepareConstructionCompany({ nome: '  Construtora Exemplo ', observacoes: ' Contato pelo comercial ', materiais: [{ titulo: ' Residencial X — tabela ', url: 'https://drive.google.com/file/d/abc' }] });
  assert.equal(company.nome, 'Construtora Exemplo');
  assert.equal(company.materiais[0].titulo, 'Residencial X — tabela');
  assert.throws(() => prepareConstructionCompany({ nome: '', observacoes: '', materiais: [] }));
  assert.throws(() => prepareConstructionCompany({ nome: 'X', observacoes: '', materiais: [{ titulo: '', url: 'https://drive.google.com' }] }));
  assert.throws(() => prepareConstructionCompany({ nome: 'X', observacoes: '', materiais: Array.from({ length: 31 }, () => ({ titulo: 'X', url: 'https://drive.google.com' })) }));
});
test('search finds company names and material/enterprise titles regardless of accents', () => {
  const company = { nome: 'Construção Vitória', materiais: [{ titulo: 'Residencial Ilha — Tabela de Preços', url: 'https://drive.google.com' }] };
  assert.ok(matchesConstructionSearch(company, 'vitoria'));
  assert.ok(matchesConstructionSearch(company, 'precos'));
  assert.ok(matchesConstructionSearch(company, 'residencial ilha'));
  assert.equal(matchesConstructionSearch(company, 'other'), false);
});
