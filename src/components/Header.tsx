"use client";

import React, { useState, useRef, useEffect } from 'react';
import { 
  Search, 
  Bell, 
  User, 
  ChevronRight, 
  LogOut, 
  Lock,
  Building, 
  Building2, 
  Users, 
  Loader2,
  X,
  ArrowRight,
  Settings
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import { useAuth } from './AuthProvider';
import { cn, formatCurrency } from '../lib/utils';
import { supabase } from '../integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { matchesConstructionSearch, type ConstructionMaterial } from '../lib/construction-materials';
import { googleDriveStatus, searchGoogleDrive } from '../lib/google-drive';
import { saveViewPreference } from '../lib/view-preference';
import toast from 'react-hot-toast';

type GlobalConstructionSearchResult = { id: string; nome: string; materiais: ConstructionMaterial[] };

function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
}

export function Header() {
  const { notifications, user, toggleSidebar, globalViewMode, setGlobalViewMode } = useAppStore();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const unreadCount = notifications.filter(n => !n.lida).length;

  const [searchQuery, setSearchQuery] = useState('');
  const [driveSearchQuery, setDriveSearchQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  // Close search on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsFocused(false);
        setIsMobileSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    function handleProfileClickOutside(event: MouseEvent) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) setIsProfileMenuOpen(false);
    }
    document.addEventListener('mousedown', handleProfileClickOutside);
    return () => document.removeEventListener('mousedown', handleProfileClickOutside);
  }, []);

  // Fetch all entities to search through with caching
  const searchEnabled = normalizeSearch(searchQuery).length >= 2;
  useEffect(() => {
    const timeout = window.setTimeout(() => setDriveSearchQuery(searchQuery), 550);
    return () => window.clearTimeout(timeout);
  }, [searchQuery]);
  const { data: allClients = [], isLoading: isLoadingClients, isError: clientsError } = useQuery({
    queryKey: ['global_search_clients', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('clients')
        .select('id, nome, email, telefone, visibilidade, corretor_id');
      if (error) throw error;
      return data || [];
    },
    enabled: searchEnabled && Boolean(user?.id)
  });

  const { data: allProperties = [], isLoading: isLoadingProperties, isError: propertiesError } = useQuery({
    queryKey: ['global_search_properties', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('properties')
        .select('id, titulo, preco, bairro, cidade, visibilidade, corretor_id');
      if (error) throw error;
      return data || [];
    },
    enabled: searchEnabled && Boolean(user?.id)
  });

  const { data: allConstructionCompanies = [], isLoading: isLoadingCompanies, isError: companiesError } = useQuery({
    queryKey: ['global_search_construction_companies', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('construction_companies')
        .select('id, nome, materiais')
        .order('nome');
      if (error) throw error;
      return (data || []) as GlobalConstructionSearchResult[];
    },
    enabled: searchEnabled && Boolean(user?.id)
  });

  const driveStatus = useQuery({
    queryKey: ['google_drive_status', user?.id],
    queryFn: googleDriveStatus,
    enabled: searchEnabled && Boolean(user?.id),
    staleTime: 60_000,
    retry: false,
  });
  const driveSearch = useQuery({
    queryKey: ['global_search_drive', user?.id, normalizeSearch(driveSearchQuery)],
    queryFn: () => searchGoogleDrive(driveSearchQuery.trim()),
    enabled: normalizeSearch(driveSearchQuery).length >= 2 && isFocused && Boolean(user?.id) && driveStatus.data?.connected === true,
    staleTime: 30_000,
    retry: false,
  });

  // Client-side filtering of data for responsiveness
  const filteredClients = React.useMemo(() => {
    if (!searchEnabled) return [];
    return allClients.filter(client => {
      const query = normalizeSearch(searchQuery);
      return (
        normalizeSearch(client.nome).includes(query) ||
        (client.email && normalizeSearch(client.email).includes(query)) ||
        (client.telefone && client.telefone.includes(query))
      );
    });
  }, [allClients, searchEnabled, searchQuery]);

  const filteredProperties = React.useMemo(() => {
    if (!searchEnabled) return [];
    return allProperties.filter(prop => {
      const query = normalizeSearch(searchQuery);
      return (
        normalizeSearch(prop.titulo).includes(query) ||
        (prop.bairro && normalizeSearch(prop.bairro).includes(query)) ||
        (prop.cidade && normalizeSearch(prop.cidade).includes(query))
      );
    });
  }, [allProperties, searchEnabled, searchQuery]);

  const filteredCompanies = React.useMemo(() => {
    if (!searchEnabled) return [];
    return allConstructionCompanies.filter(company => matchesConstructionSearch(company, searchQuery));
  }, [allConstructionCompanies, searchEnabled, searchQuery]);

  const driveResults = driveSearch.data?.results ?? [];
  const hasResults = filteredClients.length > 0 || filteredProperties.length > 0 || filteredCompanies.length > 0 || driveResults.length > 0;
  const isSearching = isLoadingClients || isLoadingProperties || isLoadingCompanies || driveStatus.isLoading || driveSearch.isLoading;
  const hasSearchError = clientsError || propertiesError || companiesError;

  const handleSelectResult = (path: string) => {
    navigate(path);
    setSearchQuery('');
    setIsFocused(false);
    setIsMobileSearchOpen(false);
  };

  return (
    <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-2 sm:px-6 sticky top-0 z-[150] gap-2 sm:gap-6 min-w-0">
      
      {/* Botão Mobile de Abrir Sidebar - Totalmente isolado para evitar qualquer sobreposição de outros elementos */}
      <div className="lg:hidden shrink-0 z-[250] flex items-center justify-center">
        <button 
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleSidebar();
          }}
          className="flex items-center justify-center w-12 h-12 rounded-xl text-gray-700 bg-gray-50 hover:bg-gray-100 active:bg-gray-200 border border-gray-100 cursor-pointer shadow-sm active:scale-95 transition-all"
          style={{ pointerEvents: 'auto' }}
          aria-label="Abrir Menu"
        >
          <ChevronRight size={24} className="pointer-events-none" />
        </button>
      </div>

      <div className="flex items-center gap-2 sm:gap-4 flex-1 min-w-0 max-w-2xl">
        <button type="button" aria-label="Abrir busca global" aria-expanded={isMobileSearchOpen} onClick={() => { setIsMobileSearchOpen(true); setIsFocused(true); }} className="sm:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-100 bg-gray-50 text-gray-600" ><Search size={18} /></button>
        {/* Global Search Container */}
        <div ref={containerRef} className={cn('relative group flex-1 min-w-0 max-w-md z-[160]', isMobileSearchOpen ? 'fixed left-2 right-2 top-[4.5rem] z-[230] w-auto max-w-none rounded-xl border border-gray-200 bg-white p-3 shadow-xl sm:static sm:w-auto sm:max-w-md sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none' : 'hidden sm:block')}>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-secondary transition-colors" size={18} />
            <input 
              type="text" 
              placeholder="Buscar no CRM..."
              autoFocus={isMobileSearchOpen}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsFocused(true);
              }}
              onFocus={() => setIsFocused(true)}
              onKeyDown={event => { if (event.key === 'Escape') { setIsFocused(false); setIsMobileSearchOpen(false); } }}
              className="w-full min-w-0 pl-9 pr-10 py-3 sm:pl-10 sm:pr-10 sm:py-2 bg-gray-50 border border-transparent rounded-xl focus:bg-white focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all text-sm font-medium"
            />
            <button type="button" aria-label="Fechar busca" onClick={() => { setIsFocused(false); setIsMobileSearchOpen(false); }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:bg-gray-100 sm:hidden"><X size={17} /></button>
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* Search Dropdown Overlay */}
          {isFocused && searchEnabled && (
            <div className="absolute top-full left-0 mt-2 w-[200%] max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-gray-100 shadow-2xl max-h-96 overflow-y-auto p-4 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
              {isSearching ? (
                <div className="flex items-center justify-center py-6 text-gray-500 gap-2 text-sm font-medium">
                  <Loader2 className="animate-spin text-secondary" size={18} />
                  <span>Buscando no CRM e nas pastas das construtoras...</span>
                </div>
              ) : hasSearchError ? (
                <div className="py-6 text-center text-rose-600 text-sm" role="status">
                  Não foi possível concluir a busca. Tente novamente.
                </div>
              ) : !hasResults ? (
                <div className="py-6 text-center text-gray-400 text-sm italic space-y-2">
                  <p>Nenhum resultado encontrado para "{searchQuery}"</p>
                  {!driveStatus.isLoading && driveStatus.isError && <p className="not-italic text-xs text-rose-600">Busca no Drive indisponível. Confira a conexão em Integrações.</p>}
                  {!driveStatus.isLoading && !driveStatus.isError && !driveStatus.data?.connected && <p className="not-italic text-xs">Conecte o Google Drive em Integrações para pesquisar arquivos das construtoras.</p>}
                  {driveSearch.isError && <p className="not-italic text-xs text-rose-600">Não foi possível buscar nas pastas do Drive. Confira a conexão em Integrações.</p>}
                </div>
              ) : (
                <div className="divide-y divide-gray-50">
                  {/* Category: Clients */}
                  {filteredClients.length > 0 && (
                    <div className="py-2.5 space-y-1.5">
                      <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2 flex items-center gap-1.5">
                        <Users size={12} /> Clientes ({filteredClients.length})
                      </h4>
                      {filteredClients.map(client => (
                        <button
                          key={client.id}
                          onClick={() => handleSelectResult(`/clientes/${client.id}`)}
                          className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-gray-50 text-left transition-colors group/item"
                        >
                          <div className="min-w-0 flex-1 pr-2">
                            <p className="text-sm font-bold text-gray-900 truncate group-hover/item:text-secondary transition-colors">{client.nome}</p>
                            <p className="text-xs text-gray-400 truncate">{client.email || client.telefone || 'Sem contato cadastrado'}</p>
                          </div>
                          <ArrowRight size={14} className="text-gray-300 group-hover/item:text-secondary group-hover/item:translate-x-0.5 transition-all shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Category: Properties */}
                  {filteredProperties.length > 0 && (
                    <div className="py-2.5 space-y-1.5">
                      <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2 flex items-center gap-1.5">
                        <Building2 size={12} /> Imóveis ({filteredProperties.length})
                      </h4>
                      {filteredProperties.map(prop => (
                        <button
                          key={prop.id}
                          onClick={() => handleSelectResult(`/imoveis/${prop.id}`)}
                          className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-gray-50 text-left transition-colors group/item"
                        >
                          <div className="min-w-0 flex-1 pr-2">
                            <p className="text-sm font-bold text-gray-900 truncate group-hover/item:text-secondary transition-colors">{prop.titulo}</p>
                            <p className="text-xs text-gray-400 truncate">{prop.bairro}, {prop.cidade} • <span className="font-semibold text-emerald-600">{formatCurrency(prop.preco)}</span></p>
                          </div>
                          <ArrowRight size={14} className="text-gray-300 group-hover/item:text-secondary group-hover/item:translate-x-0.5 transition-all shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Category: Construction companies and materials */}
                  {filteredCompanies.length > 0 && (
                    <div className="py-2.5 space-y-1.5">
                      <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2 flex items-center gap-1.5">
                        <Building size={12} /> Construtoras e materiais ({filteredCompanies.length})
                      </h4>
                      {filteredCompanies.map(company => {
                        const query = normalizeSearch(searchQuery);
                        const material = company.materiais.find(item => normalizeSearch(item.titulo).includes(query));
                        return (
                          <button
                            key={company.id}
                            onClick={() => handleSelectResult('/construtoras')}
                            className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-gray-50 text-left transition-colors group/item"
                          >
                            <div className="min-w-0 flex-1 pr-2">
                              <p className="text-sm font-bold text-gray-900 truncate group-hover/item:text-secondary transition-colors">{company.nome}</p>
                              <p className="text-xs text-gray-400 truncate">{material ? `Material: ${material.titulo}` : 'Construtora'}</p>
                            </div>
                            <ArrowRight size={14} className="text-gray-300 group-hover/item:text-secondary group-hover/item:translate-x-0.5 transition-all shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {driveResults.length > 0 && (
                    <div className="py-2.5 space-y-1.5">
                      <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2 flex items-center gap-1.5">
                        <Building size={12} /> Arquivos das construtoras ({driveResults.length})
                      </h4>
                      {driveResults.map(result => (
                        <article key={result.id} className="p-2 rounded-xl hover:bg-gray-50 transition-colors">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <a href={result.url} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-gray-900 hover:text-secondary underline-offset-2 hover:underline break-words">
                                {result.title}
                              </a>
                              <p className="text-xs text-gray-400 truncate">{result.company} · {result.mimeType === 'application/pdf' ? 'PDF' : result.mimeType.includes('spreadsheet') ? 'Planilha' : 'Documento'}</p>
                            </div>
                            <ArrowRight size={14} className="text-gray-300 shrink-0 mt-1" aria-hidden="true" />
                          </div>
                          {result.snippet && <p className="mt-2 text-xs text-gray-600 whitespace-pre-wrap line-clamp-5">{result.snippet}</p>}
                          {!!result.images.length && <div className="mt-2 flex gap-2 overflow-x-auto">
                            {result.images.map(image => <a key={image.url} href={image.url} target="_blank" rel="noopener noreferrer" title={image.title} className="shrink-0">
                              <img src={image.dataUrl} alt={image.title} loading="lazy" className="h-14 w-20 rounded-md border border-gray-200 object-cover" />
                            </a>)}
                          </div>}
                        </article>
                      ))}
                  {driveSearch.data?.truncated && <p className="px-2 text-xs text-amber-700">Busca parcial: há muitos arquivos ou pastas para esta consulta. Refine o nome do empreendimento.</p>}
                      {driveSearch.data?.reason === 'no_drive_folders' && <p className="px-2 text-xs text-gray-500">Cadastre links de pastas do Google Drive em Construtoras.</p>}
                    </div>
                  )}

                  {driveSearch.isError && hasResults && <p className="px-2 py-2 text-xs text-rose-600">A busca no Drive falhou. Os resultados do CRM continuam disponíveis.</p>}
                  {!driveStatus.isLoading && driveStatus.isError && <p className="px-2 py-2 text-xs text-rose-600">Busca no Drive indisponível no momento.</p>}
                  {!driveStatus.isLoading && !driveStatus.isError && !driveStatus.data?.connected && <p className="px-2 py-2 text-xs text-gray-500">Conecte o Google Drive em Integrações para incluir arquivos e tabelas das construtoras.</p>}

                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0 rounded-xl border border-gray-200 bg-gray-100 p-0.5 sm:gap-1 sm:p-1" aria-label="Visão dos dados">
          <button type="button" aria-pressed={globalViewMode === 'meu'} onClick={() => { if (user?.agencyId) saveViewPreference(user.id, 'meu'); setGlobalViewMode('meu'); }} className={cn('inline-flex items-center gap-0.5 rounded-lg px-1 py-1.5 text-[9px] font-bold transition-colors sm:gap-1.5 sm:px-2.5 sm:text-xs', globalViewMode === 'meu' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500 hover:text-gray-800')}><Lock size={13} className="h-2.5 w-2.5 sm:h-[13px] sm:w-[13px]" />Meus</button>
          {user?.agencyId && user.role !== 'Parceiro' && <button type="button" aria-pressed={globalViewMode === 'agencia'} onClick={() => { saveViewPreference(user.id, 'agencia'); setGlobalViewMode('agencia'); }} className={cn('inline-flex items-center gap-0.5 rounded-lg px-1 py-1.5 text-[9px] font-bold transition-colors sm:gap-1.5 sm:px-2.5 sm:text-xs', globalViewMode === 'agencia' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500 hover:text-gray-800')}><Building size={13} className="h-2.5 w-2.5 sm:h-[13px] sm:w-[13px]" />Agência</button>}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 sm:gap-4">
        <button 
          onClick={() => navigate('/notificacoes')}
          className="relative p-1.5 text-gray-500 hover:bg-gray-100 rounded-full transition-colors sm:p-2"
        >
          <Bell size={20} />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-match-alert text-white text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-white">
              {unreadCount}
            </span>
          )}
        </button>

        <div className="h-8 w-px bg-gray-200 mx-0.5 sm:mx-1" />

        <div ref={profileMenuRef} className="relative flex items-center">
          <button type="button" aria-haspopup="menu" aria-expanded={isProfileMenuOpen} onClick={() => setIsProfileMenuOpen(open => !open)} className="flex items-center gap-2 p-1 hover:bg-gray-100 rounded-lg transition-colors group text-left">
            <img 
              src={user?.foto || 'https://i.pravatar.cc/150?u=default'} 
              alt={user?.nome} 
              className="w-8 h-8 rounded-full border border-gray-200 object-cover"
            />
            <div className="hidden sm:block">
              <p className="text-xs font-semibold text-gray-900 leading-none truncate max-w-[100px]">{user?.nome || 'Usuário'}</p>
              <p className="text-[10px] text-gray-500 mt-1 leading-none">Minha Conta</p>
            </div>
            <ChevronRight size={14} className="hidden sm:block rotate-90 text-gray-400" />
          </button>
          {isProfileMenuOpen && <div role="menu" className="absolute right-0 top-full z-[220] mt-2 w-52 rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl">
            <button role="menuitem" onClick={() => { setIsProfileMenuOpen(false); navigate('/configuracoes?secao=perfil'); }} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-gray-700 hover:bg-gray-50"><User size={16} />Perfil</button>
            <button role="menuitem" onClick={() => { setIsProfileMenuOpen(false); navigate('/configuracoes'); }} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-gray-700 hover:bg-gray-50"><Settings size={16} />Configurações</button>
            <div className="my-1 border-t border-gray-100" />
            <button role="menuitem" onClick={() => { void signOut().catch(() => toast.error('Não foi possível sair. Tente novamente.')); }} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-red-700 hover:bg-red-50"><LogOut size={16} />Sair</button>
          </div>}
        </div>
      </div>
    </header>
  );
}
