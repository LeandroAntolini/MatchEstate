export interface ClientFollowup {
  client_id: string; action: string; due_on: string | null; version: number;
  updated_at: string; updated_by: string;
  cadence_step: number | null; cadence_anchor: string | null; is_automatic: boolean; completed_at: string | null;
}
export const FOLLOWUP_OFFSETS = [0, 1, 3, 7, 15] as const;
export type ClientMessageTemplate = { template_key: string; message: string };
export type FollowupClient = {
  nome: string; telefone?: string | null; funnel_stage: string; ultimo_contato?: string | null;
  data_cadastro?: string | null; perfil_interesse?: Record<string, unknown> | null;
};

export const FOLLOWUP_TEMPLATE_DEFINITIONS = [
  { key: 'novo_lead_d0', label: 'Novo lead · D0', sample: 'Oi, Ana! Sou Vanessa, corretora aqui em Vila Velha. Vi seu interesse em apartamento para comprar em Itapuã. Posso te mandar algumas opções que combinam com o que você procura?', message: 'Oi, {nome}! Sou {corretor} em {cidade_corretor}. Vi seu interesse em {interesse}. Posso te mandar algumas opções que combinam com o que você procura?' },
  { key: 'sem_resposta_d1', label: 'Sem resposta · D1', sample: 'Oi, Ana, tudo bem? Passando para saber se você conseguiu ver as opções que te mandei. Quer que eu filtre por Itapuã dentro da faixa de R$ 400.000 a R$ 700.000?', message: 'Oi, {nome}, tudo bem? Passando para saber se você conseguiu ver as opções que te mandei. Quer que eu filtre por {bairros} dentro da faixa de {faixa_preco}?' },
  { key: 'lembrete_d3', label: 'Acompanhamento · D3', sample: 'Oi, Ana! Ainda posso ajudar a encontrar um imóvel que combine com o que você procura. Quer continuar a busca?', message: 'Oi, {nome}! Ainda posso ajudar a encontrar um imóvel que combine com o que você procura. Quer continuar a busca?' },
  { key: 'lembrete_d7', label: 'Acompanhamento · D7', sample: 'Oi, Ana! Estou por aqui caso queira retomar a busca. Posso atualizar as opções para você.', message: 'Oi, {nome}! Estou por aqui caso queira retomar a busca. Posso atualizar as opções para você.' },
  { key: 'pos_visita', label: 'Pós-visita', sample: 'Oi, Ana! O que você achou do imóvel que visitamos? Quer que eu compare com outra opção em Itapuã?', message: 'Oi, {nome}! O que você achou do imóvel que visitamos? Quer que eu compare com outra opção em {bairros}?' },
  { key: 'proposta_enviada', label: 'Proposta enviada', sample: 'Oi, Ana, conseguiu pensar sobre a proposta? Posso te ajudar com alguma dúvida sobre valores ou financiamento?', message: 'Oi, {nome}, conseguiu pensar sobre a proposta? Posso te ajudar com alguma dúvida sobre valores ou financiamento?' },
  { key: 'reativacao_d15', label: 'Reativação · D15', sample: 'Oi, Ana! Chegaram opções novas em Itapuã dentro do seu perfil. Quer que eu te mande?', message: 'Oi, {nome}! Chegaram opções novas em {bairros} dentro do seu perfil. Quer que eu te mande?' },
] as const;

export function followupTemplateKey(stage: string, step: number, hasCompletedVisit = false) {
  if (step >= 4) return 'reativacao_d15';
  if (['Proposta Enviada', 'Aguardando Resposta', 'Assinando Contrato', 'Finalizando Compra'].includes(stage)) return 'proposta_enviada';
  if (hasCompletedVisit && step > 0) return 'pos_visita';
  return (['novo_lead_d0', 'sem_resposta_d1', 'lembrete_d3', 'lembrete_d7', 'reativacao_d15'] as const)[Math.min(Math.max(step, 0), 4)];
}

const money = (value: unknown) => typeof value === 'number' && value > 0
  ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value)
  : '';
export function renderFollowupMessage(template: string, client: FollowupClient, brokerName = '', brokerCity = '') {
  const profile = client.perfil_interesse ?? {};
  const types = Array.isArray(profile.tipos) ? profile.tipos.filter(Boolean).join(' ou ') : '';
  const purpose = Array.isArray(profile.finalidade) ? profile.finalidade.filter(Boolean).join(' ou ') : '';
  const city = typeof profile.cidade === 'string' ? profile.cidade.trim() : '';
  const neighborhoods = Array.isArray(profile.bairros) ? profile.bairros.filter((item): item is string => typeof item === 'string' && !!item.trim()).join(', ') : '';
  const min = money(profile.orcamentoMin);
  const max = money(profile.orcamentoMax);
  const priceRange = min && max ? `${min} a ${max}` : max ? `até ${max}` : min ? `a partir de ${min}` : '';
  const freeInterest = typeof profile.descricao_livre === 'string' ? profile.descricao_livre.trim() : '';
  const interest = freeInterest || [types, purpose && (purpose === 'Comprar' ? 'para comprar' : `para ${purpose.toLowerCase()}`), city && `em ${city}`].filter(Boolean).join(' ');
  const values: Record<string, string> = {
    nome: client.nome?.trim() ?? '', interesse: interest, bairros: neighborhoods, faixa_preco: priceRange,
    corretor: brokerName.trim() || 'corretor(a)', cidade_corretor: brokerCity.trim() || 'Vila Velha',
  };
  return template.split(/(?<=[.!?])\s+/).map(sentence => {
    if (sentence.includes('{nome}') && !values.nome) sentence = sentence.replace(/Oi,\s*\{nome\}!/i, 'Oi!');
    const missing = [...sentence.matchAll(/\{([a-z_]+)\}/gi)].some(match => !values[match[1]]);
    if (missing) return '';
    return sentence.replace(/\{([a-z_]+)\}/gi, (_match, key: string) => values[key] ?? '')
      .replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  }).filter(Boolean).join(' ').replace(/\s+([,.!?])/g, '$1').trim();
}

export function whatsappMessageUrl(phone: string | null | undefined, message: string) {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (digits.length < 12 || digits.length > 13) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function daysSinceLastContact(client: Pick<FollowupClient, 'ultimo_contato' | 'data_cadastro'>, anchor?: string | null, today = todayInSaoPaulo()) {
  const dates = [client.ultimo_contato, anchor, client.data_cadastro].filter((value): value is string => !!value).map(raw => {
    if (!raw.includes('T')) return raw.slice(0, 10);
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(raw));
    const get = (type: string) => parts.find(part => part.type === type)!.value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  });
  const date = dates.sort().at(-1);
  if (!date) return 0;
  const dateValue = Date.parse(`${date}T12:00:00-03:00`);
  const todayValue = Date.parse(`${today}T12:00:00-03:00`);
  return Math.max(0, Math.floor((todayValue - dateValue) / 86_400_000));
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

export function cadenceSchedule(followup: ClientFollowup) {
  if (!followup.is_automatic || !followup.cadence_anchor) return [];
  const step = Math.min(Math.max(followup.cadence_step ?? 0, 0), 5);
  const currentOffset = FOLLOWUP_OFFSETS[Math.min(step, FOLLOWUP_OFFSETS.length - 1)];
  return FOLLOWUP_OFFSETS.map((offset, index) => {
    const planned = addDays(followup.cadence_anchor!, offset);
    const due = index >= step && step < FOLLOWUP_OFFSETS.length && followup.due_on
      ? addDays(followup.due_on, offset - currentOffset)
      : planned;
    return { day: `D${offset}`, dueOn: due, state: index < step ? 'concluído' as const : index === step && step < 5 && followup.due_on ? 'próximo' as const : step >= 5 ? 'concluído' as const : 'futuro' as const };
  });
}

function addDays(date: string, days: number) {
  const result = new Date(`${date}T12:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}
