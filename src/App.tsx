import React, { useState, useEffect, useRef } from "react";
import { 
  BookOpen, 
  Calendar, 
  Heart, 
  Shield, 
  Sparkles, 
  MessageSquare, 
  Sun, 
  Moon, 
  Search, 
  ArrowRight, 
  Compass, 
  RefreshCw, 
  BookCheck, 
  FileText,
  Bookmark,
  Share2,
   Home,
  User,
  Gift,
  LifeBuoy,
  Menu,
  X,
  LogIn
} from "lucide-react";
import TeofiloChat from "./components/TeofiloChat";
import HomeDashboard from "./components/HomeDashboard";
import UserProfile from "./components/UserProfile";
import Donations from "./components/Donations";
import AdminPanel from "./components/AdminPanel";
import { TRADITIONAL_PRAYERS } from "./data/prayers";

import { Saint, Liturgy, StudyGuide, TraditionalPrayer, BlogPost, AdminConfig, UserLog } from "./types";
import { onAuthStateChanged, signOut, User as FirebaseUser } from "firebase/auth";
import { auth } from "./firebase";
import AuthModal from "./components/AuthModal";
import { ARTICLE_PREFIX, PAGE_META, PRAYER_PREFIX, TAB_ROUTES, applyPageMeta, tabFromPath } from "./site/routes";
import { Toasts, useToasts } from "./site/Toasts";
import { ContactPage, CookiesPage, NotFoundPage, PrivacyPage, TermsPage } from "./site/LegalPages";
import { CookieConsent, SignInRequired, SiteFooter } from "./site/SiteChrome";
import RelatedArticles from "./site/RelatedArticles";
import ChatMarkdown from "./components/ChatMarkdown";






// Mesmo endereço do site (produção, Preview da Vercel e app Android, que abre o site).
const API_URL = "";

const BLOG_ROUTE_PREFIX = ARTICLE_PREFIX;

/** Soma dias a uma data AAAA-MM-DD (usado no limite de datas do Santo do Dia). */
function shiftDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Hoje (AAAA-MM-DD) no horário de Brasília. */
function brazilToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getBlogSlugFromPath(): string {
  const pathname = window.location.pathname;

  if (!pathname.startsWith(BLOG_ROUTE_PREFIX)) {
    return "";
  }

  return decodeURIComponent(
    pathname.slice(BLOG_ROUTE_PREFIX.length)
  ).trim();
}

const NAV_ITEMS: Array<{ tab: string; label: string; mobileLabel?: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }> = [
  { tab: "home", label: "Início", icon: Home },
  { tab: "chat", label: "Diálogo Espiritual", icon: MessageSquare },
  { tab: "liturgia", label: "Liturgia Diária", icon: Calendar },
  { tab: "santo", label: "Santo do Dia", icon: Sparkles },
  { tab: "estudos", label: "Guia de Estudos (Bíblia/CIC)", mobileLabel: "Guia de Estudos", icon: BookOpen },
  { tab: "oracoes", label: "Devocionário (Orações)", mobileLabel: "Devocionário", icon: Heart },
  { tab: "blog", label: "Artigos & Formação", icon: FileText },
  { tab: "donations", label: "Doações & Ofertas", icon: Gift },
  { tab: "profile", label: "Perfil & Créditos", mobileLabel: "Perfil & Comprar Créditos", icon: User },
  { tab: "admin", label: "Painel Admin", icon: Shield, adminOnly: true },
];

export default function App() {







  const [activeTab, setActiveTab] = useState<string>(() =>
    typeof window === "undefined" ? "home" : tabFromPath(window.location.pathname).tab
  );
  const [cookiePrefsOpen, setCookiePrefsOpen] = useState(false);
  const fromPopStateRef = useRef(false);
const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(true);
  const [chatPrompt, setChatPrompt] = useState<string>("");
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
const [userProfile, setUserProfile] = useState<any>(null);
const [authChecked, setAuthChecked] = useState(false);
const [showAuthModal, setShowAuthModal] = useState(false);
const [showSupportModal, setShowSupportModal] = useState(false);
const { toasts, show: showToast, dismiss: dismissToast } = useToasts();
const isSignedIn = Boolean(firebaseUser && firebaseUser.emailVerified);

/** Abre a janela de login (o conteúdo público continua acessível sem conta). */
const requestLogin = () => setShowAuthModal(true);

// Volta do Mercado Pago: avisa o resultado do pagamento ou da doação.
useEffect(() => {
  const params = new URLSearchParams(window.location.search);
  const payment = params.get("payment");
  const donation = params.get("donation");
  if (payment === "success") showToast("success", "Pagamento aprovado!", "Seus créditos aparecem em instantes, assim que o Mercado Pago confirmar.", 9000);
  else if (payment === "pending") showToast("info", "Pagamento em análise", "Quando o Mercado Pago aprovar (Pix/boleto), os créditos entram sozinhos na sua conta.", 9000);
  else if (payment === "failure") showToast("error", "Pagamento não concluído", "Nada foi cobrado. Você pode tentar de novo em Perfil.", 9000);
  if (donation === "success") showToast("success", "Deus lhe pague!", "Sua doação foi recebida. Obrigado por sustentar esta missão.", 9000);
  else if (donation === "pending") showToast("info", "Doação em análise", "Assim que o Mercado Pago confirmar, ela será registrada. Obrigado!", 9000);
  else if (donation === "failure") showToast("error", "Doação não concluída", "Nada foi cobrado. Você pode tentar novamente.", 9000);
  if ((donation || (payment && payment !== "success")) && window.history.replaceState) {
    window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.hash}`);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

// Recarrega o perfil (créditos, plano). Usado logo depois do login.
const reloadUserProfile = async () => {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const idToken = await currentUser.getIdToken();
      const response = await fetch(`${API_URL}/api/users/me`, {
        headers: { Authorization: `Bearer ${idToken}` },
        cache: "no-store",
      });
      if (response.ok) {
        const data = await response.json();
        if (data?.user) setUserProfile(data.user);
        return;
      }
    } catch (error) {
      console.error("Erro ao recarregar o perfil:", error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
  }
};

useEffect(() => {
  const unsubscribe = onAuthStateChanged(auth, async (user) => {



setFirebaseUser(user);
setAuthChecked(true);

const userCanEnter = Boolean(
  user && user.emailVerified
);

// O conteúdo público (liturgia, orações, artigos, páginas legais) fica aberto
// a todos; o login só é pedido para o chat, o perfil e o painel. A janela de
// login se fecha sozinha ao terminar (depois de criar o perfil no servidor).

if (!userCanEnter) {
  setUserProfile(null);
  return;
}




    try {
      const idToken = await user.getIdToken();

      const response = await fetch(`${API_URL}/api/users/me`, {
  method: "GET",
  headers: {
    Authorization: `Bearer ${idToken}`,
  },
});

      if (!response.ok) {
        const errorText = await response.text();
        console.error("Erro ao carregar perfil do usuário:", errorText);
        setUserProfile(null);
        return;
      }

      const data = await response.json();
      setUserProfile(data.user);
    } catch (error) {
      console.error("Erro ao buscar perfil do usuário:", error);
      setUserProfile(null);
    }
  });

  return () => unsubscribe();
}, []);






useEffect(() => {
  const paymentStatus = new URLSearchParams(window.location.search).get(
    "payment"
  );

  if (paymentStatus !== "success" || !firebaseUser) {
    return;
  }

  let cancelled = false;

  const refreshProfileAfterPayment = async () => {
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      if (cancelled) {
        return;
      }

      try {
        const idToken = await firebaseUser.getIdToken(true);

        const response = await fetch(`${API_URL}/api/users/me`, {
  method: "GET",
  headers: {
    Authorization: `Bearer ${idToken}`,
  },
});

        if (response.ok) {
          const data = await response.json();

          if (!cancelled) {
            setUserProfile(data.user);
          }
        }
      } catch (error) {
        console.error(
          "Erro ao atualizar perfil após pagamento:",
          error
        );
      }

      if (attempt < 6) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }

    if (!cancelled) {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, document.title, cleanUrl);
    }
  };

  refreshProfileAfterPayment();

  return () => {
    cancelled = true;
  };
}, [firebaseUser]);









useEffect(() => {
  const refreshUserProfile = async () => {
    const currentUser = auth.currentUser;

    if (!currentUser || !currentUser.emailVerified) {
      return;
    }

    try {
      const idToken = await currentUser.getIdToken(true);

      const response = await fetch(
        `${API_URL}/api/users/me`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
          cache: "no-store",
        }
      );

      let data: any = null;

      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (!response.ok) {
        throw new Error(
          data?.error ||
            "Não foi possível atualizar os créditos."
        );
      }

      if (data?.user) {
        setUserProfile(data.user);
      }
    } catch (error) {
      console.error(
        "Erro ao atualizar créditos do usuário:",
        error
      );
    }
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      void refreshUserProfile();
    }
  };

  const handleWindowFocus = () => {
    void refreshUserProfile();
  };

  window.addEventListener("focus", handleWindowFocus);

  document.addEventListener(
    "visibilitychange",
    handleVisibilityChange
  );

  void refreshUserProfile();

  return () => {
    window.removeEventListener(
      "focus",
      handleWindowFocus
    );

    document.removeEventListener(
      "visibilitychange",
      handleVisibilityChange
    );
  };
}, [firebaseUser]);










useEffect(() => {
  const firestoreCredits = Number(userProfile?.credits ?? 0);
  setOffers(firestoreCredits);
}, [userProfile?.credits]);



  // System states (Durable Local Storage Sync)
  const [offers, setOffers] = useState<number>(0);

  const [favorites, setFavorites] = useState<TraditionalPrayer[]>(() => {
    try {
      const saved = localStorage.getItem("teofilo_favorites");
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

 const [userLogs, setUserLogs] = useState<UserLog[]>([]);

  const [config, setConfig] = useState<AdminConfig>(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("teofilo_config"); } catch { saved = null; }
    return saved ? JSON.parse(saved) : {
      costPerQuestion: 5,
      package50Price: 49,
package100Price: 120,
package200Price: 200,
      isAutoApprovalEnabled: false,
      seoTitleDefault: "Manual Católico - Orações, Liturgia e o Irmão Teófilo",
      seoDescDefault: "Consulte a Bíblia, Catecismo e converse com o Irmão Teófilo."
    };
  });

  




  // Local storage persistence side-effects
  

  useEffect(() => {
    try { localStorage.setItem("teofilo_favorites", JSON.stringify(favorites)); } catch { /* navegação privada */ }
  }, [favorites]);

  useEffect(() => {
    try { localStorage.setItem("teofilo_config", JSON.stringify(config)); } catch { /* navegação privada */ }
  }, [config]);

  // Actions
  const addLog = (type: UserLog["type"], description: string, amount?: number) => {
    const newLog: UserLog = {
      id: Math.random().toString(),
      timestamp: new Date().toLocaleTimeString("pt-BR"),
      type,
      description,
      amount
    };
    setUserLogs(prev => [newLog, ...prev]);
  };

  

  



  const handleDonate = (amount: number) => {
    addLog("doacao", `Doação de caridade no valor de R$ ${amount.toFixed(2)} recebida pelo apostolado`, undefined);
  };

  

  const handleRemoveFavorite = (id: string) => {
    setFavorites(prev => prev.filter(p => p.id !== id));
  };

  const handleToggleFavorite = (prayer: TraditionalPrayer) => {
    setFavorites(prev => {
      const exists = prev.find(p => p.id === prayer.id);
      if (exists) {
        showToast("info", "Removida dos favoritos", prayer.title, 3000);
        return prev.filter(p => p.id !== prayer.id);
      } else {
        showToast("success", "Guardada nos favoritos ❤", `${prayer.title} — veja em Perfil.`, 3500);
        return [...prev, prayer];
      }
    });
  };

  // States for dynamic data fetching
  const [santoDate, setSantoDate] = useState<string>(brazilToday());
const [santo, setSanto] = useState<Saint | null>(null);
const [loadingSanto, setLoadingSanto] = useState<boolean>(false);
const [santoError, setSantoError] = useState<string | null>(null);

  const [liturgiaDate, setLiturgiaDate] = useState<string>(brazilToday());
  
const [liturgia, setLiturgia] = useState<Liturgy | null>(null);
const [loadingLiturgia, setLoadingLiturgia] = useState<boolean>(false);
const [liturgiaError, setLiturgiaError] = useState<string | null>(null);

  // States for studies
  const [studyTopic, setStudyTopic] = useState<string>("Sacramentos");
const [studyGuide, setStudyGuide] = useState<StudyGuide | null>(null);
const [loadingStudy, setLoadingStudy] = useState<boolean>(false);
const [studyError, setStudyError] = useState<string | null>(null);

  // Search and filter states
  const [prayerSearch, setPrayerSearch] = useState<string>("");
  const [selectedPrayerCategory, setSelectedPrayerCategory] = useState<string>("Todos");
  const [selectedPrayer, setSelectedPrayer] = useState<TraditionalPrayer | null>(() => {
    if (typeof window === "undefined") return null;
    const { tab, slug } = tabFromPath(window.location.pathname);
    return tab === "oracoes" && slug ? TRADITIONAL_PRAYERS.find((p) => p.id === slug) || null : null;
  });

  


const [blogSearch, setBlogSearch] = useState<string>("");

const [selectedBlogPost, setSelectedBlogPost] =
  useState<BlogPost | null>(null);

const [publishedBlogPosts, setPublishedBlogPosts] =
  useState<BlogPost[]>([]);

const [loadingPublishedBlogPosts, setLoadingPublishedBlogPosts] =
  useState<boolean>(true);



const [publishedBlogPostsError, setPublishedBlogPostsError] =
  useState<string | null>(null);

const [loadingSelectedBlogPost, setLoadingSelectedBlogPost] =
  useState<boolean>(false);

const [selectedBlogPostError, setSelectedBlogPostError] =
  useState<string | null>(null);






const loadPublishedBlogPosts = async (): Promise<void> => {
  setLoadingPublishedBlogPosts(true);
  setPublishedBlogPostsError(null);

  try {
    const response = await fetch(`${API_URL}/api/blog`, {
  method: "GET",
});

    let data: any = null;

    try {
      data = await response.json();
    } catch {
      // A resposta do servidor não estava em JSON.
    }

    if (!response.ok) {
      throw new Error(
        typeof data?.error === "string" && data.error.trim()
          ? data.error.trim()
          : "Não foi possível carregar os artigos publicados."
      );
    }

    if (!data || !Array.isArray(data.articles)) {
      throw new Error(
        "O servidor enviou uma lista de artigos inválida."
      );
    }

    setPublishedBlogPosts(data.articles);
    setPublishedBlogPostsError(null);
  } catch (error: unknown) {
    console.error(
      "Erro ao carregar artigos publicados:",
      error
    );

    setPublishedBlogPosts([]);

    setPublishedBlogPostsError(
      error instanceof Error
        ? error.message
        : "Não foi possível carregar os artigos publicados."
    );
  } finally {
    setLoadingPublishedBlogPosts(false);
  }
};

const loadPublishedBlogPostBySlug = async (
  slug: string
): Promise<void> => {
  const normalizedSlug = slug.trim();

  if (!normalizedSlug) {
    setSelectedBlogPost(null);
    setSelectedBlogPostError(
      "Não foi possível identificar o artigo selecionado."
    );
    return;
  }

  setLoadingSelectedBlogPost(true);
  setSelectedBlogPostError(null);
  setSelectedBlogPost(null);

  try {
    const response = await fetch(
  `${API_URL}/api/blog/${encodeURIComponent(normalizedSlug)}`,
  {
    method: "GET",
  }
);

    let data: any = null;

    try {
      data = await response.json();
    } catch {
      // A resposta do servidor não estava em JSON.
    }

    if (!response.ok) {
      throw new Error(
        typeof data?.error === "string" && data.error.trim()
          ? data.error.trim()
          : "Não foi possível carregar o artigo selecionado."
      );
    }

    // Artigo duplicado que foi unido a outro: abre o artigo principal.
    if (typeof data?.redirectTo === "string" && data.redirectTo && data.redirectTo !== normalizedSlug) {
      window.history.replaceState({}, "", `${BLOG_ROUTE_PREFIX}${encodeURIComponent(data.redirectTo)}`);
      await loadPublishedBlogPostBySlug(data.redirectTo);
      return;
    }

    const article = data?.article ?? data;

    if (
      !article ||
      typeof article !== "object" ||
      typeof article.title !== "string" ||
      typeof article.slug !== "string" ||
      typeof article.summary !== "string" ||
      typeof article.content !== "string"
    ) {
      throw new Error(
        "O servidor enviou os dados do artigo de forma inválida."
      );
    }

    setSelectedBlogPost(article as BlogPost);
    setSelectedBlogPostError(null);
  } catch (error: unknown) {
    console.error(
      "Erro ao carregar artigo publicado:",
      error
    );

    setSelectedBlogPost(null);

    setSelectedBlogPostError(
      error instanceof Error
        ? error.message
        : "Não foi possível carregar o artigo selecionado."
    );
  } finally {
    setLoadingSelectedBlogPost(false);
  }
};








useEffect(() => {
  void loadPublishedBlogPosts();
}, []);








useEffect(() => {
  const articleSlug = getBlogSlugFromPath();

  if (!articleSlug) {
    return;
  }

  setActiveTab("blog");
  void loadPublishedBlogPostBySlug(articleSlug);
}, []);

useEffect(() => {
  const handlePopState = () => {
    const { tab, slug: articleSlug } = tabFromPath(window.location.pathname);
    fromPopStateRef.current = true;
    setActiveTab(tab);
    setSelectedBlogPostError(null);
    setSelectedPrayer(tab === "oracoes" && articleSlug ? TRADITIONAL_PRAYERS.find((p) => p.id === articleSlug) || null : null);

    if (tab === "blog" && articleSlug) {
      void loadPublishedBlogPostBySlug(articleSlug);
      return;
    }

    setSelectedBlogPost(null);
  };

  window.addEventListener("popstate", handlePopState);

  return () => {
    window.removeEventListener("popstate", handlePopState);
  };
}, []);









  // Cada seção tem endereço próprio (/liturgia, /santo-do-dia, /artigos/...) e
  // título, descrição e canonical corretos — assim o Google indexa cada página.
  useEffect(() => {
    const current = window.location.pathname.replace(/\/+$/, "") || "/";
    const articlePath = selectedBlogPost?.slug
      ? `${ARTICLE_PREFIX}${encodeURIComponent(selectedBlogPost.slug)}`
      : "";
    const prayerPath = activeTab === "oracoes" && selectedPrayer ? `${PRAYER_PREFIX}${encodeURIComponent(selectedPrayer.id)}` : "";
    const target = activeTab === "blog" && articlePath ? articlePath : prayerPath || TAB_ROUTES[activeTab] || "/";
    const waitingArticle = activeTab === "blog" && !selectedBlogPost && current.startsWith(ARTICLE_PREFIX);

    if (activeTab !== "naoencontrado" && !waitingArticle && current !== target) {
      if (fromPopStateRef.current) window.history.replaceState({}, "", target);
      else window.history.pushState({}, "", target);
    }
    fromPopStateRef.current = false;

    if (activeTab === "blog" && selectedBlogPost) {
      applyPageMeta(target, {
        title: `${selectedBlogPost.title} | Manual Católico Irmão Teófilo`,
        description: (selectedBlogPost.metaDescription || selectedBlogPost.summary || PAGE_META["/blog"].description).slice(0, 300),
      });
    } else if (prayerPath && selectedPrayer) {
      applyPageMeta(target, {
        title: `${selectedPrayer.title} — Oração Católica Completa | Manual Católico`,
        description: `${selectedPrayer.title}: texto completo da oração católica${selectedPrayer.reflection ? ` — ${selectedPrayer.reflection}` : ""}`.slice(0, 300),
      });
    } else if (!waitingArticle) {
      applyPageMeta(TAB_ROUTES[activeTab] || "/");
    }
  }, [activeTab, selectedBlogPost, selectedPrayer]);

  // Ao trocar de página, volta ao topo.
  useEffect(() => {
    document.getElementById("tab-container")?.scrollTo({ top: 0 });
  }, [activeTab, selectedBlogPost?.slug, selectedPrayer?.id]);

  const navigateTo = (tab: string) => {
    setSelectedBlogPost(null);
    setSelectedBlogPostError(null);
    setSelectedPrayer(null);
    setIsMobileMenuOpen(false);
    setActiveTab(tab);
    document.getElementById("tab-container")?.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** Abre um artigo pelo endereço (com histórico do navegador). */
  const openArticle = (slug: string) => {
    if (!slug) return;
    window.history.pushState({}, "", `${BLOG_ROUTE_PREFIX}${encodeURIComponent(slug)}`);
    setActiveTab("blog");
    void loadPublishedBlogPostBySlug(slug);
  };

  /** Link de verdade (o Google segue); no clique normal, navega sem recarregar. */
  const linkClick = (handler: () => void) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    handler();
  };

  // Fetch Santo do Dia
  const fetchSanto = async (dateStr: string) => {
  setLoadingSanto(true);
  setSantoError(null);

  try {
    const response = await fetch(`${API_URL}/api/santo-do-dia`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        date: dateStr,
      }),
    });

    if (!response.ok) {
      let errorMessage =
        "Não foi possível carregar o Santo do Dia.";

      try {
        const errorData = await response.json();

        if (
          typeof errorData?.error === "string" &&
          errorData.error.trim()
        ) {
          errorMessage = errorData.error.trim();
        }
      } catch {
        // A resposta não estava em JSON.
      }

      throw new Error(errorMessage);
    }

    
const data = await response.json();

if (
  !data ||
  typeof data.nome !== "string" ||
  typeof data.epiteto !== "string" ||
  typeof data.periodo !== "string" ||
  typeof data.historia !== "string" ||
  typeof data.reflexao !== "string" ||
  typeof data.oracao !== "string"
) {
  throw new Error(
    "O servidor enviou dados incompletos sobre o Santo do Dia."
  );
}

setSanto(data);
setSantoError(null);



  } catch (error: unknown) {
    console.error("Erro ao carregar Santo do Dia:", error);

    setSanto(null);

    setSantoError(
      error instanceof Error
        ? error.message
        : "Não foi possível carregar o Santo do Dia."
    );
  } finally {
    setLoadingSanto(false);
  }
};

  // Fetch Liturgia
  const fetchLiturgia = async (dateStr: string) => {
  setLoadingLiturgia(true);
  setLiturgiaError(null);

  try {
    const res = await fetch(`${API_URL}/api/liturgia`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        date: dateStr,
      }),
    });

    if (!res.ok) {
  let errorMessage =
    "Não foi possível carregar a Liturgia Diária.";

  try {
    const errorData = await res.json();

    if (
      typeof errorData?.error === "string" &&
      errorData.error.trim()
    ) {
      errorMessage = errorData.error.trim();
    }
  } catch {
    // Resposta sem JSON.
  }

  throw new Error(errorMessage);
}


const data = await res.json();

if (
  !data ||
  typeof data.diaLiturgico !== "string" ||
  typeof data.cor !== "string" ||
  typeof data.tempo !== "string" ||
  typeof data.primeiraLeitura?.referencia !== "string" ||
  typeof data.primeiraLeitura?.texto !== "string" ||
  typeof data.salmo?.referencia !== "string" ||
  typeof data.salmo?.refrão !== "string" ||
  typeof data.salmo?.texto !== "string" ||
  typeof data.evangelho?.referencia !== "string" ||
  typeof data.evangelho?.texto !== "string" ||
  typeof data.reflexao !== "string"
) {
  throw new Error("O servidor enviou dados incompletos da Liturgia.");
}

setLiturgia(data);
setLiturgiaError(null);


  } catch (error) {
    console.error("Erro ao carregar liturgia:", error);

    setLiturgia(null);
    setLiturgiaError(
      error instanceof Error
        ? error.message
        : "Não foi possível carregar a Liturgia Diária."
    );
  } finally {
    setLoadingLiturgia(false);
  }
};

  // Fetch Study Guide
  


const fetchStudyGuide = async (topicStr: string) => {
  setLoadingStudy(true);
  setStudyError(null);

  try {
    const res = await fetch(`${API_URL}/api/estudo-sugestao`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        topic: topicStr,
      }),
    });

    let data: any = null;

    try {
      data = await res.json();
    } catch {
      // Resposta sem JSON.
    }

    if (!res.ok) {
      throw new Error(
        typeof data?.error === "string" && data.error.trim()
          ? data.error.trim()
          : "Não foi possível carregar o guia de estudos."
      );
    }

    if (
      !data ||
      typeof data.introducao !== "string" ||
      !Array.isArray(data.pontosChave) ||
      !Array.isArray(data.referenciasCatecismo) ||
      !Array.isArray(data.referenciasBiblicas) ||
      !Array.isArray(data.perguntasReflexao)
    ) {
      throw new Error(
        "O servidor enviou um guia de estudos incompleto."
      );
    }

    setStudyGuide(data);
    setStudyError(null);
  } catch (error: unknown) {
    console.error("Erro ao carregar guia de estudo:", error);

    setStudyGuide(null);

    setStudyError(
      error instanceof Error
        ? error.message
        : "Não foi possível carregar o guia de estudos."
    );
  } finally {
    setLoadingStudy(false);
  }
};



  // Initialize data on component mount
  useEffect(() => {
    let active = true;
    const init = async () => {
      // Fetch Santo do Dia first
      if (active) await fetchSanto(santoDate);
      
      // Delay to avoid hitting simultaneous rate limits on Gemini API
      if (active) await new Promise((resolve) => setTimeout(resolve, 1200));
      
      // Fetch Liturgia Diária second
      if (active) await fetchLiturgia(liturgiaDate);
    };
    init();

    return () => {
      active = false;
    };
  }, []);

  // Fetch Study Guide lazily only when user accesses the studies tab
  useEffect(() => {
    if (activeTab === "estudos" && !studyGuide && !loadingStudy) {
      fetchStudyGuide(studyTopic);
    }
  }, [activeTab, studyGuide, loadingStudy, studyTopic]);

  // Sync date changes
  const handleSantoDateChange = (
  e: React.ChangeEvent<HTMLInputElement>
) => {
  const val = e.target.value.trim();

  setSantoDate(val);
  setSanto(null);
  setSantoError(null);

  if (!val) {
    setLoadingSanto(false);
    return;
  }

  fetchSanto(val);
};

  


const handleLiturgiaDateChange = (
  e: React.ChangeEvent<HTMLInputElement>
) => {
  const val = e.target.value.trim();

  setLiturgiaDate(val);
  setLiturgia(null);
  setLiturgiaError(null);

  if (!val) {
    setLoadingLiturgia(false);
    return;
  }

  fetchLiturgia(val);
};




const handleStudyTopicChange = (topic: string) => {
  setStudyTopic(topic);
  setStudyGuide(null);
  setStudyError(null);

  if (!topic.trim()) {
    return;
  }

  fetchStudyGuide(topic);
};

  // Pre-fill chat with request to study prayer or study topic
  const startChatWithPrompt = (prompt: string) => {
    setSelectedBlogPost(null);
    setSelectedPrayer(null);
    setActiveTab("chat");
    if (!isSignedIn) {
      requestLogin();
      return;
    }
    setChatPrompt(prompt);
    // Clear prompt shortly after to avoid endless loop triggers
    setTimeout(() => setChatPrompt(""), 500);
  };

  // Filter prayers
  const filteredPrayers = TRADITIONAL_PRAYERS.filter(p => {
    const matchesSearch = p.title.toLowerCase().includes(prayerSearch.toLowerCase()) || 
                          p.text.toLowerCase().includes(prayerSearch.toLowerCase()) ||
                          (p.latinTitle && p.latinTitle.toLowerCase().includes(prayerSearch.toLowerCase()));
    const matchesCat = selectedPrayerCategory === "Todos" || p.category === selectedPrayerCategory;
    return matchesSearch && matchesCat;
  });

  



const blogPosts = publishedBlogPosts;

const normalizedBlogSearch = blogSearch.trim().toLowerCase();

const filteredBlogPosts = blogPosts.filter((post) => {
  if (!normalizedBlogSearch) {
    return true;
  }

  return (
    post.title.toLowerCase().includes(normalizedBlogSearch) ||
    post.summary.toLowerCase().includes(normalizedBlogSearch) ||
    post.category.toLowerCase().includes(normalizedBlogSearch) ||
    (post.tags ?? []).some((tag) =>
      tag.toLowerCase().includes(normalizedBlogSearch)
    )
  );
});





  
return (
  <div
    // Altura fixa da tela: quem rola é só o conteúdo (e o menu lateral), nunca a página
    // inteira — senão o conteúdo subia e deixava uma faixa vazia embaixo.
    className={`h-screen h-[100dvh] overflow-hidden flex ${
      isDarkMode
        ? "mc-dark bg-stone-950 text-stone-200"
        : "bg-nature-bg text-nature-text"
    }`}
    id="app-container"
  >
    {showAuthModal && (
      <AuthModal
        onClose={() => {
          setShowAuthModal(false);
          // O perfil acabou de ser criado/sincronizado no login: carrega já os créditos.
          void reloadUserProfile();
          showToast("success", "Bem-vindo(a) de volta!", "A paz de Cristo! Você já pode conversar com o Irmão Teófilo.", 4500);
        }}
        onDismiss={() => setShowAuthModal(false)}
      />
    )}
    <Toasts toasts={toasts} onDismiss={dismissToast} />

    {showSupportModal && (
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
        onClick={() => setShowSupportModal(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="support-modal-title"
          className={`relative w-full max-w-sm rounded-2xl border p-6 shadow-2xl ${
            isDarkMode
              ? "border-stone-700 bg-stone-900 text-white"
              : "border-stone-200 bg-white text-stone-900"
          }`}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setShowSupportModal(false)}
            className={`absolute right-4 top-4 rounded-full p-2 transition ${
              isDarkMode
                ? "text-stone-400 hover:bg-stone-800 hover:text-white"
                : "text-stone-500 hover:bg-stone-100 hover:text-stone-900"
            }`}
            aria-label="Fechar suporte"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
              <LifeBuoy className="h-7 w-7 text-amber-700" />
            </div>

            <h2
              id="support-modal-title"
              className="text-xl font-bold"
            >
              Suporte
            </h2>

            <p
              className={`mt-2 text-sm ${
                isDarkMode ? "text-stone-400" : "text-stone-600"
              }`}
            >
              Escolha por onde deseja falar conosco.
            </p>
          </div>

          <div className="space-y-3">
            <a
              href="https://chat.whatsapp.com/JqXdWPrCVxz1NC9dXyMdso"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setShowSupportModal(false)}
              className="flex w-full items-center justify-center rounded-xl bg-green-600 px-4 py-3 font-semibold text-white transition hover:bg-green-700"
            >
              Abrir WhatsApp
            </a>

            <a
              href="https://t.me/+EOUhr0Xa2_00NDQ5"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setShowSupportModal(false)}
              className="flex w-full items-center justify-center rounded-xl bg-sky-600 px-4 py-3 font-semibold text-white transition hover:bg-sky-700"
            >
              Abrir Telegram
            </a>

            <button
              type="button"
              onClick={() => setShowSupportModal(false)}
              className={`w-full rounded-xl border px-4 py-3 font-medium transition ${
                isDarkMode
                  ? "border-stone-700 text-stone-300 hover:bg-stone-800"
                  : "border-stone-300 text-stone-700 hover:bg-stone-100"
              }`}
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    )}

    {/* Sidebar Navigation */}





      <aside className={`w-80 h-full overflow-y-auto border-r flex flex-col justify-between shrink-0 hidden md:flex ${isDarkMode ? "bg-stone-900 border-stone-800" : "bg-nature-sidebar border-nature-border"}`} id="app-sidebar">
        <div className="p-6">
          
          



{/* Logo / Brand Header */}
<div className="mb-8 text-center" id="sidebar-brand">

  <img
    src="/images/irmao-teofilo-avatar.webp"
    alt="Irmão Teófilo"
    className="mx-auto w-28 h-28 rounded-full object-cover border-4 border-amber-500 shadow-xl"
  />

  <h1
    className={`mt-4 text-xl font-serif font-bold ${
      isDarkMode ? "text-stone-100" : "text-nature-heading"
    }`}
  >
    Manual Católico
  </h1>

  <p
    className={`text-sm font-semibold ${
      isDarkMode ? "text-amber-400" : "text-amber-700"
    }`}
  >
    Irmão Teófilo
  </p>

  <p
    className={`text-xs mt-1 ${
      isDarkMode ? "text-stone-400" : "text-nature-muted"
    }`}
  >
    Servo da Verdade e da Tradição
  </p>

</div>





          {/* Navigation Links */}
          <nav className="space-y-1 overflow-y-auto max-h-[60vh] pr-1" id="sidebar-nav" aria-label="Seções do site">
            <div className={`text-[10px] uppercase tracking-widest font-bold mb-3 px-3 ${isDarkMode ? "text-stone-400" : "text-nature-muted"}`}>
              Módulos e Recursos
            </div>
            {NAV_ITEMS.filter((item) => !item.adminOnly || userProfile?.role === "admin").map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.tab;
              return (
                <a
                  key={item.tab}
                  href={TAB_ROUTES[item.tab]}
                  onClick={linkClick(() => navigateTo(item.tab))}
                  aria-current={active ? "page" : undefined}
                  className={`mc-nav-link w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                    active
                      ? (isDarkMode ? "mc-nav-active bg-stone-800 text-white shadow-xs border border-stone-700" : "mc-nav-active bg-white text-nature-primary shadow-xs border border-nature-border")
                      : (isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]")
                  }`}
                  id={`nav-${item.tab}-btn`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${item.adminOnly ? "text-amber-600" : "text-nature-primary"}`} />
                  {item.label}
                </a>
              );
            })}
            <button
              type="button"
              onClick={() => setShowSupportModal(true)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]"
              }`}
              id="nav-support-btn"
            >
              <LifeBuoy className="w-4 h-4 shrink-0 text-nature-primary" />
              Suporte
            </button>
          </nav>

        </div>

        {/* Inspiradora Quote */}
        <div className="p-6 border-t border-nature-border/60" id="sidebar-footer">
          <div className={`rounded-xl p-4 transition-colors ${isDarkMode ? "bg-stone-800/60" : "bg-[#EAE5D8]"}`}>
            <p className={`text-xs leading-relaxed italic ${isDarkMode ? "text-stone-300" : "text-nature-secondary"}`}>
              "Onde houver dúvida, que eu leve a fé. Onde houver desespero, que eu leve a esperança."
            </p>
            <p className={`text-[9px] mt-2 font-bold uppercase tracking-wider ${isDarkMode ? "text-stone-400" : "text-nature-muted"}`}>
              São Francisco de Assis
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden" id="main-content-wrapper">
        
        {/* Header / Status Bar */}
        <header className={`h-16 flex items-center justify-between px-6 border-b shrink-0 ${isDarkMode ? "bg-stone-900 border-stone-800" : "bg-white border-nature-border"}`} id="app-header">
          <div className="flex items-center gap-3">
            {/* Mobile Nav Toggle / Tab Icons (fallback for small viewports) */}
            




<div className="flex md:hidden items-center gap-3" id="mobile-nav">
  <button
    type="button"
    onClick={() => setIsMobileMenuOpen(true)}
    aria-label="Abrir menu"
    className={`p-2 rounded-lg border ${
      isDarkMode
        ? "bg-stone-800 border-stone-700 text-stone-100"
        : "bg-stone-50 border-nature-border text-nature-primary"
    }`}
  >
    <Menu className="w-5 h-5" />
  </button>

  <a href="/" onClick={linkClick(() => navigateTo("home"))} className="font-serif text-sm font-bold">
    Manual Católico
  </a>
</div>





            {/* Status indicator */}
            <div className="items-center gap-2 hidden sm:flex" id="server-status">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? "text-stone-400" : "text-nature-secondary"}`}>
                O Amor de Cristo nos Uniu!
              </span>
            </div>
          </div>

          {/* Right items: Current Date & Theme Toggle */}
          <div className="flex items-center gap-4" id="header-actions">

{!isSignedIn && authChecked && (
  <button
    type="button"
    onClick={requestLogin}
    className="mc-cta flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold bg-nature-primary"
    id="header-login-btn"
  >
    <LogIn className="w-4 h-4" />
    Entrar
  </button>
)}
{firebaseUser && (
  <button
    onClick={() => {
      void signOut(auth);
      showToast("info", "Você saiu da sua conta", "Volte sempre. Que Deus te abençoe!", 3500);
    }}
    className={`rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
      isDarkMode
        ? "bg-stone-800 border-stone-700 text-stone-200 hover:bg-stone-700"
        : "bg-stone-50 border-nature-border text-nature-primary hover:bg-[#EAE5D8]"
    }`}
  >
    Sair
  </button>
)}


            <span className={`text-xs font-medium hidden lg:inline-block ${isDarkMode ? "text-stone-400" : "text-nature-secondary"}`}>
              {new Date().toLocaleDateString("pt-BR", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
            </span>
            
            {/* Theme Toggle */}
            <button 
              onClick={() => setIsDarkMode(!isDarkMode)}
              className={`p-2 rounded-lg border transition-colors ${
                isDarkMode 
                  ? "bg-stone-800 border-stone-700 hover:bg-stone-700 text-amber-400" 
                  : "bg-stone-50 border-nature-border hover:bg-[#EAE5D8] text-nature-primary"
              }`}
              title={isDarkMode ? "Mudar para Modo Claro" : "Mudar para Modo Escuro"}
              id="theme-toggle-btn"
            >
              {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        



        </header>

        



        {/* Menu lateral do celular */}
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-[9999] md:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-black/60"
              onClick={() => setIsMobileMenuOpen(false)}
              aria-label="Fechar menu"
            />

            <aside
              className={`absolute left-0 top-0 flex h-full w-[85%] max-w-80 flex-col shadow-2xl ${
                isDarkMode
                  ? "bg-stone-900 text-stone-100"
                  : "bg-nature-sidebar text-nature-text"
              }`}
            >
              <div className="flex items-center justify-between border-b border-nature-border p-5">
                <div>
                  <h2 className="font-serif text-lg font-bold">
                    Manual Católico
                  </h2>

                  <p className="text-xs text-nature-muted">
                    Irmão Teófilo
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="rounded-lg p-2"
                  aria-label="Fechar menu"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>

              



              <nav className="flex-1 overflow-y-auto p-4 space-y-1" aria-label="Seções do site">
                {NAV_ITEMS.filter((item) => !item.adminOnly || userProfile?.role === "admin").map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.tab}
                      href={TAB_ROUTES[item.tab]}
                      onClick={linkClick(() => navigateTo(item.tab))}
                      aria-current={activeTab === item.tab ? "page" : undefined}
                      className={`w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-black/5 dark:hover:bg-white/10 ${activeTab === item.tab ? "mc-nav-active" : ""}`}
                    >
                      <Icon className={`h-5 w-5 ${item.adminOnly ? "text-amber-600" : ""}`} />
                      {item.mobileLabel || item.label}
                    </a>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setShowSupportModal(true);
                  }}
                  className="w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <LifeBuoy className="h-5 w-5" />
                  Suporte
                </button>
                {!isSignedIn && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      requestLogin();
                    }}
                    className="mc-cta w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 mt-3 font-bold bg-nature-primary"
                  >
                    <LogIn className="h-5 w-5" />
                    Entrar ou criar conta
                  </button>
                )}
              </nav>





            </aside>
          </div>
        )}






        {/* Main Workspace content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8" id="tab-container">
          <div key={`${activeTab}:${selectedBlogPost?.slug || ""}:${selectedPrayer?.id || ""}`} className="mc-page">








          {/* TAB 0: HOME / INÍCIO DASHBOARD */}
          {activeTab === "home" && (
            <HomeDashboard 
              saint={santo}
              liturgia={liturgia}
              loadingSaint={loadingSanto}
              loadingLiturgia={loadingLiturgia}
              latestArticles={publishedBlogPosts.slice(0, 4)}
              loadingArticles={loadingPublishedBlogPosts}
              onOpenArticle={openArticle}
              onNavigateToTab={(tab, arg) => {
                const prayerFromHome = tab === "oracoes" && arg ? TRADITIONAL_PRAYERS.find((p) => p.id === arg) || null : null;
                if (tab === "estudos" && arg) {
                  handleStudyTopicChange(arg);
                } else if (tab === "oracoes" && arg && !prayerFromHome) {
                  setSelectedPrayerCategory(arg);
                }
                if (tab === "chat" && !isSignedIn) requestLogin();
                setSelectedPrayer(prayerFromHome);
                setActiveTab(tab);
              }}
              isDarkMode={isDarkMode}
            />
          )}

          {/* TAB 1: CONVERSA / CHAT */}
          {activeTab === "chat" && (
            <div className="h-full" id="chat-tab-pane">
              

<TeofiloChat
  initialPrompt={chatPrompt}
  isSignedIn={isSignedIn}
  onRequestLogin={requestLogin}
  onBuyCredits={() => navigateTo("profile")}
  onCreditsChange={(remainingCredits) => {
    setOffers(remainingCredits);

    setUserProfile((previousProfile: any) => {
      if (!previousProfile) {
        return previousProfile;
      }

      return {
        ...previousProfile,
        credits: remainingCredits,
      };
    });
  }}
/>



            </div>
          )}

          {/* TAB: DOAÇÕES / APOIO */}
          {activeTab === "donations" && (
            <Donations 
              onDonate={handleDonate}
              isDarkMode={isDarkMode}
            />
          )}

          

{/* TAB: PERFIL / COMPRA DE OFERTAS */}
{activeTab === "profile" && !isSignedIn && (
  <SignInRequired
    title="Entre para ver seu perfil"
    text="No perfil você acompanha seus créditos, compra planos, vê o histórico e as orações favoritas."
    onLogin={requestLogin}
  />
)}

{activeTab === "profile" && isSignedIn && (
  <UserProfile
    isDarkMode={isDarkMode}
    setIsDarkMode={setIsDarkMode}
    
    
    favorites={favorites}
    onRemoveFavorite={handleRemoveFavorite}
    userLogs={userLogs}
    isPremium={offers >= 200}
    userProfile={userProfile}
    onNotify={showToast}
    onProfileRefresh={reloadUserProfile}
    onNavigateToTab={(tab, arg) => {
      const prayer = tab === "oracoes" && arg ? TRADITIONAL_PRAYERS.find((p) => p.id === arg) || null : null;
      if (tab === "estudos" && arg) {
        handleStudyTopicChange(arg);
      } else if (tab === "oracoes" && arg && !prayer) {
        setSelectedPrayerCategory(arg);
      }
      setSelectedPrayer(prayer);
      setActiveTab(tab);
    }}
    config={config}
  />
)}



          {/* TAB: ADMIN PANEL */}
          {activeTab === "admin" && userProfile?.role !== "admin" && (
            <SignInRequired
              title={isSignedIn ? "Acesso restrito" : "Entre como administrador"}
              text={isSignedIn ? "Esta área é exclusiva da administração do Manual Católico." : "O painel administrativo exige login com uma conta de administrador."}
              onLogin={isSignedIn ? undefined : requestLogin}
            />
          )}

          {activeTab === "admin" && userProfile?.role === "admin" && (
  <AdminPanel
    config={config}
    onUpdateConfig={setConfig}
    userLogs={userLogs}
    isDarkMode={isDarkMode}
  />
)}



          {/* TAB 2: LITURGIA DIÁRIA */}
          {activeTab === "liturgia" && (
            <div className="max-w-4xl mx-auto space-y-6 animate-fade-in" id="liturgia-tab-pane">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                <div>
                  <h1 className="font-serif text-2xl font-bold text-nature-heading">Liturgia Diária</h1>
                  <p className="text-sm text-nature-secondary">Acompanhe a palavra sagrada da Igreja e medite diariamente.</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-nature-muted">Selecione o Dia:</span>
                  <input 
                    type="date" 
                    value={liturgiaDate} 
                    onChange={handleLiturgiaDateChange}
                    className="border border-nature-border rounded-lg p-2 text-sm bg-[#F9F7F2] dark:bg-stone-950 text-nature-text dark:text-stone-200 outline-none focus:border-nature-primary"
                  />
                </div>
              </div>

              {loadingLiturgia ? (
  <div className="flex flex-col items-center justify-center py-20 text-nature-secondary gap-3">
    <RefreshCw className="w-8 h-8 animate-spin text-nature-primary" />
    <span className="font-serif italic text-sm">
      O Irmão Teófilo está preparando os textos litúrgicos...
    </span>
  </div>
) : liturgiaError ? (
  <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center space-y-3">
    <p className="text-sm font-semibold text-red-700">
      {liturgiaError}
    </p>
    <a
      href="https://liturgiadiaria.edicoescnbb.com.br/"
      target="_blank"
      rel="noopener noreferrer"
      className="inline-block text-sm font-bold text-nature-primary underline"
    >
      Abrir a Liturgia Diária da CNBB
    </a>
  </div>
) : liturgia ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  
                  {/* Left Column: readings & text */}
                  <div className="lg:col-span-2 space-y-6">
                    {/* Liturgical Detail Header Card */}
                    <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs relative overflow-hidden">
                      <div className="flex items-center gap-3 mb-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold text-white shadow-xs`} style={{
                          backgroundColor: 
                            liturgia.cor === "Verde" ? "#166534" : 
                            liturgia.cor === "Branco" ? "#D97706" : 
                            liturgia.cor === "Roxo" ? "#6B21A8" : 
                            liturgia.cor === "Vermelho" ? "#991B1B" : 
                            liturgia.cor === "Rosa" ? "#DB2777" : "#1F2937"
                        }}>
                          Cor Litúrgica: {liturgia.cor}
                        </span>
                        <span className="text-xs font-semibold text-nature-secondary uppercase tracking-wider">
                          Tempo: {liturgia.tempo}
                        </span>
                      </div>
                      <h3 className="font-serif text-xl font-bold text-nature-heading mb-2">
                        {liturgia.diaLiturgico}
                      </h3>
                    </div>

                    {/* Primeira Leitura */}
                    <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                      <div className="flex justify-between items-center border-b border-nature-border pb-3 mb-4">
                        <span className="text-xs uppercase tracking-widest font-bold text-nature-muted">Primeira Leitura</span>
                        <span className="text-xs font-serif font-semibold text-nature-primary italic">{liturgia.primeiraLeitura.referencia}</span>
                      </div>
                      <div className="prose prose-stone max-w-none text-nature-text dark:text-stone-200 leading-relaxed text-sm whitespace-pre-line">
                        {liturgia.primeiraLeitura.texto}
                      </div>
                    </div>

                    {/* Salmo Responsorial */}
                    <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                      <div className="flex justify-between items-center border-b border-nature-border pb-3 mb-4">
                        <span className="text-xs uppercase tracking-widest font-bold text-nature-muted">Salmo Responsorial</span>
                        <span className="text-xs font-serif font-semibold text-nature-primary italic">{liturgia.salmo.referencia}</span>
                      </div>
                      <div className="bg-nature-accent/50 dark:bg-stone-800/40 rounded-xl p-4 mb-4 border border-nature-border">
                        <span className="text-[10px] uppercase font-bold text-nature-secondary block mb-1">Refrão</span>
                        <p className="font-serif font-bold text-nature-heading italic text-sm">
                          — {liturgia.salmo.refrão}
                        </p>
                      </div>
                      <div className="prose prose-stone max-w-none text-nature-text dark:text-stone-200 leading-relaxed text-sm whitespace-pre-line italic">
                        {liturgia.salmo.texto}
                      </div>
                    </div>

                    {/* Segunda Leitura (domingos e solenidades) */}
                    {liturgia.segundaLeitura && (
                      <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                        <div className="flex justify-between items-center border-b border-nature-border pb-3 mb-4">
                          <span className="text-xs uppercase tracking-widest font-bold text-nature-muted">Segunda Leitura</span>
                          <span className="text-xs font-serif font-semibold text-nature-primary italic">{liturgia.segundaLeitura.referencia}</span>
                        </div>
                        <div className="prose prose-stone max-w-none text-nature-text dark:text-stone-200 leading-relaxed text-sm whitespace-pre-line">
                          {liturgia.segundaLeitura.texto}
                        </div>
                      </div>
                    )}

                    {/* Evangelho */}
                    <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                      <div className="flex justify-between items-center border-b border-nature-border pb-3 mb-4">
                        <span className="text-xs uppercase tracking-widest font-bold text-nature-muted">Evangelho</span>
                        <span className="text-xs font-serif font-semibold text-nature-primary italic">{liturgia.evangelho.referencia}</span>
                      </div>
                      <div className="prose prose-stone max-w-none text-nature-text dark:text-stone-200 leading-relaxed text-sm whitespace-pre-line">
                        {liturgia.evangelho.texto}
                      </div>
                    </div>

                    {liturgia.fonte && (
                      <p className="text-xs text-nature-muted text-center">
                        Leituras oficiais — fonte:{" "}
                        <a href={liturgia.fonte.url} target="_blank" rel="noopener noreferrer" className="underline font-semibold">
                          {liturgia.fonte.nome}
                        </a>
                      </p>
                    )}
                  </div>

                  {/* Right Column: Homily & actions */}
                  <div className="space-y-6">
                    <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                      <h4 className="font-serif text-lg font-bold text-nature-heading mb-3 flex items-center gap-2">
                        <span>🕊️</span> Reflexão Espiritual
                      </h4>
                      <p className="text-xs text-nature-secondary italic mb-4">Meditação guiada pelo Irmão Teófilo</p>
                      <div className="text-sm text-nature-text dark:text-stone-200 leading-relaxed space-y-3 whitespace-pre-line">
                        {liturgia.reflexao || "A reflexão de hoje ainda está sendo preparada. As leituras ao lado são as oficiais do dia."}
                      </div>
                    </div>

                    <div className="bg-nature-sidebar dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                      <h4 className="font-serif text-sm font-bold text-nature-heading mb-2">Refletir com o Irmão Teófilo</h4>
                      <p className="text-xs text-nature-secondary mb-4 leading-relaxed">
                        Inicie um diálogo inteligente com o Irmão Teófilo sobre as leituras litúrgicas de hoje.
                      </p>
                      <button 
                        onClick={() => startChatWithPrompt(`Irmão Teófilo, gostaria de refletir sobre as leituras litúrgicas de hoje (${liturgia.diaLiturgico}) que falam de ${liturgia.evangelho.referencia}. Como posso aplicar esses ensinamentos na minha conduta cristã?`)}
                        className="w-full py-2.5 px-4 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center gap-2"
                      >
                        Estudar Leituras no Chat
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                </div>
              


) : (
  <div
    className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-8 text-center"
    id="liturgia-error"
  >
    <p className="text-sm text-nature-secondary">
      Não foi possível carregar as leituras para a data selecionada.
    </p>
  </div>
)}





            </div>
          )}

          {/* TAB 3: SANTO DO DIA */}
          {activeTab === "santo" && (
            <div className="max-w-3xl mx-auto space-y-6 animate-fade-in" id="santo-tab-pane">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                <div>
                  <h1 className="font-serif text-2xl font-bold text-nature-heading">Santo do Dia</h1>
                  <p className="text-sm text-nature-secondary">Conheça o exemplo heróico de santidade, virtude e fé daqueles que nos precederam.</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-nature-muted">Selecione o Dia:</span>
                  <input 
                    type="date" 
                    value={santoDate} 
                    min={shiftDateKey(brazilToday(), -366)}
                    max={shiftDateKey(brazilToday(), 366)}
                    onChange={handleSantoDateChange}
                    className="border border-nature-border rounded-lg p-2 text-sm bg-[#F9F7F2] dark:bg-stone-950 text-nature-text dark:text-stone-200 outline-none focus:border-nature-primary"
                  />
                </div>
              </div>

              {loadingSanto ? (
  <div className="flex flex-col items-center justify-center py-20 text-nature-secondary gap-3">
    <RefreshCw className="w-8 h-8 animate-spin text-nature-primary" />
    <span className="font-serif italic text-sm">
      O Irmão Teófilo está buscando a história dos santos nos arquivos e documentos...
    </span>
  </div>
) : santoError ? (
  <div
    className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900 dark:bg-red-950/30"
    id="santo-error"
  >
    <p className="text-sm font-semibold text-red-700 dark:text-red-300">
      {santoError}
    </p>
  </div>
) : santo ? (
                <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl overflow-hidden shadow-xs" id="santo-card">
                  {/* Banner Header Accent */}
                  <div className="h-3 bg-nature-primary" />

                  <div className="p-8 space-y-6">
                    {/* Santo Intro */}
                    <div className="text-center space-y-2 border-b border-nature-border pb-6">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-nature-muted">Exemplo de Vida e Graça</span>
                      <h3 className="font-serif text-3xl font-bold text-nature-heading">{santo.nome}</h3>
                      <p className="text-sm text-nature-primary font-medium italic">{santo.epiteto}</p>
                      <span className="inline-block bg-nature-accent text-nature-secondary px-3 py-1 rounded-full text-xs font-medium border border-nature-border/40 mt-1">
                        Período: {santo.periodo}
                      </span>
                      {santo.fonte?.nome && (
                        <p className="text-[11px] text-nature-muted pt-1" id="santo-fonte">
                          Fonte: {santo.fonte.nome}
                        </p>
                      )}
                    </div>

                    {/* Santo História */}
                    <div className="space-y-4">
                      <h4 className="font-serif text-lg font-bold text-nature-heading">História e Virtudes</h4>
                      <div className="text-sm text-nature-text dark:text-stone-200 leading-relaxed whitespace-pre-line space-y-3">
                        {santo.historia}
                      </div>
                    </div>

                    {/* Santo Reflexão */}
                    <div className="bg-nature-bg dark:bg-stone-800/30 rounded-2xl p-6 border border-nature-border space-y-2">
                      <h4 className="font-serif text-sm font-bold text-nature-heading flex items-center gap-1.5">
                        <span>🕯️</span> Reflexão para Hoje
                      </h4>
                      <p className="text-sm text-nature-secondary leading-relaxed italic">
                        {santo.reflexao}
                      </p>
                    </div>

                    {/* Santo Oração */}
                    <div className="bg-[#F1EDE4] dark:bg-stone-950/40 rounded-2xl p-6 border border-nature-border/60 text-center space-y-3">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-nature-muted">Oração do Santo</span>
                      <p className="font-serif text-base text-nature-heading italic leading-relaxed max-w-xl mx-auto">
                        "{santo.oracao}"
                      </p>
                    </div>

                    {/* Action buttons */}
                    <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-nature-border">
                      <button 
                        onClick={() => startChatWithPrompt(`Irmão Teófilo, gostaria de meditar profundamente sobre a vida e as virtudes de ${santo.nome} (${santo.periodo}), especialmente em como cultivar essa reflexão: "${santo.reflexao}" no meu dia a dia. Pode me dar sugestões práticas?`)}
                        className="flex-1 py-3 px-4 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center gap-2"
                      >
                        Pedir Direção Espiritual Baseada em {santo.nome}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-8 text-center" id="santo-error">
                  <p className="text-sm text-nature-secondary">Não foi possível carregar a história do santo da data selecionada.</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: GUIA DE ESTUDOS */}
          {activeTab === "estudos" && (
            <div className="max-w-4xl mx-auto space-y-6 animate-fade-in" id="estudos-tab-pane">
              <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs space-y-4">
                <div>
                  <h1 className="font-serif text-2xl font-bold text-nature-heading">Guia Temático de Estudos</h1>
                  <p className="text-sm text-nature-secondary">Estude temas fundamentais da doutrina, teologia e moral católica de forma ordenada e aprofundada.</p>
                </div>
                
                {/* Topic selection chips */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-nature-border/60" id="topic-chips">
                  {[
                    "Sacramentos", 
                    "Fé e Razão", 
                    "Os 10 Mandamentos", 
                    "Mariologia", 
                    "Eucaristia", 
                    "Virtudes Cardeais", 
                    "A Sagrada Escritura"
                  ].map((topic) => (
                    <button
                      key={topic}
                      onClick={() => handleStudyTopicChange(topic)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                        studyTopic === topic
                          ? "bg-nature-primary border-nature-primary text-white shadow-xs"
                          : "bg-nature-bg dark:bg-stone-850 border-nature-border text-nature-secondary hover:border-nature-primary"
                      }`}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>

             {loadingStudy ? (
  <div className="flex flex-col items-center justify-center py-20 text-nature-secondary gap-3">
    <RefreshCw className="w-8 h-8 animate-spin text-nature-primary" />
    <span className="font-serif italic text-sm">
      O Irmão Teófilo está reunindo os dados do Catecismo e as citações bíblicas...
    </span>
  </div>
) : studyError ? (
  <div
    className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900 dark:bg-red-950/30"
    id="study-error"
  >
    <p className="text-sm font-semibold text-red-700 dark:text-red-300">
      {studyError}
    </p>
  </div>
) : studyGuide ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  
                  {/* Left content column */}
                  <div className="md:col-span-2 space-y-6">
                    {/* Intro & Pontos */}
                    <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs space-y-4">
                      <h3 className="font-serif text-lg font-bold text-nature-heading flex items-center gap-2">
                        <BookCheck className="w-5 h-5 text-nature-primary" />
                        Visão Geral e Pontos Chave: {studyTopic}
                      </h3>
                      <p className="text-sm text-nature-text dark:text-stone-200 leading-relaxed whitespace-pre-line">
                        {studyGuide.introducao}
                      </p>
                      
                      <div className="pt-4 border-t border-nature-border/60 space-y-3">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-nature-muted block">Fundamentos Principais</span>
                        <ul className="space-y-3">
                          {studyGuide.pontosChave.map((pt, i) => (
                            <li key={i} className="flex gap-3 text-sm text-nature-text dark:text-stone-200">
                              <span className="text-nature-primary font-bold">{i + 1}.</span>
                              <span className="leading-relaxed">{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Questões de reflexão */}
                    <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs space-y-3">
                      <h4 className="font-serif text-sm font-bold text-nature-heading uppercase tracking-wider text-nature-muted">Questões para Meditação</h4>
                      <div className="grid grid-cols-1 gap-3">
                        {studyGuide.perguntasReflexao.map((q, i) => (
                          <div key={i} className="p-4 bg-nature-bg dark:bg-stone-850 border border-nature-border rounded-xl">
                            <p className="text-sm font-medium text-nature-heading leading-relaxed">
                              {q}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right resources column */}
                  <div className="space-y-6">
                    {/* Catecismo References */}
                    <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs space-y-3">
                      <h4 className="font-serif text-xs font-bold text-nature-heading uppercase tracking-widest text-nature-muted">Referências do Catecismo</h4>
                      <div className="space-y-2">
                        {studyGuide.referenciasCatecismo.map((ref, idx) => (
                          <div key={idx} className="p-3 bg-nature-sidebar dark:bg-stone-850 rounded-xl border border-nature-border text-xs text-nature-text dark:text-stone-200">
                            {ref}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Bíblicas References */}
                    <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs space-y-3">
                      <h4 className="font-serif text-xs font-bold text-nature-heading uppercase tracking-widest text-nature-muted">Passagens Bíblicas</h4>
                      <div className="space-y-2">
                        {studyGuide.referenciasBiblicas.map((ref, idx) => (
                          <div key={idx} className="p-3 bg-nature-sidebar dark:bg-stone-850 rounded-xl border border-nature-border text-xs text-nature-text dark:text-stone-200 font-serif italic">
                            {ref}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Direct Study Button */}
                    <div className="bg-nature-sidebar dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs space-y-3 text-center">
                      <p className="text-xs text-nature-secondary leading-relaxed">
                        Quer aprofundar esse tema? Chame o Irmão Teófilo para tirar dúvidas ou fazer um exame de consciência guiado.
                      </p>
                      <button 
                        onClick={() => startChatWithPrompt(`Irmão Teófilo, gostaria de iniciar um estudo guiado detalhado sobre "${studyTopic}". Por favor, explique-me os pontos-chave doutrinários e as principais referências bíblicas e do Catecismo da Igreja Católica.`)}
                        className="w-full py-2.5 px-4 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center gap-2"
                      >
                        Estudar Tema no Chat
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                </div>
              ) : (
                <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-8 text-center" id="study-error">
                  <p className="text-sm text-nature-secondary">Não foi possível carregar o guia de estudo.</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: DEVOCIONÁRIO (ORAÇÕES) */}
          {activeTab === "oracoes" && (
            <div className="max-w-4xl mx-auto space-y-6 animate-fade-in" id="oracoes-tab-pane">
              
              {/* Filter and search panel */}
              <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    {selectedPrayer ? (
                      <h2 className="font-serif text-2xl font-bold text-nature-heading">Devocionário Católico</h2>
                    ) : (
                      <h1 className="font-serif text-2xl font-bold text-nature-heading">Orações Católicas — Devocionário</h1>
                    )}
                    <p className="text-sm text-nature-secondary">Coleção de orações tradicionais, salmos e súplicas da herança de fé.</p>
                  </div>
                  
                  {/* Search box */}
                  <div className="relative w-full sm:w-64">
                    <input 
                      type="text" 
                      value={prayerSearch} 
                      onChange={(e) => setPrayerSearch(e.target.value)}
                      placeholder="Buscar oração ou salmo..."
                      className="w-full pl-9 pr-4 py-2 border border-nature-border rounded-xl text-sm bg-[#F9F7F2] dark:bg-stone-950 text-nature-text dark:text-stone-200 outline-none focus:border-nature-primary"
                    />
                    <Search className="w-4 h-4 text-nature-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                {/* Category selectors */}
                <div className="flex flex-wrap gap-2 pt-3 border-t border-nature-border/60" id="prayer-category-tabs">
                  {["Todos", "Diárias", "Marianas", "Ao Espírito Santo", "Devocionais", "Novenas", "Salmos"].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => { setSelectedPrayerCategory(cat); setSelectedPrayer(null); }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        selectedPrayerCategory === cat
                          ? "bg-nature-primary border-nature-primary text-white shadow-xs"
                          : "bg-nature-bg dark:bg-stone-850 border-nature-border text-nature-secondary hover:border-nature-primary"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {selectedPrayer ? (
                /* Prayer detail view */
                <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-8 shadow-xs space-y-6 relative animate-fade-in" id="prayer-detail-card">
                  <button 
                    onClick={() => setSelectedPrayer(null)}
                    className="text-xs text-nature-primary hover:underline font-bold mb-4 inline-block"
                  >
                    ← Voltar ao Devocionário
                  </button>

                  <div className="flex justify-end gap-2 -mt-2">
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(selectedPrayer)}
                      className={`mc-fav-btn flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold ${favorites.some((f) => f.id === selectedPrayer.id) ? "mc-fav-on" : ""}`}
                      aria-pressed={favorites.some((f) => f.id === selectedPrayer.id)}
                    >
                      <Heart className="w-4 h-4" />
                      {favorites.some((f) => f.id === selectedPrayer.id) ? "Nos favoritos" : "Favoritar"}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const url = `${window.location.origin}${PRAYER_PREFIX}${encodeURIComponent(selectedPrayer.id)}`;
                        try {
                          if (navigator.share) await navigator.share({ title: selectedPrayer.title, url });
                          else {
                            await navigator.clipboard.writeText(url);
                            showToast("success", "Link copiado", "Envie para quem você quiser.", 3000);
                          }
                        } catch { /* compartilhamento cancelado */ }
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold"
                    >
                      <Share2 className="w-4 h-4" />
                      Compartilhar
                    </button>
                  </div>

                  <div className="text-center space-y-1 pb-4 border-b border-nature-border/60">
                    <span className="text-[9px] uppercase tracking-widest font-bold text-nature-muted">{selectedPrayer.category}</span>
                    <h1 className="font-serif text-2xl font-bold text-nature-heading">{selectedPrayer.title}</h1>
                    {selectedPrayer.latinTitle && (
                      <p className="text-xs text-nature-secondary italic font-serif">"{selectedPrayer.latinTitle}"</p>
                    )}
                  </div>

                  {/* Prayer Body */}
                  <div className="font-serif text-base text-nature-heading leading-relaxed text-center py-6 px-4 md:px-12 max-w-2xl mx-auto whitespace-pre-wrap italic bg-nature-bg dark:bg-stone-950/40 border border-nature-border/40 rounded-2xl">
                    {selectedPrayer.text}
                  </div>

                  {/* Reflection & Assistance info */}
                  {selectedPrayer.reflection && (
                    <div className="pt-4 border-t border-nature-border/60">
                      <h4 className="text-xs font-bold uppercase tracking-widest text-nature-muted mb-2">Comentário Litúrgico e Doutrinário</h4>
                      <p className="text-sm text-nature-secondary leading-relaxed leading-relaxed italic">
                        {selectedPrayer.reflection}
                      </p>
                    </div>
                  )}

                  {/* Prompt with Irmão Teófilo */}
                  <div className="p-4 bg-[#F1EDE4] dark:bg-stone-850 rounded-xl border border-nature-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p className="text-xs text-nature-secondary leading-relaxed max-w-md">
                      Deseja refletir profundamente sobre o significado teológico das petições contidas no <strong>{selectedPrayer.title}</strong> com o Irmão Teófilo?
                    </p>
                    <button
                      onClick={() => startChatWithPrompt(`Irmão Teófilo, gostaria de meditar espiritualmente na oração do "${selectedPrayer.title}". Pode me explicar a beleza mística e teológica desse texto e como rezá-lo com maior devoção no meu cotidiano?`)}
                      className="py-2 px-4 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs shrink-0 flex items-center gap-1.5"
                    >
                      Refletir no Chat
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ) : (
                /* Grid of prayers */
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="prayers-grid">
                  {filteredPrayers.length > 0 ? (
                    filteredPrayers.map((p) => (
                      <a 
                        key={p.id}
                        href={`${PRAYER_PREFIX}${encodeURIComponent(p.id)}`}
                        onClick={linkClick(() => setSelectedPrayer(p))}
                        className="mc-shine bg-white dark:bg-stone-900 border border-nature-border hover:border-nature-primary rounded-2xl p-5 cursor-pointer shadow-xs hover:shadow-sm transition-all duration-200 flex flex-col justify-between min-h-44 group relative"
                        id={`prayer-card-${p.id}`}
                      >
                        {favorites.some((f) => f.id === p.id) && (
                          <Heart className="mc-fav-badge absolute top-3 right-3 w-4 h-4" aria-label="Nos favoritos" />
                        )}
                        <div>
                          <div className="flex justify-between items-center mb-2">
                            <span className="text-[9px] uppercase tracking-wider text-nature-muted font-bold px-2 py-0.5 rounded-full bg-nature-bg dark:bg-stone-850">
                              {p.category}
                            </span>
                            {p.latinTitle && (
                              <span className="text-[10px] text-nature-primary font-serif italic">
                                {p.latinTitle}
                              </span>
                            )}
                          </div>
                          <h3 className="font-serif text-base font-bold text-nature-heading group-hover:text-nature-primary transition-colors">
                            {p.title}
                          </h3>
                          <p className="text-xs text-nature-secondary line-clamp-2 mt-2 leading-relaxed">
                            {p.text}
                          </p>
                        </div>
                        
                        <div className="flex items-center justify-between pt-3 border-t border-nature-border/40 mt-3 text-[10px] text-nature-muted">
                          <span>Toque para ver a oração completa</span>
                          <ArrowRight className="w-3 h-3 text-nature-primary group-hover:translate-x-1 transition-transform" />
                        </div>
                      </a>
                    ))
                  ) : (
                    <div className="col-span-2 bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-8 text-center">
                      <p className="text-sm text-nature-secondary">Nenhuma oração ou salmo encontrado.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: BLOG / FORMAÇÃO */}
          {activeTab === "blog" && (
            <div className="max-w-4xl mx-auto space-y-6 animate-fade-in" id="blog-tab-pane">
              
              





{loadingSelectedBlogPost ? (
  <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-nature-border bg-white py-20 text-nature-secondary shadow-xs dark:bg-stone-900">
    <RefreshCw className="h-8 w-8 animate-spin text-nature-primary" />

    <span className="font-serif text-sm italic">
      Carregando o artigo selecionado...
    </span>
  </div>
) : selectedBlogPostError ? (
  <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900 dark:bg-red-950/30">
    <p className="text-sm font-semibold text-red-700 dark:text-red-300">
      {selectedBlogPostError}
    </p>

    <button
      type="button"
      


onClick={() => {
  /* endereço atualizado pelo efeito de rotas */

  setSelectedBlogPostError(null);
  setSelectedBlogPost(null);
}}





      className="mt-4 rounded-xl bg-nature-primary px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-nature-heading"
    >
      Voltar aos artigos
    </button>
  </div>
) : selectedBlogPost ? (







                /* Detailed article reading pane */
                <article className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl overflow-hidden shadow-xs animate-fade-in" id="blog-detail-pane">
                  {selectedBlogPost.imageUrl && (
                    <div className="h-64 md:h-80 w-full overflow-hidden relative border-b border-nature-border">
                      



<img
  src={selectedBlogPost.imageUrl}
  alt={selectedBlogPost.imageAlt || selectedBlogPost.title}
  width={1600}
  height={900}
  className="w-full h-full object-cover brightness-95"
  loading="eager"
  fetchPriority="high"
  referrerPolicy="no-referrer"
  onError={(event) => {
    const imageContainer =
      event.currentTarget.parentElement;

    if (imageContainer) {
      imageContainer.style.display = "none";
    }
  }}
/>







                      <div className="absolute inset-0 bg-linear-to-t from-black/50 to-transparent flex items-end p-8">
                        <div>
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-nature-primary text-white shadow-xs">
                            {selectedBlogPost.category}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="p-8 space-y-6">
                    


<button
  type="button"
  



onClick={() => {
  /* endereço atualizado pelo efeito de rotas */

  setSelectedBlogPost(null);
  setSelectedBlogPostError(null);
  void loadPublishedBlogPosts();
}}







  className="text-xs font-bold text-nature-primary hover:underline"
>
  ← Voltar aos Artigos
</button>





                    <div className="space-y-2">
                      <h1 className="font-serif text-3xl font-bold text-nature-heading leading-tight">{selectedBlogPost.title}</h1>
                      <div className="flex items-center gap-4 text-xs text-nature-secondary font-medium">
                        <span>Por {selectedBlogPost.author}</span>
                        <span>•</span>
                        <span>{selectedBlogPost.date}</span>
                        <span>•</span>
                        <span>{selectedBlogPost.readTime}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const url = `${window.location.origin}${BLOG_ROUTE_PREFIX}${encodeURIComponent(selectedBlogPost.slug)}`;
                          try {
                            if (navigator.share) await navigator.share({ title: selectedBlogPost.title, url });
                            else {
                              await navigator.clipboard.writeText(url);
                              showToast("success", "Link copiado", "Compartilhe este artigo com quem precisa.", 3000);
                            }
                          } catch { /* cancelado */ }
                        }}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold"
                      >
                        <Share2 className="w-4 h-4" /> Compartilhar
                      </button>
                      <a
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold"
                        href={`https://wa.me/?text=${encodeURIComponent(`${selectedBlogPost.title} — ${window.location.origin}${BLOG_ROUTE_PREFIX}${encodeURIComponent(selectedBlogPost.slug)}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Enviar no WhatsApp
                      </a>
                    </div>

                    <div className="max-w-none text-nature-text dark:text-stone-200" id="blog-article-content">
                      <ChatMarkdown content={selectedBlogPost.content} headingOffset={0} className="text-[15px]" />
                    </div>

                    {/* FAQ Accordion Block */}
                    {selectedBlogPost.faq && selectedBlogPost.faq.length > 0 && (
                      <div className="pt-6 border-t border-nature-border/60 space-y-4">
                        <h3 className="font-serif text-lg font-bold text-nature-heading flex items-center gap-1.5">
                          <span>❓</span> Perguntas Frequentes (FAQ)
                        </h3>
                        <div className="space-y-3">
                          {selectedBlogPost.faq.map((item, idx) => (
                            <details key={idx} className="group p-4 bg-nature-bg dark:bg-stone-850 border border-nature-border rounded-xl cursor-pointer">
                              <summary className="font-semibold text-sm text-nature-heading flex justify-between items-center outline-none list-none">
                                <span>{item.question}</span>
                                <span className="text-nature-primary transition-transform group-open:rotate-180 text-[10px]">▼</span>
                              </summary>
                              <p className="mt-3 text-xs text-nature-secondary leading-relaxed pl-1 whitespace-pre-line">
                                {item.answer}
                              </p>
                            </details>
                          ))}
                        </div>
                      </div>
                    )}

                    <RelatedArticles
                      current={selectedBlogPost}
                      posts={blogPosts}
                      onOpen={(post) => {
                        if (!post.slug) return;
                        openArticle(post.slug);
                      }}
                    />

                    {/* Footer discussion widget */}
                    <div className="p-6 bg-[#F1EDE4] dark:bg-stone-850 rounded-2xl border border-nature-border space-y-3 mt-8">
                      <h4 className="font-serif text-sm font-bold text-nature-heading flex items-center gap-1.5">
                        <Bookmark className="w-4 h-4 text-nature-primary" />
                        Refletir sobre esta leitura espiritual
                      </h4>
                      <p className="text-xs text-nature-secondary leading-relaxed">
                        Inicie uma conversa doutrinária sobre o artigo "<strong>{selectedBlogPost.title}</strong>" com o Irmão Teófilo para clarear dúvidas doutrinárias ou obter conselhos de oração baseados neste ensinamento.
                      </p>
                      <button 
                        onClick={() => startChatWithPrompt(`Irmão Teófilo, acabei de ler seu belíssimo artigo sobre "${selectedBlogPost.title}". Gostaria de aprofundar esse tema sob a ótica da minha caminhada cristã. Pode nos fornecer algumas direções ou conselhos adicionais sobre como aplicar isso no dia a dia?`)}
                        className="py-2.5 px-4 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5"
                      >
                        Estudar Artigo com Irmão Teófilo
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ) : (
                /* Blog post list */
                <div className="space-y-6">
                  <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                      <h1 className="font-serif text-2xl font-bold text-nature-heading">Artigos & Formação</h1>
                      <p className="text-sm text-nature-secondary">Aprofunde-se na teologia, história, doutrina e mística católica com textos selecionados.</p>
                    </div>
                    
                    <div className="relative w-full sm:w-64">
                      <input 
                        type="text" 
                        value={blogSearch} 
                        onChange={(e) => setBlogSearch(e.target.value)}
                        placeholder="Pesquisar artigos..."
                        className="w-full pl-9 pr-4 py-2 border border-nature-border rounded-xl text-sm bg-[#F9F7F2] dark:bg-stone-950 text-nature-text dark:text-stone-200 outline-none focus:border-nature-primary"
                      />
                      <Search className="w-4 h-4 text-nature-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>



{loadingPublishedBlogPosts && (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-label="Carregando artigos">
    {[0, 1, 2].map((n) => (
      <div key={n} className="mc-skeleton h-72 rounded-2xl" />
    ))}
  </div>
)}

{publishedBlogPostsError && (
  <div className="mb-6 rounded-xl border border-red-300 bg-red-50 p-4 text-red-700">
    {publishedBlogPostsError}
  </div>
)}

<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" id="blog-grid">




                   {loadingPublishedBlogPosts ? null : filteredBlogPosts.length > 0 ? (
                      filteredBlogPosts.map((post) => (
                        <a 
                          key={post.id}
                          href={`${BLOG_ROUTE_PREFIX}${encodeURIComponent(post.slug)}`}
                          onClick={linkClick(() => openArticle(post.slug))}
                          className="mc-shine bg-white dark:bg-stone-900 border border-nature-border hover:border-nature-primary rounded-2xl overflow-hidden shadow-xs hover:shadow-sm cursor-pointer transition-all duration-200 flex flex-col h-full group"
                          id={`blog-card-${post.id}`}
                        >
                          {post.imageUrl && (
                            <div className="h-44 overflow-hidden relative shrink-0 border-b border-nature-border">
                              

<img
  src={post.imageUrl}
  alt={post.imageAlt || post.title}
  width={640}
  height={360}
  decoding="async"
  className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
  loading="lazy"
  referrerPolicy="no-referrer"
  onError={(event) => {
    const imageContainer =
      event.currentTarget.parentElement;

    if (imageContainer) {
      imageContainer.style.display = "none";
    }
  }}
/>






                              <div className="absolute top-3 left-3">
                                <span className="px-2.5 py-1 rounded-lg text-[9px] font-bold bg-nature-primary text-white shadow-xs">
                                  {post.category}
                                </span>
                              </div>
                            </div>
                          )}
                          <div className="p-5 flex flex-col justify-between flex-1 space-y-4">
                            <div className="space-y-2">
                              <span className="text-[9px] text-nature-muted font-bold uppercase">{post.date}</span>
                              <h3 className="font-serif text-base font-bold text-nature-heading leading-tight group-hover:text-nature-primary transition-colors">
                                {post.title}
                              </h3>
                              <p className="text-xs text-nature-secondary line-clamp-3 leading-relaxed">
                                {post.summary}
                              </p>
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-nature-muted pt-3 border-t border-nature-border/40">
                              <span>{post.readTime}</span>
                              <span className="font-semibold text-nature-primary flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                                Ler Artigo <ArrowRight className="w-3 h-3" />
                              </span>
                            </div>
                          </div>
                        </a>
                      ))
                    ) : (
                      <div className="col-span-3 bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-8 text-center">
                        <p className="text-sm text-nature-secondary">Nenhum artigo encontrado.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Páginas institucionais e 404 */}
          {activeTab === "privacidade" && <PrivacyPage isDarkMode={isDarkMode} />}
          {activeTab === "termos" && <TermsPage isDarkMode={isDarkMode} />}
          {activeTab === "cookies" && (
            <CookiesPage isDarkMode={isDarkMode} onOpenPreferences={() => setCookiePrefsOpen(true)} />
          )}
          {activeTab === "contato" && <ContactPage isDarkMode={isDarkMode} />}
          {activeTab === "naoencontrado" && <NotFoundPage isDarkMode={isDarkMode} onHome={() => navigateTo("home")} />}

          </div>
          <SiteFooter isDarkMode={isDarkMode} onNavigate={navigateTo} />
        </div>
      </div>

      <CookieConsent
        forceOpen={cookiePrefsOpen}
        onClose={() => setCookiePrefsOpen(false)}
        onNavigate={navigateTo}
      />
    </div>
  );
}
