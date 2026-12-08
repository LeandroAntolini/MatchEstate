import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { supabase } from '../integrations/supabase/client';

interface ConstructionCompanyOption {
  id: string;
  nome: string;
  created_by: string;
  agency_id: string | null;
  visibilidade: 'Privado' | 'Agencia';
}

export function ConstructionCompanySelect({
  userId, agencyId, visibility, value, onChange,
}: {
  userId?: string;
  agencyId?: string;
  visibility: 'Privado' | 'Agencia';
  value: string;
  onChange: (id: string) => void;
}) {
  const companies = useQuery({
    queryKey: ['construction_companies_for_property', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('construction_companies')
        .select('id,nome,created_by,agency_id,visibilidade')
        .order('nome')
        .returns<ConstructionCompanyOption[]>();
      if (error) throw error;
      return data;
    },
    enabled: !!userId,
  });

  const options = (companies.data ?? []).filter(company => visibility === 'Agencia'
    ? company.visibilidade === 'Agencia' && company.agency_id === agencyId
    : company.visibilidade === 'Privado' && company.created_by === userId);

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-bold text-gray-400 uppercase" htmlFor="property-construction-company">Construtora / incorporadora (opcional)</label>
      <select
        id="property-construction-company"
        value={value}
        onChange={event => onChange(event.target.value)}
        disabled={companies.isLoading || !!companies.error || !userId}
        className="w-full px-5 py-3 bg-gray-50 border-none rounded-xl text-sm font-medium disabled:opacity-60"
      >
        <option value="">Sem construtora vinculada</option>
        {options.map(company => <option key={company.id} value={company.id}>{company.nome}</option>)}
      </select>
      {companies.isLoading ? (
        <p role="status" className="text-[11px] text-gray-500">Carregando lista de construtoras...</p>
      ) : companies.error ? (
        <p role="alert" className="text-xs text-rose-700">Não foi possível carregar a lista de construtoras.</p>
      ) : options.length ? (
        <p className="text-[11px] text-gray-500">Lista correspondente à privacidade deste imóvel.</p>
      ) : (
        <p className="text-[11px] text-gray-500">Ainda sem construtoras nesta lista. <Link className="text-secondary underline" to="/construtoras">Cadastrar construtora e materiais</Link>.</p>
      )}
    </div>
  );
}
