// Sistema anti-quedas da IA: tenta o Gemini 3.8 Flash e, se ele falhar
// (fora do ar, sobrecarregado, cota esgotada ou resposta vazia), passa
// automaticamente para o 3.7 Flash e depois para o 3.6 Flash.
// Cada modelo que falha por cota/sobrecarga fica alguns minutos "de
// descanso", sem bloquear os outros.

export const DEFAULT_TEXT_MODELS = ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash"] as const;

/** Ordem dos modelos. Pode ser trocada na Vercel com GEMINI_TEXT_MODELS="modelo1,modelo2,...". */
export function getTextModels(env: Record<string, string | undefined> = process.env): string[] {
  const fromEnv = (env.GEMINI_TEXT_MODELS || "")
    .split(",")
    .map((m) => m.trim())
    .filter((m) => /^[a-z0-9.\-]+$/i.test(m));
  return fromEnv.length ? fromEnv : [...DEFAULT_TEXT_MODELS];
}

const cooldownUntil = new Map<string, number>();

export function isModelCoolingDown(model: string, now = Date.now()): boolean {
  return (cooldownUntil.get(model) || 0) > now;
}

export function resetModelCooldowns() {
  cooldownUntil.clear();
}

export type GeminiErrorKind = "quota" | "unavailable" | "not_found" | "empty" | "other";

export function classifyGeminiError(error: unknown): GeminiErrorKind {
  const anyError = error as any;
  if (anyError?.code === "EMPTY_RESPONSE") return "empty";
  let text = "";
  try {
    text = `${JSON.stringify(anyError)} ${anyError?.message || ""} ${anyError?.status || ""}`.toLowerCase();
  } catch {
    text = String(anyError?.message || anyError || "").toLowerCase();
  }
  if (/\b429\b|resource_exhausted|quota|rate limit/.test(text)) return "quota";
  if (/\b404\b|not_found|not found|is not supported|unsupported model|does not exist/.test(text)) return "not_found";
  if (/\b50[0-4]\b|unavailable|overloaded|internal|deadline|timeout|timed out|econnreset|fetch failed|socket hang up/.test(text)) return "unavailable";
  return "other";
}

const COOLDOWN_MS: Record<GeminiErrorKind, number> = {
  quota: 5 * 60 * 1000,
  unavailable: 60 * 1000,
  not_found: 60 * 60 * 1000,
  empty: 0,
  other: 0,
};

export class EmptyGeminiResponseError extends Error {
  code = "EMPTY_RESPONSE";
  constructor() {
    super("A IA devolveu uma resposta vazia.");
  }
}

export interface FallbackResult<T> {
  result: T;
  model: string;
}

/**
 * Executa `run(modelo)` em cada modelo da lista até um dar certo.
 * `isValid` (opcional) rejeita respostas vazias para tentar o próximo modelo.
 */
export async function generateWithFallback<T>(
  run: (model: string) => Promise<T>,
  options: {
    models?: string[];
    isValid?: (result: T) => boolean;
    label?: string;
    sleep?: (ms: number) => Promise<void>;
  } = {}
): Promise<FallbackResult<T>> {
  const models = options.models && options.models.length ? options.models : getTextModels();
  const sleep = options.sleep || ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const available = models.filter((m) => !isModelCoolingDown(m));
  // Se todos estiverem "descansando", tenta mesmo assim na ordem (melhor que cair).
  const queue = available.length ? available : models;
  let lastError: unknown = null;

  for (const model of queue) {
    // Uma nova tentativa rápida no mesmo modelo só para falhas passageiras.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const result = await run(model);
        if (options.isValid && !options.isValid(result)) throw new EmptyGeminiResponseError();
        if (model !== models[0]) console.warn(`[Gemini] ${options.label || "chamada"} atendida pelo modelo reserva ${model}.`);
        return { result, model };
      } catch (error) {
        lastError = error;
        const kind = classifyGeminiError(error);
        console.warn(`[Gemini] ${options.label || "chamada"}: ${model} falhou (${kind}) na tentativa ${attempt}.`, (error as any)?.message || error);
        if (COOLDOWN_MS[kind] > 0) cooldownUntil.set(model, Date.now() + COOLDOWN_MS[kind]);
        if (kind === "unavailable" && attempt === 1) {
          await sleep(700);
          continue;
        }
        break; // próximo modelo
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Nenhum modelo do Gemini respondeu.");
}
