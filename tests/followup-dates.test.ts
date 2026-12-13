import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cadenceSchedule, todayInSaoPaulo, followupGroup } from '../src/lib/client-followups';
test('Meu dia uses São Paulo calendar across UTC midnight',()=>{
  assert.equal(todayInSaoPaulo(new Date('2026-12-08T01:00:00Z')),'2026-12-07');
  assert.equal(todayInSaoPaulo(new Date('2026-12-08T03:00:00Z')),'2026-12-08');
});
test('date-only followups stay on their scheduled day without UTC conversion',()=>{
  assert.equal(followupGroup('2026-12-06','2026-12-07'),'Atrasados');
  assert.equal(followupGroup('2026-12-07','2026-12-07'),'Hoje');
  assert.equal(followupGroup('2026-12-08','2026-12-07'),'Próximos');
});
test('automatic cadence shows completed, next and future milestone dates',()=>{
  const schedule=cadenceSchedule({client_id:'c',action:'D3',due_on:'2026-12-11',version:1,updated_at:'',updated_by:'',cadence_step:2,cadence_anchor:'2026-12-08',is_automatic:true,completed_at:null});
  assert.deepEqual(schedule.map(item=>[item.day,item.dueOn,item.state]),[
    ['D0','2026-12-08','concluído'],['D1','2026-12-09','concluído'],['D3','2026-12-11','próximo'],['D7','2026-12-15','futuro'],['D15','2026-12-23','futuro'],
  ]);
});
