import { PrivateImage } from '../components/PrivateImage';
"use client";

import React, { useState, useMemo } from 'react';
import { 
  Building2, 
  Plus, 
  Search, 
  Filter, 
  LayoutGrid, 
  List as ListIcon,
  MapPin,
  BedDouble,
  Car,
  Maximize2,
  Zap,
  Share2,
  Edit2,
  Eye,
  Lock,
  Loader2,
  Building,
  User,
  Calendar,
  X,
  CheckSquare,
  Copy,
  Square
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cn, formatCurrency, formatDate } from '../lib/utils';
import { useAppStore } from '../store';
import toast from 'react-hot-toast';
import { availabilityConfirmation } from '../lib/property-availability';

export default function Imoveis() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, globalViewMode } = useAppStore();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchTerm, setSearchTerm] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<string[]>([]);
  const [cloning, setCloning] = useState(false);
  const [filters, setFilters] = useState({ bairro: '', precoMin: '', precoMax: '', quartosMin: '', tipo: '', finalidade: '', status: '', vistaMar: '' });

  const { data: properties = [], isLoading } = useQuery({
    queryKey: ['properties_list'],
    queryFn: async () => {
      // Busca imóveis excluindo os de origem 'Construtora'
      const { data: propertiesData, error: propertiesError } = await supabase
        .from('properties')
        .select('*')
        .neq('origem', 'Construtora') // Filtro crucial: remove empreendimentos de construtoras
        .order('data_cadastro', { ascending: false });
      
      if (propertiesError) throw propertiesError;

      // Busca perfis para mapear nomes dos corretores
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, full_name');

      const profilesMap = (profilesData || []).reduce((acc: any, curr: any) => {
        acc[curr.id] = curr.full_name;
        return acc;
      }, {});

      return (propertiesData || []).map(prop => ({
        ...prop,
        corretor_nome: profilesMap[prop.corretor_id] || 'Desconhecido'
      }));
    }
  });

  const { data: agencyCreatorId } = useQuery({
    queryKey: ['property_clone_agency_creator', user?.agencyId],
    enabled: !!user?.agencyId && ['Dono', 'Colaborador'].includes(user.role),
    queryFn: async () => {
      const { data, error } = await supabase.from('agencies').select('created_by').eq('id', user!.agencyId!).maybeSingle();
      if (error) throw error;
      return data?.created_by ?? null;
    },
  });

  const filteredProperties = useMemo(() => {
    return properties.filter(prop => {
      const matchesSearch = (prop.titulo || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (prop.bairro || '').toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesTab = user?.role === 'Parceiro' ? true : globalViewMode === 'meu' 
        ? (prop.corretor_id === user?.id && prop.visibilidade === 'Privado')
        : prop.visibilidade === 'Agencia';
      const price = Number(prop.preco) || 0;
      const bedrooms = Number(prop.quartos) || 0;
      const hasSeaView = prop.vista_mar === true || (Array.isArray(prop.caracteristicas) && prop.caracteristicas.some((item: string) => {
        const value = item.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
        return value.includes('vista') && value.includes('mar');
      }));
      const matchesSea = !filters.vistaMar || (filters.vistaMar === 'sim' ? hasSeaView : !hasSeaView);

      return matchesSearch && matchesTab
        && (!filters.bairro || prop.bairro === filters.bairro)
        && (!filters.precoMin || price >= Number(filters.precoMin))
        && (!filters.precoMax || price <= Number(filters.precoMax))
        && (!filters.quartosMin || bedrooms >= Number(filters.quartosMin))
        && (!filters.tipo || prop.tipo === filters.tipo)
        && (!filters.finalidade || prop.finalidade === filters.finalidade)
        && (!filters.status || prop.status === filters.status)
        && matchesSea;
    });
  }, [properties, searchTerm, globalViewMode, user?.id, user?.role, filters]);

  const canCopyToAgency = globalViewMode === 'meu' && !!user?.agencyId && ['Dono', 'Colaborador'].includes(user.role);
  const canCopyToMe = globalViewMode === 'agencia' && ['Dono', 'Colaborador'].includes(user?.role ?? '')
    && (agencyCreatorId === user?.id || properties.some(property => property.corretor_id === user?.id && property.visibilidade === 'Agencia'));
  const canSelectForCopy = canCopyToAgency || canCopyToMe;
  const selectedSet = useMemo(() => new Set(selectedPropertyIds), [selectedPropertyIds]);
  const togglePropertySelection = (propertyId: string) => setSelectedPropertyIds(current =>
    current.includes(propertyId) ? current.filter(id => id !== propertyId) : [...current, propertyId]
  );
  const toggleVisibleSelection = () => {
    const visibleIds = filteredProperties.map(property => property.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedSet.has(id));
    setSelectedPropertyIds(current => allSelected
      ? current.filter(id => !visibleIds.includes(id))
      : [...new Set([...current, ...visibleIds])]
    );
  };
  const cloneSelectedProperties = async () => {
    if (!selectedPropertyIds.length || cloning) return;
    setCloning(true);
    try {
      let copied = 0;
      let skipped = 0;
      let failed = 0;
      for (let offset = 0; offset < selectedPropertyIds.length; offset += 50) {
        const { data, error } = await supabase.functions.invoke('clone-properties', {
          body: { propertyIds: selectedPropertyIds.slice(offset, offset + 50), direction: canCopyToAgency ? 'to_agency' : 'to_me' },
        });
        if (error) { failed += Math.min(50, selectedPropertyIds.length - offset); continue; }
        copied += Number(data?.copied ?? 0);
        skipped += Number(data?.skipped ?? 0);
        failed += Number(data?.errors?.length ?? 0);
      }
      if (copied || skipped) toast.success(`${copied} imóvel(is) copiado(s)${skipped ? `; ${skipped} já existia(m) e foi(ram) ignorado(s)` : ''}.`);
      if (failed) toast.error(`${failed} imóvel(is) não puderam ser copiados. Revise as permissões e tente novamente.`);
      setSelectedPropertyIds([]);
      setSelectionMode(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['properties_list'] }),
        queryClient.invalidateQueries({ queryKey: ['property_photo'] }),
      ]);
    } catch (error: any) {
      toast.error(error?.message || 'Não foi possível copiar os imóveis.');
      await queryClient.invalidateQueries({ queryKey: ['properties_list'] });
    } finally {
      setCloning(false);
    }
  };

  const neighborhoods = useMemo(() => [...new Set(properties.map(property => property.bairro).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [properties]);
  const activeFilters = [
    filters.bairro && { key: 'bairro', label: `Bairro: ${filters.bairro}` },
    filters.precoMin && { key: 'precoMin', label: `Mín.: ${formatCurrency(Number(filters.precoMin))}` },
    filters.precoMax && { key: 'precoMax', label: `Máx.: ${formatCurrency(Number(filters.precoMax))}` },
    filters.quartosMin && { key: 'quartosMin', label: `${filters.quartosMin}+ quartos` },
    filters.tipo && { key: 'tipo', label: filters.tipo },
    filters.finalidade && { key: 'finalidade', label: filters.finalidade },
    filters.status && { key: 'status', label: filters.status },
    filters.vistaMar && { key: 'vistaMar', label: `Vista mar: ${filters.vistaMar}` },
  ].filter((item): item is { key: keyof typeof filters; label: string } => !!item);
  const clearFilters = () => setFilters({ bairro: '', precoMin: '', precoMax: '', quartosMin: '', tipo: '', finalidade: '', status: '', vistaMar: '' });
  const fieldClass = 'min-w-0 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-secondary';

  const handleShare = (_id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    toast('Abra o imóvel para liberar acesso a uma parceira da equipe.');
  };
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Disponível': return 'bg-emerald-50 text-emerald-600';
      case 'Reservado': return 'bg-amber-50 text-amber-600';
      case 'Vendido': return 'bg-gray-50 text-gray-600';
      default: return 'bg-gray-50 text-gray-600';
    }
  };

  if (isLoading) return <div className="flex items-center justify-center py-20"><Loader2 className="animate-spin text-secondary" size={32} /></div>;

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Imóveis</h1>
          <p className="text-gray-500 text-sm">
            Gerenciando {globalViewMode === 'meu' ? 'suas captações privadas' : 'captações da agência'}.
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          {canSelectForCopy && <button
            type="button"
            onClick={() => { setSelectionMode(value => !value); setSelectedPropertyIds([]); }}
            className="flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          ><Copy size={16} />{selectionMode ? 'Cancelar seleção' : 'Copiar imóveis'}</button>}
          <button 
            onClick={() => navigate('/imoveis/novo')}
            className="flex items-center gap-2 px-4 py-2 bg-secondary text-white rounded-xl font-semibold text-sm hover:bg-secondary/90 transition-colors shadow-md shadow-secondary/20"
          >
            <Plus size={18} />
            Novo Imóvel
          </button>
        </div>
      </div>

      {selectionMode && canSelectForCopy && <div className="flex flex-col gap-3 rounded-xl border border-secondary/20 bg-secondary/5 p-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-medium text-gray-700">{selectedPropertyIds.length} imóvel(is) selecionado(s) para {canCopyToAgency ? 'copiar para Agência' : 'copiar para Meus'}.</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={toggleVisibleSelection} className="min-h-10 rounded-lg px-3 text-sm font-semibold text-secondary hover:bg-white">{filteredProperties.length > 0 && filteredProperties.every(property => selectedSet.has(property.id)) ? 'Desmarcar visíveis' : 'Selecionar todos os visíveis'}</button>
          <button type="button" disabled={!selectedPropertyIds.length || cloning} onClick={cloneSelectedProperties} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-secondary px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {cloning ? <Loader2 size={16} className="animate-spin" /> : <Copy size={16} />}
            {cloning ? 'Copiando…' : `Copiar para ${canCopyToAgency ? 'Agência' : 'Meus'}`}
          </button>
        </div>
      </div>}

      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-white p-3 rounded-2xl border border-gray-100 shadow-sm">
        <div className="relative w-full min-w-0 md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Buscar por título ou bairro..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-secondary/20 outline-none text-sm"
          />
        </div>
        
        <div className="flex items-center justify-between sm:justify-start gap-2">
          <button aria-expanded={filtersOpen} onClick={() => setFiltersOpen(open => !open)} className="flex items-center gap-2 px-3 py-2 bg-gray-50 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-100 transition-colors">
            <Filter size={16} />
            Filtros
            {activeFilters.length > 0 && <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-white">{activeFilters.length}</span>}
          </button>
          <div className="flex bg-gray-50 p-1 rounded-xl">
            <button onClick={() => setViewMode('list')} className={cn("p-1.5 rounded-lg", viewMode === 'list' ? "bg-white text-secondary shadow-sm" : "text-gray-400")}><ListIcon size={18} /></button>
            <button onClick={() => setViewMode('grid')} className={cn("p-1.5 rounded-lg", viewMode === 'grid' ? "bg-white text-secondary shadow-sm" : "text-gray-400")}><LayoutGrid size={18} /></button>
          </div>
        </div>
      </div>

      {filtersOpen && <section aria-label="Filtros dos imóveis" className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="min-w-0 space-y-1 text-xs font-semibold text-gray-600">Bairro<select className={fieldClass} value={filters.bairro} onChange={event => setFilters(current => ({ ...current, bairro: event.target.value }))}><option value="">Todos os bairros</option>{neighborhoods.map(bairro => <option key={bairro} value={bairro}>{bairro}</option>)}</select></label>
          <label className="min-w-0 space-y-1 text-xs font-semibold text-gray-600">Preço mínimo<input className={fieldClass} type="number" min="0" inputMode="numeric" value={filters.precoMin} onChange={event => setFilters(current => ({ ...current, precoMin: event.target.value }))} placeholder="R$ mínimo" /></label>
          <label className="min-w-0 space-y-1 text-xs font-semibold text-gray-600">Preço máximo<input className={fieldClass} type="number" min="0" inputMode="numeric" value={filters.precoMax} onChange={event => setFilters(current => ({ ...current, precoMax: event.target.value }))} placeholder="R$ máximo" /></label>
          <label className="min-w-0 space-y-1 text-xs font-semibold text-gray-600">Quartos (mínimo)<input className={fieldClass} type="number" min="0" inputMode="numeric" value={filters.quartosMin} onChange={event => setFilters(current => ({ ...current, quartosMin: event.target.value }))} placeholder="Qualquer quantidade" /></label>
          <label className="min-w-0 space-y-1 text-xs font-semibold text-gray-600">Tipo<select className={fieldClass} value={filters.tipo} onChange={event => setFilters(current => ({ ...current, tipo: event.target.value }))}><option value="">Todos os tipos</option>{['Apartamento', 'Casa', 'Cobertura', 'Terreno', 'Comercial', 'Galpão', 'Flat'].map(tipo => <option key={tipo}>{tipo}</option>)}</select></label>
          <label className="min-w-0 space-y-1 text-xs font-semibold text-gray-600">Finalidade<select className={fieldClass} value={filters.finalidade} onChange={event => setFilters(current => ({ ...current, finalidade: event.target.value }))}><option value="">Todas</option><option>Venda</option><option>Aluguel</option></select></label>
          <label className="min-w-0 space-y-1 text-xs font-semibold text-gray-600">Status<select className={fieldClass} value={filters.status} onChange={event => setFilters(current => ({ ...current, status: event.target.value }))}><option value="">Todos</option>{['Disponível', 'Reservado', 'Vendido', 'Locação', 'Inativo'].map(status => <option key={status}>{status}</option>)}</select></label>
          <label className="min-w-0 space-y-1 text-xs font-semibold text-gray-600">Vista para o mar<select className={fieldClass} value={filters.vistaMar} onChange={event => setFilters(current => ({ ...current, vistaMar: event.target.value }))}><option value="">Indiferente</option><option value="sim">Sim</option><option value="nao">Não</option></select></label>
        </div>
      </section>}
      {activeFilters.length > 0 && <div className="flex flex-wrap items-center gap-2" aria-label="Filtros ativos">{activeFilters.map(filter => <span key={filter.key} className="inline-flex max-w-full items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700"><span className="truncate">{filter.label}</span><button aria-label={`Remover filtro ${filter.label}`} onClick={() => setFilters(current => ({ ...current, [filter.key]: '' }))} className="shrink-0 rounded-full p-0.5 hover:bg-gray-100"><X size={13} /></button></span>)}<button onClick={clearFilters} className="min-h-8 px-2 text-xs font-semibold text-secondary underline">Limpar filtros</button></div>}

      {filteredProperties.length > 0 ? (
        <div className={cn("grid gap-6", viewMode === 'grid' ? "grid-cols-1 md:grid-cols-2 xl:grid-cols-3" : "grid-cols-1")}>
          {filteredProperties.map((prop) => {
            const isOwner = prop.corretor_id === user?.id;
            const hasFullAccess = isOwner || prop.visibilidade === 'Agencia';
            const confirmation = availabilityConfirmation(prop.availability_confirmed_at);

            return (
              <div key={prop.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden hover:shadow-lg transition-all group flex flex-col">
                <div className="relative aspect-[16/10] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => navigate(`/imoveis/${prop.id}`)}
                    aria-label={`Visualizar detalhes de ${hasFullAccess ? prop.titulo : 'imóvel privado'}`}
                    className="absolute inset-0 z-0 block h-full w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-secondary"
                  >
                    <PrivateImage
                      src={prop.foto_principal || 'https://picsum.photos/800/600'}
                      alt=""
                      className={cn("pointer-events-none h-full w-full object-cover transition-transform duration-500 group-hover:scale-105", !hasFullAccess && "blur-[2px]")}
                    />
                  </button>
                  {selectionMode && canSelectForCopy && <button
                    type="button"
                    aria-label={`${selectedSet.has(prop.id) ? 'Desmarcar' : 'Selecionar'} ${prop.titulo}`}
                    aria-pressed={selectedSet.has(prop.id)}
                    onClick={event => { event.stopPropagation(); togglePropertySelection(prop.id); }}
                    className="absolute right-3 top-3 z-10 inline-flex min-h-10 items-center gap-2 rounded-lg bg-white/95 px-3 text-sm font-semibold text-gray-800 shadow-sm backdrop-blur hover:bg-white"
                  >{selectedSet.has(prop.id) ? <CheckSquare size={17} className="text-secondary" /> : <Square size={17} />}<span>Selecionar</span></button>}
                  {!hasFullAccess && <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/10"><Lock size={24} className="text-white" /></div>}
                  <div className="pointer-events-none absolute top-3 left-3 flex gap-2">
                    <span className={cn("px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider shadow-sm", getStatusColor(prop.status))}>
                      {prop.status}
                    </span>
                    {prop.finalidade && (
                      <span className="px-2.5 py-1 bg-white/90 backdrop-blur-sm text-gray-900 rounded-lg text-[10px] font-bold uppercase tracking-wider shadow-sm">
                        {prop.finalidade}
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">{prop.tipo} • {prop.bairro}</p>
                    {prop.visibilidade === 'Privado' ? <Lock size={12} className="text-gray-400" /> : <Building size={12} className="text-indigo-400" />}
                  </div>
                  <h3 className="font-bold text-gray-900 mt-1 line-clamp-1 group-hover:text-secondary transition-colors">
                    {hasFullAccess ? prop.titulo : 'Imóvel Privado'}
                  </h3>

                  {/* Responsável e Data */}
                  <div className="mt-3 grid grid-cols-2 gap-2 pb-3 border-b border-gray-50">
                    <div className="min-w-0">
                      <p className="text-[9px] text-gray-400 uppercase font-bold tracking-wider flex items-center gap-1"><User size={9} /> Responsável</p>
                      <p className="text-[10px] font-medium text-gray-700 truncate">{prop.corretor_nome}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] text-gray-400 uppercase font-bold tracking-wider flex items-center gap-1"><Calendar size={9} /> Situação</p>
                      <p title={`Última conferência: ${prop.availability_confirmed_at ? formatDate(prop.availability_confirmed_at) : 'nenhuma'}`} className={cn("text-[10px] font-medium", confirmation.stale ? "text-amber-700" : "text-gray-700")}>
                        {confirmation.label}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-4 text-gray-500">
                    <div className="flex items-center gap-1.5"><BedDouble size={16} /><span className="text-xs font-medium">{prop.quartos}Q</span></div>
                    <div className="flex items-center gap-1.5"><Car size={16} /><span className="text-xs font-medium">{prop.vagas}V</span></div>
                    <div className="flex items-center gap-1.5"><Maximize2 size={16} /><span className="text-xs font-medium">{prop.area_util}m²</span></div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-gray-50 flex items-center justify-between mt-auto">
                    <p className="text-lg font-bold text-gray-900">{hasFullAccess ? formatCurrency(prop.preco) : 'Valor Privado'}</p>
                    <div className="flex items-center gap-2">
                      {isOwner && (
                        <button 
                          onClick={() => navigate(`/imoveis/editar/${prop.id}`)}
                          className="p-2 text-gray-400 hover:text-secondary hover:bg-secondary/5 rounded-xl transition-all"
                          title="Editar Imóvel"
                        >
                          <Edit2 size={18} />
                        </button>
                      )}
                      <button 
                        onClick={(e) => handleShare(prop.id, e)}
                        className="p-2 text-gray-400 hover:text-secondary hover:bg-secondary/5 rounded-xl transition-all"
                        title="Compartilhar Imóvel"
                      >
                        <Share2 size={18} />
                      </button>
                      <button 
                        onClick={() => navigate(`/imoveis/${prop.id}`)}
                        className="p-2 bg-gray-50 text-gray-600 rounded-xl hover:bg-gray-100 transition-all"
                        title="Visualizar Detalhes"
                      >
                        <Eye size={18} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-[32px] border border-dashed border-gray-200 p-20 text-center">
          <Building2 size={48} className="mx-auto text-gray-300 mb-4" />
          <h3 className="text-lg font-bold text-gray-900">Nenhum imóvel encontrado</h3>
          <p className="text-sm text-gray-500 mt-1">Tente mudar o filtro ou cadastrar um novo imóvel.</p>
          <button onClick={() => navigate('/imoveis/novo')} className="mt-6 px-6 py-2 bg-secondary text-white rounded-xl font-bold text-sm">Cadastrar Imóvel</button>
        </div>
      )}
    </div>
  );
}

