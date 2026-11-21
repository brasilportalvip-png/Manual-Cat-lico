import type { Express, NextFunction, Request, Response } from "express";
import cors, { type CorsOptions } from "cors";
import helmet from "helmet";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import crypto from "node:crypto";

type SecurityOptions = {
  appUrl?: string;
  environment?: string;
};

const ONE_MINUTE = 60 * 1000;
const FIFTEEN_MINUTES = 15 * ONE_MINUTE;

function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function buildAllowedOrigins(appUrl?: string): Set<string> {
  const origins = new Set<string>();

  if (appUrl) {
    origins.add(normalizeOrigin(appUrl));
  }

  if (process.env.VERCEL_URL) {
    origins.add(normalizeOrigin(`https://${process.env.VERCEL_URL}`));
  }

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.add(
      normalizeOrigin(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
    );
  }

  // Aplicativo Android com Capacitor
  origins.add("https://localhost");
  origins.add("http://localhost");
  origins.add("capacitor://localhost");

  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://localhost:5173");
    origins.add("http://127.0.0.1:3000");
    origins.add("http://127.0.0.1:5173");
  }

  return origins;
}

function getClientIp(req: Request): string {
  // Na Vercel este cabeçalho vem da própria plataforma (não pode ser forjado pelo visitante).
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

function getIpRateLimitKey(req: Request): string {
  return ipKeyGenerator(getClientIp(req), 56);
}

function getAuthenticatedRateLimitKey(req: Request): string {
  const authorization = req.headers.authorization || "";

  if (!authorization) {
    return `${getIpRateLimitKey(req)}:anonymous`;
  }

  const tokenFingerprint = crypto
    .createHash("sha256")
    .update(authorization)
    .digest("hex")
    .slice(0, 32);

  return `${getIpRateLimitKey(req)}:${tokenFingerprint}`;
}

function createRequestId(): string {
  return crypto.randomUUID();
}

function getSafeRequestId(req: Request): string {
  const received = req.headers["x-request-id"];

  if (
    typeof received === "string" &&
    received.length >= 8 &&
    received.length <= 100 &&
    /^[a-zA-Z0-9._:-]+$/.test(received)
  ) {
    return received;
  }

  return createRequestId();
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 12) throw new Error("PAYLOAD_TOO_DEEP");

  if (Array.isArray(value)) {
    if (value.length > 200) throw new Error("ARRAY_TOO_LARGE");
    return value.map((item) => sanitizeValue(item, depth + 1));
  }

  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length > 200) throw new Error("OBJECT_TOO_LARGE");

    const cleanObject: Record<string, unknown> = {};

    for (const [rawKey, rawValue] of entries) {
      const key = rawKey.trim();
      if (!key) continue;

      if (
        key.startsWith("$") ||
        key.includes("\0") ||
        key === "__proto__" ||
        key === "prototype" ||
        key === "constructor"
      ) {
        continue;
      }

      cleanObject[key] = sanitizeValue(rawValue, depth + 1);
    }

    return cleanObject;
  }

  if (typeof value === "string") {
    return value.replace(/\0/g, "").trim();
  }

  return value;
}

function sanitizeRequest(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  try {
    if (req.body !== undefined) req.body = sanitizeValue(req.body);
    next();
  } catch {
    res.status(400).json({
      error: "Estrutura da requisição inválida.",
      requestId: res.locals.requestId,
    });
  }
}

function requireJsonForApiWrites(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.path.startsWith("/api/")) return next();
  if (!["POST", "PUT", "PATCH"].includes(req.method)) return next();
  if (req.is("application/json")) return next();

  res.status(415).json({
    error: "Content-Type inválido. Envie application/json.",
    requestId: res.locals.requestId,
  });
}

function registrationBotGuard(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const body = (req.body || {}) as Record<string, unknown>;
  const honeypotFields = ["honeypot", "website", "company", "fax"];

  const triggered = honeypotFields.some((field) => {
    const value = body[field];
    return typeof value === "string" && value.trim().length > 0;
  });

  if (triggered) {
    res.status(400).json({
      error: "Atividade automatizada detectada.",
      requestId: res.locals.requestId,
    });
    return;
  }

  const displayName = body.displayName;
  if (typeof displayName === "string" && displayName.length > 100) {
    res.status(400).json({
      error: "Nome informado é muito grande.",
      requestId: res.locals.requestId,
    });
    return;
  }

  next();
}

function blockSuspiciousRequests(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const blockedMethods = new Set(["TRACE", "TRACK", "CONNECT"]);

  if (blockedMethods.has(req.method.toUpperCase())) {
    res.status(405).json({
      error: "Método não permitido.",
      requestId: res.locals.requestId,
    });
    return;
  }

  if (req.originalUrl.length > 2048) {
    res.status(414).json({
      error: "Endereço da requisição muito grande.",
      requestId: res.locals.requestId,
    });
    return;
  }

  if (Object.keys(req.query || {}).length > 30) {
    res.status(400).json({
      error: "Quantidade excessiva de parâmetros.",
      requestId: res.locals.requestId,
    });
    return;
  }

  next();
}

function blockSuspiciousPaths(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const requestPath = req.path.toLowerCase();
  const blockedFragments = [
    "/.env",
    "/.git",
    "/wp-admin",
    "/wp-login",
    "/phpmyadmin",
    "/server-status",
    "/vendor/phpunit",
    "/actuator",
    "/cgi-bin",
    "/config.json",
    "/backup",
    "/database.sql",
  ];

  if (blockedFragments.some((fragment) => requestPath.includes(fragment))) {
    res.status(404).end();
    return;
  }

  next();
}

function applyApiResponseProtection(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (req.path.startsWith("/api/")) {
    res.setHeader(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, proxy-revalidate"
    );
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Surrogate-Control", "no-store");
  }

  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );

  next();
}

function securityErrorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) return next(error);

  const expressError = error as {
    type?: string;
    status?: number;
    message?: string;
  };

  if (expressError?.type === "entity.too.large") {
    res.status(413).json({
      error: "Requisição muito grande.",
      requestId: res.locals.requestId,
    });
    return;
  }

  if (expressError?.type === "entity.parse.failed") {
    res.status(400).json({
      error: "JSON inválido.",
      requestId: res.locals.requestId,
    });
    return;
  }

  next(error);
}

export function applyCoreSecurity(
  app: Express,
  options: SecurityOptions = {}
): void {
  const environment =
    options.environment || process.env.NODE_ENV || "development";
  const allowedOrigins = buildAllowedOrigins(
    options.appUrl || process.env.APP_URL
  );

  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    const requestId = getSafeRequestId(req);
    res.locals.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    next();
  });

  app.use(blockSuspiciousRequests);
  app.use(blockSuspiciousPaths);
  app.use(applyApiResponseProtection);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'self'"],
          formAction: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "https:"],
          connectSrc: ["'self'", "https:", "wss:"],
          imgSrc: ["'self'", "data:", "blob:", "https:"],
          mediaSrc: ["'self'", "blob:", "https:"],
          styleSrc: ["'self'", "'unsafe-inline'", "https:"],
          fontSrc: ["'self'", "data:", "https:"],
          frameSrc: ["'self'", "https:"],
          workerSrc: ["'self'", "blob:"],
          upgradeInsecureRequests:
            environment === "production" ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      hsts:
        environment === "production"
          ? {
              maxAge: 31536000,
              includeSubDomains: true,
              preload: true,
            }
          : false,
    })
  );

  const corsOptions: CorsOptions = {
    origin(origin, callback) {
      if (!origin) return callback(null, true);

      const normalized = normalizeOrigin(origin);
      if (allowedOrigins.has(normalized)) return callback(null, true);

      callback(new Error("CORS_ORIGIN_BLOCKED"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Authorization",
      "Content-Type",
      "X-Request-Id",
      "X-Client-Version",
    ],
    exposedHeaders: ["X-Request-Id", "RateLimit", "RateLimit-Policy"],
    credentials: false,
    maxAge: 86400,
    optionsSuccessStatus: 204,
  };

  app.use((req, res, next) => {
  if (req.path === "/api/mercadopago/webhook") {
    next();
    return;
  }

  // O próprio site (inclusive o Preview da Vercel) sempre pode chamar a própria API.
  const requestOrigin = typeof req.headers.origin === "string" ? req.headers.origin : "";
  const forwardedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  const isSameOrigin =
    Boolean(requestOrigin && forwardedHost) &&
    normalizeOrigin(requestOrigin) === normalizeOrigin(`https://${forwardedHost}`);

  cors(isSameOrigin ? { ...corsOptions, origin: true } : corsOptions)(req, res, next);
});

  const globalApiLimiter = rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: (req) =>
      !req.path.startsWith("/api/") ||
      req.path === "/api/mercadopago/webhook",
    keyGenerator: getIpRateLimitKey,
    handler: (req, res) => {
      res.status(429).json({
        error: "Muitas requisições. Aguarde e tente novamente.",
        requestId: res.locals.requestId,
      });
    },
  });

  const registrationLimiter = rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: 8,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: getIpRateLimitKey,
    handler: (req, res) => {
      res.status(429).json({
        error: "Muitas tentativas de cadastro. Aguarde alguns minutos.",
        requestId: res.locals.requestId,
      });
    },
  });

  const authenticationLimiter = rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: getIpRateLimitKey,
    handler: (req, res) => {
      res.status(429).json({
        error: "Muitas tentativas de autenticação. Aguarde alguns minutos.",
        requestId: res.locals.requestId,
      });
    },
  });

  const chatLimiter = rateLimit({
    windowMs: ONE_MINUTE,
    limit: 12,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: getAuthenticatedRateLimitKey,
    handler: (req, res) => {
      res.status(429).json({
        error: "Muitas mensagens em pouco tempo. Aguarde um minuto.",
        requestId: res.locals.requestId,
      });
    },
  });

  const contentLimiter = rateLimit({
    windowMs: ONE_MINUTE,
    limit: 8,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: getAuthenticatedRateLimitKey,
    handler: (req, res) => {
      res.status(429).json({
        error: "Muitas solicitações de conteúdo. Aguarde um minuto.",
        requestId: res.locals.requestId,
      });
    },
  });

  const paymentLimiter = rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: 15,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: getAuthenticatedRateLimitKey,
    handler: (req, res) => {
      res.status(429).json({
        error: "Muitas tentativas de pagamento. Aguarde e tente novamente.",
        requestId: res.locals.requestId,
      });
    },
  });

  app.use("/api/", globalApiLimiter);

  app.use("/api/users/create", registrationLimiter);
  app.use("/api/users/create", registrationBotGuard);
  app.use("/api/users/me", authenticationLimiter);

  app.use("/api/chat", chatLimiter);

  app.use("/api/santo-do-dia", contentLimiter);
  app.use("/api/liturgia", contentLimiter);
  app.use("/api/estudo-sugestao", contentLimiter);
  app.use("/api/generate-article", contentLimiter);

  app.use("/api/payments/create-preference", paymentLimiter);
  app.use("/api/donations/create-preference", paymentLimiter);
  app.use("/api/admin/blog/consolidate-duplicates", contentLimiter);

  app.use(requireJsonForApiWrites);
  app.use(sanitizeRequest);
}

export function applySecurityErrorHandler(app: Express): void {
  app.use(securityErrorHandler);

  app.use(
    (
      error: unknown,
      req: Request,
      res: Response,
      _next: NextFunction
    ) => {
      const message = error instanceof Error ? error.message : String(error);

      if (message === "CORS_ORIGIN_BLOCKED") {
        res.status(403).json({
          error: "Origem não autorizada.",
          requestId: res.locals.requestId,
        });
        return;
      }

      console.error("[SECURITY_ERROR]", {
        requestId: res.locals.requestId,
        method: req.method,
        path: req.path,
        ip: getClientIp(req),
        message,
      });

      res.status(500).json({
        error: "Erro interno do servidor.",
        requestId: res.locals.requestId,
      });
    }
  );
}
