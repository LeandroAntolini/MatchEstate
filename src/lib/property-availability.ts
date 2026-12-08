const TIME_ZONE = 'America/Sao_Paulo';
const DAY_MS = 24 * 60 * 60 * 1000;

function dayKey(value: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  return { year: Number(part('year')), month: Number(part('month')), day: Number(part('day')) };
}

export function availabilityConfirmation(confirmedAt: string | null | undefined, now = new Date()) {
  if (!confirmedAt) return { label: 'Nunca conferido', stale: true };

  const date = new Date(confirmedAt);
  if (Number.isNaN(date.getTime())) return { label: 'Nunca conferido', stale: true };

  const then = dayKey(date);
  const today = dayKey(now);
  const days = Math.max(0, Math.floor((Date.UTC(today.year, today.month - 1, today.day) - Date.UTC(then.year, then.month - 1, then.day)) / DAY_MS));
  const label = days === 0 ? 'Conferido hoje'
    : days >= 30 ? `Precisa conferir · ${days} dias sem atualização`
    : `Conferido há ${days} ${days === 1 ? 'dia' : 'dias'}`;
  return { label, stale: days >= 30 };
}

export function availabilityConfirmationDate(confirmedAt: string | null | undefined) {
  if (!confirmedAt) return null;
  const date = new Date(confirmedAt);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TIME_ZONE, dateStyle: 'short' }).format(date);
}
