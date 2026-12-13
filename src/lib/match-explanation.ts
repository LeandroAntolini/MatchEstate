import type { MatchResult } from './match-score';

const asList = (value: unknown): string[] => Array.isArray(value) ? value.map(String).filter(Boolean) : value ? [String(value)] : [];
const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR');
const countLabel = (count: number, singular: string, plural = `${singular}s`) => `${count} ${count === 1 ? singular : plural}`;

export function explainMatch(client: any, property: any, details: MatchResult['details']) {
  const profile = client?.perfil_interesse || client?.perfilInteresse || {};
  const matches: string[] = [];
  const misses: string[] = [];
  const requestedNeighborhoods = asList(profile.bairros);
  const propertyNeighborhood = String(property?.bairro || 'bairro não informado');
  const neighborhoodMatches = details.localizacao >= 100
    && requestedNeighborhoods.some(value => normalize(value) === normalize(propertyNeighborhood));

  if (requestedNeighborhoods.length) {
    (neighborhoodMatches ? matches : misses).push(neighborhoodMatches
      ? `bairro ${propertyNeighborhood}`
      : `bairro desejado ${requestedNeighborhoods.join(' ou ')} (imóvel em ${propertyNeighborhood})`);
  } else if (profile.cidade) {
    matches.push(`cidade ${property?.cidade || profile.cidade}`);
  }
  if (requestedNeighborhoods.length && profile.cidade) matches.push(`cidade ${property?.cidade || profile.cidade}`);

  const desiredPurposes = asList(profile.finalidade);
  if (desiredPurposes.length) {
    const propertyPurpose = normalize(property?.finalidade);
    const purposeMatches = desiredPurposes.some(value => {
      const desired = normalize(value);
      return desired === propertyPurpose
        || (['alugar', 'aluguel'].includes(desired) && ['alugar', 'aluguel'].includes(propertyPurpose))
        || (['comprar', 'venda'].includes(desired) && ['comprar', 'venda'].includes(propertyPurpose));
    });
    (purposeMatches ? matches : misses).push(`finalidade ${property?.finalidade || 'não informada'}`);
  }

  const minPrice = Number(profile.orcamentoMin ?? profile.orcamento_min ?? 0);
  const maxPrice = Number(profile.orcamentoMax ?? profile.orcamento_max ?? 0);
  const price = Number(property?.preco || 0);
  if (minPrice > 0 || maxPrice > 0) {
    if (details.preco === 100 && (!minPrice || price >= minPrice) && (!maxPrice || price <= maxPrice)) matches.push('preço dentro da faixa');
    else if (minPrice > 0 && price < minPrice) misses.push('preço abaixo da faixa mínima definida');
    else misses.push('preço acima do limite definido');
  }

  const roomMin = Number(profile.quartosMin ?? profile.quartos_min ?? 0);
  const rooms = Number(property?.quartos || 0);
  if (roomMin > 0) {
    (details.quartos >= 100 ? matches : misses).push(details.quartos >= 100
      ? `${countLabel(rooms, 'quarto')} (mínimo ${roomMin})`
      : `tem ${countLabel(rooms, 'quarto')}; pedido mínimo: ${roomMin}`);
  }

  const parkingMin = Number(profile.vagasMin ?? profile.vagas_min ?? 0);
  const parking = Number(property?.vagas || 0);
  if (parkingMin > 0) {
    (details.vagas >= 100 ? matches : misses).push(details.vagas >= 100
      ? `${countLabel(parking, 'vaga')} de garagem`
      : `tem ${countLabel(parking, 'vaga')} de garagem; pedido: ${parkingMin}`);
  }

  const desiredTypes = asList(profile.tipos);
  if (desiredTypes.length) {
    const typeMatches = desiredTypes.some(type => normalize(type) === normalize(property?.tipo));
    (typeMatches ? matches : misses).push(typeMatches
      ? `tipo ${property?.tipo || 'não informado'}`
      : `tipo ${property?.tipo || 'não informado'} (procurava ${desiredTypes.join(' ou ')})`);
  }

  const minArea = Number(profile.areaMin ?? profile.area_min ?? 0);
  const area = Number(property?.area_util ?? property?.areaUtil ?? 0);
  if (minArea > 0) {
    (details.area >= 100 ? matches : misses).push(details.area >= 100 ? `${area} m²` : `área de ${area} m² (mínimo ${minArea} m²)`);
  }

  const features = asList(profile.caracteristicas);
  if (features.length) {
    const available = asList(property?.caracteristicas);
    const matchingFeatures = features.filter(feature => available.some(item => normalize(item) === normalize(feature)));
    const missingFeatures = features.filter(feature => !available.some(item => normalize(item) === normalize(feature)));
    if (matchingFeatures.length) matches.push(`características: ${matchingFeatures.join(', ')}`);
    if (missingFeatures.length) misses.push(`faltam as características ${missingFeatures.join(', ')}`);
  }

  if (!matches.length && !misses.length) matches.push('perfil sem critérios detalhados');
  const summary = [matches.length ? `Bate ${matches.join(', ')}` : '', misses.length ? `Pontos fora: ${misses.join(', ')}` : '']
    .filter(Boolean).join('; ');
  return { matches, misses, summary };
}
