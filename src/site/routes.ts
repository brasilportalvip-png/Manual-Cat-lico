/**
 * Endereços próprios de cada seção (para o Google indexar cada página)
 * e os títulos/descrições usados no <head>. Usado pelo app e pelo servidor.
 */
export const SITE_URL = "https://manual-cat-lico.vercel.app";
export const SITE_NAME = "Manual Católico Irmão Teófilo";
export const CONTACT_EMAIL = "brasilportalvip@gmail.com";
export const OG_IMAGE = `${SITE_URL}/images/og-manual-catolico.jpg`;

export const TAB_ROUTES: Record<string, string> = {
  home: "/",
  chat: "/chat",
  liturgia: "/liturgia",
  santo: "/santo-do-dia",
  estudos: "/estudos",
  oracoes: "/oracoes",
  blog: "/blog",
  donations: "/doacoes",
  profile: "/perfil",
  admin: "/admin",
  privacidade: "/privacidade",
  termos: "/termos",
  cookies: "/cookies",
  contato: "/contato",
  naoencontrado: "/404",
};

export interface PageMeta {
  title: string;
  description: string;
  noindex?: boolean;
}

export const PAGE_META: Record<string, PageMeta> = {
  "/": {
    title: "Manual Católico Irmão Teófilo | Bíblia, Orações, Santos e Liturgia Diária",
    description: "Liturgia diária com as leituras oficiais, santo do dia, orações católicas, estudos de fé e o Irmão Teófilo para tirar dúvidas sobre a doutrina da Igreja.",
  },
  "/liturgia": {
    title: "Liturgia Diária de Hoje — Leituras, Salmo e Evangelho | Manual Católico",
    description: "Leituras oficiais da Missa de hoje: primeira leitura, salmo responsorial, segunda leitura e Evangelho, com a cor litúrgica e uma reflexão do Irmão Teófilo.",
  },
  "/santo-do-dia": {
    title: "Santo do Dia — Vida, Virtudes e Oração | Manual Católico",
    description: "Conheça o santo do dia: história, virtudes, padroados e uma reflexão para viver a fé hoje.",
  },
  "/oracoes": {
    title: "Orações Católicas — Terço, Pai-Nosso, Ave-Maria e Devoções | Manual Católico",
    description: "Orações católicas tradicionais para rezar todos os dias: Pai-Nosso, Ave-Maria, Salve-Rainha, Credo, Santo Terço e devoções.",
  },
  "/estudos": {
    title: "Estudos Católicos — Bíblia, Catecismo e Sacramentos | Manual Católico",
    description: "Guias de estudo sobre a Bíblia, o Catecismo da Igreja Católica, os sacramentos e a vida cristã.",
  },
  "/chat": {
    title: "Irmão Teófilo — Tire Dúvidas de Fé Católica | Manual Católico",
    description: "Converse com o Irmão Teófilo, assistente de fé católica fiel ao Magistério, e tire dúvidas sobre doutrina, liturgia, paróquias e vida cristã.",
  },
  "/blog": {
    title: "Artigos Católicos — Fé, Liturgia e Vida Cristã | Manual Católico",
    description: "Artigos sobre fé católica, santos, liturgia, sacramentos, orações e vida cristã.",
  },
  "/doacoes": {
    title: "Apoie o Manual Católico | Doações",
    description: "Ajude a manter o Manual Católico Irmão Teófilo no ar com uma doação.",
  },
  "/privacidade": {
    title: "Política de Privacidade | Manual Católico",
    description: "Como o Manual Católico Irmão Teófilo coleta, usa e protege seus dados pessoais, conforme a LGPD.",
  },
  "/termos": {
    title: "Termos de Uso | Manual Católico",
    description: "Regras de uso do Manual Católico Irmão Teófilo, planos, créditos e reembolso.",
  },
  "/cookies": {
    title: "Política de Cookies | Manual Católico",
    description: "Quais cookies o Manual Católico usa, para que servem e como escolher.",
  },
  "/contato": {
    title: "Contato | Manual Católico",
    description: "Fale com a equipe do Manual Católico Irmão Teófilo.",
  },
  "/perfil": { title: "Meu perfil | Manual Católico", description: "Sua conta no Manual Católico.", noindex: true },
  "/admin": { title: "Administração | Manual Católico", description: "Painel administrativo.", noindex: true },
  "/404": { title: "Página não encontrada | Manual Católico", description: "O endereço acessado não existe.", noindex: true },
};

/** Páginas que entram no sitemap (as privadas e a 404 ficam de fora). */
export const SITEMAP_PAGES: Array<{ path: string; changefreq: string; priority: string }> = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/liturgia", changefreq: "daily", priority: "0.9" },
  { path: "/santo-do-dia", changefreq: "daily", priority: "0.9" },
  { path: "/oracoes", changefreq: "weekly", priority: "0.8" },
  { path: "/estudos", changefreq: "weekly", priority: "0.8" },
  { path: "/chat", changefreq: "weekly", priority: "0.7" },
  { path: "/blog", changefreq: "daily", priority: "0.8" },
  { path: "/doacoes", changefreq: "monthly", priority: "0.4" },
  { path: "/privacidade", changefreq: "yearly", priority: "0.3" },
  { path: "/termos", changefreq: "yearly", priority: "0.3" },
  { path: "/cookies", changefreq: "yearly", priority: "0.3" },
  { path: "/contato", changefreq: "yearly", priority: "0.3" },
];

export const ARTICLE_PREFIX = "/artigos/";
/** Cada oração tem página própria: /oracoes/pai-nosso, /oracoes/salve-rainha... */
export const PRAYER_PREFIX = "/oracoes/";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function tabFromPath(pathname: string): { tab: string; slug: string } {
  const path = (pathname || "/").replace(/\/+$/, "") || "/";
  if (path.startsWith(ARTICLE_PREFIX)) {
    return { tab: "blog", slug: safeDecode(path.slice(ARTICLE_PREFIX.length)).trim() };
  }
  if (path.startsWith(PRAYER_PREFIX)) {
    return { tab: "oracoes", slug: safeDecode(path.slice(PRAYER_PREFIX.length)).trim() };
  }
  const entry = Object.entries(TAB_ROUTES).find(([, route]) => route === path);
  return { tab: entry ? entry[0] : "naoencontrado", slug: "" };
}

/** Atualiza título, descrição, canonical, Open Graph e robots no navegador. */
export function applyPageMeta(path: string, override?: Partial<PageMeta>): void {
  if (typeof document === "undefined") return;
  const base = PAGE_META[path] || PAGE_META["/"];
  const meta = { ...base, ...override };
  document.title = meta.title;
  const set = (selector: string, attr: string, value: string, create: () => HTMLElement) => {
    let el = document.head.querySelector(selector) as HTMLElement | null;
    if (!el) { el = create(); document.head.appendChild(el); }
    el.setAttribute(attr, value);
  };
  const metaTag = (key: string, name: string) => () => { const m = document.createElement("meta"); m.setAttribute(key, name); return m; };
  const url = `${SITE_URL}${path === "/" ? "/" : path}`;
  set('meta[name="description"]', "content", meta.description, metaTag("name", "description"));
  set('meta[name="robots"]', "content", meta.noindex ? "noindex, follow" : "index, follow", metaTag("name", "robots"));
  set('link[rel="canonical"]', "href", url, () => { const l = document.createElement("link"); l.setAttribute("rel", "canonical"); return l; });
  set('meta[property="og:title"]', "content", meta.title, metaTag("property", "og:title"));
  set('meta[property="og:description"]', "content", meta.description, metaTag("property", "og:description"));
  set('meta[property="og:url"]', "content", url, metaTag("property", "og:url"));
}
