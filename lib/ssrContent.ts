// Conteúdo que já chega pronto no HTML (antes do JavaScript), para o Google,
// redes sociais e leitores sem JavaScript. O app React substitui este
// conteúdo assim que carrega. Tudo é escapado: nada vindo do banco vira HTML.

import { htmlEscape } from "./seoHtml";
import { ARTICLE_PREFIX, PRAYER_PREFIX, SITE_NAME, TAB_ROUTES } from "../src/site/routes";

const esc = htmlEscape;

/** Negrito, itálico e links internos simples dentro de uma linha já escapada. */
function inline(text: string): string {
  return esc(text)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>")
    .replace(/__([^_]+)__/g, "<strong>$1</strong>");
}

/** Markdown básico (títulos, listas, citações, parágrafos) → HTML seguro. */
export function markdownToSafeHtml(markdown: string): string {
  const lines = String(markdown || "").replace(/\r/g, "").split("\n");
  const out: string[] = [];
  let list: "ul" | "ol" | null = null;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) out.push(`<p>${paragraph.map(inline).join("<br>")}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      closeList();
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (heading) {
      flushParagraph();
      closeList();
      // O título do artigo já é o H1; dentro do texto o maior nível é H2.
      const level = Math.min(Math.max(heading[1].length, 2), 4);
      out.push(`<h${level}>${inline(heading[2].replace(/#+\s*$/, ""))}</h${level}>`);
      continue;
    }
    const bullet = /^[-*+]\s+(.+)$/.exec(trimmed);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(trimmed);
    if (bullet || numbered) {
      flushParagraph();
      const kind = bullet ? "ul" : "ol";
      if (list !== kind) {
        closeList();
        out.push(`<${kind}>`);
        list = kind;
      }
      out.push(`<li>${inline((bullet || numbered)![1])}</li>`);
      continue;
    }
    if (trimmed.startsWith(">")) {
      flushParagraph();
      closeList();
      out.push(`<blockquote>${inline(trimmed.replace(/^>\s?/, ""))}</blockquote>`);
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      flushParagraph();
      closeList();
      out.push("<hr>");
      continue;
    }
    closeList();
    paragraph.push(trimmed);
  }
  flushParagraph();
  closeList();
  return out.join("\n");
}

const NAV_LINKS: Array<[string, string]> = [
  [TAB_ROUTES.home, "Início"],
  [TAB_ROUTES.liturgia, "Liturgia Diária"],
  [TAB_ROUTES.santo, "Santo do Dia"],
  [TAB_ROUTES.oracoes, "Orações"],
  [TAB_ROUTES.estudos, "Estudos"],
  [TAB_ROUTES.blog, "Artigos"],
  [TAB_ROUTES.chat, "Irmão Teófilo"],
  [TAB_ROUTES.donations, "Doações"],
];

const FOOTER_LINKS: Array<[string, string]> = [
  [TAB_ROUTES.privacidade, "Privacidade"],
  [TAB_ROUTES.termos, "Termos de Uso"],
  [TAB_ROUTES.cookies, "Cookies"],
  [TAB_ROUTES.contato, "Contato"],
];

export interface SsrLink {
  href: string;
  title: string;
  description?: string;
}

/** Moldura comum: navegação, conteúdo, links relacionados e rodapé. */
export function ssrShell(options: { heading: string; intro?: string; bodyHtml?: string; links?: SsrLink[]; linksTitle?: string; breadcrumb?: SsrLink[] }): string {
  const nav = NAV_LINKS.map(([href, label]) => `<a href="${href}">${esc(label)}</a>`).join(" · ");
  const crumbs = options.breadcrumb?.length
    ? `<nav class="mc-ssr-crumbs" aria-label="Você está em">${options.breadcrumb
        .map((c, i, all) => (i === all.length - 1 ? `<span>${esc(c.title)}</span>` : `<a href="${esc(c.href)}">${esc(c.title)}</a>`))
        .join(" › ")}</nav>`
    : "";
  const links = options.links?.length
    ? `<section><h2>${esc(options.linksTitle || "Veja também")}</h2><ul>${options.links
        .map((l) => `<li><a href="${esc(l.href)}">${esc(l.title)}</a>${l.description ? ` — ${esc(l.description)}` : ""}</li>`)
        .join("")}</ul></section>`
    : "";
  const footer = FOOTER_LINKS.map(([href, label]) => `<a href="${href}">${esc(label)}</a>`).join(" · ");
  return `<div class="mc-ssr"><header><a class="mc-ssr-brand" href="/">${esc(SITE_NAME)}</a><nav aria-label="Seções">${nav}</nav></header><main>${crumbs}<h1>${esc(options.heading)}</h1>${
    options.intro ? `<p class="mc-ssr-intro">${esc(options.intro)}</p>` : ""
  }${options.bodyHtml || ""}${links}</main><footer><nav aria-label="Links institucionais">${footer}</nav></footer></div>`;
}

export function articleHref(slug: string): string {
  return `${ARTICLE_PREFIX}${encodeURIComponent(slug)}`;
}

export function prayerHref(id: string): string {
  return `${PRAYER_PREFIX}${encodeURIComponent(id)}`;
}

/** Corpo de um artigo: texto completo + perguntas frequentes. */
export function articleBodyHtml(article: { content?: string; summary?: string; author?: string; date?: string; faq?: Array<{ question: string; answer: string }> }): string {
  const meta = [article.author ? `Por ${article.author}` : "", article.date || ""].filter(Boolean).join(" · ");
  const faq = Array.isArray(article.faq) && article.faq.length
    ? `<section><h2>Perguntas frequentes</h2>${article.faq
        .filter((f) => f && typeof f.question === "string" && typeof f.answer === "string")
        .slice(0, 10)
        .map((f) => `<h3>${esc(f.question)}</h3><p>${esc(f.answer)}</p>`)
        .join("")}</section>`
    : "";
  return `${meta ? `<p class="mc-ssr-meta">${esc(meta)}</p>` : ""}<article>${markdownToSafeHtml(article.content || article.summary || "")}</article>${faq}`;
}

/** Corpo de uma oração: texto completo e comentário. */
export function prayerBodyHtml(prayer: { text: string; latinTitle?: string; category?: string; reflection?: string }): string {
  const paragraphs = prayer.text
    .split(/\n{2,}/)
    .map((block) => `<p>${block.split("\n").map((l) => esc(l)).join("<br>")}</p>`)
    .join("");
  return `${prayer.latinTitle ? `<p class="mc-ssr-meta">${esc(prayer.latinTitle)}${prayer.category ? ` · ${esc(prayer.category)}` : ""}</p>` : ""}<blockquote class="mc-ssr-prayer">${paragraphs}</blockquote>${
    prayer.reflection ? `<h2>Sobre esta oração</h2><p>${esc(prayer.reflection)}</p>` : ""
  }`;
}
