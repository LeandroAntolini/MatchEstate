/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createBrowserRouter, createRoutesFromElements, RouterProvider, Route, Navigate, Outlet } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './components/AuthProvider';
import Dashboard from './pages/Dashboard';
import MeuDia from './pages/MeuDia';
import Clientes from './pages/Clientes';
import NovoCliente from './pages/NovoCliente';
import EditarCliente from './pages/EditarCliente';
import ClienteDetalhes from './pages/ClienteDetalhes';
import Imoveis from './pages/Imoveis';
import ImovelDetalhes from './pages/ImovelDetalhes';
import PublicPropertyShare from './pages/PublicPropertyShare';
import PublicClientSelection from './pages/PublicClientSelection';
import PublicLandingPage from './pages/PublicLandingPage';
import LandingPage, { LandingPageEditor } from './pages/LandingPage';
import Matches from './pages/Matches';
import Dados from './pages/Dados';
import Login from './pages/Login';
import Configuracoes from './pages/Configuracoes';
import Integracoes from './pages/Integracoes';
import Notificacoes from './pages/Notificacoes';
import Agencias from './pages/Agencias';
import Construtoras from './pages/Construtoras';
import NovoImovel from './pages/NovoImovel';
import EditarImovel from './pages/EditarImovel';
import React from 'react';
import toast from 'react-hot-toast';

const queryClient = new QueryClient();

function ProtectedRoute() {
  const { session, loading, error, refreshProfile, signOut } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-4 border-secondary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (error) {
    return <main className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md space-y-4">
        <p role="alert">{error}</p>
        <button className="px-4 py-2 rounded-lg bg-secondary text-white" onClick={() => void refreshProfile()}>Tentar novamente</button>
        <button className="px-4 py-2" onClick={() => void signOut().catch(() => toast.error('Não foi possível sair. Tente novamente.'))}>Sair</button>
      </div>
    </main>;
  }

  return <Outlet />;
}

const router = createBrowserRouter(createRoutesFromElements(<>
            <Route path="/login" element={<Login />} />
            <Route path="/integracoes/auth0/callback" element={<Integracoes />} />

            {/* Rota Pública da Landing Page */}

            {/* Rota Pública do Site Personalizado */}

            {/* Rota Pública de Imóveis */}
            <Route path="/imovel-compartilhado/:token" element={<PublicPropertyShare />} />
            <Route path="/selecao/:token" element={<PublicClientSelection />} />
            <Route path="/lp/:slug" element={<PublicLandingPage />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<Layout />}>
                <Route index element={<MeuDia />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="clientes" element={<Clientes />} />
                <Route path="clientes/novo" element={<NovoCliente />} />
                <Route path="clientes/editar/:id" element={<EditarCliente />} />
                <Route path="clientes/:id" element={<ClienteDetalhes />} />
                <Route path="imoveis" element={<Imoveis />} />
                <Route path="imoveis/novo" element={<NovoImovel />} />
                <Route path="imoveis/editar/:id" element={<EditarImovel />} />
                <Route path="imoveis/:id" element={<ImovelDetalhes />} />
                <Route path="matches" element={<Matches />} />
                <Route path="construtoras" element={<Construtoras />} />
                <Route path="corretores" element={<Navigate to="/imobiliarias" replace />} />
                <Route path="dados" element={<Dados />} />
                <Route path="configuracoes" element={<Configuracoes />} />
                <Route path="integracoes" element={<Integracoes />} />
                <Route path="notificacoes" element={<Notificacoes />} />
                <Route path="imobiliarias" element={<Agencias />} />
                <Route path="landingpage" element={<LandingPage />} />
                <Route path="landingpage/editar" element={<LandingPageEditor />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Route>
</>));

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  );
}


