import { Building2, BedDouble, Car, MapPin, Maximize2, MessageCircle, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../lib/utils';
import { PrivateImage } from './PrivateImage';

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
  properties: LandingPageProperty[];
};

function Photo({ src, alt, privatePhoto = false, className = '' }: { src: string; alt: string; privatePhoto?: boolean; className?: string }) {
  if (privatePhoto) return <PrivateImage src={src} alt={alt} loading="lazy" className={className} />;
  return <img src={src} alt={alt} loading="lazy" className={className} />;
}

function whatsappHref(number: string, message: string) {
  if (!number) return '';
  const normalized = number.replace(/\\D/g, '');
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
  const featured = page.properties[0];
  const featuredPhoto = featured?.photos.find(photo => photo.isPrimary) || featured?.photos[0];
  const canContact = Boolean(page.whatsapp) && (page.published || preview);
  const publicUrl = preview || typeof window === 'undefined' ? '' : window.location.origin + '/lp/' + page.slug;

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
            <a href={whatsappHref(page.whatsapp, 'Olá, ' + page.brokerName + '! Encontrei sua LandingPage e gostaria de conversar. ' + publicUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#147d55] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0f6846]">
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
              {page.creci && <><span aria-hidden="true" className="text-[#a0aaa3]">·</span><span>CRECI {page.creci}</span></>}
            </div>
            {canContact ? (
              <a href={whatsappHref(page.whatsapp, 'Olá, ' + page.brokerName + '! Quero saber mais sobre os imóveis da sua página. ' + publicUrl)} target="_blank" rel="noopener noreferrer" className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[#147d55] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0f6846]">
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
                        <span className="inline-flex items-center gap-1.5"><BedDouble size={15} aria-hidden="true" /> {property.bedrooms} quartos</span>
                        <span className="inline-flex items-center gap-1.5"><Car size={15} aria-hidden="true" /> {property.parking} vagas</span>
                        <span className="inline-flex items-center gap-1.5"><Maximize2 size={15} aria-hidden="true" /> {property.areaM2.toLocaleString('pt-BR')} m²</span>
                      </div>
                      {canContact && (
                        <a href={whatsappHref(page.whatsapp, message)} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#b8d7c7] px-4 py-3 text-sm font-semibold text-[#147d55] transition-colors hover:bg-[#edf7f1]">
                          <MessageCircle size={17} aria-hidden="true" /> Tenho interesse
                        </a>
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

        <footer className="flex flex-col gap-5 border-t border-[#dfe2dc] py-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-[#1d2825]">{page.brokerName}</p>
            <p className="mt-1 text-sm text-[#68736d]">{page.agencyName || 'Consultoria imobiliária'}{page.creci ? ' · CRECI ' + page.creci : ''}</p>
          </div>
          {canContact && (
            <a href={whatsappHref(page.whatsapp, 'Olá, ' + page.brokerName + '! Encontrei sua página de imóveis. ' + publicUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-[#147d55] hover:text-[#0f6846]">
              <MessageCircle size={17} aria-hidden="true" /> Iniciar conversa no WhatsApp
            </a>
          )}
          <p className="text-xs text-[#8a958e]">Página publicada com MatchEstate</p>
        </footer>
      </div>
    </main>
  );
}
