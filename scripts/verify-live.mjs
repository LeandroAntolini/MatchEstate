import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const values = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
  .split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => {
    const index = line.indexOf('='); return [line.slice(0, index), line.slice(index + 1)];
  }));
assert.equal(values.VITE_SUPABASE_URL, 'https://kwydnukezwtvxoyqhalr.supabase.co');
const client = createClient(values.VITE_SUPABASE_URL, values.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
for (const table of ['clients', 'properties']) {
  const { data, error } = await client.from(table).select('id');
  assert.equal(error, null);
  assert.deepEqual(data, []);
}
const profiles = await client.from('profiles').select('id');
assert.ok(profiles.error, 'Anonymous access to profiles must be denied');
const followups = await client.from('client_followups').select('client_id');
assert.ok(followups.error, 'Anonymous followup access must be denied');
const visits = await client.from('client_visits').select('id');
assert.ok(visits.error, 'Anonymous visit access must be denied');
const duplicates = await client.rpc('find_duplicate_clients', { p_phone: '', p_email: '', p_exclude_id: null });
assert.ok(duplicates.error, 'Anonymous duplicate lookup must be denied');
const createAgency = await client.rpc('create_agency', { p_nome: 'Unauthorized request' });
assert.ok(createAgency.error, 'Anonymous administrative RPC must be denied');
const media = await client.storage.from('property-media').list('', { limit: 10 });
assert.ok(media.error || media.data.length === 0, 'Anonymous storage list must expose no objects');
const auth = await fetch(values.VITE_SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: values.VITE_SUPABASE_PUBLISHABLE_KEY } });
assert.equal(auth.status, 200);
const settings = await auth.json();
const page = await fetch('https://matchestate-delta.vercel.app/login');
assert.equal(page.status, 200);
assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
assert.equal(page.headers.get('x-frame-options'), 'DENY');
assert.ok(page.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
console.log(JSON.stringify({ anonymousDataAccess: 'blocked', anonymousAdministrativeRpc: 'blocked', anonymousStorageListing: 'blocked', deploymentHttp: page.status, securityHeaders: 'present', emailConfirmationRequired: settings.mailer_autoconfirm === false, signupDisabled: settings.disable_signup === true }));
