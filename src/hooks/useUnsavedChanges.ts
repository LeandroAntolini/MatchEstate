import { useCallback, useEffect, useRef } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router-dom';
import toast from 'react-hot-toast';

export function useUnsavedChanges(dirty: boolean, pending = false) {
  const saved = useRef(false);
  const blocker = useBlocker(() => !saved.current && (pending || dirty));
  useBeforeUnload(useCallback(event => {
    if (!saved.current && (pending || dirty)) { event.preventDefault(); event.returnValue = ''; }
  }, [dirty, pending]));
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (pending) { toast('Aguarde a confirmação do salvamento antes de sair.'); blocker.reset(); return; }
    if (window.confirm('Há alterações não salvas. Deseja sair e descartá-las?')) blocker.proceed();
    else blocker.reset();
  }, [blocker, pending]);
  return () => { saved.current = true; };
}
