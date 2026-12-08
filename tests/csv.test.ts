import test from 'node:test';
import assert from 'node:assert/strict';
import Papa from 'papaparse';
import { exportCsv } from '../src/lib/csv';

test('CSV preserves accents, delimiters, line breaks and structured CRM fields', () => {
  const csv = exportCsv([{ nome: 'João; Silva\nImóveis', telefone: '27999990000', perfil: { cidade: 'Vitória' } }]);
  const { data } = Papa.parse(csv, { header: true, delimiter: ';' });
  assert.equal(data[0].nome, 'João; Silva\nImóveis');
  assert.deepEqual(JSON.parse(data[0].perfil), { cidade: 'Vitória' });
});
test('spreadsheet formulas from client text are escaped; numeric values remain numeric text', () => {
  const csv = exportCsv(['=HYPERLINK("bad")', '+cmd', '-cmd', '@SUM(1)', '\t=1', '\r=1'].map(nome => ({ nome, preco: -20 })));
  const { data } = Papa.parse(csv, { header: true, delimiter: ';' });
  for (const record of data) {
    assert.ok(record.nome.startsWith("'"));
    assert.equal(record.preco, '-20');
  }
});
