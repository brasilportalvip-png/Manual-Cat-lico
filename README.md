# Manual Católico — Irmão Teófilo

Site e aplicativo Android com liturgia diária oficial, santo do dia, devocionário,
estudos, artigos de formação e o **Irmão Teófilo** (chat com IA, por créditos).

Produção: https://manual-cat-lico.vercel.app

## Como funciona

| Parte | Onde |
|---|---|
| App (React + Vite + Tailwind) | `src/` |
| Servidor (Express, roda como função da Vercel) | `server.ts` → `server-build/server.cjs` (entrada `api/index.js`) |
| SEO no servidor (título, dados estruturados e conteúdo no HTML) | `lib/seoHtml.ts`, `lib/ssrContent.ts`, rota `app.get("*")` |
| Liturgia oficial (CNBB), anti-quedas do Gemini, Irmão Teófilo | `lib/liturgia.ts`, `lib/geminiModels.ts`, `lib/teofilo.ts` |
| Segurança (CORS, limites, Helmet) | `security.ts`, `mercadopago-webhook-security.ts` |

Conteúdo público (liturgia, santo, orações, artigos e páginas legais) é aberto a todos.
O login só é pedido para o chat, o perfil e o painel.

## Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Nome | Para quê |
|---|---|
| `APP_URL` | Endereço do site (ex.: `https://manual-cat-lico.vercel.app`) — volta do Mercado Pago |
| `GEMINI_API_KEY` | Irmão Teófilo, reflexões, santo do dia, artigos |
| `GEMINI_TEXT_MODELS` (opcional) | Ordem dos modelos, ex.: `gemini-3.8-flash,gemini-3.7-flash` |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_STORAGE_BUCKET` | Banco, login e capas do blog |
| `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET` | Venda de créditos e doações |
| `CRON_SECRET` | Tarefas diárias (artigo do blog e liturgia) |
| `SECURITY_FINGERPRINT_SECRET` (recomendado) | Proteção contra cadastros repetidos |

O painel (**Admin → Painel → Saúde do sistema**) mostra o que estiver faltando.

## Comandos

```bash
npm install
npm run dev     # servidor + app em http://localhost:3000
npm test        # testes
npm run build   # app + servidor (usado pela Vercel)
```

## Depois de publicar

1. **Admin → SEO → Verificar duplicados → Unir**: arquiva os artigos repetidos e redireciona (301) para o principal.
2. Google Search Console → Sitemaps → enviar `https://manual-cat-lico.vercel.app/sitemap.xml`.
