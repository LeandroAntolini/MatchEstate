import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import LandingPageContent, { LandingPageData } from '../components/LandingPageContent';

export default function PublicLandingPage() {
  const { slug = '' } = useParams();
  const [page, setPage] = useState<LandingPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPage(null);
    setUnavailable(false);
    const load = async () => {
      const { data, error } = await supabase.functions.invoke('resolve-landing-page', { body: { slug } });
      if (!active) return;
      if (error || !data?.page) setUnavailable(true);
      else setPage(data.page as LandingPageData);
      setLoading(false);
    };
    void load().catch(() => {
      if (active) { setUnavailable(true); setLoading(false); }
    });
    return () => { active = false; };
  }, [slug]);

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f5f5f1]"><Loader2 className="animate-spin text-emerald-700" size={30} aria-label="Carregando página" /></main>;
  if (unavailable || !page) return <main className="flex min-h-screen items-center justify-center bg-[#f5f5f1] px-5 text-[#1d2825]"><section className="max-w-md rounded-3xl bg-white p-8 text-center shadow-sm"><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-700">MatchEstate</p><h1 className="mt-4 text-2xl font-bold">Esta página não está disponível</h1><p className="mt-2 text-sm leading-6 text-gray-500">O link pode estar incorreto ou o corretor retirou a LandingPage do ar.</p><Link to="/" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800"><ArrowLeft size={16} />Ir para o início</Link></section></main>;
  return <LandingPageContent page={page} />;
}
