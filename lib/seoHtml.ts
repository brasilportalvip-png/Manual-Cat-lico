import { OG_IMAGE, SITE_NAME } from "../src/site/routes";

/** Monta o index.html com título, descrição, canonical, Open Graph e JSON-LD da página. */
export const htmlEscape = (v: string) =>
  String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderSeoHtml(template: string, meta: { title: string; description: string; url: string; image?: string; noindex?: boolean; type?: string; jsonLd?: unknown; bodyHtml?: string; publishedTime?: string; modifiedTime?: string }): string {
  const cleaned = template
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/<meta\s+name="description"[\s\S]*?\/>/i, "")
    .replace(/<meta\s+name="robots"[\s\S]*?\/>/i, "")
    .replace(/<meta\s+property="og:(title|description|url|type|locale|site_name)"[\s\S]*?\/>/gi, "")
    .replace(/<meta\s+property="og:image(:width|:height)?"[\s\S]*?\/>/gi, "")
    .replace(/<meta\s+name="twitter:(card|title|description|image)"[\s\S]*?\/>/gi, "")
    .replace(/<meta\s+property="article:(published_time|modified_time)"[\s\S]*?\/>/gi, "")
    .replace(/<link\s+rel="canonical"[\s\S]*?\/>/i, "");
  const head = [
    `<title>${htmlEscape(meta.title)}</title>`,
    `<meta name="description" content="${htmlEscape(meta.description)}" />`,
    `<meta name="robots" content="${meta.noindex ? "noindex, follow" : "index, follow, max-image-preview:large"}" />`,
    `<link rel="canonical" href="${htmlEscape(meta.url)}" />`,
    `<meta property="og:type" content="${meta.type || "website"}" />`,
    `<meta property="og:site_name" content="${htmlEscape(SITE_NAME)}" />`,
    `<meta property="og:locale" content="pt_BR" />`,
    `<meta property="og:title" content="${htmlEscape(meta.title)}" />`,
    `<meta property="og:description" content="${htmlEscape(meta.description)}" />`,
    `<meta property="og:url" content="${htmlEscape(meta.url)}" />`,
    `<meta property="og:image" content="${htmlEscape(meta.image || OG_IMAGE)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${htmlEscape(meta.title)}" />`,
    `<meta name="twitter:description" content="${htmlEscape(meta.description)}" />`,
    `<meta name="twitter:image" content="${htmlEscape(meta.image || OG_IMAGE)}" />`,
    meta.publishedTime ? `<meta property="article:published_time" content="${htmlEscape(meta.publishedTime)}" />` : "",
    meta.modifiedTime ? `<meta property="article:modified_time" content="${htmlEscape(meta.modifiedTime)}" />` : "",
    meta.jsonLd ? `<script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, "\\u003c")}</script>` : "",
  ].filter(Boolean).join("\n    ");
  const withHead = cleaned.replace("</head>", () => `    ${head}\n  </head>`);
  // Conteúdo pronto para o Google; o React substitui ao carregar.
  return meta.bodyHtml ? withHead.replace(/<div id="root"><\/div>/, () => `<div id="root">${meta.bodyHtml}</div>`) : withHead;
}

