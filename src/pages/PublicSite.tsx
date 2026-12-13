"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  Search, 
  MapPin, 
  BedDouble, 
  Maximize2, 
  DollarSign, 
  Loader2, 
  Building2, 
  Star,
  ChevronRight,
  Filter,
  X,
  Phone,
  MessageSquare,
  Globe,
  Zap
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { visibleCreci } from '../lib/utils';
import { cn, formatCurrency } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

export default function PublicSite() {
  const { slug } = useParams();
  const [site, setSite] = useState<any>(null);
  const [broker, setBroker] = useState<any>(null);
  const [properties, setProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Estados de Filtro seguros e inicializados
  const [filters, setFilters] = useState({
    search: '',
    cidade: '',
    quartos: '',
    valorMax: '',
    areaMin: '',
    tipo: '',
    status: ''
  });

  useEffect(() => {
    async function loadSite() {
      try {
        if (!slug) return;
        const { data: siteData, error } = await supabase
          .from('personal_sites')
          .select('*')
          .eq('slug', slug)
          .maybeSingle();
        
        if (siteData) {
          setSite(siteData);
          
          // Carrega Corretor de forma segura
          if (siteData.corretor_id) {
            const { data: brokerData } = await supabase
              .from('profiles')
              .select('full_name, telefone, avatar_url, creci')
              .eq('id', siteData.corretor_id)
              .maybeSingle();
            setBroker(brokerData);
          }

          // Carrega Imóveis de forma robusta prevenindo arrays nulos
          const featuredArr = Array.isArray(siteData.featured_properties) ? siteData.featured_properties : [];
          const allArr = Array.isArray(siteData.all_properties) ? siteData.all_properties : [];
          const allIds = [...featuredArr, ...allArr].filter(Boolean);
          
          if (allIds.length > 0) {
            const { data: propData } = await supabase
              .from('properties')
              .select('*')
              .in('id', allIds);
            setProperties(propData || []);
          }
        }
      } catch (err) {
        console.error("Erro ao carregar dados do site público:", err);
      } finally {
        setLoading(false);
      }
    }
    loadSite();
  }, [slug]);

  const filteredProperties = useMemo(() => {
    if (!Array.isArray(properties)) return [];
    return properties.filter(p => {
      if (!p) return false;
      const propTitulo = p.titulo || '';
      const propBairro = p.bairro || '';
      const propCidade = p.cidade || '';

      const matchSearch = !filters.search || 
        propTitulo.toLowerCase().includes(filters.search.toLowerCase()) || 
        propBairro.toLowerCase().includes(filters.search.toLowerCase());
      
      const matchCidade = !filters.cidade || 
        propCidade.toLowerCase().includes(filters.cidade.toLowerCase());
      
      const matchQuartos = !filters.quartos || (p.quartos || 0) >= parseInt(filters.quartos);
      const matchArea = !filters.areaMin || (p.area_util || 0) >= parseFloat(filters.areaMin);
      const matchValor = !filters.valorMax || (p.preco || 0) <= parseFloat(filters.valorMax);
      const matchTipo = !filters.tipo || p.tipo === filters.tipo;
      
      return matchSearch && matchCidade && matchQuartos && matchArea && matchValor && matchTipo;
    });
  }, [properties, filters]);

  const featuredProps = useMemo(() => {
    if (!site || !Array.isArray(properties)) return [];
    const featuredList = Array.isArray(site.featured_properties) ? site.featured_properties : [];
    return properties.filter(p => p && p.id && featuredList.includes(p.id));
  }, [properties, site]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <Loader2 className="animate-spin text-secondary" size={40} />
    </div>
  );

  if (!site) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 font-sans p-6 text-center">
      <Building2 size={64} className="text-gray-300 mb-4 animate-bounce" />
      <h2 className="text-2xl font-black text-gray-900">Site não encontrado</h2>
      <p className="text-gray-500 mt-2">Verifique o endereço digitado ou fale com seu corretor.</p>
    </div>
  );

  const brokerName = broker?.full_name || site.titulo || 'Corretor';
  const whatsappLink = broker?.telefone ? `https://wa.me/55${broker.telefone.replace(/\D/g, '')}?text=Olá ${brokerName}, vi seu site e gostaria de mais informações.` : '#';

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-gray-900 pb-20">
      {/* Header Fino Público */}
      <header className="bg-white border-b border-gray-100 py-6 px-6 sticky top-0 z-40 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-secondary rounded-xl flex items-center justify-center text-white font-black text-xl">
              {site.titulo ? site.titulo.charAt(0) : 'S'}
            </div>
            <div>
              <h1 className="font-extrabold text-lg text-gray-900 leading-tight">{site.titulo}</h1>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Consultoria Imobiliária</p>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-6">
            <a href="#imoveis" className="text-sm font-bold text-gray-500 hover:text-secondary">Imóveis</a>
            <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="px-5 py-2.5 bg-secondary text-white rounded-xl font-bold text-sm shadow-lg shadow-secondary/20 hover:scale-105 transition-all">Falar com Corretor</a>
          </div>
          <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="md:hidden p-3 bg-emerald-500 text-white rounded-xl"><MessageSquare size={20} /></a>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-white py-16 border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <span className="px-4 py-1.5 bg-indigo-50 text-indigo-600 rounded-full text-xs font-black uppercase tracking-widest">Oportunidades Selecionadas</span>
            <h2 className="text-4xl sm:text-5xl font-black text-gray-900 leading-tight">Encontre o imóvel ideal para seu estilo de vida.</h2>
            <p className="text-lg text-gray-500 max-w-md">{site.descricao || 'O melhor atendimento imobiliário personalizado para você.'}</p>
            
            {/* Barra de Busca Rápida */}
            <div className="flex flex-col sm:flex-row gap-2 bg-slate-50 p-2 rounded-2xl border border-slate-100 max-w-xl">
              <div className="flex-1 relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input 
                  type="text" 
                  placeholder="Cidade, Bairro ou Edifício..."
                  value={filters.search}
                  onChange={e => setFilters({...filters, search: e.target.value})}
                  className="w-full pl-12 pr-4 py-3 bg-transparent border-none outline-none font-bold text-sm" 
                />
              </div>
              <button 
                onClick={() => setIsFilterOpen(true)}
                className="px-6 py-3 bg-secondary text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Filter size={18} /> Filtros
              </button>
            </div>
          </div>

          <div className="relative hidden lg:block">
            <div className="absolute -top-10 -right-10 w-64 h-64 bg-indigo-100 rounded-full blur-3xl opacity-50" />
            <div className="absolute -bottom-10 -left-10 w-64 h-64 bg-emerald-100 rounded-full blur-3xl opacity-50" />
            <img 
              src="https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=800&q=80" 
              className="relative w-full aspect-[4/3] object-cover rounded-[48px] shadow-2xl" 
              alt="" 
            />
          </div>
        </div>
      </section>

      {/* Destaques */}
      {featuredProps.length > 0 && (
        <section className="max-w-6xl mx-auto px-6 py-20 space-y-10">
          <div className="flex items-center justify-between">
            <h3 className="text-2xl font-black flex items-center gap-3">
              <Star className="text-amber-500 fill-amber-500" size={24} /> Imóveis em Destaque
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {featuredProps.map(prop => (
              <Link 
                to={`/imovel/${prop.id}?via=${site.corretor_id || ''}&site=${slug}`}
                key={prop.id} 
                className="bg-white rounded-[32px] overflow-hidden border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all group"
              >
                <div className="aspect-[4/3] relative overflow-hidden">
                  <img src={prop.foto_principal || 'https://picsum.photos/800/600'} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" alt="" />
                  <div className="absolute top-4 left-4 bg-white/90 backdrop-blur px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider">{prop.tipo || 'Imóvel'}</div>
                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between">
                    <span className="px-4 py-2 bg-secondary text-white rounded-xl text-sm font-black shadow-lg">
                      {formatCurrency(prop.preco || 0)}
                    </span>
                  </div>
                </div>
                <div className="p-6 space-y-3">
                  <h4 className="font-bold text-lg text-gray-900 group-hover:text-secondary transition-colors line-clamp-1">{prop.titulo}</h4>
                  <div className="flex items-center gap-2 text-gray-400 text-sm font-medium">
                    <MapPin size={14} className="text-rose-500" /> {prop.bairro || 'Bairro não informado'}, {prop.cidade || 'Cidade'}
                  </div>
                  <div className="flex items-center gap-6 pt-2 border-t border-gray-50 text-gray-500">
                    <div className="flex items-center gap-1.5"><BedDouble size={16} /><span className="text-xs font-bold">{(prop.quartos || 0)}Q</span></div>
                    <div className="flex items-center gap-1.5"><Maximize2 size={16} /><span className="text-xs font-bold">{(prop.area_util || 0)}m²</span></div>
                    <div className="flex items-center gap-1.5 ml-auto text-secondary font-black text-xs">VER <ChevronRight size={14} /></div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Catálogo Geral */}
      <section id="imoveis" className="max-w-6xl mx-auto px-6 py-10 space-y-10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h3 className="text-2xl font-black">Nosso Catálogo</h3>
          <p className="text-sm text-gray-500 font-bold">{filteredProperties.length} imóveis encontrados</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredProperties.map(prop => (
            <Link 
              to={`/imovel/${prop.id}?via=${site.corretor_id || ''}&site=${slug}`}
              key={prop.id} 
              className="bg-white rounded-3xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-md transition-all flex flex-col"
            >
              <div className="aspect-video relative overflow-hidden">
                <img src={prop.foto_principal || 'https://picsum.photos/800/600'} className="w-full h-full object-cover" alt="" />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h4 className="font-bold text-sm text-gray-900 line-clamp-1">{prop.titulo}</h4>
                  <p className="text-[10px] text-gray-400 font-medium">{prop.bairro || 'Não informado'}</p>
                </div>
                <div className="mt-3 pt-3 border-t border-gray-50 flex items-center justify-between">
                  <p className="text-sm font-black text-secondary">{formatCurrency(prop.preco || 0)}</p>
                  <div className="flex items-center gap-1 text-[10px] text-gray-400 font-bold">
                    <BedDouble size={12} /> {(prop.quartos || 0)}Q
                  </div>
                </div>
              </div>
            </Link>
          ))}
          {filteredProperties.length === 0 && (
            <div className="col-span-full py-20 text-center bg-white rounded-[40px] border border-dashed border-gray-200">
              <Building2 size={48} className="mx-auto text-gray-200 mb-4" />
              <p className="text-gray-400 font-bold">Nenhum imóvel corresponde aos filtros selecionados.</p>
              <button onClick={() => setFilters({ search: '', cidade: '', quartos: '', valorMax: '', areaMin: '', tipo: '', status: '' })} className="mt-4 text-secondary font-black text-sm underline cursor-pointer">Limpar Filtros</button>
            </div>
          )}
        </div>
      </section>

      {/* Modal de Filtros Avançados */}
      <AnimatePresence>
        {isFilterOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsFilterOpen(false)} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.95, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 20 }} className="relative w-full max-w-md bg-white rounded-[32px] shadow-2xl p-8 space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-900">Filtros Avançados</h2>
                <button onClick={() => setIsFilterOpen(false)} className="p-2 hover:bg-gray-100 rounded-full text-gray-400 transition-colors"><X size={20} /></button>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Tipo de Imóvel</label>
                  <select 
                    value={filters.tipo} 
                    onChange={e => setFilters({...filters, tipo: e.target.value})}
                    className="w-full px-5 py-3 bg-gray-50 border-none rounded-xl font-bold text-sm outline-none"
                  >
                    <option value="">Todos</option>
                    <option value="Apartamento">Apartamento</option>
                    <option value="Casa">Casa</option>
                    <option value="Terreno">Terreno</option>
                    <option value="Comercial">Comercial</option>
                  </select>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Quartos Mín</label>
                    <select 
                      value={filters.quartos} 
                      onChange={e => setFilters({...filters, quartos: e.target.value})}
                      className="w-full px-5 py-3 bg-gray-50 border-none rounded-xl font-bold text-sm outline-none"
                    >
                      <option value="">Qualquer</option>
                      <option value="1">1+</option>
                      <option value="2">2+</option>
                      <option value="3">3+</option>
                      <option value="4">4+</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Valor Máx</label>
                    <input 
                      type="number" 
                      placeholder="Até R$"
                      value={filters.valorMax}
                      onChange={e => setFilters({...filters, valorMax: e.target.value})}
                      className="w-full px-5 py-3 bg-gray-50 border-none rounded-xl font-bold text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Cidade Principal</label>
                  <input 
                    type="text" 
                    placeholder="Ex: Vila Velha"
                    value={filters.cidade}
                    onChange={e => setFilters({...filters, cidade: e.target.value})}
                    className="w-full px-5 py-3 bg-gray-50 border-none rounded-xl font-bold text-sm outline-none"
                  />
                </div>
              </div>

              <button 
                onClick={() => setIsFilterOpen(false)}
                className="w-full py-4 bg-secondary text-white rounded-2xl font-black shadow-lg shadow-secondary/30 transition-all cursor-pointer"
              >
                Ver {filteredProperties.length} Imóveis
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer Público */}
      <footer className="bg-primary py-20 mt-20">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row justify-between gap-12">
          <div className="space-y-6 max-w-sm">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-secondary rounded-2xl flex items-center justify-center text-white font-black text-2xl">
                {site.titulo ? site.titulo.charAt(0) : 'S'}
              </div>
              <h4 className="text-xl font-black text-white">{site.titulo}</h4>
            </div>
            <p className="text-white/40 text-sm leading-relaxed">{site.descricao || 'O melhor atendimento imobiliário personalizado para você.'}</p>
          </div>

          <div className="space-y-6">
            <h5 className="text-xs font-black text-white uppercase tracking-widest">Contato Profissional</h5>
            <div className="space-y-4">
              <div className="flex items-center gap-4 group">
                <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-secondary group-hover:bg-secondary group-hover:text-white transition-all">
                  <Phone size={18} />
                </div>
                <span className="text-white font-bold">{broker?.telefone || '(27) 00000-0000'}</span>
              </div>
              <div className="flex items-center gap-4 group">
                <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-emerald-400 group-hover:bg-emerald-500 group-hover:text-white transition-all">
                  <MessageSquare size={18} />
                </div>
                <span className="text-white font-bold">Atendimento via WhatsApp</span>
              </div>
              <div className="pt-4">
                {!!visibleCreci(broker?.creci) && <p className="text-[10px] font-bold text-white/20 uppercase tracking-widest">CRECI: {visibleCreci(broker?.creci)}</p>}
              </div>
            </div>
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-6 mt-20 pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-[10px] font-bold text-white/20 uppercase tracking-wider">© 2024 MatchEstate CRM • Todos os direitos reservados</p>
          <div className="flex items-center gap-2">
             <Zap size={14} className="text-secondary fill-secondary" />
             <span className="text-[10px] font-black text-white/40 uppercase tracking-tighter">Powered by MatchEstate</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
