export type ImportKind = 'clientes' | 'imoveis';
export type ImportField = { key: string; label: string; required: boolean; aliases: string[] };

export const IMPORT_FIELDS: Record<ImportKind, ImportField[]> = {
  clientes: [
    { key: 'nome', label: 'Nome', required: true, aliases: ['nome', 'name', 'cliente', 'nome do cliente'] },
    { key: 'telefone', label: 'WhatsApp', required: true, aliases: ['whatsapp', 'telefone', 'celular', 'phone', 'telefone whatsapp'] },
    { key: 'email', label: 'E-mail', required: false, aliases: ['email', 'e mail', 'e-mail', 'correio eletrônico'] },
    { key: 'origem', label: 'Origem', required: false, aliases: ['origem', 'source', 'fonte'] },
    { key: 'interesse', label: 'Interesse', required: false, aliases: ['interesse', 'o que procura', 'imovel de interesse', 'descrição', 'descricao'] },
    { key: 'bairros', label: 'Bairros', required: false, aliases: ['bairros', 'bairro', 'neighborhood', 'neighborhoods'] },
    { key: 'faixa_preco', label: 'Faixa de preço', required: false, aliases: ['faixa de preco', 'faixa_preco', 'orcamento', 'orçamento', 'budget'] },
  ],
  imoveis: [
    { key: 'titulo', label: 'Título', required: true, aliases: ['titulo', 'título', 'title', 'nome do imovel', 'nome do imóvel'] },
    { key: 'tipo', label: 'Tipo', required: true, aliases: ['tipo', 'tipo de imovel', 'tipo de imóvel', 'property type'] },
    { key: 'bairro', label: 'Bairro', required: true, aliases: ['bairro', 'neighborhood'] },
    { key: 'cidade', label: 'Cidade', required: true, aliases: ['cidade', 'city'] },
    { key: 'preco', label: 'Preço', required: true, aliases: ['preco', 'preço', 'valor', 'price'] },
    { key: 'quartos', label: 'Quartos', required: false, aliases: ['quartos', 'dormitorios', 'dormitórios', 'bedrooms'] },
    { key: 'vagas', label: 'Vagas', required: false, aliases: ['vagas', 'garagem', 'parking'] },
    { key: 'area', label: 'Área (m²)', required: false, aliases: ['area', 'área', 'area util', 'área útil', 'metragem', 'm2', 'm²', 'área (m²)', 'area (m2)'] },
    { key: 'descricao', label: 'Descrição', required: false, aliases: ['descricao', 'descrição', 'observacoes', 'observações', 'description'] },
  ],
};

export const CLIENT_ORIGINS = ['Direto','Instagram','Facebook','Google','Indicação','Portal','Imobiliária','WhatsApp','LandingPage','Placa','TikTok'];
export const PROPERTY_TYPES = ['Apartamento','Casa','Cobertura','Terreno','Comercial','Galpão','Flat'];

export function normalizeHeader(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function suggestColumnMapping(kind: ImportKind, headers: string[]) {
  return Object.fromEntries(IMPORT_FIELDS[kind].map(field => {
    const found = headers.find(header => field.aliases.some(alias => normalizeHeader(alias) === normalizeHeader(header)));
    return [field.key, found ?? ''];
  })) as Record<string, string>;
}

export function mappedText(row: Record<string, unknown>, mapping: Record<string, string>, key: string) {
  const column = mapping[key];
  return column ? String(row[column] ?? '').trim() : '';
}

export function parseBrazilianNumber(value: string): number | null {
  let text = value.trim().replace(/[^\d,.-]/g, '');
  if (!text) return null;
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  const result = Number(text);
  return Number.isFinite(result) ? result : null;
}

export function parsePriceRange(value: string): { min: number; max: number } | null {
  if (!value.trim()) return { min: 0, max: 0 };
  const tokens = value.match(/\d[\d.\s]*(?:,\d{1,2})?/g) ?? [];
  const numbers = tokens.map(token => parseBrazilianNumber(token)).filter((item): item is number => item !== null);
  if (!numbers.length) return null;
  if (numbers.some(number => number < 0 || number > 99999999999999)) return null;
  const hint = normalizeHeader(value);
  if (numbers.length >= 2) return { min: Math.min(numbers[0], numbers[1]), max: Math.max(numbers[0], numbers[1]) };
  if (/\b(ate|até|maximo|maximo|no maximo)\b/.test(hint)) return { min: 0, max: numbers[0] };
  if (/\b(a partir|acima|minimo|no minimo)\b/.test(hint)) return { min: numbers[0], max: 0 };
  return { min: 0, max: numbers[0] };
}

export function normalizeWhatsAppDigits(value: string) {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) digits = digits.slice(2);
  return digits;
}

export function normalizeImportWhatsApp(value: string): string | null {
  const input = value.trim();
  if (!/^[+\d()\s.-]+$/.test(input)) return null;
  let digits = input.replace(/\D/g, '');
  if (input.startsWith('00')) digits = digits.slice(2);
  if (input.startsWith('+') || input.startsWith('00')) return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
  if (/^[1-9]{2}\d{8,9}$/.test(digits)) return `55${digits}`;
  if (/^55[1-9]{2}\d{8,9}$/.test(digits)) return digits;
  return null;
}
