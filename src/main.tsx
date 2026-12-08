import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import App from './App.tsx';
import { supabase } from './integrations/supabase/client';
import { SupabaseSetup } from './components/SupabaseSetup';
import './index.css';

// Registro do Service Worker para o PWA (instalação móvel)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(registration => {
        console.log('PWA ServiceWorker registrado com sucesso: ', registration.scope);
      })
      .catch(err => {
        console.log('Falha ao registrar o PWA ServiceWorker: ', err);
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Toaster position="top-right" />
    {supabase ? <App /> : <SupabaseSetup />}
  </StrictMode>,
);
