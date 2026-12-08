import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, useState } from 'react';
import { act, create } from 'react-test-renderer';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { useUnsavedChanges } from '../src/hooks/useUnsavedChanges';

test('navigation preserves an unsaved form when cancelled, and successful save permits leaving', async () => {
  const previousWindow = globalThis.window;
  const listeners = new Map<string, (event: any) => void>();
  let confirmations = 0;
  globalThis.window = {
    addEventListener: (name: string, listener: any) => listeners.set(name, listener),
    removeEventListener: (name: string) => listeners.delete(name),
    confirm: () => { confirmations++; return false; },
  } as any;
  let markSaved: () => void;
  let setPending: (pending: boolean) => void;
  function Draft() { const [pending, set] = useState(false); setPending = set; markSaved = useUnsavedChanges(true, pending); return h('input', { defaultValue: 'Rascunho preservado' }); }
  const router = createMemoryRouter([{ path: '/', element: h(Draft) }, { path: '/other', element: h('p', null, 'Outra tela') }]);
  let tree: ReturnType<typeof create>;
  try {
    await act(async () => { tree = create(h(RouterProvider, { router })); });
    let prevented = false;
    listeners.get('beforeunload')!({ preventDefault: () => { prevented = true; }, returnValue: undefined });
    assert.equal(prevented, true);
    await act(async () => { await router.navigate('/other'); });
    assert.equal(router.state.location.pathname, '/');
    assert.equal(tree!.root.findByType('input').props.defaultValue, 'Rascunho preservado');
    assert.equal(confirmations, 1);
    await act(async () => { setPending(true); });
    await act(async () => { await router.navigate('/other'); });
    assert.equal(router.state.location.pathname, '/');
    assert.equal(confirmations, 1, 'pending save blocks navigation without offering to discard');
    // onSuccess can navigate before React clears the pending mutation state.
    await act(async () => { markSaved(); await router.navigate('/other'); });
    assert.equal(router.state.location.pathname, '/other');
    assert.equal(confirmations, 1);
  } finally {
    await act(async () => { tree?.unmount(); });
    router.dispose();
    globalThis.window = previousWindow;
  }
});
