"use client";

import { Client, Property } from '../types';

export function useMatchCalculator() {
  const calculateMatchScore = (client: any, property: any) => {
    let score = 0;
    
    // Pesos definidos (Total 100)
    const weights = {
      localizacao: 30,
      preco: 25,
      quartos: 20,
      tipo: 10,
      area: 5,
      caracteristicas: 10
    };

    const details = {
      localizacao: 0,
      preco: 0,
      quartos: 0,
      tipo: 0,
      area: 0,
      lazer: 0,
      acabamento: 70,
      financiamento: 100,
      proximidadePraia: 80
    };

    // Suporte para snake_case do Supabase ou camelCase do TS
    const profile = client?.perfil_interesse || client?.perfilInteresse;
    const areaUtil = property?.area_util || property?.areaUtil || 0;
    const propFeatures = property?.caracteristicas || [];

    // Se não houver perfil de interesse, o match é zero
    if (!profile) {
      return { total: 0, details };
    }

    // NOVO: Se o cliente foi captado diretamente para este imóvel específico, retorna 100% de Match!
    const targetPropertyId = profile.property_id || profile.propertyId;
    if (targetPropertyId && targetPropertyId === property.id) {
      return {
        total: 100,
        details: {
          localizacao: 100,
          preco: 100,
          quartos: 100,
          tipo: 100,
          area: 100,
          lazer: 100,
          acabamento: 100,
          financiamento: 100,
          proximidadePraia: 100
        }
      };
    }

    // A contact-only registration has no evidence for a property match yet.
    const hasPreferences = profile.cidade?.trim() || profile.bairros?.length || profile.tipos?.length
      || Number(profile.orcamentoMax || profile.orcamento_max) > 0
      || Number(profile.quartosMin || profile.quartos_min) > 0
      || Number(profile.areaMin || profile.area_min) > 0 || profile.caracteristicas?.length;
    if (!hasPreferences) return { total: 0, details };

    // 1. Localização (30 pts) - Maior Peso
    const bairrosAlvo = Array.isArray(profile.bairros) ? profile.bairros : [];
    if (bairrosAlvo.length > 0 && property.bairro && bairrosAlvo.includes(property.bairro)) {
      details.localizacao = 100;
      score += weights.localizacao;
    } else if (profile.cidade === property.cidade) {
      details.localizacao = 50;
      score += weights.localizacao * 0.5;
    }

    // 2. Preço (25 pts) - Alto Peso
    const orcamentoMax = profile.orcamentoMax || profile.orcamento_max || 0;
    if (orcamentoMax > 0) {
      if (property.preco <= orcamentoMax) {
        details.preco = 100;
        score += weights.preco;
      } else if (property.preco <= orcamentoMax * 1.1) {
        details.preco = 60;
        score += weights.preco * 0.6;
      } else if (property.preco <= orcamentoMax * 1.2) {
        details.preco = 30;
        score += weights.preco * 0.3;
      }
    }

    // 3. Quartos (20 pts) - Alto Peso
    const quartosMin = profile.quartosMin || profile.quartos_min || 0;
    if (property.quartos >= quartosMin) {
      details.quartos = 100;
      score += weights.quartos;
    } else if (quartosMin > 0 && property.quartos === quartosMin - 1) {
      details.quartos = 40;
      score += weights.quartos * 0.4;
    }

    // 4. Tipo de Imóvel (10 pts)
    const tiposAlvo = Array.isArray(profile.tipos) ? profile.tipos : [];
    if (tiposAlvo.includes(property.tipo)) {
      details.tipo = 100;
      score += weights.tipo;
    }

    // 5. Área Útil (5 pts)
    const areaMin = profile.areaMin || profile.area_min || 0;
    if (areaUtil >= areaMin) {
      details.area = 100;
      score += weights.area;
    } else if (areaMin > 0 && areaUtil >= areaMin * 0.8) {
      details.area = 50;
      score += weights.area * 0.5;
    }

    // 6. Características / Lazer (10 pts)
    const featuresAlvo = Array.isArray(profile.caracteristicas) ? profile.caracteristicas : [];
    if (featuresAlvo.length > 0) {
      const commonFeatures = propFeatures.filter((c: string) => 
        featuresAlvo.includes(c)
      );
      const featureRatio = commonFeatures.length / featuresAlvo.length;
      details.lazer = Math.round(featureRatio * 100);
      score += weights.caracteristicas * featureRatio;
    } else {
      details.lazer = 100;
      score += weights.caracteristicas;
    }

    return {
      total: Math.round(score),
      details
    };
  };

  return { calculateMatchScore };
}
