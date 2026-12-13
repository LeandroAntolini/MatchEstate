import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Building2, BedDouble, Car, MapPin, Maximize2, MessageCircle, ShieldCheck, UserPlus } from 'lucide-react';
import { formatCurrency } from '../lib/utils';
import { PrivateImage } from './PrivateImage';
import { supabase } from '../integrations/supabase/client';
import { visibleCreci } from '../lib/utils';

export type LandingPageProperty = {
  id: string;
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

export type LandingPageData = {
  slug: string;
  headline: string;
  intro: string;
  whatsapp: string;
  published: boolean;
  brokerName: string;
  creci: string;
  agencyName: string;
  pixelId?: string;
  properties: LandingPageProperty[];
};

function Photo({ src, alt, privatePhoto = false, className = '' }: { src: string; alt: string; privatePhoto?: boolean; className?: string }) {
  if (privatePhoto) return <PrivateImage src={src} alt={alt} loading="lazy" className={className} />;
  return <img src={src} alt={alt} loading="lazy" className={className} />;
}

function whatsappHref(number: string, message: string) {
  if (!number) return '';
  const normalized = number.replace(/\D/g, '');
  const international = normalized.startsWith('55') ? normalized : '55' + normalized;
  return 'https://wa.me/' + international + '?text=' + encodeURIComponent(message);
}

function EmptyPhoto({ className = '' }: { className?: string }) {
  return (
    <div className={'flex items-center justify-center bg-[#e9ece8] text-[#78847d] ' + className}>
      <Building2 size={34} strokeWidth={1.35} aria-hidden="true" />
    </div>
  );
}

export default function LandingPageContent({ page, preview = false, privatePhotos = false }: { page: LandingPageData; preview?: boolean; privatePhotos?: boolean }) {
  const creci = visibleCreci(page.creci);
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadPropertyId, setLeadPropertyId] = useState('');
  const [leadError, setLeadError] = useState('');
  const [leadSent, setLeadSent] = useState(false);
  const [leadSaving, setLeadSaving] = useState(false);
  const leadFormRef = useRef<HTMLElement>(null);
  const featured = page.properties[0];
  const featuredPhoto = featured?.photos.find(photo => photo.isPrimary) || featured?.photos[0];
  const canContact = Boolean(page.whatsapp) && (page.published || preview);
  const publicUrl = preview || typeof window === 'undefined' ? '' : window.location.origin + '/lp/' + page.slug;

  const sessionId = () => {
    let value = sessionStorage.getItem('matchestate-lp-session');
    if (!value) { value = crypto.randomUUID(); sessionStorage.setItem('matchestate-lp-session', value); }
    return value;
  };

  useEffect(() => {
    if (preview || !page.published) return;
    const currentSessionId = sessionId();
    void supabase.rpc('track_broker_landing_page_event', {
      p_slug: page.slug, p_event_type: 'page_view', p_property_id: null, p_session_id: currentSessionId,
    });
    if (page.pixelId && !document.querySelector(`script[data-matchestate-pixel="${page.pixelId}"]`)) {
      const win = window as typeof window & { fbq?: (...args: unknown[]) => void; _fbq?: unknown };
      if (!win.fbq) {
        const fbq: any = function(...args: unknown[]) { if (fbq.callMethod) fbq.callMethod.apply(fbq, args); else fbq.queue.push(args); };
        fbq.queue = []; fbq.loaded = true; fbq.version = '2.0'; win.fbq = fbq; win._fbq = fbq;
        const script = document.createElement('script'); script.async = true;
        script.src = 'https://connect.facebook.net/en_US/fbevents.js';
        script.dataset.matchestatePixel = page.pixelId;
        document.head.appendChild(script);
      }
      win.fbq?.('init', page.pixelId);
    }
    if (page.pixelId) (window as any).fbq?.('track', 'PageView');
  }, [page.slug, page.published, page.pixelId, preview]);

  const trackEvent = (eventType: 'interest_click' | 'whatsapp_click', propertyId: string | null = null) => {
    if (preview || !page.published) return;
    void supabase.rpc('track_broker_landing_page_event', {
      p_slug: page.slug, p_event_type: eventType, p_property_id: propertyId, p_session_id: sessionId(),
    });
  };

  const submitLead = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setLeadError(''); setLeadSaving(true);
    const params = new URLSearchParams(window.location.search);
    const { error } = await supabase.rpc('create_broker_landing_page_lead', {
      p_slug: page.slug, p_nome: leadName.trim(), p_telefone: leadPhone,
      p_property_id: leadPropertyId || null,
      p_utm_source: params.get('utm_source'), p_utm_medium: params.get('utm_medium'),
      p_utm_campaign: params.get('utm_campaign'), p_session_id: sessionId(),
    });
    setLeadSaving(false);
    if (error) { setLeadError(error.message || 'Não foi possível enviar agora. Tente novamente.'); return; }
    if (page.pixelId) (window as any).fbq?.('track', 'Lead');
    setLeadSent(true);
  };

  return (
    <main className="min-h-screen bg-[#f5f5f1] text-[#1d2825]">
      <div className="mx-auto max-w-7xl px-4 sm:px-8">
        <header className="flex items-center justify-between border-b border-[#dfe2dc] py-5">
          <a href={publicUrl || '/'} className="inline-flex items-center gap-3" aria-label="MatchEstate">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#252f2c] text-white"><Building2 size={21} aria-hidden="true" /></span>
            <span>
              <span className="block text-sm font-extrabold tracking-tight">MatchEstate</span>
              <span className="block text-xs text-[#6f7973]">{page.agencyName || 'Imóveis de ' + page.brokerName}</span>
            </span>
          </a>
          {canContact && (
            <a onClick={() => trackEvent('whatsapp_click')} href={whatsappHref(page.whatsapp, 'Olá, ' + page.brokerName + '! Encontrei sua LandingPage e gostaria de conversar. ' + publicUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#147d55] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0f6846]">
              <MessageCircle size={17} aria-hidden="true" /> <span className="hidden sm:inline">Fale pelo WhatsApp</span><span className="sm:hidden">WhatsApp</span>
            </a>
          )}
        </header>

        {preview && (
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#d6dfd7] bg-white px-4 py-3 text-sm text-[#52615a]" role="status">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#147d55]" aria-hidden="true" />
            {page.published ? 'Prévia das alterações. O link público continua mostrando a última versão salva.' : 'Prévia privada. A página só poderá ser acessada pelo link depois de publicada.'}
          </div>
        )}

        <section className="grid items-center gap-8 py-9 sm:py-12 lg:grid-cols-[0.86fr_1.14fr] lg:gap-14 lg:py-16">
          <div className="max-w-xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#147d55]">{page.agencyName || 'Curadoria imobiliária'}</p>
            <h1 className="mt-4 font-serif text-4xl font-semibold leading-[1.08] tracking-tight text-[#1d2825] sm:text-5xl lg:text-[3.6rem]">{page.headline}</h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-[#68736d] sm:text-lg">{page.intro}</p>
            <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#4e5a54]">
              <span className="font-semibold">{page.brokerName}</span>
              {creci && <><span aria-hidden="true" className="text-[#a0aaa3]">·</span><span>CRECI {creci}</span></>}
            </div>
            {canContact ? (
              <a onClick={() => trackEvent('whatsapp_click')} href={whatsappHref(page.whatsapp, 'Olá, ' + page.brokerName + '! Quero saber mais sobre os imóveis da sua página. ' + publicUrl)} target="_blank" rel="noopener noreferrer" className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[#147d55] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0f6846]">
                <MessageCircle size={18} aria-hidden="true" /> Conversar com o corretor
              </a>
            ) : preview ? (
              <p className="mt-7 text-sm text-[#69766e]">Adicione um WhatsApp válido para habilitar o contato ao publicar.</p>
            ) : null}
          </div>

          <div className="relative overflow-hidden rounded-[1.75rem] bg-[#e9ece8]">
            {featuredPhoto ? (
              <Photo src={featuredPhoto.url} alt={featured.title} privatePhoto={privatePhotos} className="aspect-[4/3] w-full object-cover sm:aspect-[1.3/1]" />
            ) : (
              <EmptyPhoto className="aspect-[4/3] sm:aspect-[1.3/1]" />
            )}
            {featured && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent px-5 pb-5 pt-20 text-white sm:px-7 sm:pb-7">
                <p className="text-xs font-semibold uppercase tracking-wider text-white/80">Imóvel em destaque</p>
                <p className="mt-1 text-xl font-bold sm:text-2xl">{featured.title}</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-white/85"><MapPin size={15} aria-hidden="true" /> {featured.neighborhood}, {featured.city}</p>
              </div>
            )}
          </div>
        </section>

        <section className="pb-14 pt-4 sm:pb-20" aria-labelledby="landing-properties-title">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#dfe2dc] pb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#147d55]">Seleção atual</p>
              <h2 id="landing-properties-title" className="mt-2 text-2xl font-semibold tracking-tight text-[#1d2825] sm:text-3xl">Imóveis disponíveis</h2>
            </div>
            <p className="text-sm text-[#68736d]">{page.properties.length} {page.properties.length === 1 ? 'imóvel' : 'imóveis'}</p>
          </div>

          {page.properties.length ? (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {page.properties.map(property => {
                const photo = property.photos.find(item => item.isPrimary) || property.photos[0];
                const message = 'Olá, ' + page.brokerName + '! Tenho interesse no imóvel ' + property.title + '. ' + publicUrl;
                return (
                  <article key={property.id} className="overflow-hidden rounded-2xl border border-[#e0e3de] bg-white transition-shadow hover:shadow-md">
                    {photo ? (
                      <Photo src={photo.url} alt={property.title} privatePhoto={privatePhotos} className="aspect-[4/3] w-full object-cover" />
                    ) : (
                      <EmptyPhoto className="aspect-[4/3]" />
                    )}
                    <div className="p-5">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#147d55]">{property.purpose} · {property.type}</p>
                      <h3 className="mt-2 text-lg font-semibold leading-snug text-[#1d2825]">{property.title}</h3>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-[#68736d]"><MapPin size={15} aria-hidden="true" /> {property.neighborhood}, {property.city}</p>
                      <p className="mt-4 text-xl font-bold tracking-tight text-[#1d2825]">{formatCurrency(property.price)}</p>
                      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-[#eceeea] pt-3 text-xs font-medium text-[#59655e]">
                        <span className="inline-flex items-center gap-1.5"><BedDouble size={15} aria-hidden="true" /> {property.bedrooms} {property.bedrooms === 1 ? 'quarto' : 'quartos'}</span>
                        <span className="inline-flex items-center gap-1.5"><Car size={15} aria-hidden="true" /> {property.parking} {property.parking === 1 ? 'vaga' : 'vagas'}</span>
                        <span className="inline-flex items-center gap-1.5"><Maximize2 size={15} aria-hidden="true" /> {property.areaM2.toLocaleString('pt-BR')} m²</span>
                      </div>
                      {canContact && (
                        <>
                        <a onClick={() => { trackEvent('interest_click', property.id); trackEvent('whatsapp_click', property.id); }} href={whatsappHref(page.whatsapp, message)} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#b8d7c7] px-4 py-3 text-sm font-semibold text-[#147d55] transition-colors hover:bg-[#edf7f1]">
                          <MessageCircle size={17} aria-hidden="true" /> Tenho interesse
                        </a>
                        {!preview && page.published && <button type="button" onClick={() => { setLeadPropertyId(property.id); leadFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#dfe2dc] px-4 py-3 text-sm font-semibold text-[#4e5a54] hover:bg-[#f5f5f1]"><UserPlus size={16} /> Quero receber opções deste imóvel</button>}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="mt-6 rounded-2xl border border-dashed border-[#cbd3cc] bg-white/60 px-5 py-8 text-sm text-[#68736d]">Novos imóveis serão adicionados a esta seleção em breve.</p>
          )}
        </section>

        {!preview && page.published && <section ref={leadFormRef} aria-labelledby="landing-lead-title" className="mb-12 scroll-mt-6 rounded-2xl border border-[#dfe2dc] bg-white p-5 sm:p-7">
          <h2 id="landing-lead-title" className="text-xl font-semibold">Quero receber opções</h2>
          <p className="mt-1 text-sm text-[#68736d]">Deixe seu nome e WhatsApp para o corretor entrar em contato.</p>
          {leadSent ? <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">Pronto! Seu interesse foi enviado ao corretor.</p> : <form onSubmit={event => void submitLead(event)} className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="min-w-0 space-y-1 text-sm font-medium"><span>Nome</span><input required maxLength={160} value={leadName} onChange={event => setLeadName(event.target.value)} autoComplete="name" className="w-full min-w-0 rounded-lg border border-[#dfe2dc] px-3 py-3 text-sm" /></label>
            <label className="min-w-0 space-y-1 text-sm font-medium"><span>WhatsApp</span><input required inputMode="tel" autoComplete="tel" maxLength={30} value={leadPhone} onChange={event => setLeadPhone(event.target.value)} placeholder="(27) 99999-9999" className="w-full min-w-0 rounded-lg border border-[#dfe2dc] px-3 py-3 text-sm" /></label>
            <label className="min-w-0 space-y-1 text-sm font-medium sm:col-span-2"><span>Imóvel de interesse</span><select value={leadPropertyId} onChange={event => setLeadPropertyId(event.target.value)} className="w-full min-w-0 rounded-lg border border-[#dfe2dc] bg-white px-3 py-3 text-sm"><option value="">Toda a seleção</option>{page.properties.map(property => <option key={property.id} value={property.id}>{property.title}</option>)}</select></label>
            {leadError && <p role="alert" className="text-sm text-rose-700 sm:col-span-2">{leadError}</p>}
            <button disabled={leadSaving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#147d55] px-5 py-3 text-sm font-bold text-white disabled:opacity-60 sm:col-span-2">{leadSaving ? 'Enviando…' : 'Quero receber opções'}</button>
          </form>}
        </section>}

        <footer className="flex flex-col gap-5 border-t border-[#dfe2dc] py-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-[#1d2825]">{page.brokerName}</p>
            <p className="mt-1 text-sm text-[#68736d]">{page.agencyName || 'Consultoria imobiliária'}{creci ? ' · CRECI ' + creci : ''}</p>
          </div>
          {canContact && (
            <a onClick={() => trackEvent('whatsapp_click')} href={whatsappHref(page.whatsapp, 'Olá, ' + page.brokerName + '! Encontrei sua página de imóveis. ' + publicUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-[#147d55] hover:text-[#0f6846]">
              <MessageCircle size={17} aria-hidden="true" /> Iniciar conversa no WhatsApp
            </a>
          )}
          <p className="text-xs text-[#8a958e]">Página publicada com MatchEstate</p>
        </footer>
      </div>
    </main>
  );
}
