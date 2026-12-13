import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session, User, SupabaseClient } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../integrations/supabase/client';
import { useAppStore } from '../store';
import type { BrokerRole } from '../types';
import { readViewPreference, saveViewPreference } from '../lib/view-preference';
import { visibleCreci } from '../lib/utils';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: any | null;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children, client = supabase }: { children: ReactNode; client?: SupabaseClient }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const identity = useRef<string | null>(null);
  const requestVersion = useRef(0);
  const mounted = useRef(true);
  const queryClient = useQueryClient();
  const { setUser: setStoreUser, setAgency, setGlobalViewMode, setNotifications, addNotification } = useAppStore();

  const fetchProfile = useCallback(async (currentUser: User) => {
    // An old page/mutation can retain a refresh callback after account switching.
    if (!mounted.current || identity.current !== currentUser.id) return;
    const version = ++requestVersion.current;
    setLoading(true);
    setError(null);
    try {
      const [profileResult, memberResult] = await Promise.all([
        client.from('profiles').select('*, agencies(*)').eq('id', currentUser.id).single(),
        client.from('agency_members').select('agency_id, role').eq('user_id', currentUser.id).maybeSingle(),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (memberResult.error) throw memberResult.error;
      if (!mounted.current || version !== requestVersion.current || identity.current !== currentUser.id) return;
      const data = profileResult.data;
      const membership = memberResult.data;
      const role: BrokerRole = membership?.role ?? 'Autônomo';
      if (!['Dono', 'Colaborador', 'Parceiro', 'Autônomo'].includes(role)) throw new Error('Papel desconhecido');
      setProfile({ ...data, creci: visibleCreci(data.creci) });
      setStoreUser({
        id: data.id, nome: data.full_name || 'Usuária', creci: visibleCreci(data.creci),
        email: currentUser.email || '', telefone: data.telefone || '', foto: data.avatar_url || '',
        regioes: [], role, agencyId: membership?.agency_id, estado: data.estado, cidade: data.cidade,
      });
      const agency = data.agencies;
      setAgency(agency && membership ? {
        id: agency.id, nome: agency.nome, cnpj: agency.cnpj, email: agency.email,
        telefone: agency.telefone, dataCriacao: agency.created_at,
      } : null);
      const canUseAgencyView = !!membership && role !== 'Parceiro';
      let viewMode = canUseAgencyView ? readViewPreference(currentUser.id) : null;
      if (canUseAgencyView && !viewMode) {
        const [agencyClients, agencyProperties] = await Promise.all([
          client.from('clients').select('id', { count: 'exact', head: true }).eq('visibilidade', 'Agencia'),
          client.from('properties').select('id', { count: 'exact', head: true }).eq('visibilidade', 'Agencia'),
        ]);
        viewMode = !agencyClients.error && !agencyProperties.error
          && (agencyClients.count ?? 0) + (agencyProperties.count ?? 0) > 0
          ? 'agencia'
          : 'meu';
      }
      const initialMode = canUseAgencyView ? (viewMode ?? 'meu') : 'meu';
      setGlobalViewMode(initialMode);
      if (canUseAgencyView) saveViewPreference(currentUser.id, initialMode);
    } catch {
      if (mounted.current && version === requestVersion.current && identity.current === currentUser.id) {
        setProfile(null);
        setStoreUser(null);
        setAgency(null);
        setError('Não foi possível carregar seu perfil e suas permissões. Tente novamente.');
      }
    } finally {
      if (mounted.current && version === requestVersion.current) setLoading(false);
    }
  }, [client, setStoreUser, setAgency, setGlobalViewMode]);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    let revision = 0;
    const applySession = (next: Session | null) => {
      if (!active) return;
      const nextId = next?.user.id ?? null;
      if (identity.current !== nextId) {
        ++requestVersion.current;
        queryClient.clear();
        setProfile(null);
        setStoreUser(null);
        setAgency(null);
        setNotifications([]);
        setGlobalViewMode('meu');
        setError(null);
        setLoading(!!nextId);
      }
      identity.current = nextId;
      setSession(next);
      setUser(next?.user ?? null);
      if (!nextId) setLoading(false);
    };
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, next) => {
      ++revision;
      // No asynchronous Supabase calls inside the auth callback.
      applySession(next);
    });
    const initialRevision = revision;
    client.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active || revision !== initialRevision) return;
      if (sessionError) {
        applySession(null);
        setError('Não foi possível recuperar sua sessão. Entre novamente.');
      } else applySession(data.session);
    }).catch(() => {
      if (!active || revision !== initialRevision) return;
      applySession(null);
      setError('Não foi possível recuperar sua sessão. Entre novamente.');
    });
    return () => { active = false; mounted.current = false; ++requestVersion.current; subscription.unsubscribe(); };
  }, [client, queryClient, setStoreUser, setAgency, setNotifications, setGlobalViewMode]);

  useEffect(() => {
    if (user) void fetchProfile(user);
  }, [user?.id, fetchProfile]);

  useEffect(() => {
    if (!user || !profile) return;
    const id = user.id;
    const channel = client.channel('client-notifications-' + id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'clients', filter: 'corretor_id=eq.' + id }, payload => {
        if (identity.current !== id) return;
        const lead = payload.new;
        if (lead.funnel_stage !== 'Novo Lead') return;
        addNotification({ id: 'client-' + lead.id, titulo: 'Novo lead', mensagem: lead.nome,
          tipo: 'cliente', lida: false, data: lead.data_cadastro, link: '/clientes/' + lead.id });
      }).subscribe();
    return () => { void client.removeChannel(channel); };
  }, [client, user?.id, profile, addNotification]);

  const signOut = async () => {
    const { error } = await client.auth.signOut();
    if (error) throw error;
  };
  const refreshProfile = async () => { if (user) await fetchProfile(user); };
  return <AuthContext.Provider value={{ session, user, profile, loading, error, signOut, refreshProfile }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth requires AuthProvider');
  return value;
}
