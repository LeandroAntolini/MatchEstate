export type MatchResult = {
  total: number;
  details: {
    localizacao: number; preco: number; quartos: number; vagas: number; tipo: number; area: number; lazer: number;
    acabamento: number; financiamento: number; proximidadePraia: number;
  };
};

const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR');
const asList = (value: unknown): unknown[] => Array.isArray(value) ? value : value ? [value] : [];
const numberValue = (...values: unknown[]) => {
  const value = values.find(item => item !== null && item !== undefined && item !== '');
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export function calculateMatchScore(client: any, property: any): MatchResult {
  const details: MatchResult['details'] = { localizacao: 0, preco: 0, quartos: 0, vagas: 0, tipo: 0, area: 0, lazer: 0, acabamento: 0, financiamento: 0, proximidadePraia: 0 };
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
  if ((wantsRent || wantsBuy) && !((wantsRent && isRent) || (wantsBuy && isBuy))) return empty;
  const desiredTypes = asList(profile.tipos).map(normalize);
  if (desiredTypes.length && !desiredTypes.includes(normalize(property?.tipo))) return empty;
  const desiredCity = normalize(profile.cidade);
  const propertyCity = normalize(property?.cidade);
  const desiredState = normalize(profile.estado);
  const propertyState = normalize(property?.estado);
  if (desiredCity && propertyCity !== desiredCity) return empty;
  if (desiredState && propertyState && propertyState !== desiredState) return empty;
  const budgetMax = numberValue(profile.orcamentoMax, profile.orcamento_max);
  const budgetMin = numberValue(profile.orcamentoMin, profile.orcamento_min);
  if (budgetMax > 0 && numberValue(property?.preco) > budgetMax) return empty;
  const avoided = asList(profile.bairrosEvitar || profile.bairros_evitar).map(normalize);
  if (avoided.includes(normalize(property?.bairro))) return empty;
  if (targetPropertyId && targetPropertyId === property?.id) {
    return { total: 100, details: { ...details, localizacao: 100, preco: 100, quartos: 100, vagas: 100, tipo: 100, area: 100, lazer: 100 } };
  }
  const weights = { localizacao: 28, preco: 22, quartos: 18, tipo: 10, area: 5, lazer: 9, vagas: 8 };
  const active: Array<keyof typeof weights> = [];
  const bairros = asList(profile.bairros).map(normalize);
  const roomsMin = numberValue(profile.quartosMin, profile.quartos_min);
  const parkingMin = numberValue(profile.vagasMin, profile.vagas_min);
  const areaMin = numberValue(profile.areaMin, profile.area_min);
  const features = asList(profile.caracteristicas).map(normalize);
  const propertyFeatures = asList(property?.caracteristicas).map(normalize);
  if (desiredCity || bairros.length) {
    active.push('localizacao'); details.localizacao = bairros.length ? (bairros.includes(normalize(property?.bairro)) ? 100 : 50) : 100;
  }
  if (budgetMax > 0 || budgetMin > 0) {
    active.push('preco');
    const price = numberValue(property?.preco);
    details.preco = (!budgetMin || price >= budgetMin) && (!budgetMax || price <= budgetMax) ? 100 : price < budgetMin ? 70 : 0;
  }
  if (roomsMin > 0) {
    active.push('quartos'); const rooms = numberValue(property?.quartos);
    details.quartos = rooms >= roomsMin ? 100 : rooms === roomsMin - 1 ? 40 : 0;
  }
  if (parkingMin > 0) {
    active.push('vagas'); const parking = numberValue(property?.vagas);
    details.vagas = parking >= parkingMin ? 100 : parking === parkingMin - 1 ? 40 : 0;
  }
  if (desiredTypes.length) { active.push('tipo'); details.tipo = 100; }
  if (areaMin > 0) {
    active.push('area'); const area = numberValue(property?.area_util, property?.areaUtil);
    details.area = area >= areaMin ? 100 : area >= areaMin * 0.8 ? 50 : 0;
  }
  if (features.length) {
    active.push('lazer'); details.lazer = Math.round(features.filter(feature => propertyFeatures.includes(feature)).length / features.length * 100);
  }

  const feedback = Array.isArray(client?.match_feedback) ? client.match_feedback as Array<Record<string, unknown>> : [];
  const latestFeedback = (reason: string) => feedback
    .filter(item => normalize(item.reason) === normalize(reason))
    .sort((a, b) => Date.parse(String(b.created_at ?? '')) - Date.parse(String(a.created_at ?? '')))[0];
  const applyFeedback = (key: 'preco' | 'area' | 'localizacao', score: number) => {
    if (active.includes(key)) details[key] = Math.round((details[key] + score) / 2);
    else { active.push(key); details[key] = score; }
  };
  const priceFeedback = latestFeedback('Preço');
  if (priceFeedback && numberValue(priceFeedback.price) > 0) {
    const reference = numberValue(priceFeedback.price);
    const price = numberValue(property?.preco);
    applyFeedback('preco', price >= reference ? 0 : price >= reference * 0.9 ? 55 : 100);
  }
  const sizeFeedback = latestFeedback('Tamanho');
  if (sizeFeedback && numberValue(sizeFeedback.area) > 0) {
    const reference = numberValue(sizeFeedback.area);
    const area = numberValue(property?.area_util, property?.areaUtil);
    applyFeedback('area', area <= reference ? 0 : area <= reference * 1.1 ? 55 : 100);
  }
  const dislikedNeighborhoods = feedback.filter(item => normalize(item.reason) === normalize('Bairro'))
    .map(item => normalize(item.neighborhood)).filter(Boolean);
  if (dislikedNeighborhoods.length) {
    const locationScore = dislikedNeighborhoods.includes(normalize(property?.bairro)) ? 0 : 100;
    applyFeedback('localizacao', locationScore);
  }
  if (!active.length) return empty;
  const activeWeight = active.reduce((sum, key) => sum + weights[key], 0);
  const weightedScore = active.reduce((sum, key) => sum + weights[key] * details[key], 0);
  return { total: Math.round(weightedScore / activeWeight), details };
}
