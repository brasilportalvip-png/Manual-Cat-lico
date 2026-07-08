export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export interface Saint {
  nome: string;
  epiteto: string;
  periodo: string;
  historia: string;
  reflexao: string;
  oracao: string;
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
  evangelho: {
    referencia: string;
    texto: string;
  };
  reflexao: string;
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

export interface BlogPost {
  id: string;
  title: string;
  category: "Espiritualidade" | "Teologia" | "Liturgia" | "Santos";
  summary: string;
  content: string;
  readTime: string;
  author: string;
  date: string;
  imageUrl?: string;
  // Advanced Blog Inteligente & SEO fields
  slug?: string;
  metaDescription?: string;
  primaryKeyword?: string;
  secondaryKeywords?: string[];
  faq?: { question: string; answer: string }[];
  schemaMarkup?: string; // Schema.org JSON-LD code
  imageSuggestions?: string;
  seoScore?: {
    readability: "Excelente" | "Boa" | "Necessita Melhoria";
    seo: "Excelente" | "Boa" | "Necessita Melhoria";
    notes: string[];
  };
}
