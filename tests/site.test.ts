import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PAGE_META, SITEMAP_PAGES, TAB_ROUTES, tabFromPath } from "../src/site/routes";
import { brazilDateKey, liturgicalSeason, normalizeOfficialLiturgy } from "../lib/liturgia";
import { renderSeoHtml } from "../lib/seoHtml";

const read = (f: string) => fs.readFileSync(f, "utf8");

// ---------------------------------------------------------------- Rotas e SEO
test("cada seção tem endereço próprio e o endereço abre a seção certa", () => {
  assert.equal(tabFromPath("/").tab, "home");
  assert.equal(tabFromPath("/liturgia").tab, "liturgia");
  assert.equal(tabFromPath("/santo-do-dia/").tab, "santo");
  assert.equal(tabFromPath("/privacidade").tab, "privacidade");
  assert.deepEqual(tabFromPath("/artigos/sao-jose-operario"), { tab: "blog", slug: "sao-jose-operario" });
  assert.equal(tabFromPath("/qualquer-coisa").tab, "naoencontrado");
  for (const [tab, route] of Object.entries(TAB_ROUTES)) {
    assert.equal(tabFromPath(route).tab, tab, route);
    assert.ok(PAGE_META[route], `faltou título/descrição para ${route}`);
  }
});

test("sitemap tem as páginas públicas e nunca as privadas", () => {
  const paths = SITEMAP_PAGES.map((p) => p.path);
  for (const p of ["/", "/liturgia", "/santo-do-dia", "/oracoes", "/estudos", "/blog", "/privacidade", "/termos", "/cookies"]) assert.ok(paths.includes(p), p);
  for (const p of ["/admin", "/perfil", "/404"]) assert.ok(!paths.includes(p), p);
  for (const p of paths) assert.ok(!PAGE_META[p].noindex, p);
});

test("HTML de cada página sai com título, descrição, canonical e Open Graph próprios (sem duplicar)", () => {
  const html = renderSeoHtml(read("index.html"), {
    title: "Liturgia Diária de Hoje",
    description: "Leituras oficiais & reflexão",
    url: "https://manual-cat-lico.vercel.app/liturgia",
    jsonLd: { "@type": "BreadcrumbList", name: "</script><b>" },
  });
  assert.equal((html.match(/<title>/g) || []).length, 1);
  assert.match(html, /<title>Liturgia Diária de Hoje<\/title>/);
  assert.equal((html.match(/name="description"/g) || []).length, 1);
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  assert.match(html, /<link rel="canonical" href="https:\/\/manual-cat-lico\.vercel\.app\/liturgia" \/>/);
  assert.equal((html.match(/property="og:image"/g) || []).length, 1);
  assert.equal((html.match(/name="twitter:card"/g) || []).length, 1);
  assert.match(html, /Leituras oficiais &amp; reflexão/);
  assert.ok(!html.includes("</script><b>"), "JSON-LD não pode quebrar o HTML");
  assert.match(html, /google-site-verification/); // o resto do head continua
  assert.match(html, /adsbygoogle/);
});

test("página 404 sai com noindex", () => {
  const html = renderSeoHtml(read("index.html"), { ...PAGE_META["/404"], url: "https://x/404", noindex: true });
  assert.match(html, /<meta name="robots" content="noindex, follow" \/>/);
});

// ---------------------------------------------------------------- Liturgia
const sample = {
  data: "22/11/2026",
  liturgia: "Nosso Senhor Jesus Cristo, Rei do Universo",
  cor: "Branco",
  leituras: {
    primeiraLeitura: [{ referencia: "Ez 34,11-12.15-17", titulo: "Leitura da Profecia de Ezequiel", texto: "Assim diz o Senhor Deus...\r\n\n\n\nPalavra do Senhor." }],
    salmo: [{ referencia: "Sl 22(23)", refrao: "O Senhor é o pastor que me conduz", texto: "O Senhor é o pastor que me conduz..." }],
    segundaLeitura: [{ referencia: "1Cor 15,20-26.28", titulo: "Leitura da Primeira Carta de São Paulo", texto: "Irmãos: Cristo ressuscitou..." }],
    evangelho: [{ referencia: "Mt 25,31-46", titulo: "Proclamação do Evangelho", texto: "Naquele tempo, disse Jesus..." }],
  },
};

test("liturgia: leituras oficiais convertidas sem inventar nada", () => {
  const out = normalizeOfficialLiturgy(sample, "2026-11-22", "https://cnbb");
  assert.equal(out.diaLiturgico, "Nosso Senhor Jesus Cristo, Rei do Universo");
  assert.equal(out.cor, "Branco");
  assert.equal(out.primeiraLeitura.referencia, "Ez 34,11-12.15-17");
  assert.equal(out.primeiraLeitura.texto, "Assim diz o Senhor Deus...\n\nPalavra do Senhor.");
  assert.equal(out.salmo["refrão"], "O Senhor é o pastor que me conduz");
  assert.equal(out.segundaLeitura.referencia, "1Cor 15,20-26.28");
  assert.equal(out.evangelho.referencia, "Mt 25,31-46");
  assert.deepEqual(out.fonte, { nome: "Liturgia Diária – CNBB", url: "https://cnbb" });
});

test("liturgia: dia de semana sem segunda leitura e resposta incompleta vira 'indisponível'", () => {
  const weekday = { ...sample, leituras: { ...sample.leituras, segundaLeitura: [] } };
  assert.equal(normalizeOfficialLiturgy(weekday, "2026-11-23", "u").segundaLeitura, undefined);
  assert.equal(normalizeOfficialLiturgy({ ...sample, leituras: { ...sample.leituras, evangelho: [] } }, "d", "u"), null);
  assert.equal(normalizeOfficialLiturgy({ erro: "Não encontramos" }, "d", "u"), null);
  assert.equal(normalizeOfficialLiturgy({ ...sample, cor: "Azul" }, "d", "u").cor, "Verde");
});

test("liturgia: tempo litúrgico pelo nome do dia", () => {
  assert.equal(liturgicalSeason("1º Domingo do Advento"), "Advento");
  assert.equal(liturgicalSeason("Quarta-feira de Cinzas"), "Quaresma");
  assert.equal(liturgicalSeason("Domingo de Pentecostes"), "Páscoa");
  assert.equal(liturgicalSeason("Epifania do Senhor"), "Natal");
  assert.equal(liturgicalSeason("Sábado da 33ª Semana do Tempo Comum"), "Tempo Comum");
});

test("data de 'hoje' segue o horário de Brasília", () => {
  const key = brazilDateKey();
  assert.match(key, /^\d{4}-\d{2}-\d{2}$/);
  const expected = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  assert.equal(key, expected);
  const app = read("src/App.tsx");
  assert.ok(!app.includes('new Date().toISOString().split("T")[0]'));
});

// ---------------------------------------------------------------- Segurança e IA
test("gerar artigo exige administrador (e o painel envia o login)", () => {
  assert.match(read("server.ts"), /app\.post\("\/api\/generate-article", requireAdmin,/);
  const admin = read("src/components/AdminPanel.tsx");
  // Todas as chamadas do painel passam por adminFetch, que envia o login.
  assert.match(admin, /adminFetch<any>\("\/api\/generate-article"/);
  const helper = admin.slice(admin.indexOf("async function adminFetch"), admin.indexOf("async function adminFetch") + 600);
  assert.match(helper, /Authorization: `Bearer \$\{token\}`/);
});

test("liturgia nunca mais é gerada pela IA e o chat consulta a Busca do Google", () => {
  const server = read("server.ts");
  assert.ok(!server.includes("Gere a estrutura da Liturgia Diária Católica"));
  assert.ok(server.includes("tools: [{ googleSearch: {} }]"));
  assert.ok(!/model:\s*"gemini-3\.1-flash-image"/.test(server));
  assert.match(server, /app\.get\("\/api\/cron\/liturgia"/);
  assert.ok(read("vercel.json").includes("/api/cron/liturgia"));
});

test("páginas legais, rodapé e aviso de cookies estão no app", () => {
  const app = read("src/App.tsx");
  for (const piece of ["<PrivacyPage", "<TermsPage", "<CookiesPage", "<ContactPage", "<NotFoundPage", "<SiteFooter", "<CookieConsent"]) assert.ok(app.includes(piece), piece);
  const terms = read("src/site/LegalPages.tsx");
  assert.match(terms, /não são reembolsáveis após o uso ou após 7 \(sete\) dias/);
  assert.match(terms, /art\. 49 do Código de Defesa do Consumidor/);
});

test("Irmão Teófilo: instrução mantém as regras antigas e manda pesquisar, com a data de Brasília", async () => {
  const { TEOFILO_BASE_INSTRUCTION, buildTeofiloInstruction } = await import("../lib/teofilo");
  for (const keep of ["Você é o Irmão Teófilo", "Nunca invente documentos", "procurar um sacerdote", "Fraternalmente, Irmão Teófilo", "tomismo vs. escotismo"]) {
    assert.ok(TEOFILO_BASE_INSTRUCTION.includes(keep), keep);
  }
  assert.match(TEOFILO_BASE_INSTRUCTION, /Pesquise SEMPRE/);
  assert.match(TEOFILO_BASE_INSTRUCTION, /padrinho/);
  // 02:30 UTC de 22/11 ainda é sábado 21/11 em Brasília
  const text = buildTeofiloInstruction(new Date("2026-11-22T02:30:00Z"));
  assert.match(text, /sábado, 21 de novembro de 2026/);
});

test("Irmão Teófilo: fontes da pesquisa sem repetição, só https, no máximo 6", async () => {
  const { extractSearchSources } = await import("../lib/teofilo");
  const web = (uri: string, title?: string) => ({ web: { uri, title } });
  const chunks = [web("https://a.com/1", "vaticannews.va"), web("https://a.com/1", "dup"), web("http://inseguro.com"), web("javascript:alert(1)"), web("https://www.cnbb.org.br/x")];
  for (let i = 0; i < 10; i++) chunks.push(web(`https://b.com/${i}`, `b${i}`));
  const sources = extractSearchSources({ candidates: [{ groundingMetadata: { groundingChunks: chunks } }] });
  assert.equal(sources.length, 6);
  assert.deepEqual(sources[0], { title: "vaticannews.va", url: "https://a.com/1" });
  assert.deepEqual(sources[1], { title: "cnbb.org.br", url: "https://www.cnbb.org.br/x" });
  assert.deepEqual(extractSearchSources({}), []);
  assert.deepEqual(extractSearchSources(null), []);
});

test("Irmão Teófilo: servidor usa a nova instrução e devolve as fontes; tela mostra 'Fontes'", () => {
  const server = fs.readFileSync(new URL("../server.ts", import.meta.url), "utf8");
  assert.match(server, /systemInstruction: buildTeofiloInstruction\(\)/);
  assert.match(server, /sources: extractSearchSources\(response\)/);
  assert.doesNotMatch(server, /const SYSTEM_INSTRUCTION =/);
  const chat = fs.readFileSync(new URL("../src/components/TeofiloChat.tsx", import.meta.url), "utf8");
  assert.match(chat, /Fontes: /);
  assert.match(chat, /rel="noopener noreferrer nofollow"/);
});

test("Vercel: compila pelo npm run build e entrega o Express por api/index.js (sem 'builds' legado)", () => {
  const vercel = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(vercel.builds, undefined);
  assert.equal(vercel.routes, undefined);
  assert.equal(vercel.buildCommand, "npm run build");
  assert.equal(vercel.outputDirectory, "dist");
  assert.ok(vercel.functions["api/index.js"].includeFiles.includes("dist"));
  assert.deepEqual(vercel.rewrites, [{ source: "/(.*)", destination: "/api/index" }]);
  assert.ok(vercel.crons.some((c: any) => c.path === "/api/cron/liturgia"));
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  // o servidor compilado NÃO pode ficar dentro de dist/ (seria público)
  assert.match(pkg.scripts.build, /--outfile=server-build\/server\.cjs/);
  const entry = fs.readFileSync(new URL("../api/index.js", import.meta.url), "utf8");
  assert.match(entry, /\.\.\/server-build\/server\.cjs/);
});

test("Chat: formatação das respostas vira títulos/listas/negrito sem executar HTML", async () => {
  const React = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { default: ChatMarkdown, parseBlocks } = await import("../src/components/ChatMarkdown");
  const md = "### 1. O que é?\n\nTexto **forte** e _leve_ em snake_case_nome.\n\n---\n\n1. **Um:** a\n2. Dois\n   * Sub\n\n<img src=x onerror=alert(1)> [x](javascript:alert(1)) [ok](https://www.vatican.va)";
  const kinds = parseBlocks(md).map((b) => b.kind);
  assert.deepEqual(kinds, ["heading", "p", "hr", "ol", "ul", "p"]);
  const html = renderToStaticMarkup(React.createElement(ChatMarkdown, { content: md }));
  assert.match(html, /<h5[^>]*>1\. O que é\?<\/h5>/);
  assert.match(html, /<strong>forte<\/strong>/);
  assert.match(html, /<em>leve<\/em>/);
  assert.match(html, /snake_case_nome/);
  assert.match(html, /<hr/);
  assert.match(html, /<ol start="1"/);
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(html, /href="javascript/);
  assert.match(html, /href="https:\/\/www\.vatican\.va"/);
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /\*\*|###/);
});

test("Irmão Teófilo: Sugestões de pesquisa do Google exibidas isoladas (sem scripts)", async () => {
  const { extractSearchSuggestionsHtml, buildSuggestionsDocument } = await import("../lib/teofilo");
  const html = '<style>.chip{}</style><div class="carousel"><a class="chip" href="https://www.google.com/search?q=papa">papa</a></div>';
  const response = { candidates: [{ groundingMetadata: { searchEntryPoint: { renderedContent: html } } }] };
  assert.equal(extractSearchSuggestionsHtml(response), html);
  assert.equal(extractSearchSuggestionsHtml({}), undefined);
  assert.equal(extractSearchSuggestionsHtml({ candidates: [{ groundingMetadata: { searchEntryPoint: { renderedContent: "x".repeat(20001) } } }] }), undefined);
  const doc = buildSuggestionsDocument(html);
  assert.match(doc, /<base target="_blank">/);
  assert.ok(doc.includes(html), "HTML do Google sem alteração");
  const server = fs.readFileSync(new URL("../server.ts", import.meta.url), "utf8");
  assert.match(server, /searchSuggestionsHtml: extractSearchSuggestionsHtml\(response\)/);
  const chat = fs.readFileSync(new URL("../src/components/TeofiloChat.tsx", import.meta.url), "utf8");
  assert.match(chat, /sandbox="allow-popups allow-popups-to-escape-sandbox"/);
  assert.doesNotMatch(chat, /allow-scripts|allow-same-origin/);
});

test("Chat: várias conversas — nova, abrir, excluir e migrar o histórico antigo", async () => {
  const c = await import("../src/components/chatConversations");
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } as unknown as Storage;
  const msg = (id: string, role: "user" | "assistant", content: string) => ({ id, role, content, timestamp: "10:00" });
  store.set(c.legacyHistoryKey("u1"), JSON.stringify([msg("a", "user", "Como rezar o terço?"), msg("b", "assistant", "Assim...")]));
  let list = c.loadConversations(storage, "u1");
  assert.equal(list.length, 1);
  assert.equal(list[0].title, "Como rezar o terço?");
  assert.equal(store.has(c.legacyHistoryKey("u1")), false, "histórico antigo migrado");
  list = c.upsertConversation(list, "novo", [msg("c", "user", "Quem pode ser padrinho?")], 2_000_000_000_000);
  assert.equal(list[0].id, "novo");
  const same = c.upsertConversation(list, "novo", list[0].messages, 2_100_000_000_000);
  assert.equal(same, list, "abrir sem mudar não altera a data");
  list = c.removeConversation(list, "novo");
  assert.equal(list.length, 1);
  c.saveConversations(storage, "u1", list);
  assert.equal(c.loadConversations(storage, "u1").length, 1);
  assert.equal(c.loadConversations(storage, "outro").length, 0, "conversas separadas por usuário");
  assert.ok(c.titleFromMessages([msg("x", "user", "a".repeat(100))]).length <= 58);
});

test("Tema e identidade: cores novas, sem cinza nos textos, Teófilo sem rótulo de IA na tela e honesto se perguntado", async () => {
  const css = fs.readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  for (const color of ["#39ff14", "#ff2d95", "#d4af37", "--color-nature-bg: #000000", "--color-nature-muted: #ffffff", "--color-nature-secondary: #ffffff"]) {
    assert.ok(css.includes(color), color);
  }
  assert.match(css, /mc-icon-glow/);
  const home = fs.readFileSync(new URL("../src/components/HomeDashboard.tsx", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(home + app, /inteligência artificial|Inteligência Artificial/);
  const { TEOFILO_BASE_INSTRUCTION } = await import("../lib/teofilo");
  assert.match(TEOFILO_BASE_INSTRUCTION, /responda com honestidade/);
  assert.match(TEOFILO_BASE_INSTRUCTION, /Não invente uma biografia/);
  const legal = fs.readFileSync(new URL("../src/site/LegalPages.tsx", import.meta.url), "utf8");
  assert.match(legal, /inteligência artificial/, "Termos continuam informando");
});

test("Blog: temas novos sem repetir, capa única com 3 tentativas, alt, FAQ para o Google e Leia também", async () => {
  const server = fs.readFileSync(new URL("../server.ts", import.meta.url), "utf8");
  assert.match(server, /async function proposeNewBlogTopic/);
  assert.match(server, /const proposed = await proposeNewBlogTopic\(publishedArticles\)/);
  assert.match(server, /BLOG_COVER_MAX_ATTEMPTS = 3/);
  assert.match(server, /buildCoverVarietyLines\(recentCovers, attempt\)/);
  assert.match(server, /recentCovers: await getRecentBlogCovers\(\)/);
  assert.match(server, /imageAlt: generatedArticle\.imageAlt/);
  assert.match(server, /\.\.\.buildFaqJsonLd\(article\.faq\)/);
  assert.match(server, /"@type": "FAQPage"/);
  const security = fs.readFileSync(new URL("../security.ts", import.meta.url), "utf8");
  assert.doesNotMatch(security, /browsing-topics/);
  const { pickRelatedPosts } = await import("../src/site/RelatedArticles");
  const post = (id: string, title: string, category: string) => ({ id, slug: id, title, category, summary: "", content: "", readTime: "", author: "", date: "" }) as any;
  const current = post("a", "Como rezar o Santo Terço", "Espiritualidade");
  const related = pickRelatedPosts(current, [current, post("b", "Mistérios do Santo Terço explicados", "Liturgia"), post("c", "Vida de São Francisco", "Santos"), post("d", "Oração da manhã", "Espiritualidade"), post("e", "Outro", "Teologia")]);
  assert.equal(related.length, 3);
  assert.equal(related[0].id, "b", "palavras em comum primeiro");
  assert.ok(!related.some((p) => p.id === "a"), "não indica o próprio artigo");
});

test("Blog: artigo mostra títulos de verdade (H1 no título, ## vira H2) em vez de símbolos", async () => {
  const React = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { default: ChatMarkdown } = await import("../src/components/ChatMarkdown");
  const html = renderToStaticMarkup(React.createElement(ChatMarkdown, { content: "## Introdução\n\nTexto.\n\n### Detalhe", headingOffset: 0 }));
  assert.match(html, /<h2[^>]*>Introdução<\/h2>/);
  assert.match(html, /<h3[^>]*>Detalhe<\/h3>/);
  const app = fs.readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /<h1 className="font-serif text-3xl[^"]*">\{selectedBlogPost\.title\}<\/h1>/);
  assert.match(app, /<ChatMarkdown content=\{selectedBlogPost\.content\} headingOffset=\{0\}/);
});

test("Anti-quedas do Gemini: 3.8 → 3.7 → 3.6, troca em cota/queda/resposta vazia", async () => {
  const g = await import("../lib/geminiModels");
  g.resetModelCooldowns();
  assert.deepEqual(g.getTextModels({}), ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash"]);
  assert.deepEqual(g.getTextModels({ GEMINI_TEXT_MODELS: "a-1, b-2" }), ["a-1", "b-2"]);
  const calls: string[] = [];
  const noSleep = async () => {};
  const r1 = await g.generateWithFallback(async (m) => {
    calls.push(m);
    if (m === "gemini-3.8-flash") throw Object.assign(new Error("429 RESOURCE_EXHAUSTED"), { status: 429 });
    return { text: `ok de ${m}` };
  }, { sleep: noSleep, isValid: (r: any) => Boolean(r.text) });
  assert.equal(r1.model, "gemini-3.7-flash");
  assert.ok(g.isModelCoolingDown("gemini-3.8-flash"), "3.8 descansa depois da cota");
  calls.length = 0;
  const r2 = await g.generateWithFallback(async (m) => {
    calls.push(m);
    return { text: m === "gemini-3.6-flash" ? "resposta" : "" };
  }, { sleep: noSleep, isValid: (r: any) => Boolean(r.text) });
  assert.equal(r2.model, "gemini-3.6-flash", "resposta vazia troca de modelo");
  assert.ok(!calls.includes("gemini-3.8-flash"), "modelo em descanso é pulado");
  g.resetModelCooldowns();
  await assert.rejects(g.generateWithFallback(async () => { throw new Error("503 UNAVAILABLE"); }, { sleep: noSleep }));
  g.resetModelCooldowns();
  assert.equal(g.classifyGeminiError(new Error("models/x is not found")), "not_found");
  assert.equal(g.classifyGeminiError(new Error("503 Service Unavailable")), "unavailable");
});

test("Auditoria 2: chat aceita respostas longas, créditos voltam se a IA ficar vazia, perfil sem dados internos, webhook e Diamante", () => {
  const server = fs.readFileSync(new URL("../server.ts", import.meta.url), "utf8");
  assert.doesNotMatch(server, /gemini-3\.5-flash/);
  assert.doesNotMatch(server, /temperature:/, "3.8 não usa mais temperature");
  assert.match(server, /const maxLength = role === "assistant" \? 30000 : 4000;/);
  assert.match(server, /trimChatHistory\(rawMessages\)/);
  assert.match(server, /if \(!response\?\.text\?\.trim\(\)\) throw new EmptyGeminiResponseError\(\);/);
  assert.match(server, /user: toPublicUserProfile\(userDoc\.id/);
  assert.doesNotMatch(server, /\.\.\.userDoc\.data\(\)/);
  assert.match(server, /if \(notificationType !== "payment"\)/);
  assert.match(server, /const allowedPlans = \["free", "prata", "ouro", "diamante"\];/);
  for (const f of ["App.tsx", "components/Donations.tsx", "components/UserProfile.tsx", "components/TeofiloChat.tsx", "components/AuthModal.tsx", "components/AdminPanel.tsx"]) {
    const src = fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
    assert.match(src, /const API_URL = "";/, f);
  }
  const security = fs.readFileSync(new URL("../security.ts", import.meta.url), "utf8");
  assert.match(security, /isSameOrigin \? \{ \.\.\.corsOptions, origin: true \}/);
  const app = fs.readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /void reloadUserProfile\(\);/);
  const profile = fs.readFileSync(new URL("../src/components/UserProfile.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(profile, /Benfeitor desde Julho, 2026/);
});

test("Santo do Dia: vem da liturgia oficial, fica guardado no banco e só aceita datas de ±1 ano; idioma falso removido", async () => {
  const { saintFromLiturgyName, isSaintDateInRange } = await import("../lib/liturgia");
  assert.equal(saintFromLiturgyName("Santa Cecília, virgem e mártir, Memória"), "Santa Cecília, virgem e mártir");
  assert.equal(saintFromLiturgyName("Apresentação da Bem-aventurada Virgem Maria, Memória"), "Apresentação da Bem-aventurada Virgem Maria");
  assert.equal(saintFromLiturgyName("Todos os Santos, Solenidade"), "Todos os Santos");
  assert.equal(saintFromLiturgyName("Sábado da 33ª Semana do Tempo Comum"), null);
  assert.equal(saintFromLiturgyName("Nosso Senhor Jesus Cristo, Rei do Universo, Solenidade"), null);
  assert.equal(saintFromLiturgyName(undefined), null);
  assert.ok(isSaintDateInRange("2026-11-21", "2026-11-21"));
  assert.ok(isSaintDateInRange("2027-11-21", "2026-11-21"));
  assert.ok(!isSaintDateInRange("2028-01-01", "2026-11-21"));
  assert.ok(!isSaintDateInRange("1500-01-01", "2026-11-21"));
  const server = fs.readFileSync(new URL("../server.ts", import.meta.url), "utf8");
  assert.match(server, /collection\("santo_cache"\)\.doc\(dateKey\)/);
  assert.match(server, /officialCelebration = saintFromLiturgyName\(liturgyOfDay\?\.diaLiturgico\)/);
  assert.match(server, /if \(!isSaintDateInRange\(dateKey\)\)/);
  const profile = fs.readFileSync(new URL("../src/components/UserProfile.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(profile, /Lingua Latina|English \(United States\)|setLanguage/);
});

// ---------------------------------------------------------------- Auditoria completa (21/11/2026)
test("SEO: cada oração tem página própria e entra no sitemap", async () => {
  const { tabFromPath: route } = await import("../src/site/routes");
  assert.deepEqual(route("/oracoes/pai-nosso"), { tab: "oracoes", slug: "pai-nosso" });
  assert.equal(route("/oracoes").tab, "oracoes");
  assert.deepEqual(route("/artigos/%E0%A4%A"), { tab: "blog", slug: "%E0%A4%A" }, "endereço malformado não derruba o app");
  const { TRADITIONAL_PRAYERS } = await import("../src/data/prayers");
  assert.ok(TRADITIONAL_PRAYERS.length >= 20);
  const ids = TRADITIONAL_PRAYERS.map((p: any) => p.id);
  assert.equal(new Set(ids).size, ids.length, "ids de oração únicos");
  for (const id of ids) assert.match(id, /^[a-z0-9-]+$/);
  const server = read("server.ts");
  assert.match(server, /for \(const prayer of TRADITIONAL_PRAYERS\)/);
});

test("SEO: conteúdo pronto no HTML é escapado e o $ do texto não quebra a página", async () => {
  const { markdownToSafeHtml, ssrShell, prayerBodyHtml } = await import("../lib/ssrContent");
  const html = markdownToSafeHtml("## Título\n\nTexto **forte** <script>alert(1)</script>\n\n- um\n- dois\n\n> citação");
  assert.match(html, /<h2>Título<\/h2>/);
  assert.match(html, /<strong>forte<\/strong>/);
  assert.match(html, /<ul>\n<li>um<\/li>\n<li>dois<\/li>\n<\/ul>/);
  assert.ok(!html.includes("<script>"), "nada do banco vira HTML");
  assert.match(html, /<blockquote>citação<\/blockquote>/);
  assert.match(markdownToSafeHtml("# Só um H1"), /<h2>/, "dentro do texto o maior título é H2");
  const page = renderSeoHtml(read("index.html"), {
    title: "Teste $& $1",
    description: "d",
    url: "https://x/y",
    bodyHtml: ssrShell({ heading: "Pai $& Nosso", bodyHtml: prayerBodyHtml({ text: "Linha 1\nLinha 2" }) }),
  });
  assert.match(page, /<title>Teste \$&amp; \$1<\/title>/);
  assert.match(page, /<div id="root"><div class="mc-ssr">/);
  assert.match(page, /<h1>Pai \$&amp; Nosso<\/h1>/);
  assert.match(page, /Linha 1<br>Linha 2/);
  assert.match(page, /href="\/privacidade"/, "rodapé com páginas legais");
});

test("Blog: artigos repetidos são agrupados e fica o endereço sem data", async () => {
  const { groupDuplicateArticles } = await import("../lib/blogDuplicates");
  const groups = groupDuplicateArticles([
    { id: "1", slug: "como-rezar-o-santo-terco-todos-os-dias-2026-09-24", title: "Como Rezar o Santo Terço Todos os Dias", automationTopicKey: "terco", publishedMs: 2 },
    { id: "2", slug: "como-rezar-o-santo-terco-todos-os-dias", title: "Como Rezar o Santo Terço Todos os Dias", automationTopicKey: "terco", publishedMs: 1 },
    { id: "3", slug: "quem-foi-santa-teresinha", title: "Quem foi Santa Teresinha do Menino Jesus", automationTopicKey: "", publishedMs: 1 },
    { id: "4", slug: "quem-foi-santo-agostinho", title: "Quem foi Santo Agostinho", automationTopicKey: "", publishedMs: 1 },
    { id: "5", slug: "santo-terco-guia", title: "Santo Terço: como rezar todos os dias", automationTopicKey: "", publishedMs: 3 },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].keep.id, "2");
  assert.deepEqual(groups[0].duplicates.map((d: any) => d.id).sort(), ["1", "5"]);
  const server = read("server.ts");
  assert.match(server, /res\.redirect\(301, articleHref\(redirectTo\)\)/, "endereço antigo redireciona com 301");
  assert.match(server, /Sem tema novo, não publica/);
  assert.match(server, /if \(generatedArticle\.isFallback\)/, "texto genérico de reserva nunca é publicado sozinho");
});

test("Conteúdo público aberto: login só no chat/perfil/painel, com fechar e 'esqueci minha senha'", () => {
  const app = read("src/App.tsx");
  assert.doesNotMatch(app, /setShowAuthModal\(!userCanEnter\)/, "não força cadastro para ler o site");
  assert.match(app, /onDismiss=\{\(\) => setShowAuthModal\(false\)\}/);
  assert.match(app, /<SignInRequired/);
  assert.match(app, /href=\{TAB_ROUTES\[item\.tab\]\}/, "menu com links de verdade");
  assert.match(app, /href=\{`\$\{BLOG_ROUTE_PREFIX\}\$\{encodeURIComponent\(post\.slug\)\}`\}/, "cartões de artigo são links");
  const modal = read("src/components/AuthModal.tsx");
  assert.match(modal, /sendPasswordResetEmail/);
  assert.match(modal, /Continuar sem entrar/);
});

test("Servidor: cover do blog no escopo certo, Mercado Pago não derruba o site, limites e exclusão de conta", () => {
  const server = read("server.ts");
  const coverFn = server.indexOf("async function generateAndStoreBlogCover(");
  const startFn = server.indexOf("async function startServer()");
  assert.ok(server.indexOf("const BLOG_COVER_MAX_ATTEMPTS = 3;") < coverFn && coverFn < startFn, "constante fora do startServer");
  assert.ok(server.indexOf("function buildCoverVarietyLines(") < startFn);
  assert.doesNotMatch(server, /throw new Error\(\s*"MERCADO_PAGO_ACCESS_TOKEN não configurado nas variáveis de ambiente\."\s*\);\s*\}\s*\n\s*const mercadoPagoClient/);
  assert.match(server, /function getMercadoPagoClient\(\)/);
  assert.match(server, /app\.delete\("\/api\/users\/me"/);
  assert.match(server, /app\.get\("\/api\/plans"/);
  assert.match(server, /app\.get\("\/api\/admin\/health", requireAdmin/);
  assert.match(server, /app\.get\("\/api\/admin\/logs", requireAdmin/);
  assert.match(server, /collection\("donations"\)/);
  assert.match(server, /express\.static\(distPath, \{ index: false/);
  const pkg = JSON.parse(read("package.json"));
  assert.match(pkg.scripts.build, /scripts\/prepare-template\.mjs/);
  const security = read("security.ts");
  assert.match(security, /app\.use\("\/api\/donations\/create-preference", paymentLimiter\)/);
});

test("Painel: sem dados falsos (gráfico, estado, logs, preços) e rejeição pede motivo", () => {
  const admin = read("src/components/AdminPanel.tsx");
  assert.doesNotMatch(admin, /\[45, 60, 52, 70/, "gráfico fictício removido");
  assert.doesNotMatch(admin, /Ativo e Saudável/);
  assert.match(admin, /\/api\/admin\/health/);
  assert.match(admin, /\/api\/admin\/logs/);
  assert.match(admin, /Motivo da rejeição/);
  assert.match(admin, /rejectionReason/);
  assert.ok(!fs.existsSync("src/components/SEOConfig.tsx"), "SEO Cockpit falso removido");
  const home = read("src/components/HomeDashboard.tsx");
  assert.doesNotMatch(home, /BLOG_POSTS/, "início mostra artigos reais");
  assert.doesNotMatch(home, /livre de anúncios/);
});

test("Tela: a página inteira nunca rola (sem faixa vazia embaixo); só o conteúdo e o menu rolam", () => {
  const app = fs.readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /className=\{`h-screen h-\[100dvh\] overflow-hidden flex \$\{/);
  assert.match(app, /<aside className=\{`w-80 h-full overflow-y-auto/);
  assert.match(app, /id="main-content-wrapper"/);
  assert.doesNotMatch(app, /className=\{`min-h-screen flex \$\{/);
});

test("Duplicados: artigos diferentes sobre o mesmo assunto NÃO são arquivados", async () => {
  const { groupDuplicateArticles } = await import("../lib/blogDuplicates");
  const t = (id: string, slug: string, title: string, ms: number) => ({ id, slug, title, automationTopicKey: "", publishedMs: ms });
  const groups = groupDuplicateArticles([
    t("1", "como-rezar-o-terco", "Como rezar o Terço", 1),
    t("2", "misterios-gloriosos-do-terco", "Terço Mariano: como rezar os mistérios gloriosos", 2),
    t("3", "como-rezar-o-terco-2026-09-24", "Como rezar o Terço", 3),
    t("4", "vida-de-sao-francisco", "Vida de São Francisco de Assis", 4),
    t("5", "oracao-a-sao-francisco", "Oração a São Francisco de Assis", 5),
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].keep.id, "1");
  assert.deepEqual(groups[0].duplicates.map((d: any) => d.id), ["3"], "só a republicação com data no endereço");
});

test("Google Play: página pública de exclusão de conta em /excluir-conta", () => {
  const html = fs.readFileSync("public/excluir-conta.html", "utf8");
  assert.match(html, /Manual Católico Irmão Teófilo/);
  assert.match(html, /Excluir sua conta/);
  assert.match(html, /Perfil/);
  assert.match(html, /mailto:brasilportalvip@gmail\.com\?subject=/);
  assert.match(html, /O que é apagado/);
  assert.match(html, /O que fica guardado e por quanto tempo/);
  const srv = fs.readFileSync("server.ts", "utf8");
  const catchAll = srv.indexOf('app.get("*"');
  assert.ok(catchAll > 0 && srv.indexOf('"/excluir-conta": "excluir-conta.html"', catchAll) > catchAll, "o servidor entrega a página em /excluir-conta");
});

test("Google Play: Política de Privacidade em página simples em /politica-de-privacidade", () => {
  const html = fs.readFileSync("public/politica-de-privacidade.html", "utf8");
  assert.match(html, /Política de Privacidade/);
  assert.match(html, /Manual Católico Irmão Teófilo/);
  assert.match(html, /Dados que coletamos/);
  assert.match(html, /href="\/excluir-conta"/);
  assert.doesNotMatch(html, /className|\{SITE_/);
  const srv = fs.readFileSync("server.ts", "utf8");
  const catchAll = srv.indexOf('app.get("*"');
  assert.ok(srv.indexOf('"/politica-de-privacidade": "politica-de-privacidade.html"', catchAll) > catchAll);
});
