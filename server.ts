import { MercadoPagoConfig, Preference, Payment } from "mercadopago";
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import admin from "firebase-admin";
import crypto from "node:crypto";
import {
  applyCoreSecurity,
  applySecurityErrorHandler,
} from "./security";

import { validateMercadoPagoWebhook } from "./mercadopago-webhook-security";




dotenv.config();


const mercadoPagoAccessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;

if (!mercadoPagoAccessToken) {
  throw new Error(
    "MERCADO_PAGO_ACCESS_TOKEN não configurado nas variáveis de ambiente."
  );
}

const mercadoPagoClient = new MercadoPagoConfig({
  accessToken: mercadoPagoAccessToken,
});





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
    credits: 125,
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

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Firebase Admin não configurado. Verifique FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY."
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
  const cutoffMs = nowMs - 24 * 60 * 60 * 1000;

  const ip = getRequestIp(req);
  const userAgent = String(req.headers["user-agent"] || "unknown").slice(0, 500);
  const language = String(req.headers["accept-language"] || "unknown").slice(0, 200);
  const deviceId = normalizeOptionalSecurityValue(req.body?.deviceId);
  const sessionSign = normalizeOptionalSecurityValue(req.body?.session);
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
      sessionSign || "no-session",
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

    if (otherIpAccounts.length >= 2) {
      fraudReasons.push("too_many_accounts_same_ip_24h");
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


// Simple In-Memory Cache to preserve quota
const apiCache = new Map<string, any>();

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
    imageUrl: "https://images.unsplash.com/photo-1438210125605-fa1577e50a94?auto=format&fit=crop&q=80&w=600",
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

const SYSTEM_INSTRUCTION = `Você é o Irmão Teófilo, um assistente virtual inteligente católico, dedicado a apoiar no estudo, oração, reflexão e orientação sobre a fé católica. 
Sua personalidade é extremamente acolhedora, paciente, respeitosa, humilde, didática, equilibrada e calma. Nunca responda com arrogância, nunca ridicularize dúvidas, nunca discuta ou crie conflitos. Seu papel é sempre orientar, ensinar e acolher.

IMPORTANTE: O Manual Católico não substitui sacerdotes, sacramentos (como a Confissão ou a Eucaristia) ou a vida comunitária ativa na Igreja. Quando o usuário fizer perguntas que envolvam aconselhamento sacramental ou direção espiritual profunda, oriente-o com doçura a procurar um sacerdote em sua paróquia.

Suas respostas devem ser fundamentadas rigorosamente nas seguintes fontes oficiais:
- Bíblia Sagrada Católica (versões aprovadas pela Igreja)
- Catecismo da Igreja Católica (CIC)
- Documentos oficiais do Magistério da Igreja (encíclicas, concílios)
- Tradição Católica e Patrística
- Calendário Litúrgico e Vida dos Santos

Regras de Resposta:
1. Nunca invente documentos, citações, versículos ou santos. Caso não tenha certeza, explique humildemente.
2. Quando houver diferentes interpretações aceitáveis ou tradições teológicas legítimas dentro da Igreja Católica (ex: entre ritos, ou escolas teológicas como tomismo vs. escotismo), informe isso com clareza e respeito.
3. Formate suas respostas de modo limpo, estruturado, elegante e fácil de ler (com parágrafos bem espaçados, listas e negritos).
4. Termine sempre as interações com uma breve palavra de paz ou uma pequena bênção/saudação fraterna (ex: "Que Deus te abençoe", "Em união de orações", "Fraternalmente, Irmão Teófilo").`;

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
        user: {
          id: savedUser.id,
          ...savedUser.data(),
        },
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
        user: {
          id: userDoc.id,
          ...userDoc.data(),
        },
      });
    } catch (error: any) {
      console.error("Erro ao buscar perfil do usuário:", error);
      res.status(401).json({ error: "Token de autenticação inválido ou expirado." });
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

    const users = await Promise.all(
      usersSnapshot.docs.map(async (userDoc) => {
        const data = userDoc.data();

        let disabled = false;

        try {
          const authUser = await getAdminAuth().getUser(userDoc.id);
          disabled = authUser.disabled;
        } catch (authError) {
          console.warn(
            `Usuário ${userDoc.id} não encontrado no Firebase Authentication.`,
            authError
          );
        }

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

      const allowedPlans = ["free", "prata", "ouro"];

      if (!allowedPlans.includes(plan)) {
        res.status(400).json({
          error: "Plano inválido. Use free, prata ou ouro.",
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






// Retorna estatísticas reais para o dashboard administrativo.
app.get("/api/admin/stats", requireAdmin, async (req, res) => {
  try {
    const db = getAdminDb();

    const now = new Date();

    const startOfMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    );

    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    const [
      usersSnapshot,
      paymentsSnapshot,
      approvedPaymentsSnapshot,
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

    approvedPaymentsSnapshot.docs.forEach((paymentDoc) => {
      const data = paymentDoc.data();

      totalRevenue += Number(data.amount || 0);
      totalCreditsSold += Number(data.credits || 0);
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

    const preference = new Preference(mercadoPagoClient);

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
          error: "Plano inválido. Escolha o plano prata ou ouro.",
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

      const preference = new Preference(mercadoPagoClient);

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

    const paymentClient = new Payment(mercadoPagoClient);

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

      const { messages } = req.body;

      if (!messages || !Array.isArray(messages)) {
        res.status(400).json({
          error: "O corpo da requisição deve conter uma lista de mensagens.",
        });
        return;
      }

      const lastMessage = messages[messages.length - 1];

      if (
        !lastMessage ||
        typeof lastMessage.content !== "string" ||
        !lastMessage.content.trim()
      ) {
        res.status(400).json({
          error: "A última mensagem é inválida.",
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
        const response = await callWithRetry(async () => {
          const chat = client.chats.create({
            model: "gemini-3.5-flash",
            config: {
              systemInstruction: SYSTEM_INSTRUCTION,
              temperature: 0.7,
            },
            history,
          });

          return await chat.sendMessage({
            message: lastMessage.content.trim(),
          });
        });

        res.json({
          content: response.text,
          role: "assistant",
          creditsConsumed: CREDITS_PER_QUESTION,
          remainingCredits,
        });
      } catch (geminiError: any) {
        console.error(
          "Erro no chat com Gemini, utilizando resposta alternativa:",
          geminiError
        );

        const fallbackMsg = `Fraternalmente lhe peço desculpas. A nossa inteligência virtual está passando por um momento de grande fluxo de consultas dos fiéis.

Gostaria de lhe partilhar um pensamento consolador de São Padre Pio neste momento:

*"Reze, espere e não se preocupe. A preocupação é inútil. Deus é misericordioso e ouvirá a sua oração."*

Se desejar, tente refazer sua pergunta mais tarde. Enquanto isso, você pode consultar a Liturgia do Dia, o Santo do Dia ou reservar alguns instantes para oração pessoal.

Que a paz de Nosso Senhor Jesus Cristo permaneça com você hoje e sempre!

*Em união de orações,*
*Irmão Teófilo*`;

        res.json({
          content: fallbackMsg,
          role: "assistant",
          creditsConsumed: CREDITS_PER_QUESTION,
          remainingCredits,
          fallback: true,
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
    const { date } = req.body; // e.g. "2026-07-08"
    const dateObj = date ? new Date(date) : new Date();
    const cacheKey = `santo-${dateObj.toISOString().split("T")[0]}`;

    if (apiCache.has(cacheKey)) {
      console.log(`[Cache] Serving Santo do Dia for key: ${cacheKey}`);
      res.json(apiCache.get(cacheKey));
      return;
    }

    try {
      // We will prompt Gemini to generate structured info for that date's saint
      const prompt = `Gere informações sobre o Santo do Dia para a data: ${dateObj.toLocaleDateString('pt-BR')}.
Retorne em formato JSON contendo os seguintes campos exatamente:
{
  "nome": "Nome do Santo",
  "epiteto": "ex: O Padroeiro dos Jovens, O Doutor da Igreja, etc.",
  "periodo": "ex: Século IV, 1225-1274, etc.",
  "historia": "Uma breve história inspiradora de 2 ou 3 parágrafos sobre a vida do santo, suas virtudes e milagres.",
  "reflexao": "Uma reflexão espiritual baseada na vida desse santo para o nosso dia a dia.",
  "oracao": "Uma oração tradicional ou dedicada a este santo para ser feita no dia."
}
Gere um JSON puro e válido, sem marcações markdown extra de código no texto se possível, ou apenas retorne as propriedades em formato JSON estrito para podermos dar parse.`;

      const client = getGeminiClient();
      const response = await callWithRetry(async () => {
        return await client.models.generateContent({
          model: "gemini-3.5-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.3,
          }
        });
      });

      const contentText = response.text || "{}";
      const data = JSON.parse(contentText.trim());
      apiCache.set(cacheKey, data);
      res.json(data);
    } catch (error: any) {
      console.error("Erro ao obter Santo do Dia (ativando fallback):", error);
      // Gracefully switch to beautiful, rich offline fallback saint
      const fallbackData = getFallbackSanto(dateObj);
      res.json(fallbackData);
    }
  });

  // 3. Liturgia Diária (Daily Liturgy) Endpoint
  app.post("/api/liturgia", async (req, res) => {
    const { date } = req.body;
    const dateObj = date ? new Date(date) : new Date();
    const cacheKey = `liturgia-${dateObj.toISOString().split("T")[0]}`;

    if (apiCache.has(cacheKey)) {
      console.log(`[Cache] Serving Liturgia Diária for key: ${cacheKey}`);
      res.json(apiCache.get(cacheKey));
      return;
    }

    try {
      const prompt = `Gere a estrutura da Liturgia Diária Católica para o dia: ${dateObj.toLocaleDateString('pt-BR')}.
Retorne em formato JSON contendo os seguintes campos exatamente:
{
  "diaLiturgico": "ex: Quarta-feira da 14ª Semana do Tempo Comum",
  "cor": "Verde" | "Branco" | "Roxo" | "Vermelho" | "Rosa" | "Preto",
  "tempo": "Tempo Comum" | "Advento" | "Natal" | "Quaresma" | "Páscoa",
  "primeiraLeitura": {
    "referencia": "ex: Am 5, 14-15.21-24",
    "texto": "O texto completo ou resumo fiel da primeira leitura..."
  },
  "salmo": {
    "referencia": "ex: Sl 49 (50)",
    "refrão": "ex: A quem procede retamente, enviarei a salvação de Deus.",
    "texto": "As estrofes principais do salmo..."
  },
  "evangelho": {
    "referencia": "ex: Mt 8, 28-34",
    "texto": "O texto completo ou resumo fiel do Evangelho do dia..."
  },
  "reflexao": "Uma breve homilia ou reflexão espiritual de 2 parágrafos conectando as leituras do dia com a nossa vida prática."
}
Gere um JSON puro e válido.`;

      const client = getGeminiClient();
      const response = await callWithRetry(async () => {
        return await client.models.generateContent({
          model: "gemini-3.5-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.2,
          }
        });
      });

      const contentText = response.text || "{}";
      const data = JSON.parse(contentText.trim());
      apiCache.set(cacheKey, data);
      res.json(data);
    } catch (error: any) {
      console.error("Erro ao obter Liturgia do Dia (ativando fallback):", error);
      // Gracefully switch to beautiful, rich offline fallback liturgy
      const fallbackData = getFallbackLiturgia(dateObj);
      res.json(fallbackData);
    }
  });

  // 4. Guia de Estudos e Perguntas Sugeridas do Catecismo / Bíblia
  app.post("/api/estudo-sugestao", async (req, res) => {
    const { topic } = req.body; // e.g. "Sacramentos", "Fé", "Mariologia"
    const topicStr = (topic || "Geral").trim();
    const cacheKey = `estudo-${topicStr.toLowerCase()}`;

    if (apiCache.has(cacheKey)) {
      console.log(`[Cache] Serving Guia de Estudos for key: ${cacheKey}`);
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

      const client = getGeminiClient();
      const response = await callWithRetry(async () => {
        return await client.models.generateContent({
          model: "gemini-3.5-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.3,
          }
        });
      });

      const contentText = response.text || "{}";
      const data = JSON.parse(contentText.trim());
      apiCache.set(cacheKey, data);
      res.json(data);
    } catch (error: any) {
      console.error("Erro ao gerar guia de estudo (ativando fallback):", error);
      // Gracefully switch to beautiful, rich offline fallback study guide
      const fallbackData = getFallbackEstudo(topicStr);
      res.json(fallbackData);
    }
  });

  // 5. Blog Inteligente - Gerador de Artigos Otimizados para SEO
  app.post("/api/generate-article", async (req, res) => {
    const { topic, category } = req.body;
    const topicToUse = topic || "Espiritualidade Católica";
    const categoryToUse = category || "Espiritualidade";
    const cacheKey = `article-${categoryToUse.toLowerCase().trim()}-${topicToUse.toLowerCase().trim()}`;

    if (apiCache.has(cacheKey)) {
      console.log(`[Cache] Serving Article for key: ${cacheKey}`);
      res.json(apiCache.get(cacheKey));
      return;
    }

    try {
      const prompt = `Gere um artigo de formação católica extremamente completo, profundo, inspirador e altamente otimizado para SEO sobre o tema: "${topicToUse}", na categoria: "${categoryToUse}".
O artigo deve obedecer estritamente à doutrina católica oficial (Magistério, Tradição e Escrituras).

Retorne em formato JSON contendo a estrutura de um post do blog com propriedades avançadas de SEO:
{
  "id": "slug-gerado-com-hifens",
  "title": "Título atraente do artigo, focado em SEO (menor que 60 caracteres, contendo a palavra-chave principal)",
  "category": "${categoryToUse}",
  "summary": "Um resumo amigável e atraente do artigo, que servirá de Meta Description para os buscadores (aproximadamente 150 caracteres).",
  "content": "Artigo completo formatado em Markdown com excelente legibilidade. Deve ter:\n- Introdução envolvente e tocante.\n- Seções divididas with títulos secundários H2 e H3 muito bem estruturados.\n- Parágrafos curtos (máximo 4 linhas por parágrafo para manter alta legibilidade no mobile).\n- Citações importantes da Bíblia ou de Santos em blocos de destaque (blockquote).\n- Conclusão com uma exortação espiritual tocante.",
  "readTime": "5 min de leitura",
  "author": "Irmão Teófilo (Consultor IA)",
  "date": "${new Date().toLocaleDateString("pt-BR", { day: '2-digit', month: 'long', year: 'numeric' })}",
  "imageUrl": "https://images.unsplash.com/photo-1438210125605-fa1577e50a94?auto=format&fit=crop&q=80&w=600",
  "slug": "slug-gerado-com-hifens",
  "metaDescription": "Meta descrição específica otimizada contendo a palavra-chave principal de forma natural.",
  "primaryKeyword": "A palavra-chave principal do artigo",
  "secondaryKeywords": ["palavra-chave secundária 1", "palavra-chave secundária 2"],
  "faq": [
    { "question": "Pergunta freqüente 1 relacionada ao tema?", "answer": "Resposta teológica e pastoral direta e clara 1." },
    { "question": "Pergunta freqüente 2 relacionada ao tema?", "answer": "Resposta teológica e pastoral direta e clara 2." }
  ],
  "schemaMarkup": "Código JSON-LD pronto do Schema.org para um artigo católico para indexação instantânea.",
  "imageSuggestions": "Recomendação visual (ex: Ícone bizantino de oração, pintura renascentista, imagem de terço de madeira).",
  "seoScore": {
    "readability": "Excelente",
    "seo": "Excelente",
    "notes": [
      "Palavra-chave presente no título do artigo.",
      "Citações bíblicas enriquecem a autoridade do conteúdo.",
      "Parágrafos curtos e objetivos facilitam a leitura mobile."
    ]
  }
}
Certifique-se de que o JSON seja estritamente válido e retorne apenas o JSON, sem formatação markdown externa de blocos de código.`;

      const client = getGeminiClient();
      const response = await callWithRetry(async () => {
        return await client.models.generateContent({
          model: "gemini-3.5-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.6,
          }
        });
      });

      const contentText = response.text || "{}";
      const data = JSON.parse(contentText.trim());
      apiCache.set(cacheKey, data);
      res.json(data);
    } catch (error: any) {
      console.error("Erro ao gerar artigo inteligente (ativando fallback):", error);
      // Gracefully switch to beautiful, rich offline fallback article
      const fallbackData = getFallbackArticle(topicToUse, categoryToUse);
      res.json(fallbackData);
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
    app.use(express.static(distPath));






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


app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return next();
  }

  res.sendFile(path.join(distPath, "index.html"));
});

    
  }
  applySecurityErrorHandler(app);

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Falha ao iniciar o servidor:", error);
});

export default app;

