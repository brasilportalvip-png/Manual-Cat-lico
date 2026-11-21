import React from "react";
import { 
  Sparkles, 
  MessageSquare, 
  BookOpen, 
  Calendar, 
  Heart, 
  ArrowRight, 
  Bookmark, 
  FileText,
  Compass,
  Gift
} from "lucide-react";
import { Saint, Liturgy, BlogPost } from "../types";
import { TRADITIONAL_PRAYERS } from "../data/prayers";
import { ARTICLE_PREFIX, PRAYER_PREFIX } from "../site/routes";

interface HomeDashboardProps {
  saint: Saint | null;
  liturgia: Liturgy | null;
  loadingSaint: boolean;
  loadingLiturgia: boolean;
  onNavigateToTab: (tab: string, arg?: any) => void;
  isDarkMode: boolean;
  latestArticles: BlogPost[];
  loadingArticles: boolean;
  onOpenArticle: (slug: string) => void;
}

/** Clique normal navega sem recarregar; Ctrl/Cmd+clique abre em nova aba. */
function plainClick(event: React.MouseEvent, handler: () => void) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  handler();
}

/** Saudação conforme a hora em Brasília. */
function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

export default function HomeDashboard({
  saint,
  liturgia,
  loadingSaint,
  loadingLiturgia,
  onNavigateToTab,
  isDarkMode,
  latestArticles,
  loadingArticles,
  onOpenArticle,
}: HomeDashboardProps) {

  // Oração do dia: muda a cada dia (mesma para todos no mesmo dia).
  const dayNumber = Math.floor(Date.now() / 86_400_000);
  const shortPrayers = TRADITIONAL_PRAYERS.filter((p) => p.category !== "Novenas" && p.text.length < 1200);
  const dailyPrayer = shortPrayers[dayNumber % shortPrayers.length] || TRADITIONAL_PRAYERS[0];

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-fade-in" id="home-dashboard">
      
      {/* Hero Welcome Banner */}
      <section 
        className={`rounded-3xl p-8 md:p-12 border relative overflow-hidden transition-all duration-300 ${
          isDarkMode 
            ? "bg-stone-900 border-stone-800 text-stone-100" 
            : "bg-linear-to-br from-[#ECE7DC] to-[#DFD9CE] border-nature-border text-nature-text"
        }`}
        id="hero-banner"
      >
        <div className="mc-heaven" aria-hidden="true" />
        <div className="mc-beams" aria-hidden="true"><span /><span /><span /></div>
        <div className="mc-sparks" aria-hidden="true"><span /><span /><span /><span /><span /><span /><span /><span /></div>
        <div className="max-w-2xl relative z-10 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-nature-primary text-white shadow-xs">
            <span>†</span> Manual Católico e Direção Espiritual
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-amber-700">{greeting()}! A paz de Cristo.</p>
          <h1 className="mc-title-shine font-serif text-3xl md:text-5xl font-bold tracking-tight leading-tight pb-1">
            Manual Católico: liturgia, santo do dia e orações
          </h1>
          <p className="text-sm md:text-base text-nature-secondary leading-relaxed max-w-lg">
            Estude as Sagradas Escrituras, acompanhe a liturgia diária da Igreja e converse com o <strong>Irmão Teófilo</strong>, conselheiro de fé e doutrina, sempre pronto a orientar você no caminho de Cristo.
          </p>
          <div className="pt-4 flex flex-wrap gap-3">
            <button
              onClick={() => onNavigateToTab("chat")}
              className="py-3 px-6 bg-nature-primary hover:bg-nature-heading text-white text-sm font-bold rounded-xl transition-all shadow-md flex items-center gap-2 group cursor-pointer"
              id="hero-chat-btn"
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              Conversar com Irmão Teófilo
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
            <button
              onClick={() => onNavigateToTab("liturgia")}
              className={`py-3 px-6 text-sm font-bold rounded-xl border transition-all cursor-pointer ${
                isDarkMode 
                  ? "bg-stone-800 border-stone-700 text-white hover:bg-stone-700" 
                  : "bg-white border-nature-border text-nature-primary hover:bg-nature-accent"
              }`}
              id="hero-liturgia-btn"
            >
              Ver Liturgia de Hoje
            </button>
          </div>
        </div>
        <div className={`mc-cross absolute right-0 bottom-0 pointer-events-none ${isDarkMode ? "opacity-25 text-amber-200" : "opacity-15 text-amber-900"} text-[15rem] md:text-[22rem] font-serif leading-none select-none translate-y-12 translate-x-8`}>
          †
        </div>
      </section>

      {/* Grid: Daily Liturgy Readings & Saint of the Day */}
      <div className="mc-stagger grid grid-cols-1 md:grid-cols-2 gap-6" id="dashboard-daily-grids">
        
        {/* Left Card: Santo do Dia */}
        <div 
          className={`mc-shine border rounded-2xl p-6 transition-all shadow-xs flex flex-col justify-between ${
            isDarkMode ? "bg-stone-900 border-stone-800" : "bg-white border-nature-border"
          }`}
          id="dashboard-santo-card"
        >
          <div>
            <div className="flex justify-between items-center mb-4">
              <span className="text-[10px] uppercase font-bold tracking-widest text-nature-muted flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-nature-primary" /> Santo do Dia
              </span>
              <span className="flex items-center gap-2">
                <span className="text-xs font-mono font-medium text-nature-muted">
                  {new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })}
                </span>
                <span className="mc-candle" aria-hidden="true"><span className="flame" /><span className="wax" /></span>
              </span>
            </div>

            {loadingSaint ? (
              <div className="py-8 text-center space-y-2">
                <div className="w-6 h-6 border-2 border-nature-primary border-t-transparent rounded-full animate-spin mx-auto"></div>
                <p className="font-serif italic text-xs text-nature-secondary">Reunindo crônicas de santidade...</p>
              </div>
            ) : saint ? (
              <div className="space-y-3">
                <h3 className="font-serif text-xl font-bold text-nature-heading">{saint.nome}</h3>
                <p className="text-xs font-bold text-nature-primary italic">{saint.epiteto}</p>
                <p className="text-xs text-nature-secondary line-clamp-4 leading-relaxed">
                  {saint.historia}
                </p>
              </div>
            ) : (
              <p className="text-xs text-nature-secondary italic">Não foi possível carregar o santo de hoje.</p>
            )}
          </div>

          <div className="pt-4 border-t border-nature-border/40 mt-4 flex items-center justify-between">
            <button 
              onClick={() => onNavigateToTab("santo")}
              className="text-xs text-nature-primary font-bold hover:underline flex items-center gap-1"
            >
              Ver biografia completa <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Right Card: Liturgia Diária (Evangelho e Salmo) */}
        <div 
          className={`mc-shine border rounded-2xl p-6 transition-all shadow-xs flex flex-col justify-between ${
            isDarkMode ? "bg-stone-900 border-stone-800" : "bg-white border-nature-border"
          }`}
          id="dashboard-liturgia-card"
        >
          <div>
            <div className="flex justify-between items-center mb-4">
              <span className="text-[10px] uppercase font-bold tracking-widest text-nature-muted flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-nature-primary" /> Liturgia Diária
              </span>
              {liturgia && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-nature-accent text-nature-primary">
                  {liturgia.cor}
                </span>
              )}
            </div>

            {loadingLiturgia ? (
              <div className="py-8 text-center space-y-2">
                <div className="w-6 h-6 border-2 border-nature-primary border-t-transparent rounded-full animate-spin mx-auto"></div>
                <p className="font-serif italic text-xs text-nature-secondary">Abrindo o Missal Romano...</p>
              </div>
            ) : liturgia ? (
              <div className="space-y-4">
                <div>
                  <span className="text-[9px] uppercase font-bold text-nature-muted">Evangelho</span>
                  <h4 className="font-serif text-sm font-bold text-nature-heading italic leading-tight">
                    {liturgia.evangelho.referencia}
                  </h4>
                  <p className="text-xs text-nature-secondary line-clamp-2 mt-1 leading-relaxed">
                    {liturgia.evangelho.texto}
                  </p>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-nature-muted">Salmo</span>
                  <h4 className="font-serif text-sm font-bold text-nature-heading italic leading-tight">
                    {liturgia.salmo.referencia}
                  </h4>
                  <p className="text-xs text-nature-secondary italic line-clamp-2 mt-1 leading-relaxed">
                    — {liturgia.salmo.refrão}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-nature-secondary italic">Não foi possível carregar a liturgia de hoje.</p>
            )}
          </div>

          <div className="pt-4 border-t border-nature-border/40 mt-4 flex items-center justify-between">
            <button 
              onClick={() => onNavigateToTab("liturgia")}
              className="text-xs text-nature-primary font-bold hover:underline flex items-center gap-1"
            >
              Ler todas as leituras litúrgicas <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

      </div>

      {/* Liturgical Calendar & Highlights */}
      <section className="mc-stagger grid grid-cols-1 lg:grid-cols-3 gap-6" id="dashboard-mid-section">
        
        {/* Oração do Dia Card */}
        <div 
          className={`mc-shine mc-gold-border border rounded-2xl p-6 transition-all shadow-xs lg:col-span-2 flex flex-col justify-between ${
            isDarkMode ? "bg-stone-900 border-stone-800" : "bg-[#F1EDE4] border-nature-border/60"
          }`}
          id="dashboard-prayer-card"
        >
          <div className="space-y-3">
            <span className="text-[10px] uppercase font-bold tracking-widest text-nature-muted flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-nature-primary animate-pulse" /> Oração Diária Recomendada
            </span>
            <h3 className="font-serif text-xl font-bold text-nature-heading">{dailyPrayer.title}</h3>
            <p className="font-serif text-sm text-nature-secondary italic leading-relaxed whitespace-pre-wrap py-2 border-l-2 border-nature-primary/40 pl-4">
              "{dailyPrayer.text}"
            </p>
          </div>
          <div className="pt-4 mt-2">
            <a 
              href={`${PRAYER_PREFIX}${encodeURIComponent(dailyPrayer.id)}`}
              onClick={(event) => plainClick(event, () => onNavigateToTab("oracoes", dailyPrayer.id))}
              className="text-xs text-nature-primary font-bold hover:underline flex items-center gap-1"
            >
              Ver no Devocionário <ArrowRight className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Destaques (Highlights) / Quick Links */}
        <div 
          className={`mc-shine border rounded-2xl p-6 transition-all shadow-xs ${
            isDarkMode ? "bg-stone-900 border-stone-800" : "bg-white border-nature-border"
          }`}
          id="dashboard-destaques-card"
        >
          <span className="text-[10px] uppercase font-bold tracking-widest text-nature-muted block mb-4">
            Destaques de Estudo & Devoção
          </span>
          
          <div className="space-y-4" id="destaques-list">
            <div 
              onClick={() => onNavigateToTab("estudos", "Mariologia")}
              className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-nature-accent/40 cursor-pointer transition-colors group"
            >
              <div className="p-2 bg-nature-accent/80 rounded-lg text-nature-primary">
                <Compass className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-nature-heading group-hover:text-nature-primary transition-colors">Tratado de Mariologia</h4>
                <p className="text-[10px] text-nature-secondary mt-0.5">Explore as verdades e dogmas de Nossa Senhora.</p>
              </div>
            </div>

            <div 
              onClick={() => onNavigateToTab("oracoes", "Novenas")}
              className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-nature-accent/40 cursor-pointer transition-colors group"
            >
              <div className="p-2 bg-nature-accent/80 rounded-lg text-nature-primary">
                <Heart className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-nature-heading group-hover:text-nature-primary transition-colors">Novenas e Súplicas</h4>
                <p className="text-[10px] text-nature-secondary mt-0.5">Recite novenas tradicionais para graças especiais.</p>
              </div>
            </div>

            <div 
              onClick={() => onNavigateToTab("estudos", "Sacramentos")}
              className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-nature-accent/40 cursor-pointer transition-colors group"
            >
              <div className="p-2 bg-nature-accent/80 rounded-lg text-nature-primary">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-nature-heading group-hover:text-nature-primary transition-colors">Doutrina e Sacramentos</h4>
                <p className="text-[10px] text-nature-secondary mt-0.5">Aprofunde os 7 canais sagrados da graça de Deus.</p>
              </div>
            </div>
          </div>
        </div>

      </section>

      {/* Latest Blog Articles */}
      <section className="space-y-4" id="dashboard-articles">
        <div className="flex justify-between items-center">
          <span className="text-[10px] uppercase font-bold tracking-widest text-nature-muted">
            Últimos Artigos & Formação
          </span>
          <button 
            onClick={() => onNavigateToTab("blog")}
            className="text-xs text-nature-primary font-bold hover:underline flex items-center gap-1"
          >
            Ver todos <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="dashboard-articles-grid">
          {loadingArticles && latestArticles.length === 0 && [0, 1].map((n) => <div key={n} className="mc-skeleton h-64 rounded-2xl" />)}
          {!loadingArticles && latestArticles.length === 0 && (
            <p className="text-xs text-nature-secondary italic">Os artigos estarão disponíveis em instantes.</p>
          )}
          {latestArticles.map((post) => (
            <a 
              key={post.id}
              href={`${ARTICLE_PREFIX}${encodeURIComponent(post.slug)}`}
              onClick={(event) => plainClick(event, () => onOpenArticle(post.slug))}
              className={`mc-shine border rounded-2xl overflow-hidden shadow-xs hover:shadow-sm cursor-pointer transition-all duration-200 flex flex-col h-full group ${
                isDarkMode ? "bg-stone-900 border-stone-800" : "bg-white border-nature-border"
              }`}
              id={`home-blog-${post.id}`}
            >
              {post.imageUrl && (
                <div className="h-40 overflow-hidden relative border-b border-nature-border shrink-0">
                  <img 
                    src={post.imageUrl} 
                    alt={post.imageAlt || post.title} 
                    loading="lazy"
                    decoding="async"
                    width={640}
                    height={360}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-3 left-3">
                    <span className="px-2.5 py-1 rounded-lg text-[9px] font-bold bg-nature-primary text-white shadow-xs">
                      {post.category}
                    </span>
                  </div>
                </div>
              )}
              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <span className="text-[9px] font-bold text-nature-muted uppercase">{post.date}</span>
                  <h3 className="font-serif text-base font-bold text-nature-heading mt-1 group-hover:text-nature-primary transition-colors leading-tight">
                    {post.title}
                  </h3>
                  <p className="text-xs text-nature-secondary line-clamp-2 mt-2 leading-relaxed">
                    {post.summary}
                  </p>
                </div>
                <span className="text-[10px] text-nature-primary font-bold inline-flex items-center gap-1 pt-2">
                  Ler artigo <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                </span>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* Parish Donations Banner / Call to Action */}
      <section 
        className={`border rounded-2xl p-6 md:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 ${
          isDarkMode ? "bg-stone-900 border-stone-800" : "bg-white border-nature-border"
        }`}
        id="dashboard-donations-banner"
      >
        <div className="space-y-1">
          <h3 className="font-serif text-lg font-bold text-nature-heading flex items-center gap-2">
            <Gift className="w-5 h-5 text-nature-primary" /> Ajude a manter o Manual Católico no ar!
          </h3>
          <p className="text-xs text-nature-secondary max-w-xl leading-relaxed">
            O Manual Católico é mantido pela caridade de benfeitores e por anúncios discretos. Colabore com qualquer valor para manter a liturgia, as orações e os artigos gratuitos para todos.
          </p>
        </div>
        <button
          onClick={() => onNavigateToTab("donations")}
          className="py-2.5 px-5 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs whitespace-nowrap cursor-pointer"
        >
          Fazer uma Oferta / Doação
        </button>
      </section>

    </div>
  );
}
