import React, { useState } from "react";
import { Search, Globe, Share2, FileText, Check, Settings, Copy } from "lucide-react";

interface SEOConfigProps {
  isDarkMode: boolean;
}

export default function SEOConfig({ isDarkMode }: SEOConfigProps) {
  const [metaTitle, setMetaTitle] = useState("Manual Católico - Orações, Liturgia e Inteligência Artificial");
  const [metaDesc, setMetaDesc] = useState("Consulte a Bíblia Sagrada, o Catecismo da Igreja Católica, a Liturgia Diária e converse com o Irmão Teófilo sobre fé e sã doutrina.");
  const [canonicalUrl, setCanonicalUrl] = useState("https://manual-cat-lico.vercel.app");
  const [ogType, setOgType] = useState("website");
  const [robotsTxt, setRobotsTxt] = useState(`User-agent: *
Allow: /
Disallow: /admin/
Disallow: /api/
Sitemap: https://manual-cat-lico.vercel.app/sitemap.xml`);

  const [copied, setCopied] = useState<string | null>(null);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  // Structured Data Schema Generator
  const jsonLdData = `{
  "@context": "https://schema.org",
  "@type": "WebApplication",
  "name": "Manual Católico",
  "url": "${canonicalUrl}",
  "description": "${metaDesc}",
  "applicationCategory": "EducationalApplication",
  "operatingSystem": "All",
  "creator": {
    "@type": "Organization",
    "name": "Manual Católico Apostolado",
    "logo": "https://manual-cat-lico.vercel.app/images/og-manual-catolico.jpg"
  },
  "breadcrumb": {
    "@type": "BreadcrumbList",
    "itemListElement": [{
      "@type": "ListItem",
      "position": 1,
      "name": "Início",
      "item": "${canonicalUrl}"
    }, {
      "@type": "ListItem",
      "position": 2,
      "name": "Irmão Teófilo",
      "item": "${canonicalUrl}/chat"
    }]
  }
}`;

  return (
    <div className="space-y-6 animate-fade-in" id="seo-cockpit">
      <div className="bg-nature-sidebar dark:bg-stone-850 p-4 rounded-2xl border border-nature-border">
        <h4 className="font-serif text-sm font-bold text-nature-heading flex items-center gap-2">
          <Settings className="w-4 h-4 text-nature-primary" /> Cockpit do Mecanismo SEO
        </h4>
        <p className="text-xs text-nature-secondary mt-1 leading-relaxed">
          Configure tags Open Graph, structured schemas, canonical metadata, sitemaps e arquivos de robôs para otimização de busca orgánica em tempo real.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" id="seo-grid">
        
        {/* Left column: Controls */}
        <div className="space-y-4 bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs">
          <span className="text-[10px] font-bold text-nature-muted uppercase tracking-widest block border-b border-nature-border pb-2">
            Metatags e Configurações Globais
          </span>

          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-nature-secondary">Título Meta (Title Tag):</label>
              <input 
                type="text" 
                value={metaTitle}
                onChange={(e) => setMetaTitle(e.target.value)}
                className="w-full p-2.5 border border-nature-border rounded-xl outline-none focus:border-nature-primary bg-nature-bg/30"
              />
              <span className="text-[9px] text-nature-muted block text-right">Caracteres recomendados: 50-60 (Atual: {metaTitle.length})</span>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-nature-secondary">Descrição Meta (Meta Description):</label>
              <textarea 
                rows={3}
                value={metaDesc}
                onChange={(e) => setMetaDesc(e.target.value)}
                className="w-full p-2.5 border border-nature-border rounded-xl outline-none focus:border-nature-primary bg-nature-bg/30 text-xs resize-none"
              />
              <span className="text-[9px] text-nature-muted block text-right">Caracteres recomendados: 120-160 (Atual: {metaDesc.length})</span>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-nature-secondary">Link Canônico (URL):</label>
              <input 
                type="text" 
                value={canonicalUrl}
                onChange={(e) => setCanonicalUrl(e.target.value)}
                className="w-full p-2.5 border border-nature-border rounded-xl outline-none focus:border-nature-primary bg-nature-bg/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="font-semibold text-nature-secondary">OG Type:</label>
                <select 
                  value={ogType}
                  onChange={(e) => setOgType(e.target.value)}
                  className="w-full p-2.5 border border-nature-border rounded-xl outline-none focus:border-nature-primary bg-nature-bg/30 bg-white"
                >
                  <option value="website">Website</option>
                  <option value="article">Article</option>
                  <option value="profile">Profile</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-nature-secondary">Indexação de Robôs:</label>
                <div className="p-2.5 bg-emerald-50 dark:bg-stone-850 rounded-xl border border-nature-border flex items-center justify-between">
                  <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-400">INDEX, FOLLOW</span>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right column: Previews */}
        <div className="space-y-4">
          
          {/* Google Preview */}
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-3">
            <span className="text-[10px] font-bold text-nature-muted uppercase tracking-widest flex items-center gap-1.5 border-b border-nature-border pb-2">
              <Search className="w-3.5 h-3.5 text-blue-500" /> Google Search Preview (Simulação)
            </span>

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-400 font-sans">
                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                <span>{canonicalUrl}</span>
                <span className="text-[10px] text-stone-400">› inicio</span>
              </div>
              <h4 className="text-lg font-sans text-blue-800 dark:text-blue-400 hover:underline cursor-pointer leading-tight font-medium">
                {metaTitle}
              </h4>
              <p className="text-xs text-stone-600 dark:text-stone-300 font-sans leading-relaxed">
                {metaDesc}
              </p>
            </div>
          </div>

          {/* Social Card Preview */}
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-3">
            <span className="text-[10px] font-bold text-nature-muted uppercase tracking-widest flex items-center gap-1.5 border-b border-nature-border pb-2">
              <Share2 className="w-3.5 h-3.5 text-indigo-500" /> Redes Sociais Card (Open Graph)
            </span>

            <div className="border border-nature-border rounded-2xl overflow-hidden bg-stone-50 dark:bg-stone-850 flex gap-4 p-4 text-xs">
              <div className="w-20 h-20 rounded-xl bg-nature-accent flex items-center justify-center font-serif text-xl border border-nature-border text-nature-primary shrink-0 select-none">
                †
              </div>
              <div className="space-y-1">
                <span className="text-[9px] text-indigo-600 font-bold uppercase">{ogType}</span>
                <h5 className="font-bold text-nature-heading line-clamp-1 leading-tight">{metaTitle}</h5>
                <p className="text-nature-secondary text-[11px] line-clamp-2 leading-relaxed">{metaDesc}</p>
                <span className="text-[9px] text-nature-muted block font-mono">{canonicalUrl}</span>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* Structured Data & Sitemap / Robots */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" id="seo-technical-grid">
        
        {/* Schema JSON-LD Structured Data */}
        <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-3">
          <div className="flex justify-between items-center border-b border-nature-border pb-2">
            <span className="text-[10px] font-bold text-nature-muted uppercase tracking-widest flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-amber-500" /> Schema.org JSON-LD Structured Data
            </span>
            <button
              onClick={() => handleCopy(jsonLdData, "schema")}
              className="p-1 px-2.5 hover:bg-stone-100 rounded-lg text-xs font-semibold text-nature-primary transition-all flex items-center gap-1.5"
            >
              {copied === "schema" ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              {copied === "schema" ? "Copiado!" : "Copiar"}
            </button>
          </div>
          <pre className="p-4 rounded-xl bg-stone-950 text-stone-300 font-mono text-[10px] overflow-x-auto whitespace-pre leading-normal max-h-56">
            {jsonLdData}
          </pre>
        </div>

        {/* Robots.txt and Sitemap.xml editors */}
        <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-3">
          <div className="flex justify-between items-center border-b border-nature-border pb-2">
            <span className="text-[10px] font-bold text-nature-muted uppercase tracking-widest">
              Configurações do robots.txt
            </span>
            <button
              onClick={() => handleCopy(robotsTxt, "robots")}
              className="p-1 px-2.5 hover:bg-stone-100 rounded-lg text-xs font-semibold text-nature-primary transition-all flex items-center gap-1.5"
            >
              {copied === "robots" ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              {copied === "robots" ? "Copiado!" : "Copiar"}
            </button>
          </div>
          <textarea
            rows={5}
            value={robotsTxt}
            onChange={(e) => setRobotsTxt(e.target.value)}
            className="w-full p-4 rounded-xl bg-stone-950 text-stone-300 font-mono text-xs outline-none focus:ring-1 focus:ring-nature-primary resize-none"
          />
        </div>

      </div>

    </div>
  );
}
