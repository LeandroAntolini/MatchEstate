import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Check, Copy, Eye, Globe2, Loader2, Plus, Save, Share2, Smartphone, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../components/AuthProvider';
import { LandingPageData, LandingPageProperty, default as LandingPageContent } from '../components/LandingPageContent';
import { PrivateImage } from '../components/PrivateImage';
import { formatCount } from '../lib/utils';

type PageRecord = { broker_id: string; slug: string; headline: string; intro: string; whatsapp: string; property_ids: string[]; published: boolean; pixel_id?: string };
type PropertyRow = { id: string; titulo: string; finalidade: string; tipo: string; preco: number; cidade: string; bairro: string; quartos: number; suites: number; vagas: number; area_util: number; caracteristicas: string[]; fotos: string[]; foto_principal: string };
type LandingMetric = { property_id: string | null; event_type: string; today_count: number; last_7_days: number; last_30_days: number };

const slugify = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const digits = (value: string) => value.replace(/\D/g, '');

function mapProperty(row: PropertyRow): LandingPageProperty {
  return {
    id: row.id, title: row.titulo, purpose: row.finalidade, type: row.tipo, price: Number(row.preco),
    city: row.cidade, neighborhood: row.bairro, bedrooms: Number(row.quartos), suites: Number(row.suites),
    parking: Number(row.vagas), areaM2: Number(row.area_util),
    features: Array.isArray(row.caracteristicas) ? row.caracteristicas : [],
    photos: [...new Set([row.foto_principal, ...(row.fotos || [])].filter(Boolean))].map(url => ({ url, isPrimary: url === row.foto_principal }))
  };
}

export default function LandingPage() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [copied, setCopied] = useState(false);
  const queryClient = useQueryClient();
  const { data: page, isLoading, error } = useQuery({
    queryKey: ['broker-landing-page', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('broker_landing_pages').select('*').eq('broker_id', user!.id).maybeSingle();
      if (error) throw error;
      return data as PageRecord | null;
    }
  });
  const { data: metrics = [] } = useQuery({
    queryKey: ['broker-landing-page-metrics', user?.id],
    enabled: !!user && !!page?.published,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_broker_landing_page_metrics');
      if (error) throw error;
      return (data ?? []) as LandingMetric[];
    },
  });
  const { data: propertyNames = [] } = useQuery({
    queryKey: ['landing-property-names', page?.property_ids],
    enabled: !!user && !!page?.property_ids?.length,
    queryFn: async () => {
      const { data, error } = await supabase.from('properties').select('id,titulo').in('id', page!.property_ids);
      if (error) throw error;
      return data ?? [];
    },
  });
  const url = page?.published ? window.location.origin + '/lp/' + page.slug : '';
  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Link copiado. Já pode colar na bio do Instagram.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Não foi possível copiar o link neste navegador.');
    }
  };
  const share = async () => {
    if (!url) return;
    if (navigator.share) {
      try { await navigator.share({ title: 'Minha página de imóveis', url }); } catch (error) { if ((error as Error).name !== 'AbortError') toast.error('Não foi possível compartilhar o link.'); }
    } else await copy();
  };

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-secondary" /></div>;
  if (error) return <div role="alert" className="rounded-2xl bg-white p-6 text-sm text-rose-700">Não foi possível carregar sua LandingPage. Tente novamente.</div>;

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-700">Sua vitrine digital</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900">LandingPage</h1><p className="mt-2 max-w-xl text-sm text-gray-500">Reúna seus imóveis em uma página simples para compartilhar com clientes ou colocar na bio do Instagram.</p></div>
        {page && <button onClick={() => navigate('/landingpage/editar')} className="inline-flex items-center justify-center gap-2 rounded-xl bg-secondary px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-secondary/90"><Plus size={17} />Editar LandingPage</button>}
      </div>
      {!page ? (
        <section className="rounded-3xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><Globe2 size={25} /></div>
          <h2 className="mt-5 text-xl font-bold text-gray-900">Sua página começa aqui</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">Escolha uma apresentação, selecione os imóveis que quer divulgar e publique quando estiver pronta.</p>
          <button onClick={() => navigate('/landingpage/editar')} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-secondary px-5 py-3 text-sm font-bold text-white"><Plus size={17} />Criar LandingPage</button>
        </section>
      ) : (
        <>
        <section className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
          <div className="grid gap-0 lg:grid-cols-[1fr_300px]">
            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-3"><span className={'rounded-full px-3 py-1 text-xs font-bold ' + (page.published ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800')}>{page.published ? 'Publicada' : 'Rascunho'}</span><span className="text-sm text-gray-500">{page.property_ids.length} {page.property_ids.length === 1 ? 'imóvel selecionado' : 'imóveis selecionados'}</span></div>
              <h2 className="mt-5 text-2xl font-bold tracking-tight text-gray-900">{page.headline}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500">{page.intro || 'Adicione uma apresentação para seus clientes.'}</p>
              {page.published ? <div className="mt-6 rounded-xl bg-gray-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-gray-500">Link público</p><p className="mt-2 break-all text-sm font-semibold text-gray-800">{url}</p></div> : <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">Este rascunho ainda não tem link público. Abra a edição e publique quando estiver pronto.</p>}
              <div className="mt-6 flex flex-wrap gap-3"><button onClick={() => navigate('/landingpage/editar')} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"><Save size={16} />Editar página</button>{page.published && <><button onClick={() => navigate('/lp/' + page.slug)} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"><Eye size={16} />Ver LandingPage</button><button onClick={copy} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800">{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copiado' : 'Copiar link'}</button><button onClick={() => void share()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"><Share2 size={16} />Compartilhar</button></>}</div>
            </div>
            <div className="flex flex-col justify-between gap-5 bg-[#f5f5f1] p-6 lg:p-7"><div><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-sm"><Smartphone size={22} /></div><h3 className="mt-4 font-bold text-gray-900">Pronta para compartilhar</h3><p className="mt-2 text-sm leading-6 text-gray-600">Use o link em conversas, redes sociais e na bio do Instagram. Você pode atualizar os imóveis e o texto quando quiser.</p></div><div className="rounded-xl border border-[#dfe2dc] bg-white p-4 text-xs leading-5 text-gray-600"><p className="font-bold text-gray-800">Privacidade</p><p className="mt-1">Ao publicar, os imóveis escolhidos, preços, fotos, nome e CRECI ficam visíveis para qualquer pessoa com o link.</p></div>{page.published && <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800">Abrir em nova aba <ArrowUpRight size={16} /></a>}</div>
          </div>
        </section>
        {page.published && <section aria-label="Métricas da LandingPage" className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-bold text-gray-900">Desempenho da página</h2><p className="mt-1 text-sm text-gray-500">Visualizações e ações registradas na LandingPage.</p></div><div className="flex gap-2 text-[11px] text-gray-500"><span>Hoje</span><span>· 7 dias</span><span>· 30 dias</span></div></div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(['page_view','lead','whatsapp_click'] as const).map((eventType, index) => {
              const row = metrics.find(item => item.property_id === null && item.event_type === eventType);
              const labels = ['Visualizações da página','Leads recebidos','Conversas no WhatsApp'];
              return <article key={eventType} className="rounded-xl bg-gray-50 p-4"><p className="text-xs font-semibold text-gray-500">{labels[index]}</p><p className="mt-2 text-2xl font-bold text-gray-900">{row?.today_count ?? 0} <span className="text-xs font-medium text-gray-500">hoje</span></p><p className="mt-1 text-xs text-gray-500">7 dias: {row?.last_7_days ?? 0} · 30 dias: {row?.last_30_days ?? 0}</p></article>;
            })}
          </div>
          <div className="mt-5 space-y-2">{page.property_ids.map(propertyId => {
            const property = propertyNames.find(item => item.id === propertyId);
            const count = (eventType: string) => metrics.find(item => item.property_id === propertyId && item.event_type === eventType);
            const interest = count('interest_click'); const whatsapp = count('whatsapp_click'); const leads = count('lead');
            return <article key={propertyId} className="flex min-w-0 flex-col gap-2 rounded-xl border border-gray-100 p-3 sm:flex-row sm:items-center sm:justify-between"><p className="min-w-0 truncate text-sm font-semibold text-gray-800">{property?.titulo || 'Imóvel selecionado'}</p><p className="shrink-0 text-xs text-gray-500">Interesse {interest?.today_count ?? 0}/{interest?.last_7_days ?? 0}/{interest?.last_30_days ?? 0} · WhatsApp {whatsapp?.today_count ?? 0}/{whatsapp?.last_7_days ?? 0}/{whatsapp?.last_30_days ?? 0} · Leads {leads?.today_count ?? 0}/{leads?.last_7_days ?? 0}/{leads?.last_30_days ?? 0} <span className="text-[10px]">(hoje/7d/30d)</span></p></article>;
          })}</div>
        </section>}
        </>
      )}
    </div>
  );
}

export function LandingPageEditor() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const [headline, setHeadline] = useState('Imóveis selecionados para você');
  const [intro, setIntro] = useState('');
  const [slug, setSlug] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [pixelId, setPixelId] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [published, setPublished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['landing-page-editor-data', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const [pageResult, propertyResult, memberResult] = await Promise.all([
        supabase.from('broker_landing_pages').select('*').eq('broker_id', user!.id).maybeSingle(),
        supabase.from('properties').select('id,titulo,finalidade,tipo,preco,cidade,bairro,quartos,suites,vagas,area_util,caracteristicas,fotos,foto_principal,corretor_id,visibilidade,status').eq('status', 'Disponível').order('data_cadastro', { ascending: false }),
        supabase.from('agency_members').select('role').eq('user_id', user!.id).maybeSingle()
      ]);
      if (pageResult.error) throw pageResult.error;
      if (propertyResult.error) throw propertyResult.error;
      if (memberResult.error) throw memberResult.error;
      const role = memberResult.data?.role;
      const rows = (propertyResult.data || []).filter((row: any) => row.corretor_id === user!.id || (row.visibilidade === 'Agencia' && (role === 'Dono' || role === 'Colaborador')));
      return { page: pageResult.data as PageRecord | null, properties: rows as PropertyRow[] };
    }
  });

  useEffect(() => {
    if (!data || initialized) return;
    const existing = data.page;
    setHeadline(existing?.headline || 'Imóveis selecionados para você');
    setIntro(existing?.intro || '');
    setSlug(existing?.slug || (slugify(profile?.full_name || 'corretor') + '-' + user!.id.slice(0, 6)));
    setWhatsapp(existing?.whatsapp || '');
    setPixelId(existing?.pixel_id || '');
    setSelected(existing?.property_ids || []);
    setPublished(existing?.published || false);
    setInitialized(true);
  }, [data, initialized, profile?.full_name, user]);

  const selectedProperties = useMemo(() => (data?.properties || []).filter(row => selected.includes(row.id)).map(mapProperty), [data?.properties, selected]);
  const previewData: LandingPageData | null = user ? { slug: slug || 'minha-pagina', headline, intro, whatsapp: digits(whatsapp), published, brokerName: profile?.full_name || 'Seu nome', creci: profile?.creci || '', agencyName: profile?.agencies?.nome || '', properties: selectedProperties } : null;

  const toggle = (id: string) => setSelected(current => current.includes(id) ? current.filter(item => item !== id) : current.length >= 12 ? current : [...current, id]);
  const save = async (publish = false) => {
    if (!user) return;
    if (headline.trim().length < 3) { toast.error('O título precisa ter pelo menos 3 caracteres.'); return; }
    if (slugify(slug).length < 3) { toast.error('Informe um link com pelo menos 3 caracteres.'); return; }
    if (publish && !selected.length) { toast.error('Selecione pelo menos um imóvel antes de publicar.'); return; }
    if (publish && digits(whatsapp).length < 10) { toast.error('Informe um WhatsApp com DDD antes de publicar.'); return; }
    if (publish && !published && !window.confirm('Ao publicar, qualquer pessoa com o link poderá ver seu nome e CRECI, os imóveis selecionados, valores e fotos. Deseja continuar?')) return;
    setSaving(true);
    try {
      if (pixelId && !/^\d{5,20}$/.test(pixelId)) { toast.error('Informe um ID de Pixel Meta válido (somente números).'); return; }
      const payload = { broker_id: user.id, slug: slugify(slug), headline: headline.trim(), intro: intro.trim(), whatsapp: digits(whatsapp), property_ids: selected, published: publish ? true : published, pixel_id: pixelId.trim(), updated_at: new Date().toISOString() };
      const { error } = await supabase.from('broker_landing_pages').upsert(payload, { onConflict: 'broker_id' });
      if (error) throw error;
      setPublished(payload.published);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['broker-landing-page', user.id] }),
        queryClient.invalidateQueries({ queryKey: ['landing-page-editor-data', user.id] })
      ]);
      toast.success(publish ? 'LandingPage publicada!' : 'Rascunho salvo.');
      if (publish) navigate('/landingpage');
    } catch (error: any) {
      toast.error(error?.code === '23505' ? 'Este link já está sendo usado. Altere o final do endereço.' : error?.message || 'Não foi possível salvar a LandingPage.');
    } finally { setSaving(false); }
  };
  const unpublish = async () => {
    if (!user || !window.confirm('Tirar a página do ar? O link deixará de funcionar para quem receber.')) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('broker_landing_pages').update({ published: false, updated_at: new Date().toISOString() }).eq('broker_id', user.id);
      if (error) throw error;
      setPublished(false);
      await queryClient.invalidateQueries({ queryKey: ['broker-landing-page', user.id] });
      toast.success('LandingPage retirada do ar.');
    } catch (error: any) { toast.error(error.message || 'Não foi possível retirar a página do ar.'); }
    finally { setSaving(false); }
  };

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-secondary" /></div>;
  if (error || !data) return <div role="alert" className="rounded-2xl bg-white p-6 text-sm text-rose-700">Não foi possível carregar o editor da LandingPage.</div>;

  return (
    <div className="min-w-0 space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><button onClick={() => navigate('/landingpage')} className="mb-3 text-sm font-semibold text-gray-500 hover:text-gray-900">← Voltar para LandingPage</button><h1 className="text-3xl font-bold tracking-tight text-gray-900">{data.page ? 'Editar LandingPage' : 'Criar LandingPage'}</h1><p className="mt-2 text-sm text-gray-500">Monte sua vitrine, confira a prévia e publique quando estiver pronta.</p></div><div className="flex gap-2"><>{!published && <button disabled={saving} onClick={() => void save(false)} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 disabled:opacity-50"><Save size={16} />Salvar rascunho</button>}<button disabled={saving} onClick={() => void save(true)} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving ? <Loader2 className="animate-spin" size={16} /> : <Globe2 size={16} />}{published ? 'Salvar alterações publicadas' : 'Publicar página'}</button></></div></div>
      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(350px,0.8fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 space-y-5">
          <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div><h2 className="font-bold text-gray-900">Apresentação</h2><p className="mt-1 text-xs text-gray-500">Personalize como você aparece para os clientes.</p></div>
            <label className="block space-y-1.5"><span className="text-xs font-bold text-gray-600">Título principal</span><input maxLength={100} value={headline} onChange={e => setHeadline(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" /></label>
            <label className="block space-y-1.5"><span className="text-xs font-bold text-gray-600">Apresentação curta</span><textarea maxLength={320} rows={4} value={intro} onChange={e => setIntro(e.target.value)} placeholder="Conte como você ajuda as pessoas a encontrarem um imóvel..." className="w-full resize-y rounded-xl border border-gray-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" /><span className="block text-right text-xs text-gray-400">{intro.length}/320</span></label>
            <label className="block space-y-1.5"><span className="text-xs font-bold text-gray-600">Endereço do link</span><div className="flex items-center overflow-hidden rounded-xl border border-gray-200 focus-within:border-emerald-600"><span className="whitespace-nowrap bg-gray-50 px-3 py-3 text-xs text-gray-500">{window.location.host}/lp/</span><input maxLength={60} value={slug} onChange={e => setSlug(slugify(e.target.value))} className="min-w-0 flex-1 px-3 py-3 text-sm outline-none" /></div><span className="block text-xs text-gray-400">Use letras minúsculas, números e hífen.</span></label>
            <label className="block space-y-1.5"><span className="text-xs font-bold text-gray-600">WhatsApp com DDD</span><input inputMode="tel" value={whatsapp} onChange={e => setWhatsapp(e.target.value)} placeholder="(27) 99999-9999" className="w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-600" /></label>
            <label className="block space-y-1.5"><span className="text-xs font-bold text-gray-600">Pixel do Meta (opcional)</span><input inputMode="numeric" value={pixelId} onChange={e => setPixelId(e.target.value.replace(/\D/g, '').slice(0, 20))} placeholder="ID do Pixel" className="w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-600" /><span className="block text-xs text-gray-400">Usado para registrar PageView e Lead na página pública.</span></label>
          </section>
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-gray-900">Imóveis da página</h2><p className="mt-1 text-xs text-gray-500">Até 12 imóveis disponíveis que você pode divulgar.</p></div><span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-600">{selected.length}/12</span></div>
            <div className="mt-4 max-h-[420px] space-y-2 overflow-auto pr-1">
              {data.properties.length ? data.properties.map(property => {
                const checked = selected.includes(property.id);
                const photo = property.foto_principal;
                return <label key={property.id} className={'flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ' + (checked ? 'border-emerald-300 bg-emerald-50/60' : 'border-gray-100 hover:bg-gray-50')}>
                  <input type="checkbox" checked={checked} disabled={!checked && selected.length >= 12} onChange={() => toggle(property.id)} className="h-4 w-4 accent-emerald-700" />
                  {photo ? <PrivateImage src={photo} alt="" className="h-14 w-16 rounded-lg object-cover" /> : <span className="flex h-14 w-16 items-center justify-center rounded-lg bg-gray-100 text-gray-400"><Globe2 size={18} /></span>}
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-gray-900">{property.titulo}</span><span className="mt-1 block truncate text-xs text-gray-500">{property.bairro} · {property.cidade} · {formatCount(property.quartos, 'quarto')}</span></span>
                  {checked && <Check size={17} className="shrink-0 text-emerald-700" />}
                </label>;
              }) : <div className="rounded-xl bg-gray-50 p-5 text-sm text-gray-500">Não há imóveis disponíveis para divulgação. Cadastre um imóvel disponível primeiro.</div>}
            </div>
          </section>
          {published && <button disabled={saving} onClick={() => void unpublish()} className="inline-flex items-center gap-2 text-sm font-semibold text-rose-700 hover:text-rose-800"><X size={16} />Retirar página do ar</button>}
        </div>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3"><div><p className="text-sm font-bold text-gray-800">Prévia da página</p><p className="text-xs text-gray-500">Visível só para você enquanto não publicar</p></div><span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">Desktop e celular</span></div>
          <div className="max-h-[1100px] overflow-auto bg-[#f5f5f1]"><div className="min-h-[600px]">{previewData && <LandingPageContent page={previewData} preview privatePhotos />}</div></div>
        </section>
      </div>
    </div>
  );
}
