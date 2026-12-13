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
  Calendar
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { cn, formatCurrency, formatDate } from '../lib/utils';
import { useAppStore } from '../store';
import toast from 'react-hot-toast';
import { availabilityConfirmation } from '../lib/property-availability';

export default function Imoveis() {
  const navigate = useNavigate();
  const { user, globalViewMode } = useAppStore();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchTerm, setSearchTerm] = useState('');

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

  const filteredProperties = useMemo(() => {
    return properties.filter(prop => {
      const matchesSearch = prop.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           prop.bairro.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesTab = user?.role === 'Parceiro' ? true : globalViewMode === 'meu' 
        ? (prop.corretor_id === user?.id && prop.visibilidade === 'Privado')
        : prop.visibilidade === 'Agencia';

      return matchesSearch && matchesTab;
    });
  }, [properties, searchTerm, globalViewMode, user?.id]);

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
          <button 
            onClick={() => navigate('/imoveis/novo')}
            className="flex items-center gap-2 px-4 py-2 bg-secondary text-white rounded-xl font-semibold text-sm hover:bg-secondary/90 transition-colors shadow-md shadow-secondary/20"
          >
            <Plus size={18} />
            Novo Imóvel
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-white p-3 rounded-2xl border border-gray-100 shadow-sm">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Buscar por título ou bairro..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-secondary/20 outline-none text-sm"
          />
        </div>
        
        <div className="flex items-center gap-2">
          <button className="flex items-center gap-2 px-3 py-2 bg-gray-50 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-100 transition-colors">
            <Filter size={16} />
            Filtros
          </button>
          <div className="flex bg-gray-50 p-1 rounded-xl">
            <button onClick={() => setViewMode('list')} className={cn("p-1.5 rounded-lg", viewMode === 'list' ? "bg-white text-secondary shadow-sm" : "text-gray-400")}><ListIcon size={18} /></button>
            <button onClick={() => setViewMode('grid')} className={cn("p-1.5 rounded-lg", viewMode === 'grid' ? "bg-white text-secondary shadow-sm" : "text-gray-400")}><LayoutGrid size={18} /></button>
          </div>
        </div>
      </div>

      {filteredProperties.length > 0 ? (
        <div className={cn("grid gap-6", viewMode === 'grid' ? "grid-cols-1 md:grid-cols-2 xl:grid-cols-3" : "grid-cols-1")}>
          {filteredProperties.map((prop) => {
            const isOwner = prop.corretor_id === user?.id;
            const hasFullAccess = isOwner || prop.visibilidade === 'Agencia';
            const confirmation = availabilityConfirmation(prop.availability_confirmed_at);

            return (
              <div key={prop.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden hover:shadow-lg transition-all group flex flex-col">
                <div className="relative aspect-[16/10] overflow-hidden">
                  <PrivateImage 
                    src={prop.foto_principal || 'https://picsum.photos/800/600'} 
                    alt="" 
                    className={cn("w-full h-full object-cover group-hover:scale-105 transition-transform duration-500", !hasFullAccess && "blur-[2px]")}
                  />
                  {!hasFullAccess && <div className="absolute inset-0 flex items-center justify-center bg-black/10"><Lock size={24} className="text-white" /></div>}
                  <div className="absolute top-3 left-3 flex gap-2">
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
