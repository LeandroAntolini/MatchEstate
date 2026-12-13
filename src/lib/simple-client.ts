export function whatsappUrl(phone: string): string | null {
  const value = (phone ?? '').trim();
  if (!/^[+\d()\s.-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, '');
  if (value.startsWith('+') && /^[1-9]\d{7,14}$/.test(digits)) return 'https://wa.me/' + digits;
  if (/^[1-9]{2}\d{8,9}$/.test(digits)) return 'https://wa.me/55' + digits;
  if (/^55[1-9]{2}\d{8,9}$/.test(digits)) return 'https://wa.me/' + digits;
  return null;
}
export interface SimpleClientInput {
  nome: string; telefone: string; email: string; tipo: string; finalidade: string;
  orcamento: string; cidade: string; bairros: string; origem: string; visibilidade: 'Privado' | 'Agencia';
}
export function prepareSimpleClient(form: SimpleClientInput) {
  if (!form.nome?.trim() || form.nome.trim().length > 160) throw new Error('Informe o nome do cliente em até 160 caracteres.');
  if (!whatsappUrl(form.telefone)) throw new Error('Informe um telefone com DDD ou código do país.');
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) throw new Error('Confira o email informado.');
  const budget = Number(form.orcamento.replace(/\D/g, '')) / 100;
  if (!Number.isFinite(budget) || budget > 99999999999999) throw new Error('Confira o orçamento informado.');
  return {
    nome: form.nome.trim(), telefone: form.telefone.trim(), email: form.email.trim(),
    origem: form.origem, visibilidade: form.visibilidade, permitir_match: true,
    perfil_interesse: {
      tipos: form.tipo ? [form.tipo] : [], finalidade: form.finalidade ? [form.finalidade] : [],
      orcamentoMax: budget, orcamentoMin: 0, cidade: form.cidade.trim(), estado: '',
      bairros: form.bairros.split(',').map(b => b.trim()).filter(Boolean), quartosMin: 0,
      vagasMin: 0, areaMin: 0, caracteristicas: [],
      prioridades: { localizacao: 5, preco: 5, tamanho: 3, lazer: 3, acabamento: 3 },
    },
  };
}
export function propertyPresentation(property: Record<string, any>): string {
  const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const details = [property.tipo, [property.bairro, property.cidade].filter(Boolean).join(', ')].filter(Boolean);
  if (Number(property.area_util) > 0) details.push(`${property.area_util} m²`);
  if (Number(property.quartos) > 0) details.push(`${property.quartos} quarto(s)`);
  if (Number(property.vagas) > 0) details.push(`${property.vagas} vaga(s)`);
  return ['Separei este imóvel para você:', property.titulo, ...details,
    Number(property.preco) > 0 ? `${property.finalidade === 'Aluguel' ? 'Aluguel: ' : 'Valor: '}${currency.format(property.preco)}` : 'Valor sob consulta',
    'Gostaria de saber mais ou agendar uma visita?'].filter(Boolean).join('\n');
}
