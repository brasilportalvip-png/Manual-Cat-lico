// Detecção de artigos repetidos (o mesmo tema publicado várias vezes).
// Funções puras, usadas pelo servidor e pelos testes.

export interface DuplicateCandidate {
  id: string;
  slug: string;
  title: string;
  automationTopicKey: string;
  publishedMs: number;
}

export function normalizeTopicText(value: unknown): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parte das palavras (com 4+ letras) em comum, sobre o título MAIOR.
 * Assim só títulos praticamente iguais contam como repetidos: "Como rezar o
 * Terço" NÃO é duplicado de "Terço Mariano: como rezar os mistérios gloriosos".
 */
export function topicSimilarity(first: string, second: string): number {
  const a = new Set(normalizeTopicText(first).split(" ").filter((w) => w.length >= 4));
  const b = new Set(normalizeTopicText(second).split(" ").filter((w) => w.length >= 4));
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return shared / Math.max(a.size, b.size);
}

const DATED_SLUG = /-\d{4}-\d{2}-\d{2}$/;

/**
 * Agrupa artigos do mesmo tema. Fica o principal: endereço sem data no final
 * e, entre esses, o mais antigo. Os demais são duplicados.
 */
export function groupDuplicateArticles<T extends DuplicateCandidate>(articles: T[]): Array<{ keep: T; duplicates: T[] }> {
  const sorted = [...articles].sort((a, b) => {
    const aDated = DATED_SLUG.test(a.slug) ? 1 : 0;
    const bDated = DATED_SLUG.test(b.slug) ? 1 : 0;
    return aDated - bDated || a.publishedMs - b.publishedMs;
  });
  const groups: Array<{ keep: T; duplicates: T[] }> = [];
  for (const article of sorted) {
    const baseSlug = article.slug.replace(DATED_SLUG, "");
    const group = groups.find((g) => {
      if (article.automationTopicKey && article.automationTopicKey === g.keep.automationTopicKey) return true;
      if (baseSlug === g.keep.slug.replace(DATED_SLUG, "")) return true;
      return topicSimilarity(article.title, g.keep.title) >= 0.8;
    });
    if (group) group.duplicates.push(article);
    else groups.push({ keep: article, duplicates: [] });
  }
  return groups.filter((g) => g.duplicates.length > 0);
}
