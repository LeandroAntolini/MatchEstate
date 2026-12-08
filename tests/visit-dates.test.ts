import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visitInputToIso, visitIsoToInput, visitDay } from '../src/lib/visit-dates';
test('visit time is São Paulo wall time independently of browser timezone',()=>{
  assert.equal(visitInputToIso('2026-12-08T09:30'),'2026-12-08T12:30:00.000Z');
  assert.equal(visitIsoToInput('2026-12-08T01:30:00Z'),'2026-12-07T22:30');
  assert.equal(visitDay('2026-12-08T01:30:00Z'),'2026-12-07');
  assert.throws(()=>visitInputToIso('2026-02-30T09:00'),/data|horário/i);
});
