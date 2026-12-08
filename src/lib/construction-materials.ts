export interface ConstructionMaterial { titulo: string; url: string }
export interface ConstructionCompanyForm { nome: string; observacoes: string; materiais: ConstructionMaterial[] }
export interface ConstructionDirectoryEntry extends ConstructionCompanyForm {
  id: string; created_by: string; agency_id: string | null; visibilidade: 'Privado' | 'Agencia';
  version: number; created_at: string; updated_at: string;
}
export const MAX_CONSTRUCTION_MATERIALS = 30;

export function normalizeMaterialUrl(input: string) {
  try {
    const url = new URL(input.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048) throw new Error();
    return url.href;
  } catch { throw new Error('Use um link HTTPS válido, sem usuário ou senha no endereço.'); }
}
export function prepareConstructionCompany(form: ConstructionCompanyForm): ConstructionCompanyForm {
  const nome = form.nome.trim(), observacoes = form.observacoes.trim();
  if (!nome || nome.length > 160) throw new Error('Informe o nome da construtora, com até 160 caracteres.');
  if (observacoes.length > 3000) throw new Error('As observações devem ter até 3.000 caracteres.');
  if (form.materiais.length > MAX_CONSTRUCTION_MATERIALS) throw new Error('Limite de 30 links por construtora.');
  const materiais = form.materiais.map(material => {
    const titulo = material.titulo.trim();
    if (!titulo || titulo.length > 160) throw new Error('Dê um nome a cada material ou empreendimento, com até 160 caracteres.');
    return { titulo, url: normalizeMaterialUrl(material.url) };
  });
  return { nome, observacoes, materiais };
}
function searchText(value: string) { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR'); }
export function matchesConstructionSearch(company: Pick<ConstructionCompanyForm, 'nome' | 'materiais'>, query: string) {
  return searchText([company.nome, ...company.materiais.map(material => material.titulo)].join(' ')).includes(searchText(query.trim()));
}
