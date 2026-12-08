"use client";

import React from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BedDouble, Building2, Car, CheckCircle2, Loader2, MapPin, Maximize2, MessageCircle, XCircle } from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { formatCurrency } from '../lib/utils';

type PublicProperty = {
  title: string;
  purpose: string;
  type: string;
  price: number;
  city: string;
  neighborhood: string;
  bedrooms: number;
  suites: number;
  parking: number;
  areaM2: number;
  features: string[];
  photos: Array<{ url: string; isPrimary: boolean }>;
};

export default function PublicPropertyShare() {
  const { token = '' } = useParams();
  const { data: property, isLoading, isError } = useQuery<PublicProperty>({
    queryKey: ['public-property-share', token],
    enabled: /^[a-f0-9]{64}$/.test(token),
    queryFn: async () => {
      if (!supabase) throw new Error('Serviço indisponível');
      const { data, error } = await supabase.functions.invoke('resolve-property-share', { body: { token } });
      if (error || !data?.property) throw new Error('Link indisponível');
      return data.property as PublicProperty;
    },
    retry: false,
  });

  if (isLoading) {
    return <main className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="flex items-center gap-3 text-gray-500"><Loader2 className="animate-spin text-secondary" /> Abrindo imóvel...</div>
    </main>;
  }

  if (isError || !property) {
    return <main className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <section className="max-w-md w-full rounded-3xl border border-gray-100 bg-white p-10 text-center shadow-sm">
        <XCircle size={42} className="mx-auto text-gray-300" />
        <h1 className="mt-4 text-xl font-bold text-gray-900">Este link não está disponível</h1>
        <p className="mt-2 text-sm text-gray-500">Ele pode ter expirado, sido revogado ou o imóvel não estar mais disponível.</p>
      </section>
    </main>;
  }

  const photos = property.photos || [];
  const primary = photos.find(photo => photo.isPrimary) || photos[0];
  const gallery = photos.filter(photo => photo !== primary);
  const whatsAppText = `Olá! Veja este imóvel: ${property.title} — ${window.location.href}`;

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-secondary"><Building2 size={21} /><span className="font-black tracking-tight">MatchEstate</span></div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">Imóvel disponível</span>
        </header>

        <section className="overflow-hidden rounded-[28px] border border-gray-100 bg-white shadow-sm">
          {primary ? (
            <div className="aspect-[16/9] bg-gray-100">
              <img src={primary.url} alt={property.title} className="h-full w-full object-cover" />
            </div>
          ) : (
            <div className="aspect-[16/9] bg-gray-100 flex items-center justify-center text-sm text-gray-400">Fotos não disponíveis</div>
          )}
          {gallery.length > 0 && (
            <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-4">
              {gallery.map((photo, index) => <img key={`${photo.url}-${index}`} src={photo.url} alt={`${property.title}, foto ${index + 2}`} className="aspect-[4/3] w-full rounded-xl object-cover" />)}
            </div>
          )}
        </section>

        <section className="rounded-[28px] border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-secondary">{property.purpose} · {property.type}</p>
              <h1 className="mt-2 text-2xl font-black text-gray-900 sm:text-3xl">{property.title}</h1>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-gray-500"><MapPin size={16} /> {property.neighborhood}, {property.city}</p>
            </div>
            <p className="text-2xl font-black text-gray-900">{formatCurrency(property.price)}</p>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { icon: BedDouble, label: 'Quartos', value: property.bedrooms },
              { icon: BedDouble, label: 'Suítes', value: property.suites },
              { icon: Car, label: 'Vagas', value: property.parking },
              { icon: Maximize2, label: 'Área', value: `${property.areaM2} m²` },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-2xl bg-gray-50 p-4">
                <Icon size={18} className="text-gray-400" />
                <p className="mt-3 text-xs text-gray-500">{label}</p>
                <p className="font-bold text-gray-900">{value}</p>
              </div>
            ))}
          </div>

          {property.features.length > 0 && (
            <div className="mt-6">
              <h2 className="text-sm font-bold text-gray-900">Características</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {property.features.map(feature => <span key={feature} className="rounded-full bg-secondary/5 px-3 py-1.5 text-xs font-semibold text-secondary">{feature}</span>)}
              </div>
            </div>
          )}

          <a href={`https://wa.me/?text=${encodeURIComponent(whatsAppText)}`} target="_blank" rel="noopener noreferrer" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700">
            <MessageCircle size={18} /> Compartilhar pelo WhatsApp
          </a>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-400"><CheckCircle2 size={14} /> Link temporário · fotos protegidas</p>
        </section>
      </div>
    </main>
  );
}
