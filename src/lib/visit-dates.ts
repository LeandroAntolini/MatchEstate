const zone = 'America/Sao_Paulo';
export function visitIsoToInput(iso: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find(part => part.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}
export function visitInputToIso(local: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) throw new Error('Confira a data e o horário da visita.');
  const wall = Date.parse(local + ':00Z');
  if (!Number.isFinite(wall)) throw new Error('Confira a data e o horário da visita.');
  let instant = wall;
  for (let i = 0; i < 3; i++) instant += wall - Date.parse(visitIsoToInput(new Date(instant).toISOString()) + ':00Z');
  const iso = new Date(instant).toISOString();
  if (visitIsoToInput(iso) !== local) throw new Error('Confira a data e o horário da visita.');
  return iso;
}
export function visitDay(iso: string) { return visitIsoToInput(iso).split('T')[0]; }
export function displayVisitTime(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
}
