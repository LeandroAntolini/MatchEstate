import React, { useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import { 
  CalendarCheck,
  LayoutDashboard, 
  Users, 
  Building2, 
  Zap, 
  Landmark,
  Building,
  UserCheck, 
  Database, 
  Settings,
  Lock,
  ChevronLeft,
  ChevronRight,
  X,
  ShieldCheck,
  Globe,
  Eye
} from 'lucide-react';
import { useAppStore } from '../store';
import { cn } from '../lib/utils';
import { supabase } from '../integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { useMatchCalculator } from '../hooks/useMatchCalculator';

export function Sidebar() {
  const { isSidebarOpen, toggleSidebar, setSidebarOpen, user, agency, globalViewMode, setGlobalViewMode } = useAppStore();
  const { calculateMatchScore } = useMatchCalculator();
  const canViewAgency = !!user?.agencyId;


  // Contador de Matches - Clientes
  const { data: clients = [] } = useQuery({
    queryKey: ['matches_clients_count'],
    queryFn: async () => {
      const { data, error } = await supabase.from('clients').select('id, corretor_id, visibilidade, perfil_interesse').neq('status', 'Inativo');
      if (error) throw error;
      return data || [];
    },
    enabled: !!user
  });

  // Contador de Matches - Imóveis
  const { data: properties = [] } = useQuery({
    queryKey: ['matches_properties_count'],
    queryFn: async () => {
      const { data, error } = await supabase.from('properties').select('id, corretor_id, visibilidade, status, bairro, cidade, preco, quartos, tipo, area_util, caracteristicas').eq('status', 'Disponível');
      if (error) throw error;
      return data || [];
    },
    enabled: !!user
  });

  // Contador de Matches - Matches gravados no Banco
  const { data: persistedMatches = [] } = useQuery({
    queryKey: ['sidebar_persisted_matches'],
    queryFn: async () => {
      const { data, error } = await supabase.from('matches').select('*');
      if (error) throw error;
      return data || [];
    },
    enabled: !!user
  });

  const matchCount = useMemo(() => {
    if (!user || clients.length === 0 || properties.length === 0) return 0;
    let count = 0;
    clients.forEach(client => {
      properties.forEach(property => {
        const isClientOwner = client.corretor_id === user.id;
        const isPropertyOwner = property.corretor_id === user.id;
        if (user.role !== 'Parceiro') {
          const canSeeClient = isClientOwner || client.visibilidade === 'Agencia';
          const canSeeProperty = isPropertyOwner || property.visibilidade === 'Agencia';
          if (canSeeClient && canSeeProperty) {
            const result = calculateMatchScore(client, property);
            const persisted = persistedMatches.find(m => m.client_id === client.id && m.property_id === property.id);
            const score = persisted?.score !== undefined ? persisted.score : result.total;
            if (score >= 50) count++;
          }
        }
      });
    });
    return count;
  }, [clients, properties, user, calculateMatchScore, persistedMatches]);

  // Contador de Pedidos de Afiliação
  const { data: pendingAgencyRequests = 0 } = useQuery({
    queryKey: ['agency_invitations', 'count', user?.id],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('agency_invitations')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'Pendente')
        .gt('expires_at', new Date().toISOString());
      if (error) throw error;
      return count || 0;
    },
    enabled: !!user?.id
  });
  const { data: pendingJoinRequests = 0 } = useQuery({
    queryKey: ['agency_join_requests', 'count', user?.id, user?.agencyId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('agency_join_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'Pendente');
      if (error) throw error;
      return count || 0;
    },
    enabled: !!user?.id && user.role === 'Dono'
  });

  const navItems = [
    { icon: CalendarCheck, label: 'Meu dia', path: '/' },
    { icon: LayoutDashboard, label: 'Painel', path: '/dashboard' },
    { icon: Users, label: 'Clientes', path: '/clientes' },
    { icon: Building2, label: 'Imóveis', path: '/imoveis' },
    { icon: Zap, label: 'Matches', path: '/matches', badge: matchCount },
    { icon: Building, label: 'Minha imobiliária', path: '/imobiliarias', badge: pendingAgencyRequests + pendingJoinRequests },
    { icon: Landmark, label: 'Construtoras', path: '/construtoras' },
    { icon: Database, label: 'Central de Dados', path: '/dados' },
    { icon: Globe, label: 'Criar LandingPage', path: '/landingpage/editar' },
    { icon: Eye, label: 'Ver LandingPage', path: '/landingpage' },
    { icon: Settings, label: 'Configurações', path: '/configuracoes' },
  ];

  return (
    <>
      <div 
        className={cn(
          "fixed inset-0 bg-black/50 z-[190] lg:hidden transition-opacity duration-300",
          isSidebarOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={toggleSidebar}
      />

      <aside 
        className={cn(
          "fixed left-0 top-0 h-screen bg-primary text-white transition-all duration-300 z-[200] flex flex-col",
          isSidebarOpen ? "w-[240px] translate-x-0" : "w-[64px] lg:translate-x-0 -translate-x-full pointer-events-none lg:pointer-events-auto"
        )}
      >
        <div className="p-4 flex items-center justify-between">
          <div className={cn("flex flex-col transition-opacity duration-300", isSidebarOpen ? "opacity-100" : "opacity-0 lg:hidden")}>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-secondary rounded-lg flex items-center justify-center">
                <Zap className="w-5 h-5 text-white fill-white" />
              </div>
              <span className="font-bold text-xl tracking-tight">MatchEstate</span>
            </div>
            {agency && isSidebarOpen && (
              <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest mt-1 ml-10 truncate max-w-[160px]">
                {agency.nome}
              </p>
            )}
          </div>
          <button 
            onClick={toggleSidebar}
            className="p-1 hover:bg-white/10 rounded-md transition-colors lg:block hidden"
          >
            {isSidebarOpen ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
          </button>
          <button onClick={toggleSidebar} className="p-1 hover:bg-white/10 rounded-md transition-colors lg:hidden"><X size={20} /></button>
        </div>

        <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              end={item.path === '/landingpage'}
              to={item.path}
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setSidebarOpen(false); // Closes sidebar on mobile when navigating
                }
              }}
              className={({ isActive }) => cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 group relative",
                isActive 
                  ? "bg-secondary text-white" 
                  : "text-white/60 hover:bg-white/5 hover:text-white"
              )}
            >
              <item.icon size={20} className={cn("shrink-0", isSidebarOpen ? "" : "mx-auto")} />
              {isSidebarOpen && (
                <span className="flex-1 font-medium">{item.label}</span>
              )}
              {item.badge > 0 && (
                <span className={cn(
                  "bg-match-alert text-primary text-[10px] font-bold px-1.5 py-0.5 rounded-full",
                  !isSidebarOpen && "absolute top-1 right-1"
                )}>
                  {item.badge}
                </span>
              )}
            </NavLink>
          ))}
        <div className="shrink-0 pb-3">
          <div className="border-t border-white/10 pt-2">
            {isSidebarOpen && <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-white/40">Visualização</p>}
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
              <button
                type="button"
                aria-pressed={globalViewMode === 'meu'}
                aria-label={!isSidebarOpen ? 'Meus' : undefined}
                title={!isSidebarOpen ? 'Meus' : undefined}
                onClick={() => {
                  setGlobalViewMode('meu');
                  if (window.innerWidth < 1024) setSidebarOpen(false);
                }}
                className={cn(
                  "min-w-0 flex-1 flex items-center justify-center gap-1.5 rounded-lg px-1.5 py-2 text-xs font-bold transition-all whitespace-nowrap",
                  globalViewMode === 'meu' ? "bg-white/10 text-white" : "text-white/35 hover:text-white/60",
                  !isSidebarOpen && "lg:px-0"
                )}
              >
                <Lock size={16} className="shrink-0" />
                {isSidebarOpen && <span>Meus</span>}
              </button>
              <button
                type="button"
                aria-pressed={globalViewMode === 'agencia'}
                aria-label={!isSidebarOpen ? 'Agência' : undefined}
                aria-disabled={!canViewAgency}
                disabled={!canViewAgency}
                title={!canViewAgency ? 'Entre ou cadastre uma imobiliária para ativar Agência.' : !isSidebarOpen ? 'Agência' : undefined}
                onClick={() => {
                  setGlobalViewMode('agencia');
                  if (window.innerWidth < 1024) setSidebarOpen(false);
                }}
                className={cn(
                  "min-w-0 flex-1 flex items-center justify-center gap-1.5 rounded-lg px-1.5 py-2 text-xs font-bold transition-all whitespace-nowrap",
                  globalViewMode === 'agencia' ? "bg-white/10 text-white" : canViewAgency ? "text-white/35 hover:text-white/60" : "text-white/20 cursor-not-allowed",
                  !isSidebarOpen && "lg:px-0"
                )}
              >
                <Building2 size={16} className="shrink-0" />
                {isSidebarOpen && <span>Agência</span>}
              </button>
            </div>
          </div>
        </div>

        </nav>

        <div className="p-4 border-t border-white/10">
          <div className={cn("flex items-center gap-3", isSidebarOpen ? "" : "lg:justify-center")}>
            <img 
              src={user?.foto || 'https://i.pravatar.cc/150?u=default'} 
              alt={user?.nome} 
              className="w-8 h-8 rounded-full border border-white/20 object-cover"
            />
            {isSidebarOpen && (
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{user?.nome}</p>
                <p className="text-xs text-white/40 truncate">{user?.creci || 'Corretor'}</p>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
