import { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import readXlsxFile from 'read-excel-file/browser';
import { CheckCircle2, FileSpreadsheet, Loader2, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../integrations/supabase/client';
import { formatCount } from '../lib/utils';
import { CLIENT_ORIGINS, IMPORT_FIELDS, PROPERTY_TYPES, mappedText, normalizeHeader, normalizeImportWhatsApp, normalizeWhatsAppDigits, parseBrazilianNumber, parsePriceRange, suggestColumnMapping, type ImportKind } from '../lib/data-import';

type ImportRow = { line: number; data: Record<string, unknown>; error: string | null; duplicate: boolean };
type ImportError = { line: number; message: string };
type Props = { kind: ImportKind; visibility: 'Privado' | 'Agencia'; onClose: () => void };

function canonicalValue(value: string, choices: string[]) {
  return choices.find(choice => normalizeHeader(choice) === normalizeHeader(value)) ?? null;
}

function priceLabel(value: number) {
  return `R$ ${value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`;
}

function numberField(value: string, fieldLabel: string, integer: boolean) {
  if (!value) return { value: 0, error: null as string | null };
  const number = parseBrazilianNumber(value);
  if (number === null || number < 0 || (integer && !Number.isInteger(number))) return { value: 0, error: `${fieldLabel} inválido.` };
  return { value: number, error: null as string | null };
}

function buildPreview(kind: ImportKind, rows: Record<string, string>[], mapping: Record<string, string>, existingPhones: Set<string>): ImportRow[] {
  const seenPhones = new Set<string>();
  return rows.map((row, index) => {
    const line = index + 2;
    const errors: string[] = [];
    if (kind === 'clientes') {
      const nome = mappedText(row, mapping, 'nome');
      const rawPhone = mappedText(row, mapping, 'telefone');
      const phone = normalizeImportWhatsApp(rawPhone);
      const email = mappedText(row, mapping, 'email').toLowerCase();
      const rawOrigin = mappedText(row, mapping, 'origem') || 'Direto';
      const origem = canonicalValue(rawOrigin, CLIENT_ORIGINS);
      const interesse = mappedText(row, mapping, 'interesse');
      const bairros = mappedText(row, mapping, 'bairros').split(/[,;|]/).map(value => value.trim()).filter(Boolean);
      const faixa = parsePriceRange(mappedText(row, mapping, 'faixa_preco'));
      if (!nome || nome.length > 160) errors.push('Nome obrigatório (até 160 caracteres).');
      if (!phone) errors.push('WhatsApp inválido: informe número com DDD.');
      if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)) errors.push('E-mail inválido.');
      if (!origem) errors.push(`Origem desconhecida: ${rawOrigin}.`);
      if (interesse.length > 2000) errors.push('Interesse excede 2.000 caracteres.');
      if (bairros.length > 30 || bairros.some(value => value.length > 100)) errors.push('Confira a lista de bairros (máximo 30).');
      if (!faixa) errors.push('Faixa de preço inválida. Use um valor, “até X” ou “X - Y”.');
      let duplicate = false;
      if (phone && !errors.length) {
        const localDigits = normalizeWhatsAppDigits(phone);
        duplicate = existingPhones.has(localDigits) || seenPhones.has(localDigits);
        seenPhones.add(localDigits);
      }
      return { line, error: errors.join(' ') || null, duplicate, data: { nome, telefone: phone, email, origem, interesse, bairros, orcamentoMin: faixa?.min ?? 0, orcamentoMax: faixa?.max ?? 0 } };
    }

    const titulo = mappedText(row, mapping, 'titulo');
    const rawType = mappedText(row, mapping, 'tipo');
    const tipo = canonicalValue(rawType, PROPERTY_TYPES);
    const bairro = mappedText(row, mapping, 'bairro');
    const cidade = mappedText(row, mapping, 'cidade');
    const preco = parseBrazilianNumber(mappedText(row, mapping, 'preco'));
    const quartos = numberField(mappedText(row, mapping, 'quartos'), 'Quartos', true);
    const vagas = numberField(mappedText(row, mapping, 'vagas'), 'Vagas', true);
    const area = numberField(mappedText(row, mapping, 'area'), 'Área', false);
    const descricao = mappedText(row, mapping, 'descricao');
    if (!titulo || titulo.length > 200) errors.push('Título obrigatório (até 200 caracteres).');
    if (!tipo) errors.push(`Tipo de imóvel desconhecido: ${rawType}.`);
    if (!bairro) errors.push('Bairro obrigatório.');
    if (!cidade) errors.push('Cidade obrigatória.');
    if (preco === null || preco <= 0 || preco > 99999999999999) errors.push('Preço inválido: informe um valor maior que zero.');
    if (quartos.error) errors.push(quartos.error);
    if (vagas.error) errors.push(vagas.error);
    if (area.error) errors.push(area.error);
    if (descricao.length > 10000) errors.push('Descrição excede 10.000 caracteres.');
    return { line, error: errors.join(' ') || null, duplicate: false, data: { titulo, tipo, bairro, cidade, preco: preco ?? 0, quartos: quartos.value, vagas: vagas.value, area: area.value, descricao } };
  });
}

export function DataImportWizard({ kind, visibility, onClose }: Props) {
  const cache = useQueryClient();
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState('');
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [existingPhones, setExistingPhones] = useState<Set<string>>(new Set());
  const [isCheckingPhones, setIsCheckingPhones] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [result, setResult] = useState<{ created: number; duplicates: number; errors: ImportError[] } | null>(null);
  const preview = useMemo(() => buildPreview(kind, rows, mapping, existingPhones), [kind, rows, mapping, existingPhones]);
  const fields = IMPORT_FIELDS[kind];
  const validRows = preview.filter(row => !row.error && !row.duplicate);
  const duplicateCount = preview.filter(row => row.duplicate).length;
  const errorRows = preview.filter(row => row.error);
  const missingRequired = fields.filter(field => field.required && !mapping[field.key]);

  useEffect(() => {
    if (kind !== 'clientes' || rows.length === 0) return;
    let active = true;
    setIsCheckingPhones(true);
    void (async () => {
      try {
        const { data, error } = await supabase.from('clients').select('telefone');
        if (!active) return;
        if (error) setParseWarnings(current => [...current, 'A prévia de duplicados não carregou; o CRM ainda verificará cada WhatsApp de forma segura ao importar.']);
        else setExistingPhones(new Set((data ?? []).map(client => normalizeWhatsAppDigits(client.telefone ?? '')).filter(phone => phone.length >= 10)));
      } catch {
        if (active) setParseWarnings(current => [...current, 'A prévia de duplicados não carregou; o CRM ainda verificará cada WhatsApp de forma segura ao importar.']);
      } finally {
        if (active) setIsCheckingPhones(false);
      }
    })();
    return () => { active = false; };
  }, [kind, rows]);

  function changeMapping(key: string, column: string) {
    setMapping(current => ({ ...current, [key]: column }));
    setResult(null);
  }

  function handleFile(file?: File) {
    if (!file) return;
    setParseError(''); setParseWarnings([]); setResult(null); setRows([]); setHeaders([]); setIsCheckingPhones(false);
    setExistingPhones(new Set()); setFileName(file.name);
    if (/\.xlsx$/i.test(file.name)) {
      void readXlsxFile(file).then(sheet => {
        const [firstSheet] = sheet;
        const [headerRow, ...dataRows] = firstSheet?.data ?? [];
        const columns = (headerRow ?? []).map((value, index) => String(value ?? '').trim() || `Coluna ${index + 1}`);
        const nonEmptyRows = dataRows.filter(row => row.some(value => String(value ?? '').trim() !== ''));
        if (!columns.length) { setParseError('Não encontrei o cabeçalho. Use o modelo para conferir as colunas.'); return; }
        if (!nonEmptyRows.length) { setParseError('O arquivo não contém linhas para importar.'); return; }
        setHeaders(columns);
        setRows(nonEmptyRows.map(row => Object.fromEntries(columns.map((column, index) => {
          const value = row[index];
          return [column, value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').trim()];
        }))));
        setMapping(suggestColumnMapping(kind, columns));
      }).catch(() => setParseError('Não foi possível ler este XLSX. Salve como .xlsx padrão e tente novamente.'));
      return;
    }
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      complete: parsed => {
        const columns = parsed.meta.fields ?? [];
        if (!columns.length) { setParseError('Não encontrei o cabeçalho. Use o modelo CSV para conferir as colunas.'); return; }
        if (!parsed.data.length) { setParseError('O arquivo não contém linhas para importar.'); return; }
        setHeaders(columns);
        setRows(parsed.data.map(item => Object.fromEntries(Object.entries(item).map(([key, value]) => [key, String(value ?? '').trim()]))));
        setMapping(suggestColumnMapping(kind, columns));
        setParseWarnings(parsed.errors.slice(0, 5).map(error => `Linha ${Number(error.row ?? 0) + 2}: ${error.message}`));
      },
      error: error => setParseError(`Não foi possível ler o CSV: ${error.message}`),
    });
  }

  async function importRows() {
    if (isImporting || !validRows.length || missingRequired.length) return;
    setIsImporting(true);
    setResult(null);
    let created = 0;
    let duplicates = duplicateCount;
    const errors: ImportError[] = errorRows.map(row => ({ line: row.line, message: row.error! }));
    try {
      for (const row of validRows) {
        try {
          if (kind === 'clientes') {
            const item = row.data as { nome: string; telefone: string; email: string; origem: string; interesse: string; bairros: string[]; orcamentoMin: number; orcamentoMax: number };
            const { data, error } = await supabase.rpc('import_client_row', {
              p_nome: item.nome, p_telefone: item.telefone, p_email: item.email, p_origem: item.origem,
              p_interesse: item.interesse, p_bairros: item.bairros,
              p_orcamento_min: item.orcamentoMin, p_orcamento_max: item.orcamentoMax, p_visibilidade: visibility,
            });
            if (error) throw error;
            const response = Array.isArray(data) ? data[0] : data;
            if (response?.duplicate_id) duplicates++;
            else if (response?.client_id) created++;
            else throw new Error('O CRM não confirmou a criação do cliente.');
          } else {
            const item = row.data as { titulo: string; tipo: string; bairro: string; cidade: string; preco: number; quartos: number; vagas: number; area: number; descricao: string };
            const { error } = await supabase.from('properties').insert({
              titulo: item.titulo, tipo: item.tipo, bairro: item.bairro, cidade: item.cidade,
              preco: item.preco, quartos: item.quartos, vagas: item.vagas, area_util: item.area,
              descricao: item.descricao, endereco: '', estado: '', finalidade: 'Venda', origem: 'Interno',
              status: 'Disponível', visibilidade: visibility, permitir_match: true,
            });
            if (error) throw error;
            created++;
          }
        } catch (error) {
          errors.push({ line: row.line, message: error instanceof Error ? error.message : 'Não foi possível importar esta linha.' });
        }
      }
      const summary = { created, duplicates, errors: errors.sort((a, b) => a.line - b.line) };
      setResult(summary);
      if (created) {
        await cache.invalidateQueries();
      }
      toast.success(`${created} ${kind === 'clientes' ? 'cliente(s)' : 'imóvel(is)'} importado(s). ${duplicates} duplicado(s) ignorado(s).`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'A importação não foi concluída.');
    } finally { setIsImporting(false); }
  }

  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3 sm:p-6" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !isImporting) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="import-title" className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <header className="flex items-start justify-between gap-4 border-b p-5 sm:p-6"><div><h2 id="import-title" className="text-lg font-bold text-gray-900">Importar {kind === 'clientes' ? 'clientes' : 'imóveis'}</h2><p className="mt-1 text-sm text-gray-500">Mapeie as colunas, confira a prévia e importe somente os registros válidos.</p></div><button type="button" aria-label="Fechar importação" disabled={isImporting} onClick={onClose} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50"><X size={20} /></button></header>
      <div className="space-y-5 overflow-y-auto p-5 sm:p-6">
        <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-5 text-center hover:border-secondary/50">
          <Upload className="text-secondary" size={22} /><span className="text-sm font-semibold text-gray-800">{fileName || 'Escolha um arquivo CSV, TSV ou XLSX'}</span><span className="text-xs text-gray-500">O arquivo é lido no navegador; confira o mapeamento e a prévia antes de importar.</span>
          <input className="sr-only" type="file" accept=".csv,.tsv,.xlsx,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={event => { handleFile(event.target.files?.[0]); event.currentTarget.value = ''; }} />
        </label>
        {parseError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{parseError}</p>}
        {parseWarnings.map((warning, index) => <p key={index} className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">{warning}</p>)}
        {!!headers.length && <>
          <section className="space-y-3"><div className="flex items-center justify-between gap-3"><h3 className="font-semibold text-gray-900">Mapeamento de colunas</h3><span className="text-xs text-gray-500">{rows.length} linha(s) encontradas</span></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map(field => <label key={field.key} className="text-xs font-semibold text-gray-700">{field.label}{field.required && <span className="text-red-600"> *</span>}<select value={mapping[field.key] ?? ''} onChange={event => changeMapping(field.key, event.target.value)} className="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal"><option value="">Não importar</option>{headers.map(header => <option key={header} value={header}>{header}</option>)}</select></label>)}
          </div>{missingRequired.length > 0 && <p role="alert" className="text-xs text-rose-700">Mapeie as colunas obrigatórias: {missingRequired.map(field => field.label).join(', ')}.</p>}</section>
          {kind === 'clientes' && isCheckingPhones && <p role="status" className="flex items-center gap-2 text-xs text-gray-500"><Loader2 size={15} className="animate-spin" /> Conferindo WhatsApps já cadastrados...</p>}
          <section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-gray-900">Prévia (primeiras 8 linhas)</h3><div className="flex gap-3 text-xs"><span className="text-emerald-700">{validRows.length} prontas</span><span className="text-amber-700">{duplicateCount} duplicadas</span><span className="text-rose-700">{errorRows.length} com erro</span></div></div>
            <div className="max-h-64 space-y-2 overflow-y-auto">{preview.slice(0, 8).map(row => <article key={row.line} className={`rounded-lg border p-3 text-xs ${row.error ? 'border-rose-200 bg-rose-50' : row.duplicate ? 'border-amber-200 bg-amber-50' : 'border-emerald-100 bg-emerald-50/40'}`}>
              <div className="flex items-start gap-2"><span className="shrink-0 font-bold text-gray-500">Linha {row.line}</span><div className="min-w-0 flex-1 break-words text-gray-700">{kind === 'clientes' ? <p className="space-y-0.5"><span className="block">{String(row.data.nome || 'Sem nome')} · {String(row.data.telefone || 'Sem WhatsApp')} · {String(row.data.email || 'Sem e-mail')} · Origem: {String(row.data.origem || 'Direto')}</span><span className="block">Interesse: {String(row.data.interesse || 'Não informado')} · Bairros: {Array.isArray(row.data.bairros) ? row.data.bairros.join(', ') || 'Não informados' : 'Não informados'}</span>{Number(row.data.orcamentoMin) > 0 || Number(row.data.orcamentoMax) > 0 ? <span className="block">Faixa: {Number(row.data.orcamentoMin) > 0 ? priceLabel(Number(row.data.orcamentoMin)) : 'sem mínimo'} — {Number(row.data.orcamentoMax) > 0 ? priceLabel(Number(row.data.orcamentoMax)) : 'sem máximo'}</span> : null}</p> : <p><span className="block">{String(row.data.titulo || 'Sem título')} · {String(row.data.tipo || 'Sem tipo')} · {String(row.data.bairro || 'Sem bairro')}, {String(row.data.cidade || 'Sem cidade')} · {Number(row.data.preco) ? priceLabel(Number(row.data.preco)) : 'Sem preço'}</span><span className="block">{formatCount(Number(row.data.quartos), 'quarto')} · {formatCount(Number(row.data.vagas), 'vaga')} · {Number(row.data.area)} m² · {String(row.data.descricao || 'Sem descrição')}</span></p>}</div><span className={`shrink-0 font-bold ${row.error ? 'text-rose-700' : row.duplicate ? 'text-amber-800' : 'text-emerald-700'}`}>{row.error ? 'Erro' : row.duplicate ? 'Ignorar' : 'OK'}</span></div>
              {row.error && <p className="mt-1 pl-12 text-rose-800">{row.error}</p>}{row.duplicate && <p className="mt-1 pl-12 text-amber-800">WhatsApp já cadastrado ou repetido neste arquivo; será ignorado.</p>}
            </article>)}</div>
            <p className="text-[11px] text-gray-500">{kind === 'clientes' ? 'Clientes repetidos pelo WhatsApp são ignorados. Cadastros existentes nunca são alterados.' : 'Imóveis são sempre adicionados como novos; esta importação não altera cadastros existentes.'}</p>
          </section>
          {errorRows.length > 0 && <section aria-label="Linhas inválidas" className="rounded-lg border border-rose-200 bg-rose-50 p-3"><h4 className="text-xs font-bold text-rose-900">Linhas com erro (serão ignoradas)</h4><ul className="mt-2 max-h-36 space-y-1 overflow-y-auto text-xs text-rose-800">{errorRows.map(row => <li key={row.line}><strong>Linha {row.line}:</strong> {row.error}</li>)}</ul></section>}
        </>}
        {result && <section aria-live="polite" className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4"><h3 className="flex items-center gap-2 font-bold text-gray-900"><CheckCircle2 className="text-emerald-600" size={18} /> Relatório da importação</h3><div className="flex flex-wrap gap-4 text-sm"><span className="text-emerald-700">Criados: <strong>{result.created}</strong></span>{kind === 'clientes' && <span className="text-amber-800">Duplicados ignorados: <strong>{result.duplicates}</strong></span>}<span className="text-rose-700">Erros: <strong>{result.errors.length}</strong></span></div>{result.errors.length > 0 && <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-rose-800">{result.errors.map(item => <li key={`${item.line}-${item.message}`}><strong>Linha {item.line}:</strong> {item.message}</li>)}</ul>}</section>}
      </div>
      <footer className="flex flex-col-reverse gap-2 border-t bg-gray-50 p-4 sm:flex-row sm:justify-end sm:p-5"><button type="button" disabled={isImporting} onClick={onClose} className="min-h-10 rounded-lg border bg-white px-4 text-sm font-semibold disabled:opacity-50">{result ? 'Fechar' : 'Cancelar'}</button><button type="button" disabled={isImporting || !!result || !validRows.length || missingRequired.length > 0 || (kind === 'clientes' && isCheckingPhones)} onClick={() => void importRows()} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-secondary px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{isImporting ? <><Loader2 size={16} className="animate-spin" /> Importando...</> : <><FileSpreadsheet size={16} /> Importar {validRows.length} válido(s)</>}</button></footer>
    </section>
  </div>;
}
