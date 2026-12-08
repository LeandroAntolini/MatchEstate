import { useState } from 'react';
import { Landmark, Plus, Search, ExternalLink, FileText, Edit2, Trash2, Loader2, Lock, Building2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { supabase } from '../integrations/supabase/client';
import { useAppStore } from '../store';
import { ConstructionCompanyEditor } from '../components/ConstructionCompanyEditor';
import { matchesConstructionSearch } from '../lib/construction-materials';
import type { ConstructionDirectoryEntry, ConstructionCompanyForm } from '../lib/construction-materials';
import { saveConstructionCompany, deleteConstructionCompany } from '../lib/construction-directory';

export default function Construtoras() {
  const user = useAppStore(state => state.user);
  const cache = useQueryClient();
  const canUseAgency = !!user?.agencyId && ['Dono', 'Colaborador'].includes(user.role);
  const [scope, setScope] = useState<'Privado' | 'Agencia'>(canUseAgency ? 'Agencia' : 'Privado');
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<{ entry?: ConstructionDirectoryEntry } | null>(null);
  const queryKey = ['construction_companies', user?.id];
  const companies = useQuery({
    queryKey,
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('construction_companies').select('*').order('nome').returns<ConstructionDirectoryEntry[]>();
      if (error) throw error;
      return data;
    },
  });
  const save = useMutation({
    mutationFn: ({ form, scope: selectedScope }: { form: ConstructionCompanyForm; scope: 'Privado' | 'Agencia' }) =>
      saveConstructionCompany({ entry: editor?.entry, form, scope: selectedScope, agencyId: user?.agencyId }),
    onSuccess: async entry => {
      setScope(entry.visibilidade);
      setEditor(null);
      await cache.invalidateQueries({ queryKey });
      toast.success('Construtora salva.');
    },
    onError: () => { void cache.invalidateQueries({ queryKey }); },
  });
  const remove = useMutation({
    mutationFn: deleteConstructionCompany,
    onSuccess: async () => { await cache.invalidateQueries({ queryKey }); toast.success('Cadastro e links removidos da lista.'); },
    onError: (error: Error) => { toast.error(error.message); void cache.invalidateQueries({ queryKey }); },
  });
  const activeScope = canUseAgency ? scope : 'Privado';
  const inScope = (companies.data ?? []).filter(company => company.visibilidade === activeScope);
  const filtered = inScope.filter(company => matchesConstructionSearch(company, search));
  const openEditor = (entry?: ConstructionDirectoryEntry) => { save.reset(); setEditor({ entry }); };

  return <div className="max-w-6xl space-y-6">
    <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
      <div><h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900"><Landmark className="text-secondary" aria-hidden="true" /> Construtoras</h1>
        <p className="mt-2 text-sm text-gray-600">Encontre os materiais de divulgação, drives e tabelas dos empreendimentos em um só lugar.</p></div>
      <button onClick={() => openEditor()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-secondary px-4 py-2 font-semibold text-white shrink-0"><Plus size={18} /> Nova construtora</button>
    </header>
    <div className="flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
      <div role="group" aria-label="Lista de construtoras" className="inline-flex self-start rounded-lg border border-gray-200 bg-white p-1 gap-1">
        <button aria-pressed={activeScope === 'Privado'} onClick={() => setScope('Privado')} className={'inline-flex items-center gap-2 px-3 py-2 rounded-md text-sm font-semibold ' + (activeScope === 'Privado' ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50')}><Lock size={15} /> Minha lista</button>
        {canUseAgency && <button aria-pressed={activeScope === 'Agencia'} onClick={() => setScope('Agencia')} className={'inline-flex items-center gap-2 px-3 py-2 rounded-md text-sm font-semibold ' + (activeScope === 'Agencia' ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50')}><Building2 size={15} /> Da imobiliária</button>}
      </div>
      <div className="relative sm:w-80"><label htmlFor="construction-search" className="sr-only">Buscar construtora ou empreendimento</label><Search size={17} className="absolute left-3 top-3 text-gray-400" aria-hidden="true" />
        <input id="construction-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Construtora ou empreendimento..." className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-secondary" /></div>
    </div>
    <p className="text-sm text-gray-500">{activeScope === 'Agencia' ? 'Lista compartilhada com a equipe interna da imobiliária. A autora do cadastro e a proprietária podem editar.' : 'Seus cadastros pessoais, visíveis somente para você.'}</p>
    {companies.isLoading ? <div role="status" className="py-16 flex justify-center gap-2 text-gray-500"><Loader2 className="animate-spin" size={20} /> Carregando construtoras...</div>
      : companies.error ? <div role="alert" className="p-6 rounded-xl bg-white border border-red-200 space-y-3"><p>Não foi possível carregar as construtoras.</p><button className="underline font-semibold" onClick={() => void companies.refetch()}>Tentar novamente</button></div>
      : filtered.length === 0 ? <section className="rounded-xl bg-white border border-gray-200 px-6 py-12 text-center space-y-3"><Landmark className="mx-auto text-gray-400" size={32} aria-hidden="true" />
        <h2 className="font-semibold text-lg">{search.trim() ? 'Nenhuma construtora ou material encontrado' : 'Sua lista ainda está vazia'}</h2>
        <p className="text-sm text-gray-600">{search.trim() ? 'Tente buscar pelo nome da construtora, empreendimento ou material.' : 'Cadastre as construtoras com as quais você trabalha e adicione os links que elas fornecem.'}</p>
      </section>
      : <div className="space-y-4">{filtered.map(company => {
        const canManage = company.created_by === user?.id || (company.visibilidade === 'Agencia' && user?.role === 'Dono' && company.agency_id === user.agencyId);
        return <article key={company.id} className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6 space-y-4">
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0"><h2 className="text-lg font-bold text-gray-900 break-words">{company.nome}</h2><p className="text-xs text-gray-500 mt-1">{company.materiais.length} {company.materiais.length === 1 ? 'link cadastrado' : 'links cadastrados'}</p></div>
            {canManage && <div className="flex gap-1 shrink-0">
              <button aria-label={'Editar ' + company.nome} title="Editar construtora" disabled={remove.isPending} onClick={() => openEditor(company)} className="p-2 rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-50"><Edit2 size={18} /></button>
              <button aria-label={'Excluir ' + company.nome} title="Excluir cadastro da lista" disabled={remove.isPending} onClick={() => {
                if (window.confirm('Excluir o cadastro de ' + company.nome + ' e seus links desta lista? Os arquivos de origem e os imóveis do CRM serão preservados.')) remove.mutate(company);
              }} className="p-2 rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 size={18} /></button>
            </div>}
          </header>
          {company.observacoes && <p className="text-sm text-gray-600 whitespace-pre-wrap break-words">{company.observacoes}</p>}
          {company.materiais.length ? <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">{company.materiais.map((material, index) => <li key={index}>
            <a href={material.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-lg border border-gray-200 px-4 py-3 hover:bg-gray-50 hover:border-secondary/40 focus:outline-none focus:ring-2 focus:ring-secondary">
              <FileText size={19} className="shrink-0 text-secondary" aria-hidden="true" /><span className="min-w-0 flex-1"><span className="block font-medium text-sm break-words">{material.titulo}</span><span className="block text-xs text-gray-500 mt-1">Abrir material em nova aba</span></span><ExternalLink size={16} className="shrink-0 text-gray-500" aria-hidden="true" />
            </a>
          </li>)}</ul> : <p className="text-sm text-gray-500">Nenhum material cadastrado ainda.{canManage ? ' Use Editar para adicionar os links.' : ''}</p>}
        </article>;
      })}</div>}
    {editor && <ConstructionCompanyEditor key={editor.entry?.id ?? 'new'} entry={editor.entry} initialScope={activeScope} canUseAgency={canUseAgency} saving={save.isPending} error={save.error?.message}
      onDismiss={() => { if (!save.isPending) setEditor(null); }} onSave={(form, selectedScope) => save.mutate({ form, scope: selectedScope })} />}
  </div>;
}
