import { useCallback } from 'react';

type MatchResult = {
  total: number;
  details: {
    localizacao: number;
    preco: number;
    quartos: number;
    tipo: number;
    area: number;
    lazer: number;
    acabamento: number;
    financiamento: number;
    proximidadePraia: number;
  };
};

const normalize = (value: unknown) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLocaleLowerCase('pt-BR');

const asList = (value: unknown): unknown[] => Array.isArray(value) ? value : value ? [value] : [];
const numberValue = (...values: unknown[]) => {
  const value = values.find(item => item !== null && item !== undefined && item !== '');
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export function calculateMatchScore(client: any, property: any): MatchResult {
  const details: MatchResult['details'] = {
    localizacao: 0,
    preco: 0,
    quartos: 0,
    tipo: 0,
    area: 0,
    lazer: 0,
    acabamento: 0,
    financiamento: 0,
    proximidadePraia: 0
  };
  const empty = { total: 0, details };
  const profile = client?.perfil_interesse || client?.perfilInteresse;
  if (!profile || client?.permitir_match === false) return empty;

  const targetPropertyId = profile.property_id || profile.propertyId;
  const purpose = asList(profile.finalidade).map(normalize);
  const propertyPurpose = normalize(property?.finalidade);
  const wantsRent = purpose.some(value => value === 'alugar' || value === 'aluguel');
  const wantsBuy = purpose.some(value => value === 'comprar' || value === 'venda');
  const isRent = propertyPurpose === 'alugar' || propertyPurpose === 'aluguel';
  const isBuy = propertyPurpose === 'comprar' || propertyPurpose === 'venda';
  const hasPurpose = wantsRent || wantsBuy;
  const purposeMatches = (wantsRent && isRent) || (wantsBuy && isBuy);
  if (hasPurpose && !purposeMatches) return empty;

  const desiredTypes = asList(profile.tipos).map(normalize);
  if (desiredTypes.length && !desiredTypes.includes(normalize(property?.tipo))) return empty;

  const desiredCity = normalize(profile.cidade);
  const propertyCity = normalize(property?.cidade);
  const desiredState = normalize(profile.estado);
  const propertyState = normalize(property?.estado);
  if (desiredCity && propertyCity !== desiredCity) return empty;
  if (desiredState && propertyState && propertyState !== desiredState) return empty;

  const budgetMax = numberValue(profile.orcamentoMax, profile.orcamento_max);
  const price = numberValue(property?.preco);
  if (budgetMax > 0 && price > budgetMax) return empty;

  const avoided = asList(profile.bairrosEvitar || profile.bairros_evitar).map(normalize);
  if (avoided.includes(normalize(property?.bairro))) return empty;

  if (targetPropertyId && targetPropertyId === property?.id) {
    return { total: 100, details: { ...details, localizacao: 100, preco: 100, quartos: 100, tipo: 100, area: 100, lazer: 100 } };
  }

  const weights: Record<string, number> = { localizacao: 30, preco: 25, quartos: 20, tipo: 10, area: 5, lazer: 10 };
  const active: string[] = [];
  const bairros = asList(profile.bairros).map(normalize);
  const roomsMin = numberValue(profile.quartosMin, profile.quartos_min);
  const areaMin = numberValue(profile.areaMin, profile.area_min);
  const features = asList(profile.caracteristicas).map(normalize);
  const propertyFeatures = asList(property?.caracteristicas).map(normalize);

  if (desiredCity || bairros.length) {
    active.push('localizacao');
    details.localizacao = bairros.length
      ? (bairros.includes(normalize(property?.bairro)) ? 100 : 50)
      : 100;
  }
  if (budgetMax > 0) { active.push('preco'); details.preco = 100; }
  if (roomsMin > 0) {
    active.push('quartos');
    const rooms = numberValue(property?.quartos);
    details.quartos = rooms >= roomsMin ? 100 : rooms === roomsMin - 1 ? 40 : 0;
  }
  if (desiredTypes.length) { active.push('tipo'); details.tipo = 100; }
  if (areaMin > 0) {
    active.push('area');
    const area = numberValue(property?.area_util, property?.areaUtil);
    details.area = area >= areaMin ? 100 : area >= areaMin * 0.8 ? 50 : 0;
  }
  if (features.length) {
    active.push('lazer');
    const found = features.filter(feature => propertyFeatures.includes(feature)).length;
    details.lazer = Math.round(found / features.length * 100);
  }
  if (!active.length) return empty;

  const activeWeight = active.reduce((sum, key) => sum + weights[key], 0);
  const weightedScore = active.reduce((sum, key) => sum + weights[key] * details[key as keyof MatchResult['details']], 0);
  return { total: Math.round(weightedScore / activeWeight), details };
}

export function useMatchCalculator() {
  const calculate = useCallback(calculateMatchScore, []);
  return { calculateMatchScore: calculate };
}
