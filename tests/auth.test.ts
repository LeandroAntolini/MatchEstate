import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { act, create } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthProvider, useAuth } from '../src/components/AuthProvider';
import { useAppStore } from '../src/store';

function fakeClient() {
  let listener: (event: string, session: any) => void;
  let resolveSession: (result: any) => void;
  const initial = new Promise(resolve => { resolveSession = resolve; });
  const requests: { table: string; id: string; resolve: (value: any) => void }[] = [];
  const client = {
    auth: {
      getSession: () => initial,
      onAuthStateChange: (callback: typeof listener) => { listener = callback; return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: async () => { listener('SIGNED_OUT', null); return { error: null }; },
    },
    from(table: string) {
      return { select: () => ({ eq: (_column: string, id: string) => {
        const value = new Promise(resolve => { requests.push({ table, id, resolve }); });
        return { single: () => value, maybeSingle: () => value };
      } }) };
    },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel: async () => {},
  };
  const session = (id: string) => ({ user: { id, email: id + '@example.com' } });
  return {
    client: client as unknown as SupabaseClient,
    requests,
    signIn: (id: string) => listener('SIGNED_IN', session(id)),
    initialSession: (id: string | null) => resolveSession({ data: { session: id ? session(id) : null }, error: null }),
    resolveProfile: (id: string, error = false) => {
      const pending = requests.filter(request => request.id === id);
      for (const request of pending) request.resolve(error ? { data: null, error: new Error('failure') } : {
        data: request.table === 'profiles'
          ? { id, full_name: id, agency_id: 'agency-' + id, agencies: { id: 'agency-' + id, nome: id } }
          : { role: 'Dono', agency_id: 'agency-' + id }, error: null,
      });
    },
  };
}

test('old refresh cannot invalidate a new account; switching and signout clear private state', async () => {
  const fake = fakeClient();
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let auth: ReturnType<typeof useAuth>;
  function Probe() { auth = useAuth(); return null; }
  let tree: ReturnType<typeof create>;
  await act(async () => { tree = create(h(QueryClientProvider, { client: queries }, h(AuthProvider, { client: fake.client, children: h(Probe) }))); });
  await act(async () => { fake.initialSession('A'); });
  await act(async () => { fake.resolveProfile('A'); });
  assert.equal(useAppStore.getState().user.id, 'A');
  const refreshA = auth.refreshProfile;
  queries.setQueryData(['private-clients'], [{ name: 'A private lead' }]);
  useAppStore.getState().setNotifications([{ id: 'private', titulo: 'A', mensagem: 'private', tipo: 'cliente', data: '', lida: false }]);

  await act(async () => { fake.signIn('B'); });
  assert.equal(queries.getQueryData(['private-clients']), undefined);
  assert.equal(useAppStore.getState().user, null);
  assert.deepEqual(useAppStore.getState().notifications, []);
  const requestCount = fake.requests.length;
  let staleRefresh: Promise<void>;
  await act(async () => { staleRefresh = refreshA(); });
  assert.equal(fake.requests.length, requestCount, 'stale refresh must not issue requests');
  assert.equal(auth.loading, true, 'B must remain loading until B data arrives');
  await act(async () => { fake.resolveProfile('B'); });
  await staleRefresh;
  assert.equal(auth.loading, false);
  assert.equal(auth.profile.id, 'B');
  assert.equal(useAppStore.getState().user.id, 'B');
  assert.equal(useAppStore.getState().user.role, 'Dono');

  queries.setQueryData(['private-clients'], ['B private lead']);
  await act(async () => { await auth.signOut(); });
  assert.equal(auth.user, null);
  assert.equal(auth.profile, null);
  assert.equal(useAppStore.getState().user, null);
  assert.equal(useAppStore.getState().agency, null);
  assert.equal(queries.getQueryData(['private-clients']), undefined);
  await act(async () => { tree.unmount(); });
  queries.clear();
});

test('delayed profile and initial session responses cannot overwrite a new identity', async () => {
  const fake = fakeClient();
  const queries = new QueryClient();
  let auth: ReturnType<typeof useAuth>;
  function Probe() { auth = useAuth(); return null; }
  let tree: ReturnType<typeof create>;
  await act(async () => { tree = create(h(QueryClientProvider, { client: queries }, h(AuthProvider, { client: fake.client, children: h(Probe) }))); });
  await act(async () => { fake.signIn('A'); });
  await act(async () => { fake.signIn('B'); });
  await act(async () => { fake.resolveProfile('B'); });
  await act(async () => { fake.resolveProfile('A'); fake.initialSession('A'); });
  assert.equal(auth.user.id, 'B');
  assert.equal(auth.profile.id, 'B');
  assert.equal(useAppStore.getState().user.id, 'B');
  await act(async () => { tree.unmount(); });
  queries.clear();
});

test('profile failures show an error without granting a fallback role', async () => {
  const fake = fakeClient();
  const queries = new QueryClient();
  let auth: ReturnType<typeof useAuth>;
  function Probe() { auth = useAuth(); return null; }
  let tree: ReturnType<typeof create>;
  await act(async () => { tree = create(h(QueryClientProvider, { client: queries }, h(AuthProvider, { client: fake.client, children: h(Probe) }))); });
  await act(async () => { fake.initialSession('A'); });
  await act(async () => { fake.resolveProfile('A', true); });
  assert.ok(auth.error);
  assert.equal(auth.loading, false);
  assert.equal(auth.profile, null);
  assert.equal(useAppStore.getState().user, null);
  await act(async () => { tree.unmount(); });
  queries.clear();
});
