import test from 'node:test';
import assert from 'node:assert/strict';
import { readSupabaseConfig } from '../src/integrations/supabase/config';

test('missing configuration does not connect to the previous project', () => {
  assert.equal(readSupabaseConfig({}).config, null);
});
test('accepts HTTPS with a publishable key and local HTTP', () => {
  for (const url of ['https://example.supabase.co', 'http://127.0.0.1:54321']) {
    assert.ok(readSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' }).config);
  }
});
test('rejects server keys, privileged JWTs and remote HTTP without echoing keys', () => {
  const jwt = `header.${btoa(JSON.stringify({ role: 'service_role' }))}.signature`;
  for (const key of ['sb_secret_private', jwt, 'invalid']) {
    const result = readSupabaseConfig({ VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: key });
    assert.equal(result.config, null);
    assert.ok(!result.error.includes(key));
  }
  assert.equal(readSupabaseConfig({ VITE_SUPABASE_URL: 'http://example.com', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' }).config, null);
});
