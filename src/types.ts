export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  /** Links consultados pela Pesquisa Google nesta resposta. */
  sources?: { title: string; url: string }[];
  /** HTML das Sugestões de pesquisa do Google (mostrado num iframe isolado). */
  searchSuggestionsHtml?: string;
}

export interface Saint {
  nome: string;
  epiteto: string;
  periodo: string;
  historia: string;
  reflexao: string;
  oracao: string;
  /** De onde veio o santo do dia (calendário litúrgico oficial ou Martirológio). */
  fonte?: { nome: string; celebracao?: string };
}

export interface Liturgy {
  diaLiturgico: string;
  cor: "Verde" | "Branco" | "Roxo" | "Vermelho" | "Rosa" | "Preto";
  tempo: "Tempo Comum" | "Advento" | "Natal" | "Quaresma" | "Páscoa";
  primeiraLeitura: {
    referencia: string;
    texto: string;
  };
  salmo: {
    referencia: string;
    refrão: string;
    texto: string;
  };
  segundaLeitura?: {
    referencia: string;
    texto: string;
  };
  evangelho: {
    referencia: string;
    texto: string;
  };
  reflexao: string;
  /** Origem oficial das leituras (exibida na página). */
  fonte?: { nome: string; url: string };
}

export interface StudyGuide {
  introducao: string;
  pontosChave: string[];
  referenciasCatecismo: string[];
  referenciasBiblicas: string[];
  perguntasReflexao: string[];
}

export interface TraditionalPrayer {
  id: string;
  title: string;
  latinTitle?: string;
  category: "Diárias" | "Marianas" | "Ao Espírito Santo" | "Devocionais" | "Salmos" | "Novenas";
  text: string;
  reflection?: string;
}

export interface OfferPackage {
  id: string;
  quantity: number;
  price: number;
  description: string;
  badge?: string;
}

export interface AdminConfig {
  costPerQuestion: number;
  package50Price: number;
  package100Price: number;
  package200Price: number;
  isAutoApprovalEnabled: boolean;
  seoTitleDefault: string;
  seoDescDefault: string;
}

export interface UserLog {
  id: string;
  timestamp: string;
  type: "pergunta_ia" | "compra_ofertas" | "doacao" | "login" | "favorito_adicionado" | "sistema";
  description: string;
  amount?: number;
}

export type BlogCategory =
  | "Espiritualidade"
  | "Teologia"
  | "Liturgia"
  | "Santos";

export type BlogPostStatus =
  | "draft"
  | "pending"
  | "published"
  | "rejected"
  | "archived";

export interface BlogFaqItem {
  question: string;
  answer: string;
}

export interface BlogSeoScore {
  readability: "Excelente" | "Boa" | "Necessita Melhoria";
  seo: "Excelente" | "Boa" | "Necessita Melhoria";
  notes: string[];
}

export interface BlogPost {
  id: string;

  title: string;
  category: BlogCategory;

  summary: string;
  content: string;

  readTime: string;
  author: string;
  date: string;

  imageUrl?: string;
  imageSuggestions?: string;
  /** Texto alternativo da capa (SEO de imagens). */
  imageAlt?: string;

  slug?: string;
  metaDescription?: string;
  primaryKeyword?: string;
  secondaryKeywords?: string[];

  faq?: BlogFaqItem[];
  schemaMarkup?: string;
  seoScore?: BlogSeoScore;

  status?: BlogPostStatus;
  isPublished?: boolean;

  createdBy?: string;
  approvedBy?: string | null;
  rejectedBy?: string | null;

  createdAt?: string | null;
  updatedAt?: string | null;
  publishedAt?: string | null;
  approvedAt?: string | null;
  rejectedAt?: string | null;

  rejectionReason?: string | null;
}