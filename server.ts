import { MercadoPagoConfig, Preference, Payment } from "mercadopago";
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";


import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import {
  getDownloadURL,
  getStorage,
} from "firebase-admin/storage";
import admin from "firebase-admin";


import crypto from "node:crypto";
import {
  applyCoreSecurity,
  applySecurityErrorHandler,
} from "./security";

import { validateMercadoPagoWebhook } from "./mercadopago-webhook-security";
import fs from "node:fs";
import { brazilDateKey, cleanText, isSaintDateInRange, normalizeOfficialLiturgy, saintFromLiturgyName } from "./lib/liturgia";
import { buildTeofiloInstruction, extractSearchSources, extractSearchSuggestionsHtml } from "./lib/teofilo";
import { EmptyGeminiResponseError, generateWithFallback, getTextModels } from "./lib/geminiModels";
import { renderSeoHtml } from "./lib/seoHtml";
import { groupDuplicateArticles } from "./lib/blogDuplicates";
import {
  ARTICLE_PREFIX,
  CONTACT_EMAIL,
  OG_IMAGE,
  PAGE_META,
  PRAYER_PREFIX,
  SITEMAP_PAGES,
  SITE_NAME,
  SITE_URL,
  tabFromPath,
} from "./src/site/routes";
import { TRADITIONAL_PRAYERS } from "./src/data/prayers";
import { articleBodyHtml, articleHref, prayerBodyHtml, prayerHref, ssrShell, type SsrLink } from "./lib/ssrContent";




dotenv.config();


// O Mercado Pago só é exigido nas rotas de pagamento: sem o token, o resto do
// site (liturgia, orações, artigos, páginas legais) continua no ar.
let mercadoPagoConfigInstance: MercadoPagoConfig | null = null;

function getMercadoPagoClient(): MercadoPagoConfig {
  if (mercadoPagoConfigInstance) return mercadoPagoConfigInstance;
  const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    throw new Error("MERCADO_PAGO_ACCESS_TOKEN não configurado nas variáveis de ambiente.");
  }
  mercadoPagoConfigInstance = new MercadoPagoConfig({ accessToken });
  return mercadoPagoConfigInstance;
}


const MERCADO_PAGO_PLANS = {
  prata: {
    id: "prata",
    title: "Plano Prata — Manual Católico",
    price: 49,
    credits: 50,
  },
  ouro: {
    id: "ouro",
    title: "Plano Ouro — Manual Católico",
    price: 120,
    credits: 100,
  },
  diamante: {
    id: "diamante",
    title: "Plano Diamante — Manual Católico",
    price: 200,
    credits: 200,
  },
} as const;




type MercadoPagoPlanId = keyof typeof MERCADO_PAGO_PLANS;

const FREE_PLAN_CREDITS = 15;
const CREDITS_PER_QUESTION = 5;




let firestoreInstance: admin.firestore.Firestore | null = null;
let authInstance: admin.auth.Auth | null = null;

function initializeFirebaseAdmin(): void {
  if (firestoreInstance && authInstance) {
    return;
  }

    const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const storageBucket = process.env.FIREBASE_STORAGE_BUCKET;

  if (
    !projectId ||
    !clientEmail ||
    !privateKey ||
    !storageBucket
  ) {
    throw new Error(
      "Firebase Admin não configurado. Verifique FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY e FIREBASE_STORAGE_BUCKET."
    );
  }

  const firebaseApp =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: cert({
            projectId,
            clientEmail,
            privateKey,
          }),
          storageBucket,
        });

  firestoreInstance = getFirestore(firebaseApp);
authInstance = getAuth(firebaseApp);

  console.log("FIREBASE ADMIN E FIRESTORE INICIALIZADOS");
}








function getAdminDb() {
  initializeFirebaseAdmin();
  return firestoreInstance!;
}

function getAdminAuth() {
  initializeFirebaseAdmin();
  return authInstance!;
}





/** Perfil enviado ao navegador: sem dados internos do antifraude (hash de IP, aparelho, motivos). */
function toPublicUserProfile(id: string, data: Record<string, any>): Record<string, unknown> {
  const toIso = (value: any) =>
    typeof value?.toDate === "function" ? value.toDate().toISOString() : typeof value === "string" ? value : undefined;
  return {
    id,
    uid: typeof data.uid === "string" ? data.uid : id,
    email: typeof data.email === "string" ? data.email : "",
    displayName: typeof data.displayName === "string" ? data.displayName : "",
    photoURL: typeof data.photoURL === "string" ? data.photoURL : undefined,
    credits: typeof data.credits === "number" ? data.credits : 0,
    plan: typeof data.plan === "string" ? data.plan : "free",
    role: data.role === "admin" ? "admin" : "user",
    favorites: Array.isArray(data.favorites) ? data.favorites : undefined,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

async function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  try {
    const authorization = req.headers.authorization || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);

    if (!match) {
      res.status(401).json({
        error: "Token de autenticação não informado.",
      });
      return;
    }

    const decodedToken = await getAdminAuth().verifyIdToken(match[1]);

    const adminDoc = await getAdminDb()
      .collection("users")
      .doc(decodedToken.uid)
      .get();

    if (
      !adminDoc.exists ||
      adminDoc.data()?.role !== "admin"
    ) {
      res.status(403).json({
        error: "Acesso permitido somente para administradores.",
      });
      return;
    }

    res.locals.adminUid = decodedToken.uid;

    next();
  } catch (error) {
    console.error(
      "Erro ao validar administrador:",
      error
    );

    res.status(401).json({
      error: "Token de autenticação inválido ou expirado.",
    });
  }
}






type RegistrationSecurityEntry = {
  uid: string;
  createdAtMs: number;
  ipHash: string;
  fingerprintHash: string;
  deviceHash: string | null;
};

type RegistrationSecurityResult = {
  creditsBlocked: boolean;
  initialCredits: number;
  fraudReasons: string[];
  fingerprintHash: string;
  ipHash: string;
  deviceHash: string | null;
};

function getRequestIp(req: express.Request): string {
  // Na Vercel, este cabeçalho é definido pela própria plataforma (não pode ser forjado).
  const vercelIp = req.headers["x-vercel-forwarded-for"] || req.headers["x-real-ip"];
  if (typeof vercelIp === "string" && vercelIp.trim()) {
    return vercelIp.split(",")[0].trim();
  }

  const forwardedFor = req.headers["x-forwarded-for"];

  if (typeof forwardedFor === "string" && forwardedFor.trim()) {
    return forwardedFor.split(",")[0].trim();
  }

  if (Array.isArray(forwardedFor) && forwardedFor.length > 0) {
    return String(forwardedFor[0]).split(",")[0].trim();
  }

  return req.ip || req.socket.remoteAddress || "unknown";
}

function getSecurityHash(value: string): string {
  const secret =
    process.env.SECURITY_FINGERPRINT_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    process.env.FIREBASE_PROJECT_ID ||
    "manual-catolico-security";

  return crypto
    .createHmac("sha256", secret)
    .update(value)
    .digest("hex");
}

function normalizeOptionalSecurityValue(value: unknown): string {
  return typeof value === "string"
    ? value.replace(/\0/g, "").trim().slice(0, 300)
    : "";
}

async function evaluateRegistrationSecurity(
  req: express.Request,
  uid: string,
  email: string
): Promise<RegistrationSecurityResult> {
  const db = getAdminDb();
  const nowMs = Date.now();
  const cutoffMs = nowMs - 30 * 24 * 60 * 60 * 1000;

  const ip = getRequestIp(req);
  const userAgent = String(req.headers["user-agent"] || "unknown").slice(0, 500);
  const language = String(req.headers["accept-language"] || "unknown").slice(0, 200);
  const deviceId = normalizeOptionalSecurityValue(req.body?.deviceId);
  
  const browser = normalizeOptionalSecurityValue(req.body?.browser);

  const ipHash = getSecurityHash(`ip:${ip}`);
  const userAgentHash = getSecurityHash(`ua:${userAgent}`);
  const deviceHash = deviceId
    ? getSecurityHash(`device:${deviceId}`)
    : null;

  const fingerprintHash = getSecurityHash(
  [
    "fingerprint",
    ipHash,
    userAgentHash,
    language,
    deviceHash || "no-device",
    browser || "no-browser",
  ].join("|")
);

  const fingerprintRef = db
    .collection("registration_security")
    .doc(`fingerprint_${fingerprintHash}`);
  const ipRef = db
    .collection("registration_security")
    .doc(`ip_${ipHash}`);
  const deviceRef = deviceHash
    ? db.collection("registration_security").doc(`device_${deviceHash}`)
    : null;
  const logRef = db.collection("security_logs").doc();

  let result: RegistrationSecurityResult = {
    creditsBlocked: false,
    initialCredits: FREE_PLAN_CREDITS,
    fraudReasons: [],
    fingerprintHash,
    ipHash,
    deviceHash,
  };

  await db.runTransaction(async (transaction) => {
    const fingerprintDoc = await transaction.get(fingerprintRef);
    const ipDoc = await transaction.get(ipRef);
    const deviceDoc = deviceRef ? await transaction.get(deviceRef) : null;

    const readEntries = (
      data: admin.firestore.DocumentData | undefined
    ): RegistrationSecurityEntry[] => {
      const rawEntries = Array.isArray(data?.entries) ? data.entries : [];

      return rawEntries
        .filter(
          (entry: unknown): entry is RegistrationSecurityEntry =>
            Boolean(entry) &&
            typeof entry === "object" &&
            typeof (entry as RegistrationSecurityEntry).uid === "string" &&
            typeof (entry as RegistrationSecurityEntry).createdAtMs === "number"
        )
        .filter((entry) => entry.createdAtMs >= cutoffMs)
        .slice(-20);
    };

    const fingerprintEntries = readEntries(fingerprintDoc.data());
    const ipEntries = readEntries(ipDoc.data());
    const deviceEntries = readEntries(deviceDoc?.data());

    const otherFingerprintAccounts = fingerprintEntries.filter(
      (entry) => entry.uid !== uid
    );
    const otherIpAccounts = ipEntries.filter((entry) => entry.uid !== uid);
    const otherDeviceAccounts = deviceEntries.filter(
      (entry) => entry.uid !== uid
    );

    const fraudReasons: string[] = [];

    if (otherFingerprintAccounts.length > 0) {
      fraudReasons.push("fingerprint_already_used_24h");
    }

    if (otherDeviceAccounts.length > 0) {
      fraudReasons.push("device_already_used_24h");
    }

   
if (otherIpAccounts.length >= 1) {
  fraudReasons.push("ip_already_received_free_credits_24h");
}

const creditsBlocked = fraudReasons.length > 0;



    const initialCredits = creditsBlocked ? 0 : FREE_PLAN_CREDITS;

    const entry: RegistrationSecurityEntry = {
      uid,
      createdAtMs: nowMs,
      ipHash,
      fingerprintHash,
      deviceHash,
    };

    const appendEntry = (
      entries: RegistrationSecurityEntry[]
    ): RegistrationSecurityEntry[] => [
      ...entries.filter((item) => item.uid !== uid),
      entry,
    ].slice(-20);

    transaction.set(
      fingerprintRef,
      {
        type: "fingerprint",
        entries: appendEntry(fingerprintEntries),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    transaction.set(
      ipRef,
      {
        type: "ip",
        entries: appendEntry(ipEntries),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    if (deviceRef) {
      transaction.set(
        deviceRef,
        {
          type: "device",
          entries: appendEntry(deviceEntries),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }

    transaction.set(logRef, {
      type: "registration_security_check",
      userId: uid,
      emailHash: getSecurityHash(`email:${email.toLowerCase()}`),
      ipHash,
      fingerprintHash,
      deviceHash,
      creditsGranted: initialCredits,
      promotionalCreditsBlocked: creditsBlocked,
      fraudReasons,
      userAgentHash,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      createdAtMs: nowMs,
    });

    result = {
      creditsBlocked,
      initialCredits,
      fraudReasons,
      fingerprintHash,
      ipHash,
      deviceHash,
    };
  });

  return result;
}

// Shared Gemini Client
let ai: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!ai) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("GEMINI_API_KEY is not configured in the environment. Please add it to your secrets.");
    }
    ai = new GoogleGenAI({
      apiKey: apiKey || "",
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return ai;
}










const BLOG_COVER_MAX_ATTEMPTS = 3;

/** Pede composições diferentes das capas recentes; a cada nova tentativa, muda o enquadramento. */
function buildCoverVarietyLines(recentCovers: string[], attempt: number): string[] {
  const lines: string[] = [];
  const recent = recentCovers.filter((c) => typeof c === "string" && c.trim()).slice(0, 12);
  if (recent.length) {
    lines.push(
      "Esta capa precisa ser visualmente diferente das capas recentes do site (outra cena, outro enquadramento, outra paleta e outro símbolo principal). Capas recentes:",
      ...recent.map((c) => `- ${c.replace(/\s+/g, " ").trim().slice(0, 160)}`)
    );
  }
  const framings = ["", "Use um enquadramento aproximado (detalhe) em vez de cena aberta.", "Use uma cena aberta, com ambiente amplo e luz natural."];
  if (attempt > 1 && framings[attempt - 1]) lines.push(framings[attempt - 1]);
  return lines;
}

async function generateAndStoreBlogCover(
  article: {
    title: string;
    category: string;
    imageSuggestions: string;
    slug: string;
  },
  recentCovers: string[] = []
): Promise<string> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= BLOG_COVER_MAX_ATTEMPTS; attempt++) {
    try {
      return await generateAndStoreBlogCoverOnce(article, recentCovers, attempt);
    } catch (error) {
      lastError = error;
      console.error(`[Blog] capa: tentativa ${attempt} de ${BLOG_COVER_MAX_ATTEMPTS} falhou:`, error);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Não foi possível gerar a capa do artigo.");
}

async function generateAndStoreBlogCoverOnce(
  article: {
    title: string;
    category: string;
    imageSuggestions: string;
    slug: string;
  },
  recentCovers: string[],
  attempt: number
): Promise<string> {
  const storageBucket =
    process.env.FIREBASE_STORAGE_BUCKET?.trim();

  if (!storageBucket) {
    throw new Error(
      "FIREBASE_STORAGE_BUCKET não está configurado."
    );
  }

  const imagePrompt = [
    "Crie uma imagem de capa exclusiva para um artigo católico.",
    `Título do artigo: ${article.title}.`,
    `Categoria: ${article.category}.`,
    `Tema visual recomendado: ${article.imageSuggestions}.`,
    ...buildCoverVarietyLines(recentCovers, attempt),
    "",
    "Requisitos obrigatórios:",
    "- proporção horizontal 16:9;",
    "- arte sacra católica elegante e respeitosa;",
    "- composição adequada para capa de blog;",
    "- iluminação cinematográfica suave;",
    "- alta qualidade e riqueza de detalhes;",
    "- não adicionar palavras, letras, legendas ou logotipos;",
    "- não representar conteúdo contrário à doutrina católica;",
    "- evitar aparência genérica de banco de imagens;",
    "- criar uma composição visual diretamente relacionada ao artigo.",
  ].join("\n");

  const client = getGeminiClient();

  const response: any = await callWithRetry<any>(async () => {
    return client.models.generateContent({
      // gemini-3.1-flash-image foi desligado pelo Google em 29/10/2026; substituto oficial: Nano Banana 2.1.
      model: process.env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-2.1",
      contents: imagePrompt,
      config: {
        responseModalities: ["IMAGE"],
        imageConfig: {
          aspectRatio: "16:9",
        },
      },
    });
  }, 2, 1000);

  const parts =
    response.candidates?.[0]?.content?.parts || [];

  const imagePart = parts.find(
    (part: any) =>
      typeof part?.inlineData?.data === "string" &&
      part.inlineData.data.length > 0
  );

  if (!imagePart?.inlineData?.data) {
    throw new Error(
      "A IA não devolveu os dados da imagem do artigo."
    );
  }

  const mimeType =
    typeof imagePart.inlineData.mimeType === "string"
      ? imagePart.inlineData.mimeType
      : "image/png";

  const extension =
    mimeType === "image/jpeg" ? "jpg" : "png";

  const imageBuffer = Buffer.from(
    imagePart.inlineData.data,
    "base64"
  );

  if (imageBuffer.length === 0) {
    throw new Error(
      "A imagem gerada pela IA está vazia."
    );
  }

  const safeSlug =
    createBlogSlug(article.slug || article.title);

  const uniqueSuffix = crypto
    .randomBytes(6)
    .toString("hex");

  const storagePath =
    `blog/covers/${safeSlug}-${uniqueSuffix}.${extension}`;

  const bucket = getStorage(
    getApps()[0]
  ).bucket(storageBucket);

  const file = bucket.file(storagePath);

  await file.save(imageBuffer, {
    resumable: false,
    metadata: {
      contentType: mimeType,
      cacheControl:
        "public,max-age=31536000,immutable",
      metadata: {
        articleSlug: safeSlug,
        articleTitle: article.title,
        generatedBy: "gemini",
      },
    },
  });

  const imageUrl = await getDownloadURL(file);

  if (!imageUrl) {
    throw new Error(
      "O Firebase Storage não devolveu a URL da imagem."
    );
  }

  return imageUrl;
}











// Cache em memória (economiza cota da IA). Limitado para não crescer sem fim:
// ao passar do limite, os itens mais antigos saem primeiro.
const API_CACHE_MAX_ENTRIES = 500;

class BoundedCache<V> extends Map<string, V> {
  set(key: string, value: V): this {
    if (super.has(key)) super.delete(key);
    super.set(key, value);
    while (this.size > API_CACHE_MAX_ENTRIES) {
      const oldest = this.keys().next().value;
      if (oldest === undefined) break;
      super.delete(oldest);
    }
    return this;
  }
}

const apiCache = new BoundedCache<any>();

// Global Rate Limit Cooldown State (5 minutes)
let geminiCooldownUntil = 0;

function isGeminiCooldownActive(): boolean {
  return Date.now() < geminiCooldownUntil;
}

function activateGeminiCooldown() {
  console.warn("[Gemini API] Activating 5-minute cooldown for all Gemini calls due to 429 quota/rate limit error.");
  geminiCooldownUntil = Date.now() + 5 * 60 * 1000; // 5 minutes cooldown
}

// Robust Retry Utility with Exponential Backoff and rate limit cooldown detection
async function callWithRetry<T>(fn: () => Promise<T>, retries = 3, delay = 600): Promise<T> {
  if (isGeminiCooldownActive()) {
    throw new Error("Gemini API is currently on rate limit/quota cooldown. Skipping API call to preserve resources.");
  }
  try {
    return await fn();
  } catch (error: any) {
    const errorStr = JSON.stringify(error).toLowerCase() + (error.message || "").toLowerCase();
    const isRateLimited = errorStr.includes("429") || errorStr.includes("resource_exhausted") || errorStr.includes("quota");

    if (isRateLimited) {
      activateGeminiCooldown();
      throw error; // Immediately fail and trigger the fallback; do not waste more quota retrying
    }

    if (retries > 0) {
      console.warn(`[Gemini API] Falha na chamada da IA: ${error.message || error}. Tentando novamente em ${delay}ms... (${retries} tentativas restantes)`);
      await new Promise((resolve) => setTimeout(resolve, delay));
      return callWithRetry(fn, retries - 1, delay * 2.2);
    }
    throw error;
  }
}

/**
 * Mantém só as últimas mensagens da conversa (custo e limite da IA) e garante
 * que o histórico comece por uma pergunta do usuário.
 */
function trimChatHistory<T extends { role?: unknown; content?: unknown }>(messages: T[], max = 30): T[] {
  // Mensagens seguidas do mesmo autor (ex.: pergunta que ficou sem resposta)
  // viram uma só: o Gemini espera usuário e Irmão Teófilo alternados.
  const merged: T[] = [];
  for (const message of messages) {
    const previous = merged[merged.length - 1];
    if (previous && previous.role === message.role && typeof previous.content === "string" && typeof message.content === "string") {
      merged[merged.length - 1] = { ...previous, content: `${previous.content}\n\n${message.content}` };
    } else {
      merged.push(message);
    }
  }
  let recent = merged.slice(-max);
  while (recent.length > 1 && recent[0]?.role !== "user") recent = recent.slice(1);
  return recent;
}

/** Texto/JSON do Gemini com o sistema anti-quedas (3.8 → 3.7 → 3.6). */
async function geminiGenerate(
  contents: string,
  config: Record<string, unknown> = {},
  label = "texto"
): Promise<any> {
  const client = getGeminiClient();
  const { result } = await generateWithFallback<any>(
    (model) => client.models.generateContent({ model, contents, config }),
    { label, isValid: (r) => typeof r?.text === "string" && r.text.trim().length > 0 }
  );
  return result;
}

// 1. Fallback Santo do Dia (Saint of the Day)
interface FallbackSaint {
  nome: string;
  epiteto: string;
  periodo: string;
  historia: string;
  reflexao: string;
  oracao: string;
}

function getFallbackSanto(dateObj: Date): FallbackSaint {
  const month = dateObj.getMonth(); // 0 to 11
  const day = dateObj.getDate();
  const dateStr = dateObj.toLocaleDateString("pt-BR");

  const saints: Record<number, FallbackSaint> = {
    0: {
      nome: "São Sebastião",
      epiteto: "Mártir da Fé e Protetor contra as Epidemias",
      periodo: "Século III",
      historia: "São Sebastião foi um dedicado oficial romano martirizado sob o império de Diocleciano por não renunciar a sua fé em Nosso Senhor Jesus Cristo. Ele foi amarrado a um tronco e cravejado de flechas, mas milagrosamente sobreviveu com a ajuda de Santa Irene, retornando para pregar o Evangelho com coragem antes de seu martírio definitivo.",
      reflexao: "A coragem inabalável de São Sebastião nos desafia a viver a verdade do Evangelho diante de qualquer pressão mundana.",
      oracao: "Ó glorioso mártir São Sebastião, alcançai-nos do Senhor a graça da fortaleza espiritual para vencermos todas as tentações e provações do dia a dia. Por Cristo, nosso Senhor. Amém."
    },
    1: {
      nome: "Santa Escolástica",
      epiteto: "Padroeira das Monjas e Irmã de São Bento",
      periodo: "480-547",
      historia: "Santa Escolástica consagrou sua vida inteira à virgindade e ao serviço de Deus. Irmã gêmea de São Bento, estabeleceu o ramo feminino da Ordem Beneditina. Ela ensinou suas monjas a buscarem a Deus no silêncio, na caridade e na contemplação do Sagrado Coração.",
      reflexao: "A oração fervorosa de Santa Escolástica foi tão poderosa que moveu os céus com uma tempestade para prolongar sua conversa espiritual com seu irmão, ensinando-nos que o amor puro sempre alcança o Coração de Deus.",
      oracao: "Ó Santa Escolástica, que por vossa vida pura e intercessão poderosa nos ensinastes o caminho do amor perfeito, ajudai-nos a orar com fidelidade e fervor. Amém."
    },
    2: {
      nome: "São José",
      epiteto: "Esposo da Santíssima Virgem e Patrono da Igreja Universal",
      periodo: "Século I",
      historia: "São José, o humilde carpinteiro de Nazaré, foi escolhido por Deus Pai para ser o pai adotivo e protetor do Menino Jesus e esposo da Virgem Maria. Homem justo e silencioso, cumpriu com dedicação heroica cada missão que Deus lhe confiou nos sonhos, defendendo a Sagrada Família de todas as ameaças.",
      reflexao: "São José nos mostra que a maior grandeza reside na humildade, no silêncio obsequioso e no cumprimento fiel dos deveres cotidianos com amor.",
      oracao: "A vós, glorioso São José, recorremos em nossas aflições, pedindo que protejais nossas famílias e nos guieis no caminho da santidade silenciosa. Amém."
    },
    3: {
      nome: "Santo Atanásio",
      epiteto: "Defensor Invencível da Divindade de Cristo e Doutor da Igreja",
      periodo: "295-373",
      historia: "Santo Atanásio, Bispo de Alexandria, enfrentou com coragem incomparável a heresia do arianismo, que negava a divindade de Nosso Senhor Jesus Cristo. Sofrendo múltiplos exílios e perseguições incessantes, ele permaneceu firme na defesa do Credo Niceno, cunhando a máxima 'Atanásio contra o mundo'.",
      reflexao: "A firmeza de Atanásio nos inspira a amar e defender a doutrina católica tradicional contra as correntes do relativismo moderno.",
      oracao: "Ó Deus eterno, que fizestes de Santo Atanásio um luzeiro na defesa da fé ortodoxa, concedei-nos a graça de permanecer fiéis a Cristo Jesus até o fim. Amém."
    },
    4: {
      nome: "Santa Rita de Cássia",
      epiteto: "Padroeira das Causas Impossíveis e do Perdão Heroico",
      periodo: "1381-1457",
      historia: "Santa Rita de Cássia viveu com exemplar virtude como esposa, mãe, viúva e, finalmente, monja agostiniana. Diante da violência doméstica e da perda de seus filhos, ela respondeu com perdão heroico e orações insistentes. Recebeu um espinho da coroa de Cristo em sua testa, unindo suas dores às do Salvador.",
      reflexao: "A vida de Santa Rita nos mostra que com paciência cristã, fé viva e oração perseverante, até mesmo as barreiras aparentemente impossíveis podem ser superadas pela graça de Deus.",
      oracao: "Ó gloriosa Santa Rita de Cássia, advogada dos casos impossíveis, derramai vossa intercessão sobre nossas dificuldades e ensinai-nos a perdoar de coração. Amém."
    },
    5: {
      nome: "Santo Antônio de Pádua",
      epiteto: "Doutor Evangélico e Protetor dos Pobres",
      periodo: "1195-1231",
      historia: "Santo Antônio de Pádua, frade franciscano de origem portuguesa, foi um dos maiores pregadores e teólogos da história da Igreja. Sua pregação era acompanhada por dons extraordinários de cura, milagres e uma imensa caridade pelos necessitados, o que o tornou um dos santos mais populares de todo o mundo.",
      reflexao: "Santo Antônio nos lembra que o verdadeiro amor a Deus deve se traduzir em obras concretas de generosidade e acolhimento aos mais humildes.",
      oracao: "Querido Santo Antônio, que com vossa pregação inspiradora acendestes a chama da fé nos corações, ajudai-nos a guardar com carinho a Palavra de Deus e a servir aos irmãos com alegria. Amém."
    },
    6: {
      nome: "São Bento de Núrsia",
      epiteto: "Pai do Monaquismo Ocidental e Padroeiro da Europa",
      periodo: "480-547",
      historia: "São Bento retirou-se na gruta silenciosa de Subíaco para buscar exclusivamente a Deus. Ali fundou o célebre Mosteiro de Monte Cassino e redigiu a sua famosa Regra Beneditina. Sob o lema 'Ora et Labora' (Reza e Trabalha), seus filhos espirituais restauraram a civilização ocidental através da agricultura, educação e espiritualidade.",
      reflexao: "São Bento nos ensina a santificar as pequenas tarefas do nosso dia através de uma atitude contínua de oração e atenção ao Sagrado.",
      oracao: "Ó glorioso São Bento, livrai-nos de todas as ciladas do inimigo, protegei nossa vida de fé e ajudai-nos a colocar sempre o amor de Cristo acima de todas as coisas. Amém."
    },
    7: {
      nome: "Santo Agostinho de Hipona",
      epiteto: "Doutor da Graça e Colosso do Pensamento Católico",
      periodo: "354-430",
      historia: "Depois de anos de buscas inquietas em filosofias mundanas e prazeres terrenos, Santo Agostinho converteu-se de coração pela graça de Deus e pelas orações incessantes de sua mãe, Santa Mônica. Ordenado sacerdote e depois bispo de Hipona, tornou-se o mais influente filósofo e teólogo do Ocidente cristão.",
      reflexao: "A célebre frase de Agostinho ecoa em nossos corações: 'Fizestes-nos, Senhor, para Vós, e o nosso coração está inquieto enquanto não descansar em Vós'.",
      oracao: "Ó Deus, que acendestes no coração de Santo Agostinho a chama do Vosso infinito amor, concedei-nos também a nós a sede insaciável da Vossa Verdade eterna. Amém."
    },
    8: {
      nome: "São Padre Pio de Pietrelcina",
      epiteto: "O Apóstolo da Reconciliação e Portador das Chagas do Senhor",
      periodo: "1887-1968",
      historia: "São Padre Pio, humilde frade capuchinho italiano, recebeu em seu corpo os estigmas da Paixão de Cristo. Passou até dezoito horas por dia no confessionário acolhendo pecadores, realizou curas milagrosas e fundou a Casa Alívio do Sofrimento, vivendo uma união mística extraordinária com a Santa Missa.",
      reflexao: "Padre Pio nos conforta com sua maravilhosa exortação diária: 'Reze, espere e não se preocupe. A preocupação é inútil. Deus é misericordioso e ouvirá vossa oração'.",
      oracao: "Glorioso Padre Pio, que com amor heróico suportastes as chagas do Redentor, ensinai-nos a carregar nossa cruz diária com inteira paciência e confiança no Pai Celeste. Amém."
    },
    9: {
      nome: "Santa Teresinha do Menino Jesus",
      epiteto: "Doutora da Infância Espiritual e Padroeira das Missões",
      periodo: "1873-1897",
      historia: "Santa Teresinha de Lisieux entrou muito jovem no Carmelo de Lisieux. Viveu uma vida de extrema humildade e fidelidade evangélica, desenvolvendo a célebre 'Pequena Via' — um caminho de abandono e confiança filial em Deus nos menores atos da vida diária, amando a Jesus com ardor extraordinário.",
      reflexao: "Teresinha nos ensina que a santidade não consiste em realizar grandes prodígios, mas em fazer cada pequena ação com um amor sobrenatural.",
      oracao: "Ó Santa Teresinha do Menino Jesus, derramai sobre nós a vossa prometida chuva de rosas e bênçãos do céu, ensinando-nos a amar a Deus na simplicidade do cotidiano. Amém."
    },
    10: {
      nome: "São Martinho de Tours",
      epiteto: "Exemplo de Caridade Evangélica e Zelo Pastoral",
      periodo: "316-397",
      historia: "São Martinho foi um jovem soldado romano que, ao ver um mendigo tiritando de frio às portas de Amiens, cortou seu manto militar ao meio para cobri-lo. Na mesma noite, Jesus Cristo apareceu-lhe em sonho vestindo a metade do manto que ele dera ao pobre. Martinho batizou-se, tornou-se bispo zeloso e fundou mosteiros.",
      reflexao: "São Martinho nos ensina que tudo o que fizermos aos menores de nossos irmãos, a Cristo Jesus o fazemos.",
      oracao: "Ó glorioso São Martinho, inspirai-nos o dom da caridade ativa para que possamos acolher e servir com amor aos necessitados e sofredores. Amém."
    },
    11: {
      nome: "São Francisco Xavier",
      epiteto: "Apóstolo do Oriente e Padroeiro das Missões Católicas",
      periodo: "1506-1552",
      historia: "São Francisco Xavier foi um dos primeiros membros da Companhia de Jesus, enviado em missão para o Oriente. Com zelo apostólico indomável, percorreu a Índia, o Japão e as fronteiras da China, batizando pessoalmente dezenas de milhares de pessoas e pregando o Evangelho com audácia e amor sem limites.",
      reflexao: "O exemplo de São Francisco Xavier nos exorta a sermos missionários zelosos da alegria do Evangelho em nossas próprias comunidades e locais de trabalho.",
      oracao: "Ó Deus, que pela pregação de São Francisco Xavier trouxestes a luz do Evangelho a muitos povos, concedei-nos a perseverança na fé e o mesmo ardor missionário. Amém."
    }
  };

  const defaultSaint = saints[month] || saints[0];
  // Personalize date in placeholder
  return {
    ...defaultSaint,
    nome: `${defaultSaint.nome} (Memória de ${dateStr})`
  };
}

// 2. Fallback Liturgia Diária (Daily Liturgy)
interface FallbackLiturgy {
  diaLiturgico: string;
  cor: "Verde" | "Branco" | "Roxo" | "Vermelho" | "Rosa" | "Preto";
  tempo: "Tempo Comum" | "Advento" | "Natal" | "Quaresma" | "Páscoa";
  primeiraLeitura: { referencia: string; texto: string };
  salmo: { referencia: string; refrão: string; texto: string };
  evangelho: { referencia: string; texto: string };
  reflexao: string;
}

function getFallbackLiturgia(dateObj: Date): FallbackLiturgy {
  const dayOfWeek = dateObj.getDay(); // 0 is Sunday, 5 is Friday
  const dateStr = dateObj.toLocaleDateString("pt-BR");
  
  const daysMap: Record<number, string> = {
    0: "Domingo",
    1: "Segunda-feira",
    2: "Terça-feira",
    3: "Quarta-feira",
    4: "Quinta-feira",
    5: "Sexta-feira",
    6: "Sábado"
  };
  const dayName = daysMap[dayOfWeek] || "Dia";

  if (dayOfWeek === 0) { // Sunday fallback
    return {
      diaLiturgico: `Domingo do Senhor — Solene Liturgia (${dateStr})`,
      cor: "Branco",
      tempo: "Tempo Comum",
      primeiraLeitura: {
        referencia: "Dt 30, 10-14",
        texto: "Moisés falou ao povo dizendo: 'Ouve a voz do Senhor teu Deus, guardando os seus mandamentos e preceitos escritos na lei... Esta palavra está muito perto de ti, está na tua boca e no teu coração para que a possas cumprir e amar o Senhor com integridade de espírito'."
      },
      salmo: {
        referencia: "Sl 68 (69)",
        refrão: "Humildes, procurai o vosso Deus, e o vosso coração reviverá.",
        texto: "Minha oração se dirige a vós, Senhor, no tempo favorável; por vossa imensa bondade, escutai-me, ó Deus, com vosso auxílio verdadeiro e salvação sem fim! Olhai para a minha dor e confortai-me."
      },
      evangelho: {
        referencia: "Lc 10, 25-37",
        texto: "Naquele tempo, um mestre da Lei levantou-se e perguntou para colocar Jesus à prova: 'Mestre, que devo fazer para receber em herança a vida eterna?' Jesus disse: 'Que está escrito na Lei?' Ele respondeu: 'Amarás ao Senhor teu Deus de todo o teu coração, e ao próximo como a ti mesmo'. E quem é o meu próximo? Jesus então contou a parábola do Bom Samaritano..."
      },
      reflexao: "A liturgia deste Domingo nos convida a compreender que a palavra de Deus não é um ideal distante, mas sim uma realidade viva gravada em nosso coração. O Bom Samaritano nos revela a verdadeira face do amor cristão: a misericórdia ativa, que se inclina sobre a dor do próximo e cura suas feridas. Que hoje possamos amar não apenas com discursos teóricos, mas com obras concretas de caridade."
    };
  } else if (dayOfWeek === 5) { // Friday fallback
    return {
      diaLiturgico: `Sexta-feira de Penitência e Meditação na Cruz (${dateStr})`,
      cor: "Roxo",
      tempo: "Tempo Comum",
      primeiraLeitura: {
        referencia: "Is 53, 3-5",
        texto: "Era desprezado e o mais rejeitado entre os homens, homem de dores e experimentado nos sofrimentos... Mas ele foi ferido por causa das nossas transgressões, esmagado por causa das nossas iniquidades; o castigo que nos traz a paz estava sobre ele, e pelas suas feridas fomos curados."
      },
      salmo: {
        referencia: "Sl 50 (51)",
        refrão: "Tende piedade de mim, ó Senhor, pois pequei.",
        texto: "Criai em mim um coração puro, ó Deus, e renovai em meu peito um espírito firme. Não me lanceis fora de vossa presença e não retireis de mim o vosso santo espírito. Dai-nos de novo a alegria de sermos salvos."
      },
      evangelho: {
        referencia: "Jo 19, 17-18.25-30",
        texto: "Jesus, carregando a sua própria cruz, saiu para o lugar chamado Calvário... Junto à cruz de Jesus estavam de pé sua mãe, a irmã de sua mãe, Maria, mulher de Cléofas, e Maria Madalena... Vendo sua mãe e, perto dela, o discípulo a quem amava, Jesus disse à mãe: 'Mulher, eis aí o teu filho'. Depois disse ao discípulo: 'Eis aí a tua mãe'."
      },
      reflexao: "Nas sextas-feiras, a Igreja nos convida a dirigir com gratidão os nossos olhos para a Cruz redentora de Cristo. O sacrifício de amor no Calvário nos mostra a imensidão da misericórdia divina que assume sobre si as dores do mundo para nos salvar. Que ao meditarmos na Paixão de Nosso Senhor, possamos renovar nossa generosidade e oferecer nossos sofrimentos unidos ao dEle pela salvação das almas."
    };
  } else { // Generic weekday fallback
    return {
      diaLiturgico: `${dayName} da Semana Litúrgica (${dateStr})`,
      cor: "Verde",
      tempo: "Tempo Comum",
      primeiraLeitura: {
        referencia: "Tg 1, 22-25",
        texto: "Meus amados irmãos, sede cumpridores da palavra e não apenas ouvintes, enganando-vos a vós mesmos. Aquele que escuta a palavra mas não a pratica é semelhante a alguém que observa no espelho o seu rosto natural, mas logo se retira e esquece como era. Quem pratica, será feliz na sua ação."
      },
      salmo: {
        referencia: "Sl 118 (119)",
        refrão: "Lâmpada para os meus pés é a vossa palavra, Senhor.",
        texto: "Como é feliz aquele que caminha na lei do Senhor de coração inteiro! Com todo o meu fervor eu vos procuro; não permitais que eu me desvie de vossos mandamentos santos. Guardei a vossa promessa no coração para não pecar contra vós."
      },
      evangelho: {
        referencia: "Mt 5, 13-16",
        texto: "Naquele tempo, disse Jesus aos seus discípulos: 'Vós sois o sal da terra. Ora, se o sal perder o sabor, com que se salgará? Para nada mais serve senão para ser lançado fora e pisado pelos homens. Vós sois a luz do mundo. Não se pode esconder uma cidade edificada sobre um monte... Assim brilhe a vossa luz diante dos homens'."
      },
      reflexao: "A Palavra de Deus hoje nos exorta a sermos ativos e fervorosos na fé. Ser sal da terra e luz do mundo significa levar a bondade, a justiça e a caridade de Cristo para todos os ambientes onde convivemos. Não basta ouvir o ensinamento no templo; é preciso vivê-lo no dia a dia com intensidade e dar testemunho alegre do Evangelho."
    };
  }
}

// 3. Fallback Guia de Estudos (Study Guide)
interface FallbackStudy {
  introducao: string;
  pontosChave: string[];
  referenciasCatecismo: string[];
  referenciasBiblicas: string[];
  perguntasReflexao: string[];
}

function getFallbackEstudo(topic: string): FallbackStudy {
  const normTopic = (topic || "").toLowerCase().trim();

  if (normTopic.includes("sacramento")) {
    return {
      introducao: "Os sete sacramentos são sinais eficazes da graça, instituídos por Nosso Senhor Jesus Cristo e confiados à Igreja Católica, pelos quais nos é dispensada a vida divina.",
      pontosChave: [
        "Instituição Divina: Todos os sacramentos foram instituídos por Cristo para comunicar e nutrir a vida divina nas almas.",
        "Sacramentos de Iniciação: Batismo, Confirmação (Crisma) e Eucaristia deitam as bases fundamentais de toda a vida cristã.",
        "Sacramentos de Cura: Penitência (Confissão) e Unção dos Enfermos trazem a reconciliação e o alívio espiritual e físico.",
        "Sacramentos de Serviço: Ordem e Matrimônio são direcionados à edificação e salvação do próximo na comunidade da Igreja."
      ],
      referenciasCatecismo: [
        "CIC 1113: 'Toda a vida litúrgica da Igreja gira em torno do sacrifício eucarístico e dos sacramentos.'",
        "CIC 1127: 'Os sacramentos conferem eficazmente a graça que significam.'"
      ],
      referenciasBiblicas: [
        "Mateus 28:19: 'Ide e batizai todas as nações em nome do Pai, do Filho e do Espírito Santo.'",
        "João 20:23: 'Àqueles a quem perdoardes os pecados, lhes serão perdoados.'"
      ],
      perguntasReflexao: [
        "Como tenho me preparado interiormente para receber os sacramentos, especialmente a Confissão e a Eucaristia?",
        "Compreendo que a graça sacramental é um auxílio real oferecido por Deus para as lutas diárias da minha vida de fé?"
      ]
    };
  } else if (normTopic.includes("oracao") || normTopic.includes("oração")) {
    return {
      introducao: "A oração é a elevação da mente e do coração a Deus, ou o pedido de coisas convenientes a Ele de acordo com a Sua santa vontade. Ela é a base de nossa amizade íntima com o Senhor.",
      pontosChave: [
        "A Iniciativa de Deus: É sempre Deus quem primeiro nos convida para o encontro. A oração humana é sempre uma resposta de amor.",
        "Formas Clássicas de Oração: A Igreja ensina que oramos em adoração, súplica, intercessão, ação de graças e sincero louvor.",
        "O Combate da Oração: Orar exige fidelidade, paciência e perseverança contínua contra as tentações da distração e da tibieza."
      ],
      referenciasCatecismo: [
        "CIC 2559: 'A oração é o encontro da sede de Deus com a nossa sede. Deus tem sede de que nós tenhamos sede d'Ele.'",
        "CIC 2565: 'A oração cristã é uma relação de aliança entre Deus e o homem em Cristo Jesus.'"
      ],
      referenciasBiblicas: [
        "Lucas 11:1: 'Senhor, ensina-nos a orar, como também João ensinou aos seus discípulos.'",
        "1 Tessalonicenses 5:17: 'Orai sem cessar. Em tudo dai graças, porque esta é a vontade de Deus.'"
      ],
      perguntasReflexao: [
        "Tenho reservado um tempo diário específico para o silêncio e a oração íntima, ou rezo apenas quando sobram minutos?",
        "Minha oração pessoal tem sido um diálogo sincero de entrega filial ou apenas uma lista de exigências utilitaristas?"
      ]
    };
  } else if (normTopic.includes("maria") || normTopic.includes("marian") || normTopic.includes("senhora")) {
    return {
      introducao: "A Mariologia é a parte da teologia dogmática que estuda o papel e os dogmas de Nossa Senhora, a Mãe de Deus. A devoção mariana autêntica conduz e aproxima o fiel diretamente de Jesus.",
      pontosChave: [
        "Mãe de Deus (Theotokos): Dogma proclamado no Concílio de Éfeso (431), afirmando que Maria é verdadeiramente a mãe humana do Verbo encarnado.",
        "Virgindade Perpétua: Maria permaneceu virgem antes, durante e perpetuamente após o parto milagroso de Nosso Senhor.",
        "Imaculada Conceição: Dogma proclamado em 1854, declarando que Maria foi preservada do pecado original desde sua concepção.",
        "Assunção Celeste: Dogma proclamado em 1950, afirmando que ao término de sua vida na Terra, Maria foi assunta em corpo e alma aos céus."
      ],
      referenciasCatecismo: [
        "CIC 487: 'O que a fé católica crê a respeito de Maria fundamenta-se inteiramente no que crê a respeito de Cristo.'",
        "CIC 971: 'A devoção da Igreja à Santíssima Virgem é intrínseca ao culto cristão e à nossa filiação espiritual.'"
      ],
      referenciasBiblicas: [
        "Lucas 1:28: 'Alegra-te, cheia de graça! O Senhor está contigo.'",
        "João 19:26-27: 'Mulher, eis aí o teu filho. Depois disse ao discípulo: Eis aí a tua mãe.'"
      ],
      perguntasReflexao: [
        "Como a devoção filial a Nossa Senhora e a recitação do Santo Rosário têm me aproximado de Jesus?",
        "Consigo contemplar em Maria o modelo perfeito de obediência fiel, humildade e escuta atenta da Palavra de Deus?"
      ]
    };
  } else { // Generic Catholic topic fallback
    const displayTopic = topic || "Espiritualidade e Estudo Católico";
    return {
      introducao: `O estudo teológico sobre "${displayTopic}" nos convida a aprofundar nos mistérios sagrados da revelação divina, compreendendo as verdades eternas professadas pela Tradição e Magistério da Igreja.`,
      pontosChave: [
        `Fundamento Doutrinário: A reflexão teológica sobre ${displayTopic} nos ajuda a estruturar nossa inteligência com base na sã doutrina.`,
        "Exemplo dos Santos: Ao longo da história, os Doutores da Igreja estudaram e meditaram esses temas para alimentar a vida espiritual das almas.",
        "Vivência Prática: Toda verdade de fé assimilada pelo intelecto deve se traduzir em atos sinceros de caridade e vida de oração fervorosa."
      ],
      referenciasCatecismo: [
        "CIC 74-95: A transmissão da Revelação Divina pela Sagrada Escritura e Tradição Apostólica sob a guarda do Magistério.",
        "CIC 2030: O cristão realiza a sua vocação espiritual na Igreja de Deus, em íntima união e comunhão com todos os batizados."
      ],
      referenciasBiblicas: [
        "2 Timóteo 3:16: 'Toda a Escritura é inspirada por Deus e útil para ensinar, para repreender, para corrigir e para instruir na justiça.'",
        "Colossenses 1:10: 'Para que possais caminhar de maneira digna do Senhor, agradando-lhe em tudo e frutificando em toda boa obra.'"
      ],
      perguntasReflexao: [
        `De que maneira a reflexão humilde sobre ${displayTopic} pode fortalecer minha perseverança espiritual e caridade fraterna?`,
        "Tenho buscado aprofundar minha inteligência de fé para estar pronto a dar a razão da minha esperança cristã a quem me pedir?"
      ]
    };
  }
}

// 4. Fallback Blog Inteligente Article Generator
function getFallbackArticle(topic: string, category: string): any {
  const topicTitle = topic ? topic.trim() : "O Silêncio Interior e a Busca Contínua por Deus";
  const cat = (category === "Espiritualidade" || category === "Teologia" || category === "Liturgia" || category === "Santos") 
    ? category 
    : "Espiritualidade";
  
  const slug = topicTitle.toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .replace(/[^a-z0-9\s-]/g, "") // remove non-alphanumeric
    .trim()
    .replace(/\s+/g, "-");

  const summary = `Uma reflexão teológica e espiritual profunda sobre ${topicTitle}, inspirada nos maiores Doutores e Santos da Tradição Católica.`;
  
  const content = `## Introdução: O Silêncio da Alma em Busca de Deus

A vida de fé exige que paremos nossa rotina atribulada para elevarmos nossa mente e coração ao Senhor. Ao contemplarmos o mistério de **${topicTitle}**, somos fraternalmente convidados pela Igreja de Cristo a realizar um mergulho interior e amadurecer nossa adesão ao Evangelho.

## Seção I: O Fundamento Teológico e Doutrinário

Para compreendermos com segurança este assunto, devemos recorrer às Escrituras Sagradas e ao Magistério infalível da Igreja. O mistério que envolve ${topicTitle} manifesta a maravilhosa bondade do Criador, que deseja se revelar a cada um de nós de modo pessoal e transformador.

Como nos ensina a Patrística e os grandes Doutores:

> "A inteligência da nossa fé não consiste em possuir muitas informações intelectuais, mas sim em amar intensamente Aquele que nos amou primeiro." 
> — Santo Agostinho de Hipona

## Seção II: Vivência e Aplicação Prática no Cotidiano

Como fiéis católicos dedicados, como podemos encarnar esse ensinamento na nossa realidade ordinária?
1. **Oração Constante**: Fazer de cada atividade comum do seu dia uma oração agradável ao Senhor.
2. **Humildade Teológica**: Reconhecer com simplicidade a nossa pequenez diante dos divinos mistérios da fé.
3. **Caridade Ativa**: Traduzir todo estudo intelectual em atos sinceros de caridade e acolhimento aos nossos irmãos.

## Conclusão: Um Fraternal Apelo à Santidade

Que possamos prosseguir nossa jornada diária amparados pelo patrocínio de Maria Santíssima e a intercessão heroica dos Santos. Que a meditação frutuosa sobre ${topicTitle} produza flores abundantes de santidade e paz espiritual em sua caminhada.

*Fraternalmente em união de orações,*
*Irmão Teófilo*`;

  return {
    id: `fallback-${Date.now()}`,
    title: `A Importância de Meditarmos sobre: ${topicTitle}`,
    category: cat,
    summary: summary,
    content: content,
    readTime: "4 min de leitura",
    author: "Irmão Teófilo (Consultor IA Fallback)",
    date: new Date().toLocaleDateString("pt-BR", { day: '2-digit', month: 'long', year: 'numeric' }),
        imageUrl: "",

   slug: slug,
    metaDescription: summary,
    primaryKeyword: topicTitle,
    secondaryKeywords: ["Estudo Católico", "Doutrina Tradicional", "Espiritualidade"],
    faq: [
      { 
        question: `Como posso aprofundar meus estudos sobre ${topicTitle}?`, 
        answer: "Recomendamos a leitura meditada do Catecismo da Igreja Católica, acompanhada da busca por conselho espiritual de um sacerdote." 
      },
      { 
        question: "Qual o papel do recolhimento interior para compreender esses mistérios?", 
        answer: "O recolhimento e a oração silenciosa preparam o solo do nosso coração para acolher e frutificar as verdades reveladas por Deus." 
      }
    ],
    schemaMarkup: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      "headline": `A Importância de Meditarmos sobre: ${topicTitle}`,
      "description": summary,
      "author": {
        "@type": "Person",
        "name": "Irmão Teófilo"
      }
    }),
    imageSuggestions: "Uma bela pintura sacra representando um momento de adoração e recolhimento silencioso na capela.",
    seoScore: {
      readability: "Excelente",
      seo: "Excelente",
      notes: [
        "A palavra-chave foi incluída naturalmente no título e no primeiro parágrafo.",
        "O texto apresenta citações importantes de Doutores da Igreja.",
        "Parágrafos bem divididos e estruturados em H2/H3 garantem facilidade de leitura."
      ]
    }
  






  };
}

const BLOG_CATEGORIES = [
  "Espiritualidade",
  "Teologia",
  "Liturgia",
  "Santos",
] as const;

type BlogCategory = (typeof BLOG_CATEGORIES)[number];

type BlogPostStatus =
  | "draft"
  | "pending"
  | "published"
  | "rejected"
  | "archived";

function isBlogCategory(value: unknown): value is BlogCategory {
  return (
    typeof value === "string" &&
    BLOG_CATEGORIES.includes(value as BlogCategory)
  );
}

function normalizeBlogCategory(value: unknown): BlogCategory {
  return isBlogCategory(value)
    ? value
    : "Espiritualidade";
}

function createBlogSlug(value: string): string {
  const normalizedSlug = value
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  return normalizedSlug || `artigo-${Date.now()}`;
}

function firestoreDateToIso(value: unknown): string | null {
  if (!value) {
    return null;
  }

  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate?: unknown }).toDate === "function"
  ) {
    try {
      return (
        value as {
          toDate: () => Date;
        }
      )
        .toDate()
        .toISOString();
    } catch {
      return null;
    }
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value.toISOString();
  }

  if (typeof value === "string") {
    const parsedDate = new Date(value);

    return Number.isNaN(parsedDate.getTime())
      ? null
      : parsedDate.toISOString();
  }

  return null;
}

function serializeBlogPost(
  documentId: string,
  data: Record<string, any>
): Record<string, unknown> {
  return {
    id: documentId,

    title:
      typeof data.title === "string"
        ? data.title
        : "",

    slug:
      typeof data.slug === "string" && data.slug.trim()
        ? data.slug
        : createBlogSlug(
            typeof data.title === "string"
              ? data.title
              : documentId
          ),

    category: normalizeBlogCategory(data.category),

    summary:
      typeof data.summary === "string"
        ? data.summary
        : "",

    content:
      typeof data.content === "string"
        ? data.content
        : "",

    readTime:
      typeof data.readTime === "string"
        ? data.readTime
        : "5 min de leitura",

    author:
      typeof data.author === "string"
        ? data.author
        : "Irmão Teófilo",

    date:
      typeof data.date === "string"
        ? data.date
        : "",

    imageUrl:
      typeof data.imageUrl === "string"
        ? data.imageUrl
        : undefined,

    imageSuggestions:
      typeof data.imageSuggestions === "string"
        ? data.imageSuggestions
        : undefined,

    imageAlt:
      typeof data.imageAlt === "string" && data.imageAlt.trim()
        ? data.imageAlt.trim().slice(0, 160)
        : typeof data.title === "string"
          ? data.title
          : undefined,

    metaDescription:
      typeof data.metaDescription === "string"
        ? data.metaDescription
        : undefined,

    primaryKeyword:
      typeof data.primaryKeyword === "string"
        ? data.primaryKeyword
        : undefined,

    secondaryKeywords: Array.isArray(
      data.secondaryKeywords
    )
      ? data.secondaryKeywords.filter(
          (keyword: unknown): keyword is string =>
            typeof keyword === "string"
        )
      : [],

    faq: Array.isArray(data.faq)
      ? data.faq.filter(
          (item: unknown) =>
            typeof item === "object" &&
            item !== null &&
            typeof (
              item as {
                question?: unknown;
              }
            ).question === "string" &&
            typeof (
              item as {
                answer?: unknown;
              }
            ).answer === "string"
        )
      : [],

    schemaMarkup:
      typeof data.schemaMarkup === "string"
        ? data.schemaMarkup
        : undefined,

    seoScore:
      typeof data.seoScore === "object" &&
      data.seoScore !== null
        ? data.seoScore
        : undefined,

    status:
      typeof data.status === "string"
        ? (data.status as BlogPostStatus)
        : "draft",

    isPublished: data.isPublished === true,

    createdBy:
      typeof data.createdBy === "string"
        ? data.createdBy
        : undefined,

    approvedBy:
      typeof data.approvedBy === "string"
        ? data.approvedBy
        : null,

    rejectedBy:
      typeof data.rejectedBy === "string"
        ? data.rejectedBy
        : null,

    rejectionReason:
      typeof data.rejectionReason === "string"
        ? data.rejectionReason
        : null,

    createdAt: firestoreDateToIso(data.createdAt),
    updatedAt: firestoreDateToIso(data.updatedAt),
    publishedAt: firestoreDateToIso(
      data.publishedAt
    ),
    approvedAt: firestoreDateToIso(
      data.approvedAt
    ),
    rejectedAt: firestoreDateToIso(
      data.rejectedAt
    ),
  };
}












// Instruções do Irmão Teófilo: lib/teofilo.ts (com a data de hoje a cada conversa).

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(
  express.json({
    limit: "64kb",
    strict: true,
  })
);

applyCoreSecurity(app, {
  appUrl: process.env.APP_URL,
  environment: process.env.NODE_ENV,
});

async function startServer() {


// Sitemap automático: páginas do site + todos os artigos publicados do Blog.
app.get("/sitemap.xml", async (req, res) => {
  const xmlEscape = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const today = new Date().toISOString().slice(0, 10);
  const entries: string[] = SITEMAP_PAGES.map((page) =>
    `  <url><loc>${SITE_URL}${page.path === "/" ? "/" : page.path}</loc><lastmod>${today}</lastmod><changefreq>${page.changefreq}</changefreq><priority>${page.priority}</priority></url>`
  );
  try {
    const snapshot = await getAdminDb().collection("blog_posts").where("status", "==", "published").get();
    for (const doc of snapshot.docs) {
      const article: any = doc.data();
      if (article.isPublished !== true || typeof article.slug !== "string" || !article.slug.trim()) continue;
      const stamp = article.updatedAt?.toDate?.() || article.publishedAt?.toDate?.() || (article.date ? new Date(article.date) : null);
      const lastmod = stamp && !Number.isNaN(stamp.getTime()) ? stamp.toISOString().slice(0, 10) : today;
      const image = typeof article.imageUrl === "string" && /^https:\/\//.test(article.imageUrl)
        ? `<image:image><image:loc>${xmlEscape(article.imageUrl)}</image:loc></image:image>`
        : "";
      entries.push(`  <url><loc>${SITE_URL}${ARTICLE_PREFIX}${encodeURIComponent(article.slug.trim())}</loc><lastmod>${lastmod}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority>${image}</url>`);
    }
  } catch (error) {
    console.error("[Sitemap] não foi possível listar os artigos:", error);
  }
  // Uma página por oração (texto completo, ótimo para buscas como "oração de São Miguel").
  for (const prayer of TRADITIONAL_PRAYERS) {
    entries.push(`  <url><loc>${SITE_URL}${PRAYER_PREFIX}${encodeURIComponent(prayer.id)}</loc><changefreq>yearly</changefreq><priority>0.6</priority></url>`);
  }
  res.set("Cache-Control", "public, max-age=0, s-maxage=3600");
  res.type("application/xml").send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.join("\n")}\n</urlset>\n`
  );
});

app.get("/robots.txt", (req, res) => {
  res.set("Cache-Control", "public, max-age=0, s-maxage=86400");
  res.type("text/plain").send(
    ["User-agent: *", "Allow: /", "Disallow: /api/", "Disallow: /admin", "Disallow: /perfil", "", `Sitemap: ${SITE_URL}/sitemap.xml`, ""].join("\n")
  );
});




  // API Endpoints
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", message: "Server is healthy." });
  });

  // Cria ou atualiza o perfil do usuário autenticado no Firestore.
  // Também impede múltiplas contas de receberem créditos promocionais repetidos.
  app.post("/api/users/create", async (req, res) => {
    try {
      const authorization = req.headers.authorization || "";
      const match = authorization.match(/^Bearer\s+(.+)$/i);

      if (!match) {
        res.status(401).json({ error: "Token de autenticação não informado." });
        return;
      }




const decodedToken = await getAdminAuth().verifyIdToken(match[1]);

if (!decodedToken.email_verified) {
  res.status(403).json({
    error: "Confirme seu e-mail antes de criar o perfil e receber os créditos gratuitos.",
  });
  return;
}

const displayName =




        typeof req.body?.displayName === "string"
          ? req.body.displayName.trim().slice(0, 100)
          : "";

      const userRecord = await getAdminAuth().getUser(decodedToken.uid);
      const userRef = getAdminDb().collection("users").doc(decodedToken.uid);
      const existingUser = await userRef.get();
      const existingData = existingUser.data() || {};
      const now = admin.firestore.FieldValue.serverTimestamp();
      const email = decodedToken.email || userRecord.email || "";

      let registrationSecurity: RegistrationSecurityResult | null = null;

      if (!existingUser.exists) {
        registrationSecurity = await evaluateRegistrationSecurity(
          req,
          decodedToken.uid,
          email
        );
      }

      const profileData: Record<string, unknown> = {
        uid: decodedToken.uid,
        email,
        displayName:
          displayName ||
          decodedToken.name ||
          userRecord.displayName ||
          "Usuário",
        updatedAt: now,
      };

      if (!existingUser.exists && registrationSecurity) {
        profileData.role = "user";
        profileData.plan = "free";
        profileData.credits = registrationSecurity.initialCredits;
        profileData.promotionalCreditsBlocked =
          registrationSecurity.creditsBlocked;
        profileData.registrationFraudReasons =
          registrationSecurity.fraudReasons;
        profileData.registrationFingerprintHash =
          registrationSecurity.fingerprintHash;
        profileData.registrationIpHash = registrationSecurity.ipHash;
        profileData.registrationDeviceHash = registrationSecurity.deviceHash;
        profileData.createdAt = now;
      } else {
        if (typeof existingData.credits !== "number") {
          // Perfil existente nunca recebe novamente os créditos promocionais.
          profileData.credits = 0;
        }

        if (typeof existingData.plan !== "string") {
          profileData.plan = "free";
        }

        if (typeof existingData.role !== "string") {
          profileData.role = "user";
        }
      }

      await userRef.set(profileData, { merge: true });
      const savedUser = await userRef.get();

      res.status(existingUser.exists ? 200 : 201).json({
        success: true,
        user: toPublicUserProfile(savedUser.id, savedUser.data() || {}),
      });
    } catch (error: any) {
      console.error("Erro ao criar perfil no Firestore:", error);

      const isAuthError =
        typeof error?.code === "string" &&
        error.code.startsWith("auth/");

      res.status(isAuthError ? 401 : 500).json({
        error: isAuthError
          ? "Token de autenticação inválido ou expirado."
          : "Não foi possível criar o perfil do usuário.",
      });
    }
  });

  // Retorna o perfil do usuário autenticado.
  app.get("/api/users/me", async (req, res) => {
    try {
      const authorization = req.headers.authorization || "";
      const match = authorization.match(/^Bearer\s+(.+)$/i);

      if (!match) {
        res.status(401).json({ error: "Token de autenticação não informado." });
        return;
      }

      const decodedToken = await getAdminAuth().verifyIdToken(match[1]);
      const userDoc = await getAdminDb()
        .collection("users")
        .doc(decodedToken.uid)
        .get();

      if (!userDoc.exists) {
        res.status(404).json({ error: "Perfil do usuário não encontrado." });
        return;
      }

      res.json({
        success: true,
        user: toPublicUserProfile(userDoc.id, userDoc.data() || {}),
      });
    } catch (error: any) {
      console.error("Erro ao buscar perfil do usuário:", error);
      res.status(401).json({ error: "Token de autenticação inválido ou expirado." });
    }
  });





  // Planos de créditos (fonte única: o mesmo valor que o checkout cobra).
  app.get("/api/plans", (req, res) => {
    res.set("Cache-Control", "public, max-age=300");
    res.json({
      success: true,
      creditsPerQuestion: CREDITS_PER_QUESTION,
      freeCredits: FREE_PLAN_CREDITS,
      plans: Object.values(MERCADO_PAGO_PLANS).map((plan) => ({
        id: plan.id,
        title: plan.title,
        price: plan.price,
        credits: plan.credits,
        questions: Math.floor(plan.credits / CREDITS_PER_QUESTION),
      })),
    });
  });

  /** Valida o login (Bearer) e devolve o token decodificado, ou responde 401. */
  async function requireUser(req: express.Request, res: express.Response) {
    const match = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({ error: "Token de autenticação não informado." });
      return null;
    }
    try {
      return await getAdminAuth().verifyIdToken(match[1]);
    } catch {
      res.status(401).json({ error: "Token de autenticação inválido ou expirado." });
      return null;
    }
  }

  // Histórico real de créditos (perguntas, estornos e compras) do usuário.
  app.get("/api/users/me/activity", async (req, res) => {
    const decodedToken = await requireUser(req, res);
    if (!decodedToken) return;
    try {
      const db = getAdminDb();
      const [logsSnapshot, paymentsSnapshot] = await Promise.all([
        db.collection("users").doc(decodedToken.uid).collection("activityLogs").orderBy("createdAt", "desc").limit(30).get(),
        db.collection("payments").where("userId", "==", decodedToken.uid).limit(30).get(),
      ]);
      const items = [
        ...logsSnapshot.docs.map((doc) => {
          const data = doc.data();
          return {
            id: doc.id,
            type: typeof data.type === "string" ? data.type : "sistema",
            description: typeof data.description === "string" ? data.description : "",
            amount: typeof data.amount === "number" ? data.amount : null,
            createdAt: firestoreDateToIso(data.createdAt),
          };
        }),
        ...paymentsSnapshot.docs
          .filter((doc) => doc.data().status === "credited")
          .map((doc) => {
            const data = doc.data();
            return {
              id: `payment-${doc.id}`,
              type: "compra_ofertas",
              description: `Compra do plano ${String(data.planId || "").toUpperCase()} (R$ ${Number(data.amount || 0).toFixed(2).replace(".", ",")})`,
              amount: typeof data.credits === "number" ? data.credits : null,
              createdAt: firestoreDateToIso(data.creditedAt || data.updatedAt),
            };
          }),
      ]
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
        .slice(0, 30);
      res.json({ success: true, items });
    } catch (error) {
      console.error("Erro ao carregar histórico do usuário:", error);
      res.status(500).json({ error: "Não foi possível carregar o histórico." });
    }
  });

  // Exclusão da conta pelo próprio usuário (LGPD e exigência do Google Play).
  // Pagamentos ficam guardados pelo prazo da lei fiscal, sem vínculo com o perfil.
  app.delete("/api/users/me", async (req, res) => {
    const decodedToken = await requireUser(req, res);
    if (!decodedToken) return;
    const authTimeMs = Number(decodedToken.auth_time || 0) * 1000;
    if (!authTimeMs || Date.now() - authTimeMs > 15 * 60 * 1000) {
      res.status(401).json({ error: "Por segurança, confirme sua senha novamente antes de excluir a conta.", code: "reauth_required" });
      return;
    }
    try {
      const db = getAdminDb();
      const userRef = db.collection("users").doc(decodedToken.uid);
      const userDoc = await userRef.get();
      if (userDoc.exists && userDoc.data()?.role === "admin") {
        res.status(400).json({ error: "Contas de administrador não podem ser excluídas por aqui." });
        return;
      }
      // Apaga o histórico em lotes de até 400 documentos.
      for (;;) {
        const batchSnapshot = await userRef.collection("activityLogs").limit(400).get();
        if (batchSnapshot.empty) break;
        const batch = db.batch();
        batchSnapshot.docs.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
      }
      await userRef.delete();
      await getAdminAuth().deleteUser(decodedToken.uid);
      await db.collection("admin_logs").add({
        type: "user_self_deleted",
        targetUserUid: decodedToken.uid,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir conta:", error);
      res.status(500).json({ error: "Não foi possível excluir a conta. Escreva para o suporte." });
    }
  });

// Lista usuários para o painel administrativo.
app.get("/api/admin/users", requireAdmin, async (req, res) => {
  try {
    const usersSnapshot = await getAdminDb()
      .collection("users")
      .orderBy("createdAt", "desc")
      .limit(200)
      .get();

    // Situação no Firebase Authentication em lotes de 100 (uma chamada por lote).
    const disabledByUid = new Map<string, boolean>();
    const uids = usersSnapshot.docs.map((doc) => doc.id);
    for (let start = 0; start < uids.length; start += 100) {
      try {
        const result = await getAdminAuth().getUsers(uids.slice(start, start + 100).map((uid) => ({ uid })));
        result.users.forEach((authUser) => disabledByUid.set(authUser.uid, authUser.disabled));
      } catch (authError) {
        console.warn("Não foi possível consultar o Firebase Authentication:", authError);
      }
    }

    const users = await Promise.all(
      usersSnapshot.docs.map(async (userDoc) => {
        const data = userDoc.data();

        const disabled = disabledByUid.get(userDoc.id) ?? data.disabled === true;

        return {
          id: userDoc.id,
          uid: userDoc.id,
          email: typeof data.email === "string" ? data.email : "",
          displayName:
            typeof data.displayName === "string"
              ? data.displayName
              : "Usuário",
          role:
            typeof data.role === "string"
              ? data.role
              : "user",
          plan:
            typeof data.plan === "string"
              ? data.plan
              : "free",
          credits:
            typeof data.credits === "number"
              ? data.credits
              : 0,
          disabled,
          promotionalCreditsBlocked:
            data.promotionalCreditsBlocked === true,
          createdAt:
            typeof data.createdAt?.toDate === "function"
              ? data.createdAt.toDate().toISOString()
              : null,
          updatedAt:
            typeof data.updatedAt?.toDate === "function"
              ? data.updatedAt.toDate().toISOString()
              : null,
        };
      })
    );

    res.json({
      success: true,
      users,
    });
  } catch (error) {
    console.error(
      "Erro ao listar usuários no painel administrativo:",
      error
    );

    res.status(500).json({
      error: "Não foi possível carregar os usuários.",
    });
  }
});






// Atualiza créditos e plano de um usuário pelo painel administrativo.
app.patch("/api/admin/users/:uid", requireAdmin, async (req, res) => {
  try {
    const uid = String(req.params.uid || "").trim();

    if (!uid) {
      res.status(400).json({
        error: "UID do usuário não informado.",
      });
      return;
    }

    const userRef = getAdminDb()
      .collection("users")
      .doc(uid);

    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      res.status(404).json({
        error: "Usuário não encontrado.",
      });
      return;
    }

    const updates: Record<string, unknown> = {
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (req.body?.credits !== undefined) {
      const credits = Number(req.body.credits);

      if (
        !Number.isFinite(credits) ||
        credits < 0 ||
        !Number.isInteger(credits)
      ) {
        res.status(400).json({
          error: "A quantidade de créditos deve ser um número inteiro igual ou maior que zero.",
        });
        return;
      }

      updates.credits = credits;
    }

    if (req.body?.plan !== undefined) {
      const plan = String(req.body.plan)
        .trim()
        .toLowerCase();

      const allowedPlans = ["free", "prata", "ouro", "diamante"];

      if (!allowedPlans.includes(plan)) {
        res.status(400).json({
          error: "Plano inválido. Use free, prata, ouro ou diamante.",
        });
        return;
      }

      updates.plan = plan;
    }

    if (
      updates.credits === undefined &&
      updates.plan === undefined
    ) {
      res.status(400).json({
        error: "Nenhuma alteração válida foi informada.",
      });
      return;
    }

    await userRef.update(updates);

    await getAdminDb()
      .collection("admin_logs")
      .add({
        type: "user_updated",
        adminUid: res.locals.adminUid,
        targetUserUid: uid,
        changes: {
          credits:
            updates.credits !== undefined
              ? updates.credits
              : null,
          plan:
            updates.plan !== undefined
              ? updates.plan
              : null,
        },
        createdAt:
          admin.firestore.FieldValue.serverTimestamp(),
      });

    const updatedUserDoc = await userRef.get();
    const updatedData = updatedUserDoc.data() || {};

    res.json({
      success: true,
      user: {
        id: updatedUserDoc.id,
        uid: updatedUserDoc.id,
        email:
          typeof updatedData.email === "string"
            ? updatedData.email
            : "",
        displayName:
          typeof updatedData.displayName === "string"
            ? updatedData.displayName
            : "Usuário",
        role:
          typeof updatedData.role === "string"
            ? updatedData.role
            : "user",
        plan:
          typeof updatedData.plan === "string"
            ? updatedData.plan
            : "free",
        credits:
          typeof updatedData.credits === "number"
            ? updatedData.credits
            : 0,
      },
    });
  } catch (error) {
    console.error(
      "Erro ao atualizar usuário no painel administrativo:",
      error
    );

    res.status(500).json({
      error: "Não foi possível atualizar o usuário.",
    });
  }
});








// Bloqueia ou desbloqueia um usuário no Firebase Authentication.
app.patch(
  "/api/admin/users/:uid/status",
  requireAdmin,
  async (req, res) => {
    try {
      const uid = String(req.params.uid || "").trim();
      const disabled = req.body?.disabled;

      if (!uid) {
        res.status(400).json({
          error: "UID do usuário não informado.",
        });
        return;
      }

      if (typeof disabled !== "boolean") {
        res.status(400).json({
          error: "O campo disabled deve ser true ou false.",
        });
        return;
      }

      if (uid === res.locals.adminUid && disabled) {
        res.status(400).json({
          error: "O administrador não pode bloquear a própria conta.",
        });
        return;
      }

      const userDoc = await getAdminDb()
        .collection("users")
        .doc(uid)
        .get();

      if (!userDoc.exists) {
        res.status(404).json({
          error: "Usuário não encontrado no Firestore.",
        });
        return;
      }

      const updatedAuthUser = await getAdminAuth().updateUser(uid, {
        disabled,
      });

      await getAdminDb()
        .collection("users")
        .doc(uid)
        .set(
          {
            disabled,
            updatedAt:
              admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

      await getAdminDb()
        .collection("admin_logs")
        .add({
          type: disabled
            ? "user_blocked"
            : "user_unblocked",
          adminUid: res.locals.adminUid,
          targetUserUid: uid,
          disabled,
          createdAt:
            admin.firestore.FieldValue.serverTimestamp(),
        });

      res.json({
        success: true,
        user: {
          uid: updatedAuthUser.uid,
          email: updatedAuthUser.email || "",
          displayName: updatedAuthUser.displayName || "Usuário",
          disabled: updatedAuthUser.disabled,
        },
      });
    } catch (error: any) {
      console.error(
        "Erro ao alterar bloqueio do usuário:",
        error
      );

      const errorCode =
        typeof error?.code === "string"
          ? error.code
          : "";

      if (errorCode === "auth/user-not-found") {
        res.status(404).json({
          error:
            "Usuário não encontrado no Firebase Authentication.",
        });
        return;
      }

      res.status(500).json({
        error:
          "Não foi possível alterar o status do usuário.",
      });
    }
  }
);






// Situação real dos serviços (substitui o antigo quadro fixo "tudo verde").
app.get("/api/admin/health", requireAdmin, async (req, res) => {
  const db = getAdminDb();
  const check = async (fn: () => Promise<string>) => {
    try {
      return { ok: true, detail: await fn() };
    } catch (error) {
      return { ok: false, detail: error instanceof Error ? error.message : String(error) };
    }
  };
  const [firestore, blogAutomation, liturgy] = await Promise.all([
    check(async () => {
      await db.collection("users").limit(1).get();
      return "Leitura funcionando";
    }),
    check(async () => {
      const snap = await db.collection("blog_automation_logs").orderBy("dateKey", "desc").limit(1).get();
      if (snap.empty) return "Nenhuma execução registrada ainda";
      const data = snap.docs[0].data();
      if (data.success === false) throw new Error(`Última execução (${data.dateKey}) falhou: ${data.error || "erro"}`);
      return `Última execução: ${data.dateKey} (${data.status || "ok"})`;
    }),
    check(async () => {
      const snap = await db.collection("liturgia_cache").doc(brazilDateKey()).get();
      if (!snap.exists) throw new Error("Liturgia de hoje ainda não está guardada");
      return "Liturgia de hoje guardada";
    }),
  ]);
  const env = (name: string) => Boolean(process.env[name]?.trim());
  res.json({
    success: true,
    health: {
      firestore,
      gemini: { ok: env("GEMINI_API_KEY"), detail: env("GEMINI_API_KEY") ? `Chave configurada · modelos: ${getTextModels().join(" → ")}` : "GEMINI_API_KEY não configurada" },
      mercadoPago: {
        ok: env("MERCADO_PAGO_ACCESS_TOKEN") && env("MERCADO_PAGO_WEBHOOK_SECRET") && env("APP_URL"),
        detail: [
          env("MERCADO_PAGO_ACCESS_TOKEN") ? "token ok" : "falta MERCADO_PAGO_ACCESS_TOKEN",
          env("MERCADO_PAGO_WEBHOOK_SECRET") ? "webhook ok" : "falta MERCADO_PAGO_WEBHOOK_SECRET",
          env("APP_URL") ? "APP_URL ok" : "falta APP_URL",
        ].join(" · "),
      },
      cron: { ok: env("CRON_SECRET"), detail: env("CRON_SECRET") ? "CRON_SECRET configurado" : "falta CRON_SECRET (artigo diário e liturgia não rodam)" },
      blogAutomation,
      liturgy,
    },
  });
});

// Registro real: ações dos administradores, pagamentos e erros do webhook.
app.get("/api/admin/logs", requireAdmin, async (req, res) => {
  try {
    const db = getAdminDb();
    const [adminLogs, payments, webhookErrors] = await Promise.all([
      db.collection("admin_logs").orderBy("createdAt", "desc").limit(40).get(),
      db.collection("payments").orderBy("updatedAt", "desc").limit(30).get().catch(() => null),
      db.collection("webhook_errors").orderBy("createdAt", "desc").limit(10).get().catch(() => null),
    ]);
    const describeAdmin = (data: any): string => {
      switch (data.type) {
        case "user_updated": return `Usuário ${data.targetUserUid} atualizado (créditos: ${data.changes?.credits ?? "—"}, plano: ${data.changes?.plan ?? "—"})`;
        case "user_blocked": return `Usuário ${data.targetUserUid} bloqueado`;
        case "user_unblocked": return `Usuário ${data.targetUserUid} desbloqueado`;
        case "user_self_deleted": return `Usuário ${data.targetUserUid} excluiu a própria conta`;
        case "blog_draft_created": return `Rascunho criado: ${data.articleTitle || data.articleId}`;
        case "blog_status_changed": return `Artigo "${data.articleTitle || data.articleId}" → ${data.status}`;
        case "blog_article_updated": return `Artigo editado: ${data.articleTitle || data.articleId}`;
        case "blog_duplicates_consolidated": return `${data.archived || 0} artigo(s) duplicado(s) arquivado(s) com redirecionamento`;
        default: return String(data.type || "ação");
      }
    };
    const items = [
      ...adminLogs.docs.map((doc) => ({ id: doc.id, kind: "admin", at: firestoreDateToIso(doc.data().createdAt), description: describeAdmin(doc.data()) })),
      ...(payments?.docs || []).map((doc) => {
        const data = doc.data();
        return {
          id: `payment-${doc.id}`,
          kind: "payment",
          at: firestoreDateToIso(data.creditedAt || data.updatedAt),
          description: `Pagamento ${doc.id} · ${String(data.planId || "?").toUpperCase()} · R$ ${Number(data.amount || data.paidAmount || 0).toFixed(2)} · ${data.status}`,
        };
      }),
      ...(webhookErrors?.docs || []).map((doc) => ({
        id: `error-${doc.id}`,
        kind: "error",
        at: firestoreDateToIso(doc.data().createdAt),
        description: `Erro no webhook (pagamento ${doc.data().paymentId || "?"}): ${String(doc.data().message || "").slice(0, 200)}`,
      })),
    ]
      .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")))
      .slice(0, 80);
    res.json({ success: true, items });
  } catch (error) {
    console.error("Erro ao carregar logs administrativos:", error);
    res.status(500).json({ error: "Não foi possível carregar os registros." });
  }
});

// Retorna estatísticas reais para o dashboard administrativo.
app.get("/api/admin/stats", requireAdmin, async (req, res) => {
  try {
    const db = getAdminDb();

    // "Hoje" e "este mês" no horário de Brasília (UTC-3), não no do servidor.
    const [todayYear, todayMonth, todayDay] = brazilDateKey().split("-").map(Number);
    const startOfToday = new Date(Date.UTC(todayYear, todayMonth - 1, todayDay, 3, 0, 0));
    const startOfMonth = new Date(Date.UTC(todayYear, todayMonth - 1, 1, 3, 0, 0));

    const [
      usersSnapshot,
      paymentsSnapshot,
      approvedPaymentsSnapshot,
      donationsSnapshot,
    ] = await Promise.all([
      db.collection("users").get(),

      db
        .collection("payments")
        .where(
          "creditedAt",
          ">=",
          admin.firestore.Timestamp.fromDate(startOfMonth)
        )
        .get(),

      db
        .collection("payments")
        .where("status", "==", "credited")
        .get(),

      db.collection("donations").where("status", "==", "approved").get().catch(() => null),
    ]);

    let totalCredits = 0;
    let activeUsers = 0;
    let blockedUsers = 0;
    let usersCreatedToday = 0;

    usersSnapshot.docs.forEach((userDoc) => {
      const data = userDoc.data();

      totalCredits +=
        typeof data.credits === "number"
          ? data.credits
          : 0;

      if (data.disabled === true) {
        blockedUsers++;
      } else {
        activeUsers++;
      }

      if (
        typeof data.createdAt?.toDate === "function" &&
        data.createdAt.toDate() >= startOfToday
      ) {
        usersCreatedToday++;
      }
    });

    let monthlyRevenue = 0;

    paymentsSnapshot.docs.forEach((paymentDoc) => {
      const data = paymentDoc.data();

      if (data.status === "credited") {
        monthlyRevenue += Number(data.amount || 0);
      }
    });

    let totalRevenue = 0;
    let totalCreditsSold = 0;

    // Faturamento dos últimos 6 meses (créditos + doações), mês a mês.
    const monthKeys: string[] = [];
    for (let back = 5; back >= 0; back--) {
      const d = new Date(Date.UTC(todayYear, todayMonth - 1 - back, 1));
      monthKeys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
    }
    const revenueByMonth = new Map(monthKeys.map((key) => [key, { sales: 0, donations: 0 }]));
    const monthOf = (value: any): string | null => {
      const date = typeof value?.toDate === "function" ? value.toDate() : null;
      if (!date) return null;
      const local = new Date(date.getTime() - 3 * 60 * 60 * 1000);
      return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, "0")}`;
    };

    approvedPaymentsSnapshot.docs.forEach((paymentDoc) => {
      const data = paymentDoc.data();

      totalRevenue += Number(data.amount || 0);
      totalCreditsSold += Number(data.credits || 0);
      const bucket = revenueByMonth.get(monthOf(data.creditedAt) || "");
      if (bucket) bucket.sales += Number(data.amount || 0);
    });

    let totalDonations = 0;
    let monthlyDonations = 0;
    donationsSnapshot?.docs.forEach((donationDoc) => {
      const data = donationDoc.data();
      const amount = Number(data.amount || 0);
      totalDonations += amount;
      const key = monthOf(data.approvedAt || data.updatedAt);
      const bucket = revenueByMonth.get(key || "");
      if (bucket) bucket.donations += amount;
      if (key === monthKeys[monthKeys.length - 1]) monthlyDonations += amount;
    });

    res.json({
      success: true,
      stats: {
        totalUsers: usersSnapshot.size,
        activeUsers,
        blockedUsers,
        usersCreatedToday,
        totalCredits,
        totalCreditsSold,
        monthlyRevenue,
        totalRevenue,
        totalDonations,
        monthlyDonations,
        revenueByMonth: monthKeys.map((key) => ({ month: key, ...revenueByMonth.get(key)! })),
      },
    });
  } catch (error) {
    console.error(
      "Erro ao carregar estatísticas administrativas:",
      error
    );

    res.status(500).json({
      error:
        "Não foi possível carregar as estatísticas administrativas.",
    });
  }
});







// Cria o checkout de doação no Mercado Pago.
app.post("/api/donations/create-preference", async (req, res) => {
  try {
    const amount = Number(req.body?.amount);

    if (
      !Number.isFinite(amount) ||
      amount < 1 ||
      amount > 10000
    ) {
      res.status(400).json({
        error:
          "Informe um valor de doação entre R$ 1,00 e R$ 10.000,00.",
      });
      return;
    }

    const normalizedAmount = Number(amount.toFixed(2));

    const appUrl = process.env.APP_URL?.replace(/\/+$/, "");

    if (!appUrl) {
      throw new Error(
        "APP_URL não configurada nas variáveis de ambiente."
      );
    }

    const preference = new Preference(getMercadoPagoClient());

    const result = await preference.create({
      body: {
        items: [
          {
            id: `donation-${Date.now()}`,
            title: "Doação — Manual Católico",
            description:
              "Contribuição voluntária para manutenção do Manual Católico.",
            quantity: 1,
            unit_price: normalizedAmount,
            currency_id: "BRL",
          },
        ],

        metadata: {
          type: "donation",
          amount: normalizedAmount,
        },

        back_urls: {
          success: `${appUrl}/?donation=success`,
          failure: `${appUrl}/?donation=failure`,
          pending: `${appUrl}/?donation=pending`,
        },

        notification_url: `${appUrl}/api/mercadopago/webhook`,
      },
    });

    if (!result.id || !result.init_point) {
      throw new Error(
        "O Mercado Pago não retornou o endereço do pagamento."
      );
    }

    res.status(201).json({
      success: true,
      preferenceId: result.id,
      checkoutUrl: result.init_point,
    });
  } catch (error) {
    console.error(
      "Erro ao criar doação no Mercado Pago:",
      error
    );

    res.status(500).json({
      error:
        "Não foi possível iniciar a doação no Mercado Pago.",
    });
  }
});




  // Cria o checkout para compra de créditos no Mercado Pago.
  app.post("/api/payments/create-preference", async (req, res) => {
    try {
      const authorization = req.headers.authorization || "";
      const match = authorization.match(/^Bearer\s+(.+)$/i);

      if (!match) {
        res.status(401).json({
          error: "Token de autenticação não informado.",
        });
        return;
      }

      const decodedToken = await getAdminAuth().verifyIdToken(match[1]);


const rawPlanId =
  typeof req.body?.planId === "string"
    ? req.body.planId
    : typeof req.body?.plan === "string"
      ? req.body.plan
      : "";

const requestedPlanId = rawPlanId.trim().toLowerCase();



      if (!(requestedPlanId in MERCADO_PAGO_PLANS)) {
        res.status(400).json({
          error: "Plano inválido. Escolha o plano prata, ouro ou diamante.",
        });
        return;
      }

      const planId = requestedPlanId as MercadoPagoPlanId;
      const selectedPlan = MERCADO_PAGO_PLANS[planId];

      const appUrl = process.env.APP_URL?.replace(/\/+$/, "");

      if (!appUrl) {
        throw new Error(
          "APP_URL não configurada nas variáveis de ambiente."
        );
      }

      const preference = new Preference(getMercadoPagoClient());

      const result = await preference.create({
        body: {
          items: [
            {
              id: selectedPlan.id,
              title: selectedPlan.title,
              quantity: 1,
              unit_price: selectedPlan.price,
              currency_id: "BRL",
            },
          ],

          external_reference: decodedToken.uid,

          metadata: {
            userId: decodedToken.uid,
            planId: selectedPlan.id,
            credits: selectedPlan.credits,
          },

          back_urls: {
            success: `${appUrl}/?payment=success`,
            failure: `${appUrl}/?payment=failure`,
            pending: `${appUrl}/?payment=pending`,
          },

          notification_url: `${appUrl}/api/mercadopago/webhook`,

          






        },
      });





      if (!result.id || !result.init_point) {
        throw new Error(
          "O Mercado Pago não retornou os dados do checkout."
        );
      }

      res.status(201).json({
        success: true,
        preferenceId: result.id,
        checkoutUrl: result.init_point,
        plan: {
          id: selectedPlan.id,
          title: selectedPlan.title,
          price: selectedPlan.price,
          credits: selectedPlan.credits,
        },
      });
    } catch (error: any) {
      console.error(
        "Erro ao criar preferência no Mercado Pago:",
        error
      );

      const isAuthError =
        typeof error?.code === "string" &&
        error.code.startsWith("auth/");

      res.status(isAuthError ? 401 : 500).json({
        error: isAuthError
          ? "Token de autenticação inválido ou expirado."
          : "Não foi possível criar o pagamento no Mercado Pago.",
      });
    }
  });





// Recebe a confirmação do Mercado Pago e libera os créditos comprados.
app.post(
  "/api/mercadopago/webhook",
  validateMercadoPagoWebhook,
  async (req, res) => {
  const paymentId =
    req.body?.data?.id ||
    req.body?.id ||
    req.query?.id ||
    req.query?.["data.id"];

  const paymentIdString = paymentId ? String(paymentId) : "";
  // O Mercado Pago também avisa sobre "merchant_order" e outros tipos; só pagamentos liberam créditos.
  const notificationType = String(req.body?.type || req.body?.topic || req.query?.type || req.query?.topic || "payment").toLowerCase();
  if (notificationType !== "payment") {
    res.status(200).json({ received: true, ignored: true, reason: `topic_${notificationType}` });
    return;
  }

  try {
    // Registra toda chamada recebida do Mercado Pago.
    await getAdminDb().collection("webhook_logs").add({
      provider: "mercado_pago",
      paymentId: paymentIdString || null,
      body: req.body || {},
      query: req.query || {},
      headers: {
        userAgent: req.headers["user-agent"] || null,
        contentType: req.headers["content-type"] || null,
      },
      receivedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    if (!paymentIdString) {
      res.status(200).json({
        received: true,
        message: "Notificação recebida sem identificação de pagamento.",
      });
      return;
    }

    const paymentClient = new Payment(getMercadoPagoClient());

    // Consulta diretamente o Mercado Pago.
    // Não confia somente nas informações recebidas pelo webhook.
    const paymentInfo = await paymentClient.get({
      id: paymentIdString,
    });

    const metadata = paymentInfo.metadata || {};

    const userId = String(
      metadata.userId ||
        metadata.user_id ||
        paymentInfo.external_reference ||
        ""
    ).trim();

    const receivedPlanId = String(
      metadata.planId ||
        metadata.plan_id ||
        ""
    )
      .trim()
      .toLowerCase();

    const paymentRef = getAdminDb()
      .collection("payments")
      .doc(paymentIdString);

    // Doações: registradas à parte (não liberam créditos) para aparecerem no painel.
    if (String(metadata.type || "").toLowerCase() === "donation") {
      await getAdminDb()
        .collection("donations")
        .doc(paymentIdString)
        .set(
          {
            paymentId: paymentIdString,
            status: String(paymentInfo.status || "unknown"),
            amount: Number(paymentInfo.transaction_amount || 0),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            ...(paymentInfo.status === "approved"
              ? { approvedAt: admin.firestore.FieldValue.serverTimestamp() }
              : {}),
          },
          { merge: true }
        );

      res.status(200).json({ received: true, donation: true, status: paymentInfo.status });
      return;
    }

    if (paymentInfo.status !== "approved") {
      await paymentRef.set(
        {
          paymentId: paymentIdString,
          userId,
          planId: receivedPlanId,
          status: String(paymentInfo.status || "unknown"),
          amount: Number(paymentInfo.transaction_amount || 0),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      res.status(200).json({
        received: true,
        status: paymentInfo.status,
      });
      return;
    }

    if (!(receivedPlanId in MERCADO_PAGO_PLANS)) {
      await paymentRef.set(
        {
          paymentId: paymentIdString,
          userId,
          planId: receivedPlanId,
          status: "ignored_invalid_plan",
          amount: Number(paymentInfo.transaction_amount || 0),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      res.status(200).json({
        received: true,
        ignored: true,
        reason: "invalid_plan",
      });
      return;
    }

    const planId = receivedPlanId as MercadoPagoPlanId;
    const selectedPlan = MERCADO_PAGO_PLANS[planId];
    const paidAmount = Number(paymentInfo.transaction_amount || 0);

    if (!userId) {
      await paymentRef.set(
        {
          paymentId: paymentIdString,
          planId,
          status: "ignored_missing_user",
          amount: paidAmount,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      res.status(200).json({
        received: true,
        ignored: true,
        reason: "missing_user",
      });
      return;
    }

    if (paidAmount !== selectedPlan.price) {
      await paymentRef.set(
        {
          paymentId: paymentIdString,
          userId,
          planId,
          status: "ignored_invalid_amount",
          expectedAmount: selectedPlan.price,
          paidAmount,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      res.status(200).json({
        received: true,
        ignored: true,
        reason: "invalid_amount",
      });
      return;
    }

    const userRef = getAdminDb()
      .collection("users")
      .doc(userId);

    await getAdminDb().runTransaction(async (transaction) => {
      const paymentDoc = await transaction.get(paymentRef);

      if (
        paymentDoc.exists &&
        paymentDoc.data()?.status === "credited"
      ) {
        return;
      }

      const userDoc = await transaction.get(userRef);

      if (!userDoc.exists) {
        transaction.set(
          paymentRef,
          {
            paymentId: paymentIdString,
            userId,
            planId,
            credits: selectedPlan.credits,
            amount: paidAmount,
            status: "user_not_found",
            updatedAt:
              admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        return;
      }

      transaction.update(userRef, {
        credits: admin.firestore.FieldValue.increment(
          selectedPlan.credits
        ),
        plan: planId,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      transaction.set(
        paymentRef,
        {
          paymentId: paymentIdString,
          userId,
          planId,
          credits: selectedPlan.credits,
          amount: paidAmount,
          mercadoPagoStatus: paymentInfo.status,
          status: "credited",
          creditedAt:
            admin.firestore.FieldValue.serverTimestamp(),
          updatedAt:
            admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    });

    res.status(200).json({
      received: true,
      success: true,
    });
  } catch (error: any) {
    console.error(
      "Erro no webhook do Mercado Pago:",
      error
    );

    try {
      await getAdminDb().collection("webhook_errors").add({
        provider: "mercado_pago",
        paymentId: paymentIdString || null,
        message: error?.message || String(error),
        stack: error?.stack || null,
        body: req.body || {},
        query: req.query || {},
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    } catch (logError) {
      console.error(
        "Erro ao salvar webhook_errors:",
        logError
      );
    }

    res.status(500).json({
      received: false,
      error: "Erro ao processar a confirmação do pagamento.",
    });
  }
});

  




  // 1. Chat with Irmão Teófilo
  // Cada pergunta consome 5 créditos confirmados no Firestore.
  app.post("/api/chat", async (req, res) => {
    try {
      const authorization = req.headers.authorization || "";
      const match = authorization.match(/^Bearer\s+(.+)$/i);

      if (!match) {
        res.status(401).json({
          error: "Token de autenticação não informado.",
        });
        return;
      }

      const decodedToken = await getAdminAuth().verifyIdToken(match[1]);

      




const rawMessages = req.body?.messages;

if (!Array.isArray(rawMessages)) {
  res.status(400).json({
    error: "O corpo da requisição deve conter uma lista de mensagens.",
  });
  return;
}

if (rawMessages.length === 0) {
  res.status(400).json({
    error: "Envie pelo menos uma mensagem.",
  });
  return;
}

if (rawMessages.length > 200) {
  res.status(400).json({
    error:
      "A conversa ficou muito longa. Inicie uma nova conversa.",
  });
  return;
}

const invalidMessage = rawMessages.some((message: unknown) => {
  if (!message || typeof message !== "object") {
    return true;
  }

  const role = (message as { role?: unknown }).role;
  const content = (message as { content?: unknown }).content;

  // Perguntas do usuário: até 4.000 letras. Respostas do Irmão Teófilo podem ser longas.
  const maxLength = role === "assistant" ? 30000 : 4000;
  return (
    (role !== "user" && role !== "assistant") ||
    typeof content !== "string" ||
    !content.trim() ||
    content.trim().length > maxLength
  );
});

if (invalidMessage) {
  res.status(400).json({
    error:
      "A conversa contém uma mensagem inválida ou uma pergunta maior que 4.000 caracteres.",
  });
  return;
}

const messages = trimChatHistory(rawMessages).map(
  (message: { role: "user" | "assistant"; content: string }) => ({
    role: message.role,
    content: message.content.trim(),
  })
);

const lastMessage = messages[messages.length - 1];

if (lastMessage.role !== "user") {
  res.status(400).json({
    error: "A última mensagem da conversa deve ser enviada pelo usuário.",
  });
  return;
}






      const userRef = getAdminDb()
        .collection("users")
        .doc(decodedToken.uid);

      let remainingCredits = 0;

      await getAdminDb().runTransaction(async (transaction) => {
        const userDoc = await transaction.get(userRef);

        if (!userDoc.exists) {
          throw new Error("USER_PROFILE_NOT_FOUND");
        }

        const currentCredits = Number(userDoc.data()?.credits || 0);

        if (currentCredits < CREDITS_PER_QUESTION) {
          throw new Error("INSUFFICIENT_CREDITS");
        }

        remainingCredits = currentCredits - CREDITS_PER_QUESTION;

        transaction.update(userRef, {
          credits: remainingCredits,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        const logRef = userRef.collection("activityLogs").doc();

        transaction.set(logRef, {
          type: "pergunta_ia",
          description: "Pergunta enviada ao Irmão Teófilo",
          amount: CREDITS_PER_QUESTION,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      });

      const client = getGeminiClient();

      const history = messages.slice(0, -1).map((msg: any) => ({
        role: msg.role === "assistant" ? "model" : "user",
        parts: [
          {
            text:
              typeof msg.content === "string"
                ? msg.content
                : "",
          },
        ],
      }));

      try {
        // Anti-quedas: Gemini 3.8 → 3.7 → 3.6. Resposta vazia também troca de modelo;
        // se todos falharem, o catch abaixo devolve os créditos.
        const { result: response } = await generateWithFallback<any>(
          async (model) => {
            const chat = client.chats.create({
              model,
              config: {
                systemInstruction: buildTeofiloInstruction(),
                // Busca do Google: respostas com dados reais e atuais (paróquias, padres, catedrais, notícias da Igreja).
                tools: [{ googleSearch: {} }],
              },
              history,
            });
            return chat.sendMessage({ message: lastMessage.content.trim() });
          },
          { label: "chat", isValid: (r) => typeof r?.text === "string" && r.text.trim().length > 0 }
        );

        if (!response?.text?.trim()) throw new EmptyGeminiResponseError();

        res.json({
          content: response.text.trim(),
          role: "assistant",
          // Links consultados pela Pesquisa Google (mostrados como "Fontes" abaixo da resposta).
          sources: extractSearchSources(response),
          // Sugestões de pesquisa do Google (exibição exigida pelas regras da Pesquisa Google no Gemini).
          searchSuggestionsHtml: extractSearchSuggestionsHtml(response),
          creditsConsumed: CREDITS_PER_QUESTION,
          remainingCredits,
        });
      




} catch (geminiError: unknown) {
  console.error(
    "Erro no chat com Gemini. Devolvendo os créditos:",
    geminiError
  );

  let refundedCredits = remainingCredits;

  try {
    await getAdminDb().runTransaction(async (transaction) => {
      const userDoc = await transaction.get(userRef);

      if (!userDoc.exists) {
        throw new Error("USER_PROFILE_NOT_FOUND");
      }

      const currentCredits = Number(userDoc.data()?.credits || 0);

      refundedCredits = currentCredits + CREDITS_PER_QUESTION;

      transaction.update(userRef, {
        credits: refundedCredits,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      const refundLogRef = userRef
        .collection("activityLogs")
        .doc();

      transaction.set(refundLogRef, {
        type: "estorno_ia",
        description:
          "Créditos devolvidos porque o Irmão Teófilo não conseguiu responder.",
        amount: CREDITS_PER_QUESTION,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    });
  } catch (refundError) {
    console.error(
      "Erro grave ao devolver créditos do chat:",
      refundError
    );

    res.status(500).json({
      error:
        "A resposta não pôde ser gerada e houve um problema ao devolver os créditos. Entre em contato com o suporte.",
    });
    return;
  }

  res.status(503).json({
    error:
      "O Irmão Teófilo está temporariamente indisponível. Seus créditos foram devolvidos.",
    creditsRefunded: CREDITS_PER_QUESTION,
    remainingCredits: refundedCredits,
  });
}







    } catch (error: any) {
      console.error("Erro ao processar pergunta do chat:", error);

      if (error?.message === "INSUFFICIENT_CREDITS") {
        res.status(402).json({
          error: "Créditos insuficientes.",
          requiredCredits: CREDITS_PER_QUESTION,
        });
        return;
      }

      if (error?.message === "USER_PROFILE_NOT_FOUND") {
        res.status(404).json({
          error: "Perfil do usuário não encontrado.",
        });
        return;
      }

      const isAuthError =
        typeof error?.code === "string" &&
        error.code.startsWith("auth/");

      res.status(isAuthError ? 401 : 500).json({
        error: isAuthError
          ? "Token de autenticação inválido ou expirado."
          : "Não foi possível processar sua pergunta.",
      });
    }
  });






// 2. Santo do Dia (Saint of the Day) Endpoint
app.post("/api/santo-do-dia", async (req, res) => {
  const rawDate = req.body?.date;

  let dateKey: string;
  let dateObj: Date;

  if (rawDate === undefined || rawDate === null || rawDate === "") {
    // "Hoje" no horário de Brasília (o servidor roda em UTC).
    const [bY, bM, bD] = brazilDateKey().split("-").map(Number);
    const now = new Date(bY, bM - 1, bD, 12, 0, 0);

    dateKey = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");

    dateObj = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      12,
      0,
      0
    );
  } else {
    if (
      typeof rawDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ) {
      res.status(400).json({
        error: "A data deve estar no formato AAAA-MM-DD.",
      });
      return;
    }

    const [year, month, day] = rawDate.split("-").map(Number);

    dateObj = new Date(
      year,
      month - 1,
      day,
      12,
      0,
      0
    );

    const isValidDate =
      dateObj.getFullYear() === year &&
      dateObj.getMonth() === month - 1 &&
      dateObj.getDate() === day;

    if (!isValidDate) {
      res.status(400).json({
        error: "A data informada não existe.",
      });
      return;
    }

    dateKey = rawDate;
  }

  if (!isSaintDateInRange(dateKey)) {
    res.status(400).json({
      error: "Escolha uma data de até 1 ano antes ou depois de hoje.",
    });
    return;
  }

  const cacheKey = `santo-v2-${dateKey}`;

  if (apiCache.has(cacheKey)) {
    res.json(apiCache.get(cacheKey));
    return;
  }

  // Guardado no banco: todos veem o mesmo santo no mesmo dia.
  const santoRef = getAdminDb().collection("santo_cache").doc(dateKey);
  try {
    const saved = await santoRef.get();
    const savedData: any = saved.exists ? saved.data() : null;
    if (savedData?.nome && savedData?.historia) {
      apiCache.set(cacheKey, savedData);
      res.json(savedData);
      return;
    }
  } catch (error) {
    console.error("[Santo] falha ao ler o cache no Firestore:", error);
  }

  // O santo vem da celebração litúrgica OFICIAL do dia (CNBB), quando houver.
  let officialCelebration: string | null = null;
  try {
    const liturgyOfDay = await getLiturgyForDate(dateKey);
    officialCelebration = saintFromLiturgyName(liturgyOfDay?.diaLiturgico);
  } catch (error) {
    console.error("[Santo] não foi possível ler a liturgia do dia:", error);
  }

  try {
    const saintInstruction = officialCelebration
      ? `A celebração do dia ${dateObj.toLocaleDateString("pt-BR")} no calendário litúrgico oficial da Igreja no Brasil é: "${officialCelebration}".
Escreva SOMENTE sobre esta celebração. Use exatamente este nome no campo "nome" (pode tirar apenas a palavra "Memória", "Festa" ou "Solenidade").`
      : `Não há memória obrigatória de santo no calendário litúrgico do Brasil em ${dateObj.toLocaleDateString("pt-BR")}.
Escolha um santo ou beato que o Martirológio Romano comemora EXATAMENTE nesta data (dia e mês). Não invente: se não tiver certeza, escolha um santo amplamente conhecido cuja festa seja neste dia.`;

    const prompt = `Gere informações sobre o Santo do Dia.
${saintInstruction}

Retorne em formato JSON contendo os seguintes campos exatamente:
{
  "nome": "Nome do Santo",
  "epiteto": "ex: O Padroeiro dos Jovens, O Doutor da Igreja, etc.",
  "periodo": "ex: Século IV, 1225-1274, etc.",
  "historia": "Uma breve história inspiradora de 2 ou 3 parágrafos sobre a vida do santo, suas virtudes e milagres.",
  "reflexao": "Uma reflexão espiritual baseada na vida desse santo para o nosso dia a dia.",
  "oracao": "Uma oração tradicional ou dedicada a este santo para ser feita no dia."
}

Gere um JSON puro e válido, sem marcações markdown externas.`;

    const response = await geminiGenerate(prompt, { responseMimeType: "application/json" }, "json");

    const contentText = response.text || "{}";
    const data = JSON.parse(contentText.trim());

    if (
      !data ||
      typeof data.nome !== "string" ||
      !data.nome.trim() ||
      typeof data.epiteto !== "string" ||
      !data.epiteto.trim() ||
      typeof data.periodo !== "string" ||
      !data.periodo.trim() ||
      typeof data.historia !== "string" ||
      !data.historia.trim() ||
      typeof data.reflexao !== "string" ||
      !data.reflexao.trim() ||
      typeof data.oracao !== "string" ||
      !data.oracao.trim()
    ) {
      throw new Error(
        "A inteligência artificial devolveu dados incompletos sobre o Santo do Dia."
      );
    }

    const saintData = {
      nome: officialCelebration ? cleanText(data.nome) || officialCelebration : cleanText(data.nome),
      epiteto: cleanText(data.epiteto),
      periodo: cleanText(data.periodo),
      historia: String(data.historia).trim(),
      reflexao: String(data.reflexao).trim(),
      oracao: String(data.oracao).trim(),
      fonte: officialCelebration
        ? { nome: "Calendário litúrgico oficial – CNBB", celebracao: officialCelebration }
        : { nome: "Martirológio Romano" },
      data: dateKey,
    };

    await santoRef.set({ ...saintData, savedAt: new Date().toISOString() }).catch((error: unknown) =>
      console.error("[Santo] falha ao salvar no Firestore:", error)
    );
    apiCache.set(cacheKey, saintData);
    res.json(saintData);
  } catch (error: unknown) {
    console.error(
      "Erro ao obter Santo do Dia, usando fallback:",
      error
    );

    // A reserva não é guardada: na próxima visita tenta de novo o santo certo.
    const fallbackData = getFallbackSanto(dateObj);

    res.json(fallbackData);
  }
});






// 3. Liturgia Diária (Daily Liturgy) Endpoint
// ---------------------------------------------------------------------------
// LITURGIA DIÁRIA — leituras OFICIAIS (texto da CNBB via API pública Liturgia Diária).
// A IA NUNCA inventa leitura: ela escreve apenas a reflexão, a partir dos textos reais.
// Cache: memória da instância + Firestore (liturgia_cache/AAAA-MM-DD). O cron diário
// pré-carrega os próximos 7 dias, então o site segue funcionando se a fonte cair.
// ---------------------------------------------------------------------------
const LITURGIA_API_BASE = "https://liturgia.up.railway.app/v2/";
const LITURGIA_CNBB_URL = "https://liturgiadiaria.edicoescnbb.com.br/";
async function fetchOfficialLiturgy(dateKey: string): Promise<any | null> {
  const [year, month, day] = dateKey.split("-");
  const url = `${LITURGIA_API_BASE}?dia=${day}&mes=${month}&ano=${year}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(9000), headers: { Accept: "application/json" } });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const raw: any = await response.json();
      const normalized = normalizeOfficialLiturgy(raw, dateKey, LITURGIA_CNBB_URL);
      if (!normalized) throw new Error("Resposta incompleta da fonte de liturgia.");
      return normalized;
    } catch (error) {
      console.error(`[Liturgia] falha na fonte (${dateKey}, tentativa ${attempt + 1}):`, error);
      if (attempt === 0) await new Promise((r) => setTimeout(r, 700));
    }
  }
  return null;
}

/** Reflexão do Irmão Teófilo baseada SOMENTE nas leituras reais do dia. */
async function writeLiturgyReflection(liturgy: any): Promise<string> {
  try {
    const client = getGeminiClient();
    const prompt = `Você é o Irmão Teófilo, um irmão leigo católico, fiel ao Magistério da Igreja.
Escreva uma reflexão espiritual curta (2 parágrafos, em português do Brasil) para o dia "${liturgy.diaLiturgico}".
Baseie-se SOMENTE nestas leituras oficiais; não cite outros textos bíblicos como se fossem do dia.
Primeira leitura (${liturgy.primeiraLeitura.referencia}): ${liturgy.primeiraLeitura.texto.slice(0, 1800)}
Salmo (${liturgy.salmo.referencia}) — refrão: ${liturgy.salmo["refrão"]}
${liturgy.segundaLeitura ? `Segunda leitura (${liturgy.segundaLeitura.referencia}): ${liturgy.segundaLeitura.texto.slice(0, 1500)}\n` : ""}Evangelho (${liturgy.evangelho.referencia}): ${liturgy.evangelho.texto.slice(0, 2200)}
Responda só com o texto da reflexão, sem título e sem markdown.`;
    const response: any = await geminiGenerate(prompt, {}, "reflexão da liturgia");
    return cleanText(response.text || "");
  } catch (error) {
    console.error("[Liturgia] não foi possível escrever a reflexão:", error);
    return "";
  }
}

/** Busca no cache (memória → Firestore) ou na fonte oficial; grava no Firestore. */
async function getLiturgyForDate(dateKey: string): Promise<any | null> {
  const cacheKey = `liturgia-v2-${dateKey}`;
  if (apiCache.has(cacheKey)) return apiCache.get(cacheKey);

  const ref = getAdminDb().collection("liturgia_cache").doc(dateKey);
  try {
    const snap = await ref.get();
    const cached = snap.exists ? snap.data() : null;
    if (cached?.evangelho?.texto) {
      if (!cached.reflexao) {
        cached.reflexao = await writeLiturgyReflection(cached);
        if (cached.reflexao) await ref.set({ reflexao: cached.reflexao }, { merge: true }).catch(() => undefined);
      }
      apiCache.set(cacheKey, cached);
      return cached;
    }
  } catch (error) {
    console.error("[Liturgia] falha ao ler o cache no Firestore:", error);
  }

  const official = await fetchOfficialLiturgy(dateKey);
  if (!official) return null;
  official.reflexao = await writeLiturgyReflection(official);
  await ref.set({ ...official, savedAt: new Date().toISOString() }).catch((error: unknown) =>
    console.error("[Liturgia] falha ao salvar no Firestore:", error)
  );
  apiCache.set(cacheKey, official);
  return official;
}

app.post("/api/liturgia", async (req, res) => {
  const rawDate = typeof req.body?.date === "string" && req.body.date ? req.body.date : brazilDateKey();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    res.status(400).json({ error: "A data deve estar no formato AAAA-MM-DD." });
    return;
  }
  const [year, month, day] = rawDate.split("-").map(Number);
  const dateObj = new Date(year, month - 1, day, 12, 0, 0);
  if (dateObj.getFullYear() !== year || dateObj.getMonth() !== month - 1 || dateObj.getDate() !== day) {
    res.status(400).json({ error: "A data informada não existe." });
    return;
  }
  // Mesmo limite do Santo do Dia: evita custo com datas absurdas (ano 1000, 3000...).
  if (!isSaintDateInRange(rawDate)) {
    res.status(400).json({ error: "Escolha uma data de até 1 ano antes ou depois de hoje." });
    return;
  }

  try {
    const liturgy = await getLiturgyForDate(rawDate);
    if (!liturgy) {
      res.status(503).json({
        error: "As leituras oficiais deste dia estão indisponíveis no momento. Tente novamente em instantes ou consulte a Liturgia Diária da CNBB.",
        cnbbUrl: LITURGIA_CNBB_URL,
      });
      return;
    }
    res.json(liturgy);
  } catch (error) {
    console.error("[Liturgia] erro inesperado:", error);
    res.status(503).json({
      error: "As leituras oficiais estão indisponíveis no momento. Consulte a Liturgia Diária da CNBB.",
      cnbbUrl: LITURGIA_CNBB_URL,
    });
  }
});

// Pré-carrega a liturgia de hoje e dos próximos 6 dias (chamado pelo cron da Vercel).
app.get("/api/cron/liturgia", async (req, res) => {
  const secret = process.env.CRON_SECRET?.trim();
  const received = Buffer.from(typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "");
  const expected = Buffer.from(`Bearer ${secret || ""}`);
  if (!secret || received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
    res.status(401).json({ success: false, error: "Acesso não autorizado." });
    return;
  }
  const results: Record<string, string> = {};
  for (let i = 0; i < 7; i++) {
    const key = brazilDateKey(i);
    try {
      results[key] = (await getLiturgyForDate(key)) ? "ok" : "indisponivel";
    } catch {
      results[key] = "erro";
    }
  }
  res.json({ success: true, results });
});

// 4. Guia de Estudos e Perguntas Sugeridas do Catecismo / Bíblia
  





app.post("/api/estudo-sugestao", async (req, res) => {
  const rawTopic = req.body?.topic;

  if (typeof rawTopic !== "string") {
    res.status(400).json({
      error: "O tema do estudo deve ser informado como texto.",
    });
    return;
  }

  const topicStr = rawTopic
    .replace(/\0/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!topicStr) {
    res.status(400).json({
      error: "Informe um tema para gerar o guia de estudos.",
    });
    return;
  }

  if (topicStr.length < 2) {
    res.status(400).json({
      error: "O tema do estudo deve possuir pelo menos 2 caracteres.",
    });
    return;
  }

  if (topicStr.length > 120) {
    res.status(400).json({
      error: "O tema do estudo deve possuir no máximo 120 caracteres.",
    });
    return;
  }

  const cacheKey = `estudo-${topicStr.toLocaleLowerCase("pt-BR")}`;

  if (apiCache.has(cacheKey)) {
    console.log(
      `[Cache] Serving Guia de Estudos for key: ${cacheKey}`
    );

    res.json(apiCache.get(cacheKey));
    return;
  }

  try {
    const prompt = `Gere um guia de estudo católico sobre o tema: "${topicStr}".

Retorne em formato JSON contendo os seguintes campos exatamente:
{
  "introducao": "Uma introdução sólida de 1 parágrafo com as visões católicas tradicionais.",
  "pontosChave": [
    "Ponto importante 1 com explicação curta",
    "Ponto importante 2 com explicação curta",
    "Ponto importante 3 com explicação curta"
  ],
  "referenciasCatecismo": [
    "Parágrafo CIC XXX: descrição curta",
    "Parágrafo CIC YYY: descrição curta"
  ],
  "referenciasBiblicas": [
    "Livro Cap:Vers: descrição curta",
    "Livro Cap:Vers: descrição curta"
  ],
  "perguntasReflexao": [
    "Pergunta 1 para meditação pessoal",
    "Pergunta 2 para meditação pessoal"
  ]
}

Gere um JSON puro e válido.`;

    const response = await geminiGenerate(prompt, { responseMimeType: "application/json" }, "json");

    const contentText = response.text || "{}";
    const data = JSON.parse(contentText.trim());

    if (
      !data ||
      typeof data.introducao !== "string" ||
      !Array.isArray(data.pontosChave) ||
      !Array.isArray(data.referenciasCatecismo) ||
      !Array.isArray(data.referenciasBiblicas) ||
      !Array.isArray(data.perguntasReflexao)
    ) {
      throw new Error(
        "A inteligência artificial devolveu um guia de estudos incompleto."
      );
    }

    apiCache.set(cacheKey, data);
    res.json(data);
  } catch (error: unknown) {
    console.error(
      "Erro ao gerar guia de estudo, usando fallback:",
      error
    );

    // A reserva não fica guardada: na próxima vez tenta de novo o guia completo.
    const fallbackData = getFallbackEstudo(topicStr);
    res.json(fallbackData);
  }
});







// Salva um novo artigo como rascunho no Firestore.
app.post(
  "/api/admin/blog",
  requireAdmin,
  async (req, res) => {
    try {
      const title =
        typeof req.body?.title === "string"
          ? req.body.title
              .replace(/\0/g, "")
              .replace(/\s+/g, " ")
              .trim()
          : "";

      const summary =
        typeof req.body?.summary === "string"
          ? req.body.summary
              .replace(/\0/g, "")
              .trim()
          : "";

      const content =
        typeof req.body?.content === "string"
          ? req.body.content
              .replace(/\0/g, "")
              .trim()
          : "";

      if (title.length < 3) {
        res.status(400).json({
          error:
            "O título do artigo deve possuir pelo menos 3 caracteres.",
        });
        return;
      }

      if (title.length > 150) {
        res.status(400).json({
          error:
            "O título do artigo deve possuir no máximo 150 caracteres.",
        });
        return;
      }

      if (summary.length < 10) {
        res.status(400).json({
          error:
            "O resumo do artigo deve possuir pelo menos 10 caracteres.",
        });
        return;
      }

      if (summary.length > 500) {
        res.status(400).json({
          error:
            "O resumo do artigo deve possuir no máximo 500 caracteres.",
        });
        return;
      }

      if (content.length < 50) {
        res.status(400).json({
          error:
            "O conteúdo do artigo deve possuir pelo menos 50 caracteres.",
        });
        return;
      }

      const category = normalizeBlogCategory(
        req.body?.category
      );

      const requestedSlug =
        typeof req.body?.slug === "string"
          ? req.body.slug.trim()
          : "";

      const slug = createBlogSlug(
        requestedSlug || title
      );

      const db = getAdminDb();

      const existingSlugSnapshot = await db
        .collection("blog_posts")
        .where("slug", "==", slug)
        .limit(1)
        .get();

      if (!existingSlugSnapshot.empty) {
        res.status(409).json({
          error:
            "Já existe um artigo com esse endereço de publicação.",
        });
        return;
      }

      const now =
        admin.firestore.FieldValue.serverTimestamp();

      const articleData = {
        title,
        slug,
        category,
        summary,
        content,

        readTime:
          typeof req.body?.readTime === "string" &&
          req.body.readTime.trim()
            ? req.body.readTime.trim()
            : "5 min de leitura",

        author:
          typeof req.body?.author === "string" &&
          req.body.author.trim()
            ? req.body.author.trim()
            : "Irmão Teófilo",

        date:
          typeof req.body?.date === "string"
            ? req.body.date.trim()
            : new Date().toLocaleDateString(
                "pt-BR",
                {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                }
              ),

        imageUrl:
          typeof req.body?.imageUrl === "string"
            ? req.body.imageUrl.trim()
            : "",

        imageSuggestions:
          typeof req.body?.imageSuggestions ===
          "string"
            ? req.body.imageSuggestions.trim()
            : "",

        metaDescription:
          typeof req.body?.metaDescription ===
          "string"
            ? req.body.metaDescription.trim()
            : summary.slice(0, 160),

        primaryKeyword:
          typeof req.body?.primaryKeyword ===
          "string"
            ? req.body.primaryKeyword.trim()
            : "",

        secondaryKeywords: Array.isArray(
          req.body?.secondaryKeywords
        )
          ? req.body.secondaryKeywords
              .filter(
                (
                  keyword: unknown
                ): keyword is string =>
                  typeof keyword === "string"
              )
              .map((keyword: string) =>
                keyword.trim()
              )
              .filter(Boolean)
              .slice(0, 20)
          : [],

        faq: Array.isArray(req.body?.faq)
          ? req.body.faq
              .filter(
                (item: unknown) =>
                  typeof item === "object" &&
                  item !== null &&
                  typeof (
                    item as {
                      question?: unknown;
                    }
                  ).question === "string" &&
                  typeof (
                    item as {
                      answer?: unknown;
                    }
                  ).answer === "string"
              )
              .map(
                (item: {
                  question: string;
                  answer: string;
                }) => ({
                  question:
                    item.question.trim(),
                  answer: item.answer.trim(),
                })
              )
              .filter(
                (
                  item: {
                    question: string;
                    answer: string;
                  }
                ) =>
                  item.question.length > 0 &&
                  item.answer.length > 0
              )
              .slice(0, 20)
          : [],

        schemaMarkup:
          typeof req.body?.schemaMarkup ===
          "string"
            ? req.body.schemaMarkup.trim()
            : "",

        seoScore:
          typeof req.body?.seoScore ===
            "object" &&
          req.body.seoScore !== null
            ? req.body.seoScore
            : null,

        status: "draft" as BlogPostStatus,
        isPublished: false,

        createdBy: res.locals.adminUid,
        approvedBy: null,
        rejectedBy: null,

        rejectionReason: null,

        createdAt: now,
        updatedAt: now,

        publishedAt: null,
        approvedAt: null,
        rejectedAt: null,
      };

      const articleRef = await db
        .collection("blog_posts")
        .add(articleData);

      const createdArticleDoc =
        await articleRef.get();

      const createdArticle =
        serializeBlogPost(
          createdArticleDoc.id,
          createdArticleDoc.data() || {}
        );

      await db
        .collection("admin_logs")
        .add({
          type: "blog_draft_created",
          adminUid: res.locals.adminUid,
          articleId: articleRef.id,
          articleTitle: title,
          createdAt:
            admin.firestore.FieldValue.serverTimestamp(),
        });

      res.status(201).json({
        success: true,
        article: createdArticle,
      });
    } catch (error: any) {
      console.error(
        "Erro ao salvar rascunho do Blog:",
        error
      );

      res.status(500).json({
        error:
          "Não foi possível salvar o artigo no Blog.",
        requestId: res.locals.requestId,
      });
    }
  







  }
);


// Lista todos os artigos para o painel administrativo.
app.get(
  "/api/admin/blog",
  requireAdmin,
  async (req, res) => {
    try {
      const requestedStatus =
        typeof req.query.status === "string"
          ? req.query.status.trim()
          : "";

      const validStatuses: BlogPostStatus[] = [
        "draft",
        "pending",
        "published",
        "rejected",
        "archived",
      ];

      if (
        requestedStatus &&
        !validStatuses.includes(
          requestedStatus as BlogPostStatus
        )
      ) {
        res.status(400).json({
          error: "Status de artigo inválido.",
        });
        return;
      }

      const db = getAdminDb();

      let query:
        | FirebaseFirestore.CollectionReference
        | FirebaseFirestore.Query = db.collection(
          "blog_posts"
        );

      if (requestedStatus) {
        query = query.where(
          "status",
          "==",
          requestedStatus
        );
      }

      const articlesSnapshot = await query
        .orderBy("createdAt", "desc")
        .limit(200)
        .get();

      const articles = articlesSnapshot.docs.map(
        (articleDoc) =>
          serializeBlogPost(
            articleDoc.id,
            articleDoc.data()
          )
      );

      res.json({
        success: true,
        articles,
        total: articles.length,
      });
    } catch (error: any) {
      console.error(
        "Erro ao listar artigos do Blog:",
        error
      );

      const isMissingIndex =
        error?.code === 9 ||
        error?.code === "failed-precondition";

      res.status(500).json({
        error: isMissingIndex
          ? "O Firestore precisa de um índice para filtrar os artigos por status."
          : "Não foi possível carregar os artigos do Blog.",
        requestId: res.locals.requestId,
      });
    }
  







  
  }
);


// Altera o status de um artigo pelo painel administrativo.
app.patch(
  "/api/admin/blog/:id/status",
  requireAdmin,
  async (req, res) => {
    try {
      const articleId = String(
        req.params.id || ""
      ).trim();

      if (!articleId) {
        res.status(400).json({
          error:
            "O identificador do artigo não foi informado.",
        });
        return;
      }

      const requestedStatus =
        typeof req.body?.status === "string"
          ? req.body.status.trim()
          : "";

      const validStatuses: BlogPostStatus[] = [
        "draft",
        "pending",
        "published",
        "rejected",
        "archived",
      ];

      if (
        !validStatuses.includes(
          requestedStatus as BlogPostStatus
        )
      ) {
        res.status(400).json({
          error: "Status de artigo inválido.",
        });
        return;
      }

      const status =
        requestedStatus as BlogPostStatus;

      const rejectionReason =
        typeof req.body?.rejectionReason ===
        "string"
          ? req.body.rejectionReason
              .replace(/\0/g, "")
              .trim()
              .slice(0, 1000)
          : "";

      if (
        status === "rejected" &&
        rejectionReason.length < 3
      ) {
        res.status(400).json({
          error:
            "Informe o motivo da rejeição do artigo.",
        });
        return;
      }

      const db = getAdminDb();

      const articleRef = db
        .collection("blog_posts")
        .doc(articleId);

      const articleDoc = await articleRef.get();

      if (!articleDoc.exists) {
        res.status(404).json({
          error: "Artigo não encontrado.",
        });
        return;
      }

      const now =
        admin.firestore.FieldValue.serverTimestamp();

      const updates: Record<string, unknown> = {
        status,
        isPublished: status === "published",
        updatedAt: now,
      };

      if (status === "published") {
        updates.approvedBy =
          res.locals.adminUid;
        updates.approvedAt = now;

        updates.publishedAt = now;

        updates.rejectedBy = null;
        updates.rejectedAt = null;
        updates.rejectionReason = null;
      }

      if (status === "rejected") {
        updates.rejectedBy =
          res.locals.adminUid;
        updates.rejectedAt = now;
        updates.rejectionReason =
          rejectionReason;

        updates.approvedBy = null;
        updates.approvedAt = null;
        updates.publishedAt = null;
      }

      if (
        status === "draft" ||
        status === "pending"
      ) {
        updates.approvedBy = null;
        updates.approvedAt = null;

        updates.rejectedBy = null;
        updates.rejectedAt = null;
        updates.rejectionReason = null;

        updates.publishedAt = null;
      }

      if (status === "archived") {
        updates.publishedAt = null;
      }

      // Voltar a publicar desfaz um redirecionamento antigo de duplicado.
      if (status === "published") {
        updates.redirectTo = admin.firestore.FieldValue.delete();
        updates.archivedReason = admin.firestore.FieldValue.delete();
      }

      await articleRef.update(updates);
      publishedArticlesCache = null;

      const updatedArticleDoc =
        await articleRef.get();

      const updatedArticle =
        serializeBlogPost(
          updatedArticleDoc.id,
          updatedArticleDoc.data() || {}
        );

      await db
        .collection("admin_logs")
        .add({
          type: "blog_status_changed",
          adminUid: res.locals.adminUid,
          articleId,
          articleTitle:
            typeof updatedArticle.title ===
            "string"
              ? updatedArticle.title
              : "",
          status,
          rejectionReason:
            status === "rejected"
              ? rejectionReason
              : null,
          createdAt:
            admin.firestore.FieldValue.serverTimestamp(),
        });

      res.json({
        success: true,
        article: updatedArticle,
      });
    } catch (error: any) {
      console.error(
        "Erro ao alterar status do artigo:",
        error
      );

      res.status(500).json({
        error:
          "Não foi possível alterar o status do artigo.",
        requestId: res.locals.requestId,
      });
    }
  







  }
);


// Edita o conteúdo completo de um artigo existente.
app.put(
  "/api/admin/blog/:id",
  requireAdmin,
  async (req, res) => {
    try {
      const articleId = String(
        req.params.id || ""
      ).trim();

      if (!articleId) {
        res.status(400).json({
          error:
            "O identificador do artigo não foi informado.",
        });
        return;
      }

      const title =
        typeof req.body?.title === "string"
          ? req.body.title
              .replace(/\0/g, "")
              .replace(/\s+/g, " ")
              .trim()
          : "";

      const summary =
        typeof req.body?.summary === "string"
          ? req.body.summary
              .replace(/\0/g, "")
              .trim()
          : "";

      const content =
        typeof req.body?.content === "string"
          ? req.body.content
              .replace(/\0/g, "")
              .trim()
          : "";

      if (title.length < 3) {
        res.status(400).json({
          error:
            "O título do artigo deve possuir pelo menos 3 caracteres.",
        });
        return;
      }

      if (title.length > 150) {
        res.status(400).json({
          error:
            "O título do artigo deve possuir no máximo 150 caracteres.",
        });
        return;
      }

      if (summary.length < 10) {
        res.status(400).json({
          error:
            "O resumo do artigo deve possuir pelo menos 10 caracteres.",
        });
        return;
      }

      if (summary.length > 500) {
        res.status(400).json({
          error:
            "O resumo do artigo deve possuir no máximo 500 caracteres.",
        });
        return;
      }

      if (content.length < 50) {
        res.status(400).json({
          error:
            "O conteúdo do artigo deve possuir pelo menos 50 caracteres.",
        });
        return;
      }

      const category = normalizeBlogCategory(
        req.body?.category
      );

      const requestedSlug =
        typeof req.body?.slug === "string"
          ? req.body.slug.trim()
          : "";

      const slug = createBlogSlug(
        requestedSlug || title
      );

      const db = getAdminDb();

      const articleRef = db
        .collection("blog_posts")
        .doc(articleId);

      const currentArticleDoc =
        await articleRef.get();

      if (!currentArticleDoc.exists) {
        res.status(404).json({
          error: "Artigo não encontrado.",
        });
        return;
      }

      const duplicatedSlugSnapshot = await db
        .collection("blog_posts")
        .where("slug", "==", slug)
        .limit(2)
        .get();

      const duplicatedSlug =
        duplicatedSlugSnapshot.docs.some(
          (articleDoc) =>
            articleDoc.id !== articleId
        );

      if (duplicatedSlug) {
        res.status(409).json({
          error:
            "Já existe outro artigo com esse endereço de publicação.",
        });
        return;
      }

      const secondaryKeywords =
        Array.isArray(
          req.body?.secondaryKeywords
        )
          ? req.body.secondaryKeywords
              .filter(
                (
                  keyword: unknown
                ): keyword is string =>
                  typeof keyword === "string"
              )
              .map((keyword: string) =>
                keyword
                  .replace(/\0/g, "")
                  .trim()
              )
              .filter(Boolean)
              .slice(0, 20)
          : [];

      const faq = Array.isArray(req.body?.faq)
        ? req.body.faq
            .filter(
              (item: unknown) =>
                typeof item === "object" &&
                item !== null &&
                typeof (
                  item as {
                    question?: unknown;
                  }
                ).question === "string" &&
                typeof (
                  item as {
                    answer?: unknown;
                  }
                ).answer === "string"
            )
            .map(
              (item: {
                question: string;
                answer: string;
              }) => ({
                question: item.question
                  .replace(/\0/g, "")
                  .trim(),

                answer: item.answer
                  .replace(/\0/g, "")
                  .trim(),
              })
            )
            .filter(
              (item) =>
                item.question.length > 0 &&
                item.answer.length > 0
            )
            .slice(0, 20)
        : [];

      const updates = {
        title,
        slug,
        category,
        summary,
        content,

        readTime:
          typeof req.body?.readTime === "string" &&
          req.body.readTime.trim()
            ? req.body.readTime
                .replace(/\0/g, "")
                .trim()
            : "5 min de leitura",

        author:
          typeof req.body?.author === "string" &&
          req.body.author.trim()
            ? req.body.author
                .replace(/\0/g, "")
                .trim()
            : "Irmão Teófilo",

        date:
          typeof req.body?.date === "string"
            ? req.body.date
                .replace(/\0/g, "")
                .trim()
            : "",

        imageUrl:
          typeof req.body?.imageUrl === "string"
            ? req.body.imageUrl.trim()
            : "",

        imageSuggestions:
          typeof req.body?.imageSuggestions ===
          "string"
            ? req.body.imageSuggestions
                .replace(/\0/g, "")
                .trim()
            : "",

        metaDescription:
          typeof req.body?.metaDescription ===
          "string"
            ? req.body.metaDescription
                .replace(/\0/g, "")
                .trim()
                .slice(0, 320)
            : summary.slice(0, 160),

        primaryKeyword:
          typeof req.body?.primaryKeyword ===
          "string"
            ? req.body.primaryKeyword
                .replace(/\0/g, "")
                .trim()
            : "",

        secondaryKeywords,
        faq,

        schemaMarkup:
          typeof req.body?.schemaMarkup ===
          "string"
            ? req.body.schemaMarkup.trim()
            : "",

        seoScore:
          typeof req.body?.seoScore ===
            "object" &&
          req.body.seoScore !== null
            ? req.body.seoScore
            : null,

        updatedBy: res.locals.adminUid,

        updatedAt:
          admin.firestore.FieldValue.serverTimestamp(),
      };

      await articleRef.update(updates);

      const updatedArticleDoc =
        await articleRef.get();

      const updatedArticle =
        serializeBlogPost(
          updatedArticleDoc.id,
          updatedArticleDoc.data() || {}
        );

      await db
        .collection("admin_logs")
        .add({
          type: "blog_article_updated",
          adminUid: res.locals.adminUid,
          articleId,
          articleTitle: title,
          createdAt:
            admin.firestore.FieldValue.serverTimestamp(),
        });

      res.json({
        success: true,
        article: updatedArticle,
      });
    } catch (error: any) {
      console.error(
        "Erro ao editar artigo do Blog:",
        error
      );

      res.status(500).json({
        error:
          "Não foi possível editar o artigo do Blog.",
        requestId: res.locals.requestId,
      });
    }
  }
);


// Lista somente os artigos publicados para o Blog público.








app.get("/api/blog", async (req, res) => {
  try {
    const category =
      typeof req.query.category === "string"
        ? req.query.category.trim()
        : "";

    if (
      category &&
      !isBlogCategory(category)
    ) {
      res.status(400).json({
        error: "Categoria de artigo inválida.",
      });
      return;
    }

    const articlesSnapshot = await getAdminDb()
      .collection("blog_posts")
      .limit(500)
      .get();

    const articles = articlesSnapshot.docs
      .map((articleDoc) => {
        const articleData = articleDoc.data();

        return {
          articleData,
          serializedArticle: serializeBlogPost(
            articleDoc.id,
            articleData
          ),
        };
      })
      .filter(({ articleData }) => {
        const isPublished =
          articleData.status === "published" &&
          articleData.isPublished === true;

        if (!isPublished) {
          return false;
        }

        if (
          category &&
          articleData.category !== category
        ) {
          return false;
        }

        return true;
      })
      .sort((firstArticle, secondArticle) => {
        const getPublishedTime = (
          articleData: Record<string, any>
        ): number => {
          if (
            typeof articleData.publishedAt?.toDate ===
            "function"
          ) {
            return articleData.publishedAt
              .toDate()
              .getTime();
          }

          if (
            typeof articleData.createdAt?.toDate ===
            "function"
          ) {
            return articleData.createdAt
              .toDate()
              .getTime();
          }

          if (typeof articleData.date === "string") {
            const parsedDate = new Date(
              articleData.date
            ).getTime();

            return Number.isNaN(parsedDate)
              ? 0
              : parsedDate;
          }

          return 0;
        };

        return (
          getPublishedTime(secondArticle.articleData) -
          getPublishedTime(firstArticle.articleData)
        );
      })
      .slice(0, 100)
      .map(({ serializedArticle }) => {
        // A lista não precisa do texto completo (fica bem mais leve no celular).
        if (req.query.full === "1") return serializedArticle;
        const { content: _content, schemaMarkup: _schema, seoScore: _score, ...lite } = serializedArticle as Record<string, unknown>;
        return lite;
      });

    res.set("Cache-Control", "public, max-age=0, s-maxage=300, stale-while-revalidate=600");
    res.json({
      success: true,
      articles,
      total: articles.length,
    });
  } catch (error) {
    console.error(
      "Erro ao carregar artigos públicos do Blog:",
      error
    );

    res.status(500).json({
      error:
        "Não foi possível carregar os artigos do Blog.",
      requestId: res.locals.requestId,
    });
  }
});









// Retorna um artigo público específico pelo slug.
app.get("/api/blog/:slug", async (req, res) => {
  try {
    const rawSlug = String(
      req.params.slug || ""
    ).trim();

    if (!rawSlug) {
      res.status(400).json({
        error:
          "O endereço do artigo não foi informado.",
      });
      return;
    }

    const slug = createBlogSlug(rawSlug);

    const articleSnapshot = await getAdminDb()
      .collection("blog_posts")
      .where("slug", "==", slug)
      .where("status", "==", "published")
      .where("isPublished", "==", true)
      .limit(1)
      .get();

    if (articleSnapshot.empty) {
      const redirectTo = await findArticleRedirect(slug);
      if (redirectTo) {
        res.json({ success: true, redirectTo });
        return;
      }
      res.status(404).json({
        error:
          "Artigo não encontrado ou não publicado.",
      });
      return;
    }

    const articleDoc =
      articleSnapshot.docs[0];

    const article = serializeBlogPost(
      articleDoc.id,
      articleDoc.data()
    );

    res.json({
      success: true,
      article,
    });
  } catch (error: any) {
    console.error(
      "Erro ao carregar artigo público:",
      error
    );

    const isMissingIndex =
      error?.code === 9 ||
      error?.code === "failed-precondition";

    res.status(500).json({
      error: isMissingIndex
        ? "O Firestore precisa de um índice para localizar o artigo publicado."
        : "Não foi possível carregar o artigo.",
      requestId: res.locals.requestId,
    });
  }
});








/** Se o artigo foi unido a outro (duplicado), devolve o endereço do artigo principal. */
async function findArticleRedirect(slug: string): Promise<string | null> {
  try {
    const snapshot = await getAdminDb().collection("blog_posts").where("slug", "==", slug).limit(1).get();
    const data: any = snapshot.empty ? null : snapshot.docs[0].data();
    const target = typeof data?.redirectTo === "string" ? data.redirectTo.trim() : "";
    return target && target !== slug ? target : null;
  } catch (error) {
    console.error("[Blog] falha ao procurar redirecionamento:", error);
    return null;
  }
}

/** Lista leve dos artigos publicados, guardada por 10 minutos (página inicial, /blog e sitemap). */
let publishedArticlesCache: { at: number; items: Array<{ slug: string; title: string; summary: string; category: string; imageUrl?: string; publishedMs: number; updatedMs: number }> } | null = null;

async function getPublishedArticlesLite(): Promise<NonNullable<typeof publishedArticlesCache>["items"]> {
  if (publishedArticlesCache && Date.now() - publishedArticlesCache.at < 10 * 60 * 1000) return publishedArticlesCache.items;
  const snapshot = await getAdminDb().collection("blog_posts").where("status", "==", "published").get();
  const items = snapshot.docs
    .map((doc) => doc.data() as any)
    .filter((a) => a.isPublished === true && typeof a.slug === "string" && a.slug.trim() && typeof a.title === "string")
    .map((a) => {
      const published = a.publishedAt?.toDate?.() || a.createdAt?.toDate?.() || null;
      const updated = a.updatedAt?.toDate?.() || published;
      return {
        slug: a.slug.trim(),
        title: a.title,
        summary: typeof a.summary === "string" ? a.summary : "",
        category: typeof a.category === "string" ? a.category : "",
        imageUrl: typeof a.imageUrl === "string" && /^https:\/\//.test(a.imageUrl) ? a.imageUrl : undefined,
        publishedMs: published ? published.getTime() : 0,
        updatedMs: updated ? updated.getTime() : 0,
      };
    })
    .sort((a, b) => b.publishedMs - a.publishedMs);
  publishedArticlesCache = { at: Date.now(), items };
  return items;
}

// Mostra (dryRun) ou une os artigos duplicados: os repetidos são arquivados e
// passam a redirecionar (301) para o artigo principal — o Google junta a força
// dos endereços em vez de punir conteúdo repetido.
app.post("/api/admin/blog/consolidate-duplicates", requireAdmin, async (req, res) => {
  try {
    const dryRun = req.body?.dryRun !== false;
    const db = getAdminDb();
    const snapshot = await db.collection("blog_posts").where("status", "==", "published").get();
    const articles = snapshot.docs
      .map((doc) => ({ doc, data: doc.data() as any }))
      .filter(({ data }) => data.isPublished === true && typeof data.slug === "string" && data.slug.trim())
      .map(({ doc, data }) => ({
        id: doc.id,
        slug: data.slug.trim(),
        title: String(data.title || ""),
        automationTopicKey: typeof data.automationTopicKey === "string" ? data.automationTopicKey : "",
        publishedMs: data.publishedAt?.toDate?.()?.getTime?.() || data.createdAt?.toDate?.()?.getTime?.() || 0,
      }));
    const groups = groupDuplicateArticles(articles);
    const archivedCount = groups.reduce((total, g) => total + g.duplicates.length, 0);

    if (!dryRun && archivedCount > 0) {
      const now = admin.firestore.FieldValue.serverTimestamp();
      const writes = groups.flatMap((g) => g.duplicates.map((d) => ({ id: d.id, redirectTo: g.keep.slug })));
      for (let start = 0; start < writes.length; start += 400) {
        const batch = db.batch();
        for (const w of writes.slice(start, start + 400)) {
          batch.update(db.collection("blog_posts").doc(w.id), {
            status: "archived",
            isPublished: false,
            redirectTo: w.redirectTo,
            archivedReason: "duplicate",
            publishedAt: null,
            updatedAt: now,
            updatedBy: res.locals.adminUid,
          });
        }
        await batch.commit();
      }
      // A data de atualização do artigo principal avisa o Google da mudança.
      for (const g of groups) {
        await db.collection("blog_posts").doc(g.keep.id).update({ updatedAt: now }).catch(() => undefined);
      }
      publishedArticlesCache = null;
      await db.collection("admin_logs").add({
        type: "blog_duplicates_consolidated",
        adminUid: res.locals.adminUid,
        archived: archivedCount,
        groups: groups.length,
        createdAt: now,
      });
    }

    res.json({
      success: true,
      dryRun,
      totalPublished: articles.length,
      archivedCount,
      groups: groups.map((g) => ({
        keep: { id: g.keep.id, slug: g.keep.slug, title: g.keep.title },
        duplicates: g.duplicates.map((d) => ({ id: d.id, slug: d.slug, title: d.title })),
      })),
    });
  } catch (error) {
    console.error("Erro ao unir artigos duplicados:", error);
    res.status(500).json({ error: "Não foi possível analisar os artigos duplicados.", requestId: res.locals.requestId });
  }
});

// 5. Blog Inteligente - Gerador de Artigos Otimizados para SEO

type GeneratedBlogArticle = {
  /** true quando a IA falhou e o texto é o modelo genérico de reserva. */
  isFallback?: boolean;
  id: string;
  title: string;
  category: BlogCategory;
  summary: string;
  content: string;
  readTime: string;
  author: string;
  date: string;
  imageUrl: string;
  slug: string;
  metaDescription: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  faq: Array<{
    question: string;
    answer: string;
  }>;
  schemaMarkup: string;
  imageSuggestions: string;
  /** Texto alternativo (alt) da capa, com a palavra-chave — SEO de imagens. */
  imageAlt: string;
  seoScore: {
    readability: string;
    seo: string;
    notes: string[];
  };
};

type AutomaticBlogTopic = {
  topic: string;
  category: BlogCategory;
};

const AUTOMATIC_BLOG_TOPICS: AutomaticBlogTopic[] = [
  {
    topic: "Como rezar o Santo Terço todos os dias",
    category: "Espiritualidade",
  },
  {
    topic: "O que é o estado de graça na doutrina católica",
    category: "Teologia",
  },
  {
    topic: "Como fazer uma boa confissão segundo a Igreja Católica",
    category: "Espiritualidade",
  },
  {
    topic: "O significado de cada parte da Santa Missa",
    category: "Liturgia",
  },
  {
    topic: "Como criar uma rotina diária de oração católica",
    category: "Espiritualidade",
  },
  {
    topic: "Quem foi São Bento e qual o significado de sua medalha",
    category: "Santos",
  },
  {
    topic: "Como ler e estudar a Bíblia sendo católico",
    category: "Teologia",
  },
  {
    topic: "O que são os sete sacramentos da Igreja Católica",
    category: "Teologia",
  },
  {
    topic: "Como rezar a novena corretamente",
    category: "Espiritualidade",
  },
  {
    topic: "O significado das cores litúrgicas da Igreja Católica",
    category: "Liturgia",
  },
  {
    topic: "A importância da adoração ao Santíssimo Sacramento",
    category: "Espiritualidade",
  },
  {
    topic: "Quem foi Santa Teresinha do Menino Jesus",
    category: "Santos",
  },
  {
    topic: "Como vencer as distrações durante a oração",
    category: "Espiritualidade",
  },
  {
    topic: "O que é a Liturgia das Horas e como começar",
    category: "Liturgia",
  },
  {
    topic: "O que a Igreja Católica ensina sobre os anjos da guarda",
    category: "Teologia",
  },
  {
    topic: "Como fazer a Lectio Divina passo a passo",
    category: "Espiritualidade",
  },
  {
    topic: "A devoção ao Sagrado Coração de Jesus",
    category: "Espiritualidade",
  },
  {
    topic: "Quem foi Santo Agostinho e quais são seus ensinamentos",
    category: "Santos",
  },
  {
    topic: "O que significa oferecer o sofrimento a Deus",
    category: "Espiritualidade",
  },
  {
    topic: "Como se preparar para receber a Sagrada Comunhão",
    category: "Liturgia",
  },
  {
    topic: "O que é pecado mortal e pecado venial",
    category: "Teologia",
  },
  {
    topic: "Como rezar pelos falecidos segundo a tradição católica",
    category: "Espiritualidade",
  },
  {
    topic: "Quem foi São José e por que ele é patrono da Igreja",
    category: "Santos",
  },
  {
    topic: "O que é o purgatório segundo a doutrina católica",
    category: "Teologia",
  },
  {
    topic: "Como santificar o trabalho e as tarefas diárias",
    category: "Espiritualidade",
  },
  {
    topic: "O significado do Advento para os católicos",
    category: "Liturgia",
  },
  {
    topic: "O significado da Quaresma e como vivê-la bem",
    category: "Liturgia",
  },
  {
    topic: "Como desenvolver a virtude da humildade",
    category: "Espiritualidade",
  },
  {
    topic: "O que é a comunhão dos santos",
    category: "Teologia",
  },
  {
    topic: "Como fortalecer a fé nos momentos difíceis",
    category: "Espiritualidade",
  },
  {
    topic: "Quem foi Padre Pio e quais são seus principais ensinamentos",
    category: "Santos",
  },
];

function getBrazilDateParts(date = new Date()): {
  dateKey: string;
  displayDate: string;
  dayIndex: number;
} {
  const formatter = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(date);

  const year =
    parts.find((part) => part.type === "year")?.value || "1970";

  const month =
    parts.find((part) => part.type === "month")?.value || "01";

  const day =
    parts.find((part) => part.type === "day")?.value || "01";

  const dateKey = `${year}-${month}-${day}`;

  const utcDay = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day)
  );

  const dayIndex = Math.floor(
    utcDay / (24 * 60 * 60 * 1000)
  );

  return {
    dateKey,
    dayIndex,
    displayDate: new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(date),
  };
}






function normalizeAutomaticBlogTopic(value: unknown): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function calculateAutomaticTopicSimilarity(
  firstValue: string,
  secondValue: string
): number {
  const firstWords = new Set(
    normalizeAutomaticBlogTopic(firstValue)
      .split(" ")
      .filter((word) => word.length >= 4)
  );

  const secondWords = new Set(
    normalizeAutomaticBlogTopic(secondValue)
      .split(" ")
      .filter((word) => word.length >= 4)
  );

  if (firstWords.size === 0 || secondWords.size === 0) {
    return 0;
  }

  let matchingWords = 0;

  for (const word of firstWords) {
    if (secondWords.has(word)) {
      matchingWords += 1;
    }
  }

  return matchingWords / Math.min(
    firstWords.size,
    secondWords.size
  );
}

/** Temas visuais das últimas capas publicadas (para não repetir composição). */
async function getRecentBlogCovers(limit = 12): Promise<string[]> {
  try {
    const snapshot = await getAdminDb().collection("blog_posts").orderBy("createdAt", "desc").limit(limit).get();
    return snapshot.docs
      .map((doc) => {
        const data: any = doc.data();
        return typeof data.imageSuggestions === "string" && data.imageSuggestions.trim()
          ? data.imageSuggestions
          : typeof data.title === "string"
            ? data.title
            : "";
      })
      .filter(Boolean);
  } catch (error) {
    console.error("[Blog] não foi possível ler as capas recentes:", error);
    return [];
  }
}

function buildBlogImageAlt(raw: unknown, title: string, primaryKeyword: string): string {
  const clean = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  const base = clean || `${title}${primaryKeyword && !title.toLocaleLowerCase("pt-BR").includes(primaryKeyword.toLocaleLowerCase("pt-BR")) ? ` — ${primaryKeyword}` : ""}`;
  return base.slice(0, 125);
}

function isBlogTopicTaken(
  candidate: string,
  publishedArticles: Array<{ title: string; slug: string; primaryKeyword: string; automationTopic: string }>
): boolean {
  const normalizedCandidate = normalizeAutomaticBlogTopic(candidate);
  if (!normalizedCandidate) return true;
  return publishedArticles.some((article) => {
    const normalizedArticle = normalizeAutomaticBlogTopic(
      [article.title, article.slug, article.primaryKeyword, article.automationTopic].join(" ")
    );
    if (!normalizedArticle) return false;
    return (
      normalizedArticle.includes(normalizedCandidate) ||
      normalizedCandidate.includes(normalizedArticle) ||
      calculateAutomaticTopicSimilarity(normalizedCandidate, normalizedArticle) >= 0.7
    );
  });
}

/** Pede à IA um tema novo (busca real no Google + calendário litúrgico), até 3 tentativas. */
async function proposeNewBlogTopic(
  publishedArticles: Array<{ title: string; slug: string; primaryKeyword: string; automationTopic: string }>
): Promise<AutomaticBlogTopic | null> {
  const { displayDate } = getBrazilDateParts();
  const existing = publishedArticles
    .map((a) => a.title || a.automationTopic)
    .filter(Boolean)
    .slice(0, 150);
  const rejected: string[] = [];
  const client = getGeminiClient();

  for (let attempt = 1; attempt <= 3; attempt++) {
    const prompt = `Você é editor de SEO de um site católico brasileiro (Manual Católico — Irmão Teófilo).
Hoje é ${displayDate}. Proponha UM tema novo de artigo que:
- responda a uma dúvida real que católicos brasileiros pesquisam no Google;
- de preferência esteja ligado ao que vem nas próximas semanas no calendário litúrgico (tempos litúrgicos, solenidades, festas de Nossa Senhora e dos santos);
- seja fiel à doutrina católica;
- NÃO repita nem se pareça com nenhum destes artigos já publicados:
${existing.map((t) => `  - ${t}`).join("\n") || "  (nenhum)"}
${rejected.length ? `- também NÃO use: ${rejected.join("; ")}` : ""}

Categorias possíveis: ${BLOG_CATEGORIES.join(", ")}.
Responda somente JSON: {"topic": "tema com a palavra-chave, até 120 caracteres", "category": "uma das categorias"}`;

    const response: any = await geminiGenerate(prompt, { responseMimeType: "application/json" }, "tema do blog");
    let parsed: any = null;
    try {
      parsed = JSON.parse(String(response.text || "{}").trim());
    } catch {
      parsed = null;
    }
    const topic = typeof parsed?.topic === "string" ? parsed.topic.replace(/\s+/g, " ").trim().slice(0, 150) : "";
    if (topic.length >= 8 && !isBlogTopicTaken(topic, publishedArticles)) {
      return { topic, category: normalizeBlogCategory(parsed?.category) };
    }
    if (topic) rejected.push(topic);
  }
  return null;
}

async function getAutomaticBlogTopic(): Promise<AutomaticBlogTopic | null> {
  const articlesSnapshot = await getAdminDb()
    .collection("blog_posts")
    .limit(500)
    .get();

  const publishedArticles = articlesSnapshot.docs
    .map((articleDoc) => articleDoc.data())
    .filter(
      (articleData) =>
        articleData.status === "published" &&
        articleData.isPublished === true
    )
    .map((articleData) => ({
      title:
        typeof articleData.title === "string"
          ? articleData.title
          : "",
      slug:
        typeof articleData.slug === "string"
          ? articleData.slug
          : "",
      primaryKeyword:
        typeof articleData.primaryKeyword === "string"
          ? articleData.primaryKeyword
          : "",
      automationTopic:
        typeof articleData.automationTopic === "string"
          ? articleData.automationTopic
          : "",
      createdAt:
        typeof articleData.createdAt?.toDate === "function"
          ? articleData.createdAt.toDate().getTime()
          : 0,
    }));

  const unusedTopics = AUTOMATIC_BLOG_TOPICS.filter(
    (candidateTopic) => {
      const normalizedCandidate =
        normalizeAutomaticBlogTopic(candidateTopic.topic);

      return !publishedArticles.some((article) => {
        const articleText = [
          article.title,
          article.slug,
          article.primaryKeyword,
          article.automationTopic,
        ].join(" ");

        const normalizedArticle =
          normalizeAutomaticBlogTopic(articleText);

        if (
          normalizedArticle.includes(normalizedCandidate) ||
          normalizedCandidate.includes(normalizedArticle)
        ) {
          return true;
        }

        return (
          calculateAutomaticTopicSimilarity(
            candidateTopic.topic,
            articleText
          ) >= 0.7
        );
      });
    }
  );

  if (unusedTopics.length > 0) {
    return unusedTopics[
      Math.floor(Math.random() * unusedTopics.length)
    ];
  }

  // Lista fixa esgotada: a IA propõe um tema novo, pesquisado e ligado ao
  // calendário da Igreja, que ainda não exista no site.
  try {
    const proposed = await proposeNewBlogTopic(publishedArticles);
    if (proposed) return proposed;
  } catch (error) {
    console.error("[Blog] não foi possível propor tema novo:", error);
  }

  // Sem tema novo, não publica: repetir tema gera conteúdo duplicado e o Google pune.
  return null;
}









function normalizeGeneratedBlogArticle(
  data: any,
  topic: string,
  category: BlogCategory,
  articleDate: string
): GeneratedBlogArticle {
  const isNonEmptyString = (
    value: unknown
  ): value is string =>
    typeof value === "string" &&
    value.trim().length > 0;

  if (
    !data ||
    !isNonEmptyString(data.title) ||
    !isNonEmptyString(data.summary) ||
    !isNonEmptyString(data.content)
  ) {
    throw new Error(
      "A inteligência artificial devolveu um artigo incompleto."
    );
  }

  const title = data.title
    .replace(/\0/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);

  const summary = data.summary
    .replace(/\0/g, "")
    .trim()
    .slice(0, 500);

  const content = data.content
    .replace(/\0/g, "")
    .trim();

  if (title.length < 3) {
    throw new Error(
      "O artigo gerado possui um título inválido."
    );
  }

  if (summary.length < 10) {
    throw new Error(
      "O artigo gerado possui um resumo inválido."
    );
  }

  if (content.length < 500) {
    throw new Error(
      "O artigo gerado possui conteúdo insuficiente."
    );
  }

  const slug = createBlogSlug(
    isNonEmptyString(data.slug)
      ? data.slug
      : title
  );

  const secondaryKeywords = Array.isArray(
    data.secondaryKeywords
  )
    ? data.secondaryKeywords
        .filter(
          (keyword: unknown): keyword is string =>
            isNonEmptyString(keyword)
        )
        .map((keyword: string) =>
          keyword.replace(/\0/g, "").trim().slice(0, 100)
        )
        .slice(0, 10)
    : [];

  const faq = Array.isArray(data.faq)
    ? data.faq
        .filter(
          (
            item: unknown
          ): item is {
            question: string;
            answer: string;
          } =>
            typeof item === "object" &&
            item !== null &&
            isNonEmptyString(
              (item as { question?: unknown }).question
            ) &&
            isNonEmptyString(
              (item as { answer?: unknown }).answer
            )
        )
        .map((item) => ({
          question: item.question
            .replace(/\0/g, "")
            .trim()
            .slice(0, 300),
          answer: item.answer
            .replace(/\0/g, "")
            .trim()
            .slice(0, 1500),
        }))
        .slice(0, 10)
    : [];

  const seoNotes =
    Array.isArray(data?.seoScore?.notes)
      ? data.seoScore.notes
          .filter(
            (note: unknown): note is string =>
              isNonEmptyString(note)
          )
          .map((note: string) =>
            note.replace(/\0/g, "").trim().slice(0, 300)
          )
          .slice(0, 10)
      : [];

  const metaDescription =
    isNonEmptyString(data.metaDescription)
      ? data.metaDescription
          .replace(/\0/g, "")
          .trim()
          .slice(0, 160)
      : summary.slice(0, 160);

  const primaryKeyword =
    isNonEmptyString(data.primaryKeyword)
      ? data.primaryKeyword
          .replace(/\0/g, "")
          .trim()
          .slice(0, 100)
      : topic.slice(0, 100);

  const schemaMarkup =
    isNonEmptyString(data.schemaMarkup)
      ? data.schemaMarkup.trim()
      : JSON.stringify({
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: title,
          description: metaDescription,
          author: {
            "@type": "Person",
            name: "Irmão Teófilo",
          },
          datePublished: articleDate,
          publisher: {
            "@type": "Organization",
            name: "Manual Católico — Irmão Teófilo",
          },
        });

  return {
    id: slug,
    title,
    category,
    summary,
    content,
    readTime:
      isNonEmptyString(data.readTime)
        ? data.readTime.trim().slice(0, 50)
        : "7 min de leitura",
    author: "Irmão Teófilo",
    date: articleDate,
    

    imageUrl:
      isNonEmptyString(data.imageUrl)
        ? data.imageUrl.trim().slice(0, 1000)
        : "",



 slug,
    metaDescription,
    primaryKeyword,
    secondaryKeywords,
    faq,
    schemaMarkup,
    imageSuggestions:
      isNonEmptyString(data.imageSuggestions)
        ? data.imageSuggestions
            .replace(/\0/g, "")
            .trim()
            .slice(0, 1000)
        : `Imagem católica relacionada ao tema ${topic}.`,
    imageAlt: buildBlogImageAlt(data.imageAlt, title, primaryKeyword),
    seoScore: {
      readability:
        isNonEmptyString(data?.seoScore?.readability)
          ? data.seoScore.readability.trim()
          : "Boa",
      seo:
        isNonEmptyString(data?.seoScore?.seo)
          ? data.seoScore.seo.trim()
          : "Boa",
      notes: seoNotes,
    },
  };
}

async function generateOptimizedBlogArticle(
  rawTopic: unknown,
  rawCategory: unknown,
  options?: {
    bypassCache?: boolean;
    articleDate?: string;
    recentCovers?: string[];
  }
): Promise<GeneratedBlogArticle> {
  const topic =
    typeof rawTopic === "string"
      ? rawTopic
          .replace(/\0/g, "")
          .replace(/\s+/g, " ")
          .trim()
      : "";

  if (topic.length < 2 || topic.length > 150) {
    throw new Error(
      "O tema do artigo deve possuir entre 2 e 150 caracteres."
    );
  }

  const category = normalizeBlogCategory(rawCategory);

  const articleDate =
    options?.articleDate ||
    getBrazilDateParts().displayDate;

  const cacheKey = `article-${category
    .toLocaleLowerCase("pt-BR")}-${topic
    .toLocaleLowerCase("pt-BR")}`;

  if (
    options?.bypassCache !== true &&
    apiCache.has(cacheKey)
  ) {
    return apiCache.get(cacheKey);
  }

  try {
    const prompt = `Produza um artigo original de formação católica, em português do Brasil, sobre "${topic}", na categoria "${category}".

Objetivo principal:
Responder com profundidade a uma intenção real de pesquisa do Google e gerar tráfego orgânico útil e duradouro para o Manual Católico — Irmão Teófilo.

Requisitos obrigatórios:
- Fidelidade ao Magistério, à Sagrada Escritura e à Tradição da Igreja Católica.
- Não inventar citações, documentos, santos, fatos históricos ou números do Catecismo.
- Linguagem pastoral, clara, respeitosa e natural.
- Conteúdo original, sem copiar outros sites.
- Título claro e atraente, com a palavra-chave principal e no máximo 60 caracteres.
- Meta description entre 120 e 160 caracteres.
- Artigo com pelo menos 1.200 palavras.
- Introdução que responda rapidamente à busca do leitor.
- Títulos H2 e H3 em Markdown.
- Parágrafos curtos.
- Lista prática quando for apropriado.
- Conclusão espiritual útil.
- Entre 3 e 5 perguntas frequentes.
- Palavra-chave principal e palavras-chave secundárias relacionadas.
- Não mencionar inteligência artificial, Gemini ou processo automático no artigo.
- Não usar informações temporais falsas.
- Data do artigo: "${articleDate}".

Retorne somente JSON válido com esta estrutura:
{
  "id": "slug",
  "title": "Título",
  "category": "${category}",
  "summary": "Resumo",
  "content": "Conteúdo completo em Markdown",
  "readTime": "7 min de leitura",
    "author": "Irmão Teófilo",
  "date": "${articleDate}",
  "imageUrl": "",
  "slug": "slug",
  "metaDescription": "Descrição SEO",
  "primaryKeyword": "palavra-chave principal",
  "secondaryKeywords": ["palavra-chave 1", "palavra-chave 2"],
  "faq": [
    {
      "question": "Pergunta",
      "answer": "Resposta"
    }
  ],
  "schemaMarkup": "JSON-LD como texto",
  "imageSuggestions": "Descrição visual da capa: cena, personagens, símbolos católicos, ambiente e luz, ligada diretamente ao tema",
  "imageAlt": "Texto alternativo da capa (até 125 caracteres), descrevendo a imagem e contendo a palavra-chave principal",
  "seoScore": {
    "readability": "Excelente",
    "seo": "Excelente",
    "notes": ["Observação"]
  }
}`;

    const response = await geminiGenerate(prompt, { responseMimeType: "application/json" }, "artigo do blog");

    const parsedData = JSON.parse(
      (response.text || "{}").trim()
    );

        const normalizedArticle =
      normalizeGeneratedBlogArticle(
        parsedData,
        topic,
        category,
        articleDate
      );

    normalizedArticle.imageUrl =
      await generateAndStoreBlogCover(
        normalizedArticle,
        options?.recentCovers || []
      );

    apiCache.set(cacheKey, normalizedArticle);

    return normalizedArticle;
  } catch (error) {
    console.error(
      "Erro ao gerar artigo com Gemini; usando fallback:",
      error
    );

    const fallbackArticle = getFallbackArticle(
      topic,
      category
    );

        const normalizedFallback =
      normalizeGeneratedBlogArticle(
        fallbackArticle,
        topic,
        category,
        articleDate
      );

    normalizedFallback.isFallback = true;
    // Texto genérico de reserva: nunca vai para o cache nem é publicado sozinho.
    if (options?.bypassCache === true) return normalizedFallback;

    normalizedFallback.imageUrl =
      await generateAndStoreBlogCover(
        normalizedFallback,
        options?.recentCovers || []
      ).catch(() => "");

    return normalizedFallback;
  }
}

// Geração manual usada pelo Painel Administrativo.
app.post("/api/generate-article", requireAdmin, async (req, res) => {
  try {
    const article = await generateOptimizedBlogArticle(
      req.body?.topic,
      req.body?.category,
      { recentCovers: await getRecentBlogCovers() }
    );

    res.json(article);
  } catch (error) {
    res.status(400).json({
      error:
        error instanceof Error
          ? error.message
          : "Não foi possível gerar o artigo.",
      requestId: res.locals.requestId,
    });
  }
});

// Gera e publica automaticamente somente um artigo por dia.
app.get("/api/cron/blog-daily", async (req, res) => {
  const configuredCronSecret =
    process.env.CRON_SECRET?.trim();

  if (!configuredCronSecret) {
    console.error(
      "CRON_SECRET não configurado nas variáveis de ambiente."
    );

    res.status(503).json({
      success: false,
      error:
        "A automação diária do Blog ainda não está configurada.",
      requestId: res.locals.requestId,
    });
    return;
  }

  const authorization =
    typeof req.headers.authorization === "string"
      ? req.headers.authorization.trim()
      : "";

  const expectedAuthorization =
    `Bearer ${configuredCronSecret}`;

  const receivedBuffer = Buffer.from(authorization);
  const expectedBuffer = Buffer.from(expectedAuthorization);

  const authorizationIsValid =
    receivedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(
      receivedBuffer,
      expectedBuffer
    );

  if (!authorizationIsValid) {
    res.status(401).json({
      success: false,
      error: "Acesso não autorizado.",
      requestId: res.locals.requestId,
    });
    return;
  }

 const {
  dateKey,
  displayDate,
} = getBrazilDateParts();

  const automaticDocumentId = `automatic-${dateKey}`;
  const db = getAdminDb();

  const articleRef = db
    .collection("blog_posts")
    .doc(automaticDocumentId);

  const automationLogRef = db
    .collection("blog_automation_logs")
    .doc(dateKey);

  try {
    const existingArticle = await articleRef.get();

    if (existingArticle.exists) {
      res.status(200).json({
        success: true,
        skipped: true,
        reason: "article_already_published_today",
        dateKey,
        article: serializeBlogPost(
          existingArticle.id,
          existingArticle.data() || {}
        ),
      });
      return;
    }

    const selectedTopic =
  await getAutomaticBlogTopic();

    if (!selectedTopic) {
      await automationLogRef.set(
        { success: true, status: "skipped_no_new_topic", dateKey, updatedAt: admin.firestore.FieldValue.serverTimestamp() },
        { merge: true }
      );
      res.status(200).json({ success: true, skipped: true, reason: "no_new_topic", dateKey });
      return;
    }

    const generatedArticle =
      await generateOptimizedBlogArticle(
        selectedTopic.topic,
        selectedTopic.category,
        {
          bypassCache: true,
          articleDate: displayDate,
          recentCovers: await getRecentBlogCovers(),
        }
      );

    if (generatedArticle.isFallback) {
      throw new Error("A IA não conseguiu escrever o artigo hoje; o texto genérico de reserva não é publicado.");
    }

    const duplicatedSlugSnapshot = await db
      .collection("blog_posts")
      .where("slug", "==", generatedArticle.slug)
      .limit(1)
      .get();

    const finalSlug = duplicatedSlugSnapshot.empty
      ? generatedArticle.slug
      : `${generatedArticle.slug}-${dateKey}`;

    const now =
      admin.firestore.FieldValue.serverTimestamp();

    




const publishedArticleData = {
  title: generatedArticle.title,
  slug: finalSlug,
  category: generatedArticle.category,
  summary: generatedArticle.summary,
  content: generatedArticle.content,
  readTime: generatedArticle.readTime,
  author: generatedArticle.author,
  date: generatedArticle.date,
  imageUrl: generatedArticle.imageUrl,
  imageSuggestions:
    generatedArticle.imageSuggestions,
  imageAlt: generatedArticle.imageAlt,
  metaDescription:
    generatedArticle.metaDescription,
  primaryKeyword:
    generatedArticle.primaryKeyword,
  secondaryKeywords:
    generatedArticle.secondaryKeywords,
  faq: generatedArticle.faq,
  schemaMarkup:
    generatedArticle.schemaMarkup,
  seoScore: generatedArticle.seoScore,

  status: "published" as BlogPostStatus,
  isPublished: true,

  source: "automatic_daily_blog",
  automationDate: dateKey,
  automationTopic: selectedTopic.topic,
  automationTopicKey:
    normalizeAutomaticBlogTopic(
      selectedTopic.topic
    ),
  automationCategory:
    selectedTopic.category,

  createdBy: "system",
  approvedBy: "system",
  rejectedBy: null,
  rejectionReason: null,

  createdAt: now,
  updatedAt: now,
  publishedAt: now,
  approvedAt: now,
  rejectedAt: null,
};






    await db.runTransaction(async (transaction) => {
      const articleInsideTransaction =
        await transaction.get(articleRef);

      if (articleInsideTransaction.exists) {
        return;
      }

      transaction.create(
        articleRef,
        publishedArticleData
      );

      transaction.set(automationLogRef, {
        success: true,
        status: "published",
        dateKey,
        articleId: automaticDocumentId,
        articleSlug: finalSlug,
        articleTitle: generatedArticle.title,
        topic: selectedTopic.topic,
        category: selectedTopic.category,
        createdAt: now,
      });
    });

    publishedArticlesCache = null;

    const publishedArticleDoc =
      await articleRef.get();

    res.status(201).json({
      success: true,
      skipped: false,
      dateKey,
      article: serializeBlogPost(
        publishedArticleDoc.id,
        publishedArticleDoc.data() || {}
      ),
    });
  } catch (error) {
    console.error(
      "Erro na publicação automática diária do Blog:",
      error
    );

    try {
      await automationLogRef.set(
        {
          success: false,
          status: "failed",
          dateKey,
          error:
            error instanceof Error
              ? error.message
              : String(error),
          updatedAt:
            admin.firestore.FieldValue.serverTimestamp(),
        },
        {
          merge: true,
        }
      );
    } catch (logError) {
      console.error(
        "Erro ao salvar log da automação do Blog:",
        logError
      );
    }

    res.status(500).json({
      success: false,
      error:
        "Não foi possível gerar e publicar o artigo diário.",
      requestId: res.locals.requestId,
    });
  }
});








  

  // Vite setup for development and production static serving
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    // index: false → "/" passa pelo servidor e ganha título, dados estruturados e conteúdo.
    app.use(express.static(distPath, { index: false, maxAge: "1h" }));






app.get("/api/firestore-test", async (req, res) => {
  if (process.env.NODE_ENV === "production") {
    res.status(404).json({
      error: "Rota da API não encontrada.",
      requestId: res.locals.requestId,
    });
    return;
  }

  try {
    const db = getAdminDb();

    await db.collection("_connection_test").doc("status").set(
      {
        connected: true,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    res.json({
      status: "ok",
      message: "Firestore conectado com sucesso.",
    });
  } catch (error: any) {
    console.error("Erro no teste do Firestore:", error);

    res.status(500).json({
      status: "error",
      message: "Falha ao conectar com o Firestore.",
      error: error?.message || String(error),
    });
  }
});



// Bloqueia rotas de API inexistentes sem revelar informações do servidor.
app.use("/api", (req, res) => {
  res.status(404).json({
    error: "Rota da API não encontrada.",
    requestId: res.locals.requestId,
  });
});


// Cada página já chega ao Google com título, descrição, canonical e dados
// estruturados próprios (o app React completa o resto no navegador).
let indexHtmlTemplate: string | null = null;

/** Perguntas frequentes do artigo no formato que o Google entende (FAQPage). */
function buildFaqJsonLd(faq: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(faq)) return [];
  const items = faq
    .filter((item: any) => typeof item?.question === "string" && item.question.trim() && typeof item?.answer === "string" && item.answer.trim())
    .slice(0, 10)
    .map((item: any) => ({
      "@type": "Question",
      name: item.question.trim().slice(0, 300),
      acceptedAnswer: { "@type": "Answer", text: item.answer.trim().slice(0, 2000) },
    }));
  return items.length ? [{ "@type": "FAQPage", mainEntity: items }] : [];
}
function renderPageHtml(meta: Parameters<typeof renderSeoHtml>[1]): string {
  if (!indexHtmlTemplate) {
    // Na Vercel o modelo fica em server-build/ (assim o CDN não entrega "/" cru, sem SEO).
    const candidates = [path.join(process.cwd(), "server-build", "app.html"), path.join(distPath, "index.html")];
    const found = candidates.find((file) => fs.existsSync(file));
    indexHtmlTemplate = fs.readFileSync(found || candidates[1], "utf8");
  }
  return renderSeoHtml(indexHtmlTemplate, meta);
}

app.get("*", async (req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return next();
  }

  // Página pública de exclusão de conta (Google Play → Segurança dos dados): HTML simples, sem login.
  // Páginas simples para o Google Play (abrem sem depender do app): exclusão de conta e privacidade.
  const paginaSimples = ({ "/excluir-conta": "excluir-conta.html", "/politica-de-privacidade": "politica-de-privacidade.html" } as Record<string, string>)[
    req.path.replace(/\/+$/, "")
  ];
  if (paginaSimples) {
    const pronto = path.join(process.cwd(), "dist", paginaSimples);
    res.set("Cache-Control", "public, max-age=0, s-maxage=300");
    res.sendFile(fs.existsSync(pronto) ? pronto : path.join(process.cwd(), "public", paginaSimples));
    return;
  }

  // Arquivo que não existe (ex.: /imagem.png) não deve virar página do app.
  if (/\.[a-z0-9]{2,5}$/i.test(req.path)) {
    res.status(404).type("text/plain").send("Arquivo não encontrado.");
    return;
  }

  try {
    const path0 = req.path.replace(/\/+$/, "") || "/";
    const { tab, slug } = tabFromPath(path0);
    // Páginas HTML: o CDN guarda por pouco tempo e atualiza em segundo plano.
    res.set("Cache-Control", "public, max-age=0, s-maxage=300, stale-while-revalidate=3600");
    const breadcrumbHome: SsrLink = { href: "/", title: "Início" };

    const notFound = () => {
      res.set("Cache-Control", "no-store");
      res.status(404).send(renderPageHtml({
        ...PAGE_META["/404"],
        url: `${SITE_URL}${path0}`,
        noindex: true,
        bodyHtml: ssrShell({ heading: "Página não encontrada", intro: "O endereço acessado não existe. Veja as seções do Manual Católico:", breadcrumb: [breadcrumbHome] }),
      }));
    };

    // Página de cada oração
    if (tab === "oracoes" && slug) {
      const prayer = TRADITIONAL_PRAYERS.find((p) => p.id === slug);
      if (!prayer) return notFound();
      const url = `${SITE_URL}${prayerHref(prayer.id)}`;
      const description = `${prayer.title}: texto completo da oração católica${prayer.reflection ? ` — ${prayer.reflection}` : ""}`.slice(0, 300);
      const others = TRADITIONAL_PRAYERS.filter((p) => p.id !== prayer.id && p.category === prayer.category)
        .concat(TRADITIONAL_PRAYERS.filter((p) => p.id !== prayer.id && p.category !== prayer.category))
        .slice(0, 8)
        .map((p) => ({ href: prayerHref(p.id), title: p.title }));
      res.send(renderPageHtml({
        title: `${prayer.title} — Oração Católica Completa | Manual Católico`,
        description,
        url,
        type: "article",
        bodyHtml: ssrShell({
          heading: prayer.title,
          bodyHtml: prayerBodyHtml(prayer),
          links: others,
          linksTitle: "Outras orações",
          breadcrumb: [breadcrumbHome, { href: "/oracoes", title: "Orações" }, { href: prayerHref(prayer.id), title: prayer.title }],
        }),
        jsonLd: {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Article",
              headline: prayer.title,
              alternativeHeadline: prayer.latinTitle,
              description,
              articleBody: prayer.text,
              inLanguage: "pt-BR",
              mainEntityOfPage: url,
              author: { "@type": "Organization", name: SITE_NAME },
              publisher: { "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: `${SITE_URL}/images/icon-512.png` } },
              image: [OG_IMAGE],
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Início", item: `${SITE_URL}/` },
                { "@type": "ListItem", position: 2, name: "Orações", item: `${SITE_URL}/oracoes` },
                { "@type": "ListItem", position: 3, name: prayer.title, item: url },
              ],
            },
          ],
        },
      }));
      return;
    }

    if (tab === "blog" && slug) {
      const snapshot = await getAdminDb()
        .collection("blog_posts")
        .where("slug", "==", slug)
        .where("status", "==", "published")
        .where("isPublished", "==", true)
        .limit(1)
        .get();
      const article: any = snapshot.empty ? null : snapshot.docs[0].data();
      if (!article) {
        // Duplicado unido a outro artigo: redirecionamento permanente.
        const redirectTo = await findArticleRedirect(slug);
        if (redirectTo) {
          res.set("Cache-Control", "public, max-age=3600, s-maxage=86400");
          res.redirect(301, articleHref(redirectTo));
          return;
        }
        return notFound();
      }
      const url = `${SITE_URL}${ARTICLE_PREFIX}${encodeURIComponent(slug)}`;
      const description = String(article.metaDescription || article.summary || "").slice(0, 300);
      const published = article.publishedAt?.toDate?.()?.toISOString?.() || undefined;
      const modified = article.updatedAt?.toDate?.()?.toISOString?.() || published;
      const image = typeof article.imageUrl === "string" && /^https:\/\//.test(article.imageUrl) ? article.imageUrl : OG_IMAGE;
      let related: SsrLink[] = [];
      try {
        const all = await getPublishedArticlesLite();
        related = all
          .filter((a) => a.slug !== slug)
          .sort((a, b) => Number(b.category === article.category) - Number(a.category === article.category) || b.publishedMs - a.publishedMs)
          .slice(0, 6)
          .map((a) => ({ href: articleHref(a.slug), title: a.title }));
      } catch {
        related = [];
      }
      res.send(renderPageHtml({
        title: `${article.title} | ${SITE_NAME}`,
        description,
        url,
        image,
        type: "article",
        publishedTime: published,
        modifiedTime: modified,
        bodyHtml: ssrShell({
          heading: String(article.title || ""),
          intro: String(article.summary || ""),
          bodyHtml: articleBodyHtml(article),
          links: related,
          linksTitle: "Leia também",
          breadcrumb: [breadcrumbHome, { href: "/blog", title: "Artigos" }, { href: articleHref(slug), title: String(article.title || "") }],
        }),
        jsonLd: {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Article",
              headline: String(article.title || "").slice(0, 110),
              description,
              image: [image],
              datePublished: published,
              dateModified: modified,
              author: { "@type": "Person", name: article.author || "Irmão Teófilo", url: `${SITE_URL}/chat` },
              publisher: { "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: `${SITE_URL}/images/icon-512.png` } },
              mainEntityOfPage: url,
              articleSection: article.category || undefined,
              keywords: [article.primaryKeyword, ...(Array.isArray(article.secondaryKeywords) ? article.secondaryKeywords : [])].filter(Boolean).join(", ") || undefined,
              inLanguage: "pt-BR",
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Início", item: `${SITE_URL}/` },
                { "@type": "ListItem", position: 2, name: "Artigos", item: `${SITE_URL}/blog` },
                { "@type": "ListItem", position: 3, name: String(article.title || ""), item: url },
              ],
            },
            ...buildFaqJsonLd(article.faq),
          ],
        },
      }));
      return;
    }

    const meta = PAGE_META[path0];
    if (!meta || tab === "naoencontrado") {
      return notFound();
    }

    // Links internos que o Google segue a partir das páginas principais.
    let links: SsrLink[] = [];
    let linksTitle = "Veja também";
    const prayerLinks = TRADITIONAL_PRAYERS.map((p) => ({ href: prayerHref(p.id), title: p.title, description: p.category }));
    if (path0 === "/" || path0 === "/blog") {
      try {
        const all = await getPublishedArticlesLite();
        links = all.slice(0, path0 === "/" ? 12 : 100).map((a) => ({ href: articleHref(a.slug), title: a.title, description: a.summary.slice(0, 160) }));
        linksTitle = path0 === "/" ? "Artigos recentes" : "Todos os artigos";
      } catch (error) {
        console.error("[SEO] não foi possível listar artigos:", error);
      }
      if (path0 === "/") links = links.concat(prayerLinks.slice(0, 10));
    } else if (path0 === "/oracoes") {
      links = prayerLinks;
      linksTitle = "Orações";
    }

    const pageName = meta.title.split(" | ")[0].split(" — ")[0];
    res.send(renderPageHtml({
      ...meta,
      url: `${SITE_URL}${path0 === "/" ? "/" : path0}`,
      noindex: meta.noindex,
      bodyHtml: ssrShell({
        heading: path0 === "/" ? SITE_NAME : pageName,
        intro: meta.description,
        links,
        linksTitle,
        breadcrumb: path0 === "/" ? undefined : [breadcrumbHome, { href: path0, title: pageName }],
      }),
      jsonLd: path0 === "/"
        ? {
            "@context": "https://schema.org",
            "@graph": [
              { "@type": "WebSite", name: SITE_NAME, url: `${SITE_URL}/`, inLanguage: "pt-BR", publisher: { "@id": `${SITE_URL}/#organization` } },
              { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: SITE_NAME, url: `${SITE_URL}/`, logo: `${SITE_URL}/images/icon-512.png`, email: CONTACT_EMAIL },
            ],
          }
        : {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Início", item: `${SITE_URL}/` },
              { "@type": "ListItem", position: 2, name: pageName, item: `${SITE_URL}${path0}` },
            ],
          },
    }));
  } catch (error) {
    console.error("[SEO] falha ao montar a página, enviando o app padrão:", error);
    try {
      res.send(renderPageHtml({ ...PAGE_META["/"], url: `${SITE_URL}/` }));
    } catch {
      res.status(500).send("Erro ao carregar a página.");
    }
  }
});

    
  }
  applySecurityErrorHandler(app);

  // Na Vercel quem recebe as requisições é a função api/index.js; aqui só fora dela.
  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on port ${PORT}`);
    });
  }
}

startServer().catch((error) => {
  console.error("Falha ao iniciar o servidor:", error);
});

export default app;

