import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayInSaoPaulo, followupGroup } from '../src/lib/client-followups';
test('Meu dia uses São Paulo calendar across UTC midnight',()=>{
  assert.equal(todayInSaoPaulo(new Date('2026-12-08T01:00:00Z')),'2026-12-07');
  assert.equal(todayInSaoPaulo(new Date('2026-12-08T03:00:00Z')),'2026-12-08');
});
test('date-only followups stay on their scheduled day without UTC conversion',()=>{
  assert.equal(followupGroup('2026-12-06','2026-12-07'),'Atrasados');
  assert.equal(followupGroup('2026-12-07','2026-12-07'),'Hoje');
  assert.equal(followupGroup('2026-12-08','2026-12-07'),'Próximos');
});
