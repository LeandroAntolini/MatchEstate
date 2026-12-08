import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, X, Loader2 } from 'lucide-react';
import { MAX_CONSTRUCTION_MATERIALS } from '../lib/construction-materials';
import type { ConstructionCompanyForm, ConstructionDirectoryEntry } from '../lib/construction-materials';

const field = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-secondary';
export function ConstructionCompanyEditor({ entry, initialScope, canUseAgency, saving, error, onSave, onDismiss }: {
  entry?: ConstructionDirectoryEntry; initialScope: 'Privado' | 'Agencia'; canUseAgency: boolean; saving: boolean; error?: string;
  onSave: (form: ConstructionCompanyForm, scope: 'Privado' | 'Agencia') => void; onDismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [scope, setScope] = useState(entry?.visibilidade ?? initialScope);
  const [nome, setNome] = useState(entry?.nome ?? '');
  const [observacoes, setObservacoes] = useState(entry?.observacoes ?? '');
  const [materials, setMaterials] = useState(() => (entry?.materiais ?? []).map(material => ({ ...material, key: crypto.randomUUID() })));
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  function change(index: number, key: 'titulo' | 'url', value: string) {
    setMaterials(current => current.map((material, i) => i === index ? { ...material, [key]: value } : material));
  }
  return <dialog ref={dialog} aria-labelledby="company-editor-title" className="m-auto w-[calc(100%_-_2rem)] max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-white p-0 shadow-xl backdrop:bg-black/40"
    onCancel={event => { event.preventDefault(); if (!saving) onDismiss(); }}>
    <form onSubmit={event => { event.preventDefault(); onSave({ nome, observacoes, materiais: materials.map(({ titulo, url }) => ({ titulo, url })) }, scope); }} className="p-5 sm:p-7 space-y-5">
      <header className="flex items-center justify-between gap-4">
        <h2 id="company-editor-title" className="text-xl font-bold">{entry ? 'Editar construtora' : 'Nova construtora'}</h2>
        <button type="button" aria-label="Fechar cadastro" disabled={saving} onClick={onDismiss} className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-50"><X size={20} /></button>
      </header>
      <div><label htmlFor="company-name" className="block text-sm font-semibold mb-1">Nome da construtora</label>
        <input id="company-name" autoFocus required maxLength={160} value={nome} disabled={saving} onChange={event => setNome(event.target.value)} className={field} placeholder="Ex.: Construtora Horizonte" /></div>
      {!entry && canUseAgency ? <div><label htmlFor="company-scope" className="block text-sm font-semibold mb-1">Salvar em</label>
        <select id="company-scope" value={scope} disabled={saving} onChange={event => setScope(event.target.value as typeof scope)} className={field}>
          <option value="Privado">Minha lista — somente eu</option><option value="Agencia">Lista da imobiliária — equipe interna</option>
        </select></div> : <p className="text-sm text-gray-500">{scope === 'Agencia' ? 'Lista da imobiliária' : 'Minha lista pessoal'}</p>}
      <section aria-labelledby="company-materials-title" className="space-y-3">
        <h3 id="company-materials-title" className="font-semibold">Materiais e empreendimentos</h3>
        <p className="text-sm text-gray-500">Cole links de pastas do Google Drive, tabelas ou materiais de divulgação. Cada link abre no site de origem.</p>
        {materials.map((material, index) => <fieldset key={material.key} className="rounded-xl border border-gray-200 p-4 space-y-3">
          <legend className="px-1 text-sm font-medium">Material {index + 1}</legend>
          <div><label htmlFor={'material-title-' + material.key} className="block text-sm mb-1">Nome do material ou empreendimento</label>
            <input id={'material-title-' + material.key} required maxLength={160} value={material.titulo} disabled={saving} onChange={event => change(index, 'titulo', event.target.value)} className={field} placeholder="Residencial Vista — tabela de preços" /></div>
          <div><label htmlFor={'material-url-' + material.key} className="block text-sm mb-1">Link do Drive ou material</label>
            <input id={'material-url-' + material.key} type="url" inputMode="url" required maxLength={2048} value={material.url} disabled={saving} onChange={event => change(index, 'url', event.target.value)} className={field} placeholder="https://drive.google.com/..." /></div>
          <button type="button" disabled={saving} onClick={() => setMaterials(current => current.filter((_, i) => i !== index))} className="inline-flex items-center gap-2 text-sm text-red-700 py-1 disabled:opacity-50"><Trash2 size={15} /> Remover este link</button>
        </fieldset>)}
        <button type="button" disabled={saving || materials.length >= MAX_CONSTRUCTION_MATERIALS} onClick={() => setMaterials(current => [...current, { key: crypto.randomUUID(), titulo: '', url: '' }])}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"><Plus size={16} /> Adicionar link</button>
        <span className="ml-3 text-xs text-gray-500">{materials.length}/{MAX_CONSTRUCTION_MATERIALS} links</span>
      </section>
      <div><label htmlFor="company-notes" className="block text-sm font-semibold mb-1">Observações (opcional)</label>
        <textarea id="company-notes" rows={3} maxLength={3000} value={observacoes} disabled={saving} onChange={event => setObservacoes(event.target.value)} className={field} placeholder="Ex.: materiais enviados pelo setor comercial" /></div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <footer className="flex justify-end gap-3 pt-2">
        <button type="button" disabled={saving} onClick={onDismiss} className="px-4 py-2 rounded-lg border border-gray-300 disabled:opacity-50">Cancelar</button>
        <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-secondary px-4 py-2 font-semibold text-white disabled:opacity-50">{saving && <Loader2 size={16} className="animate-spin" />} Salvar construtora</button>
      </footer>
    </form>
  </dialog>;
}
