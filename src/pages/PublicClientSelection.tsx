"use client";

import React from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BedDouble, Building2, Car, Loader2, MapPin, Maximize2, XCircle } from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { formatCurrency } from '../lib/utils';

type SharedProperty = {
  title: string; purpose: string; type: string; price: number; city: string; neighborhood: string;
  bedrooms: number; suites: number; parking: number; areaM2: number;
  photos: Array<{ url: string; isPrimary: boolean }>;
};

export default function PublicClientSelection() {
  const { token = '' } = useParams();
  const { data, isLoading, isError } = useQuery<{ properties: SharedProperty[]; selection: { expiresAt: string } }>({
    queryKey: ['public-client-selection', token],
    enabled: /^[a-f0-9]{64}$/.test(token),
    queryFn: async () => {
      const { data: result, error } = await supabase.functions.invoke('resolve-client-selection', { body: { token } });
      if (error || !Array.isArray(result?.properties) || result.properties.length === 0) throw new Error('Seleção indisponível');
      return result;
    },
    retry: false,
  });

  if (isLoading) return <main className="min-h-screen flex items-center justify-center bg-gray-50"><div className="flex items-center gap-3 text-gray-500"><Loader2 className="animate-spin text-secondary" /> Abrindo seleção...</div></main>;
  if (isError || !data) return <main className="min-h-screen flex items-center justify-center bg-gray-50 p-6"><section className="max-w-md rounded-3xl border border-gray-100 bg-white p-10 text-center shadow-sm"><XCircle size={42} className="mx-auto text-gray-300" /><h1 className="mt-4 text-xl font-bold text-gray-900">Esta seleção não está disponível</h1><p className="mt-2 text-sm text-gray-500">O link pode ter expirado ou sido revogado.</p></section></main>;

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
      <p className="text-center text-xs text-gray-400">Link temporário válido até {new Date(data.selection.expiresAt).toLocaleDateString('pt-BR')}.</p>
    </div>
  </main>;
}
