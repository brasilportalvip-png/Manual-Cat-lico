/**
 * Liturgia Diária — funções puras (sem rede/banco), usadas pelo servidor e pelos testes.
 * Fonte: API pública Liturgia Diária (texto da CNBB), formato v2.
 */
export const LITURGIA_COLORS = ["Verde", "Branco", "Roxo", "Vermelho", "Rosa", "Preto"] as const;

/** Data de hoje (AAAA-MM-DD) no horário de Brasília. */
export function brazilDateKey(offsetDays = 0): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offsetDays * 86_400_000));
  return parts; // en-CA => AAAA-MM-DD
}

export function liturgicalSeason(name: string): "Tempo Comum" | "Advento" | "Natal" | "Quaresma" | "Páscoa" {
  const n = name.toLowerCase();
  if (n.includes("advento")) return "Advento";
  if (n.includes("quaresma") || n.includes("cinzas") || n.includes("ramos") || n.includes("semana santa") || n.includes("santa –") || n.includes("santa -")) return "Quaresma";
  if (n.includes("páscoa") || n.includes("pascoa") || n.includes("pentecostes") || n.includes("ascensão") || n.includes("pascal")) return "Páscoa";
  if (n.includes("natal") || n.includes("epifania") || n.includes("sagrada família") || n.includes("batismo do senhor") || n.includes("santa maria, mãe de deus")) return "Natal";
  return "Tempo Comum";
}

export const firstOf = (list: any): any => (Array.isArray(list) && list.length ? list[0] : null);
export const cleanText = (v: any): string => String(v ?? "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();


/** Converte a resposta da API (v2) no formato usado pelo app. Retorna null se faltar leitura essencial. */
export function normalizeOfficialLiturgy(raw: any, dateKey: string, sourceUrl: string): any | null {
    const leituras = raw?.leituras || {};
    const primeira = firstOf(leituras.primeiraLeitura);
    const salmo = firstOf(leituras.salmo);
    const segunda = firstOf(leituras.segundaLeitura);
    const evangelho = firstOf(leituras.evangelho);
    if (!raw?.liturgia || !primeira?.texto || !salmo?.texto || !evangelho?.texto) {
      return null;
    }
    const cor = LITURGIA_COLORS.includes(raw.cor) ? raw.cor : "Verde";
    return {
      data: dateKey,
      diaLiturgico: cleanText(raw.liturgia),
      cor,
      tempo: liturgicalSeason(String(raw.liturgia)),
      primeiraLeitura: { referencia: cleanText(primeira.referencia), titulo: cleanText(primeira.titulo), texto: cleanText(primeira.texto) },
      salmo: { referencia: cleanText(salmo.referencia), "refrão": cleanText(salmo.refrao), texto: cleanText(salmo.texto) },
      ...(segunda?.texto ? { segundaLeitura: { referencia: cleanText(segunda.referencia), titulo: cleanText(segunda.titulo), texto: cleanText(segunda.texto) } } : {}),
      evangelho: { referencia: cleanText(evangelho.referencia), titulo: cleanText(evangelho.titulo), texto: cleanText(evangelho.texto) },
      fonte: { nome: "Liturgia Diária – CNBB", url: sourceUrl },
    };
}
