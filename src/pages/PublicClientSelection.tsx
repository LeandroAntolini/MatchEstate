"use client";

import React from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BedDouble, Building2, Car, Loader2, MapPin, Maximize2, MessageCircle, XCircle } from 'lucide-react';
import { supabase, supabaseConfiguration } from '../integrations/supabase/client';
import { formatCurrency } from '../lib/utils';

type SharedProperty = {
  title: string; purpose: string; type: string; price: number; city: string; neighborhood: string;
  bedrooms: number; suites: number; parking: number; areaM2: number;
  photos: Array<{ url: string; isPrimary: boolean }>;
};
type PublicSelection = { properties: SharedProperty[]; selection: { expiresAt: string }; broker: { name: string; phone: string } };

function whatsappLink(phone: string, message: string) {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return digits.length >= 12 && digits.length <= 13 ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : null;
}

export default function PublicClientSelection() {
  const { token = '' } = useParams();
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery<PublicSelection>({
    queryKey: ['public-client-selection', token],
    enabled: /^[a-f0-9]{64}$/.test(token),
    queryFn: async ({ signal }) => {
      const controller = new AbortController();
      const abortFromQuery = () => controller.abort();
      signal.addEventListener('abort', abortFromQuery, { once: true });
      let timeoutId = 0;
      const timeout = new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => {
          controller.abort();
          reject(new Error('A seleção demorou para responder. Confira sua conexão e tente novamente.'));
        }, 15_000);
      });
      try {
        const request = (async () => {
          const response = await fetch(`${supabaseConfiguration!.url}/functions/v1/resolve-client-selection`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: supabaseConfiguration!.key },
            body: JSON.stringify({ token }),
            signal: controller.signal,
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result?.error || 'Falha ao carregar a seleção.');
          if (!Array.isArray(result?.properties) || result.properties.length === 0) throw new Error(result?.error || 'Esta seleção não tem imóveis disponíveis.');
          return result as PublicSelection;
        })();
        return await Promise.race([request, timeout]);
      } catch (cause) {
        if (controller.signal.aborted && !(cause instanceof Error && cause.message.includes('demorou para responder'))) throw new Error('A seleção demorou para responder. Confira sua conexão e tente novamente.');
        throw cause instanceof Error ? cause : new Error('Não foi possível abrir esta seleção.');
      } finally {
        window.clearTimeout(timeoutId);
        signal.removeEventListener('abort', abortFromQuery);
      }
    },
    retry: false,
    staleTime: 30_000,
  });

  if (!/^[a-f0-9]{64}$/.test(token)) return <Unavailable message="O link da seleção está incompleto ou inválido." />;
  if (isLoading) return <main className="min-h-screen flex items-center justify-center bg-gray-50"><div role="status" className="flex items-center gap-3 text-gray-500"><Loader2 className="animate-spin text-secondary" /> Abrindo seleção...</div></main>;
  if (isError || !data) return <Unavailable message={error instanceof Error ? error.message : 'O link pode ter expirado ou sido revogado.'} retry={() => void refetch()} retrying={isFetching} />;

  return <main className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6">
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex items-center gap-2 text-secondary"><Building2 size={22} /><span className="font-black tracking-tight">MatchEstate</span></header>
      <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-secondary">Seleção personalizada</p>
        <h1 className="mt-2 text-2xl font-black text-gray-900 sm:text-3xl">Imóveis que combinam com você</h1>
        <p className="mt-2 text-sm text-gray-500">Confira as opções selecionadas para o seu perfil.</p>
      </section>
      <div className="space-y-5">
        {data.properties.map((property, index) => {
          const primary = property.photos?.find(photo => photo.isPrimary) || property.photos?.[0];
          return <article key={`${property.title}-${index}`} className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm sm:grid sm:grid-cols-[minmax(240px,0.9fr)_1.1fr]">
            <div className="aspect-[16/10] bg-gray-100 sm:aspect-auto sm:min-h-64">{primary ? <img src={primary.url} alt={property.title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-gray-400">Foto indisponível</div>}</div>
            <div className="p-5 sm:p-7">
              <p className="text-xs font-bold uppercase tracking-wider text-secondary">{property.purpose} · {property.type}</p>
              <h2 className="mt-2 text-xl font-black text-gray-900">{property.title}</h2>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-gray-500"><MapPin size={16} /> {property.neighborhood}, {property.city}</p>
              <p className="mt-5 text-2xl font-black text-gray-900">{formatCurrency(property.price)}</p>
              <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { icon: BedDouble, label: 'Quartos', value: property.bedrooms },
                  { icon: BedDouble, label: 'Suítes', value: property.suites },
                  { icon: Car, label: 'Vagas', value: property.parking },
                  { icon: Maximize2, label: 'Área', value: `${property.areaM2} m²` },
                ].map(({ icon: Icon, label, value }) => <div key={label} className="rounded-xl bg-gray-50 p-3"><Icon size={16} className="text-gray-400" /><p className="mt-2 text-[11px] text-gray-500">{label}</p><p className="text-sm font-bold text-gray-900">{value}</p></div>)}
              </div>
            </div>
          </article>;
        })}
      </div>
      {whatsappLink(data.broker?.phone || '', `Olá, ${data.broker?.name || 'corretora'}! Vi a seleção de imóveis e gostaria de conversar.`) && <a href={whatsappLink(data.broker.phone, `Olá, ${data.broker.name || 'corretora'}! Vi a seleção de imóveis e gostaria de conversar.`)!} target="_blank" rel="noopener noreferrer" className="mx-auto inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 font-bold text-white shadow-sm hover:bg-emerald-700"><MessageCircle size={18} /> Conversar com a corretora pelo WhatsApp</a>}
      <p className="text-center text-xs text-gray-400">Link temporário válido até {new Date(data.selection.expiresAt).toLocaleDateString('pt-BR')}.</p>
    </div>
  </main>;
}

function Unavailable({ message, retry, retrying = false }: { message: string; retry?: () => void; retrying?: boolean }) {
  return <main className="flex min-h-screen items-center justify-center bg-gray-50 p-6"><section className="max-w-md rounded-3xl border border-gray-100 bg-white p-8 text-center shadow-sm"><XCircle size={42} className="mx-auto text-gray-300" /><h1 className="mt-4 text-xl font-bold text-gray-900">Esta seleção não está disponível</h1><p role="alert" className="mt-2 text-sm text-gray-500">{message}</p>{retry && <button type="button" onClick={retry} disabled={retrying} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-secondary px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{retrying && <Loader2 className="animate-spin" size={16} />} Tentar novamente</button>}</section></main>;
}
