import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { supabase } from '../integrations/supabase/client';
import { useAppStore } from '../store';

export function RecordSharing({ kind, record }: { kind: 'client' | 'property'; record: { id: string; agency_id: string; corretor_id: string; visibilidade: string } }) {
  const user = useAppStore(state => state.user);
  const cache = useQueryClient();
  const canShare = record.visibilidade === 'Agencia' && user?.agencyId === record.agency_id
    && (record.corretor_id === user.id || user.role === 'Dono');
  const partners = useQuery({
    queryKey: ['share_partners', user?.id, record.agency_id], enabled: canShare,
    queryFn: async () => {
      const { data, error } = await supabase.from('agency_members').select('user_id, profiles:user_id(full_name)')
        .eq('agency_id', record.agency_id).eq('role', 'Parceiro');
      if (error) throw error;
      return data;
    },
  });
  const shares = useQuery({
    queryKey: ['record_shares', user?.id, kind, record.id], enabled: canShare,
    queryFn: async () => {
      const { data, error } = await supabase.from('resource_shares').select('user_id').eq(kind === 'client' ? 'client_id' : 'property_id', record.id);
      if (error) throw error;
      return data;
    },
  });
  const change = useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      const { error } = await supabase.rpc('share_record', { p_kind: kind, p_id: record.id, p_user_id: id, p_enabled: enabled });
      if (error) throw error;
    },
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['record_shares'] }); toast.success('Compartilhamento atualizado.'); },
    onError: () => toast.error('Não foi possível alterar o compartilhamento.'),
  });
  if (!canShare) return null;
  return <section className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
    <h2 className="font-semibold text-gray-900">Compartilhamento com parceiras</h2>
    <p className="text-sm text-gray-600">{kind === 'client' ? 'Libera leitura dos dados cadastrais e interesses deste cliente. Histórico de atendimento e documentos continuam restritos à equipe interna.' : 'Libera leitura dos dados e fotos deste imóvel.'}</p>
    {(partners.error || shares.error) ? <p role="alert" className="text-sm text-red-700">Não foi possível carregar os compartilhamentos. <button className="underline" onClick={() => { void partners.refetch(); void shares.refetch(); }}>Tentar novamente</button></p>
      : partners.isLoading || shares.isLoading ? <p role="status">Carregando...</p>
      : !partners.data?.length ? <p className="text-sm text-gray-500">Convide uma parceira em Minha imobiliária para liberar registros específicos.</p>
      : <ul className="space-y-2">{partners.data.map((partner: any) => <li key={partner.user_id}><label className="flex gap-3 items-center py-1">
        <input type="checkbox" disabled={change.isPending || shares.isFetching} checked={shares.data?.some(s => s.user_id === partner.user_id) ?? false}
          onChange={event => change.mutate({ id: partner.user_id, enabled: event.target.checked })} />
        {partner.profiles?.full_name || 'Parceira'}
      </label></li>)}</ul>}
  </section>;
}
