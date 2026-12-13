import { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../integrations/supabase/client';
import { useAppStore } from '../store';
import { VisitEditor, type VisitClient } from './VisitEditor';

type PropertyForVisit = { id: string; titulo: string; status: string; visibilidade: string; agency_id: string | null };

export function PropertyVisits({ property }: { property: PropertyForVisit }) {
  const user = useAppStore(state => state.user);
  const [selectedClient, setSelectedClient] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const clients = useQuery({
    queryKey: ['property_visit_clients', property.id, user?.id],
    enabled: !!user?.id && ['Disponível', 'Reservado'].includes(property.status),
    queryFn: async () => {
      let query = supabase.from('clients')
        .select('id,nome,telefone,visibilidade,agency_id,status,corretor_id')
        .neq('status', 'Inativo').order('nome');
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).filter(item => {
        if (item.visibilidade === 'Agencia') return property.visibilidade === 'Agencia' && item.agency_id === property.agency_id;
        return property.visibilidade === 'Agencia' || item.corretor_id === user!.id;
      }) as VisitClient[];
    },
  });
  const client = clients.data?.find(item => item.id === selectedClient);
  if (!['Disponível', 'Reservado'].includes(property.status)) return null;

  return <section aria-label="Agendar visita deste imóvel" className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm space-y-4">
    <div><h2 className="font-bold text-gray-900">Agendar visita</h2><p className="mt-1 text-xs text-gray-500">Escolha um cliente para marcar a visita a este imóvel.</p></div>
    {clients.error ? <div role="alert" className="text-sm text-red-700">Não foi possível carregar os clientes. <button onClick={() => void clients.refetch()} className="underline">Tentar novamente</button></div> : <div className="flex flex-col gap-3 sm:flex-row">
      <label className="sr-only" htmlFor="visit-client-for-property">Cliente</label>
      <select id="visit-client-for-property" value={selectedClient} onChange={event => setSelectedClient(event.target.value)} disabled={clients.isLoading || !clients.data?.length} className="min-h-11 flex-1 rounded-xl border border-gray-200 bg-white px-3 text-sm">
        <option value="">{clients.isLoading ? 'Carregando clientes…' : clients.data?.length ? 'Selecione um cliente' : 'Nenhum cliente disponível'}</option>
        {clients.data?.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
      </select>
      <button type="button" disabled={!client} onClick={() => setEditorOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-secondary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><CalendarPlus size={17} /> Marcar visita</button>
    </div>}
    {editorOpen && client && <VisitEditor client={client} fixedPropertyId={property.id} fixedPropertyTitle={property.titulo} onClose={() => setEditorOpen(false)} />}
  </section>;
}
