export interface ClientFollowup {
  client_id: string; action: string; due_on: string | null; version: number;
  updated_at: string; updated_by: string;
}
export function todayInSaoPaulo(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (type: string) => parts.find(part => part.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function followupGroup(due: string, today: string) {
  return due < today ? 'Atrasados' : due === today ? 'Hoje' : 'Próximos';
}
export function displayFollowupDate(date: string) {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}
