import React, { useState, useEffect } from "react";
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
  Gift
} from "lucide-react";
import TeofiloChat from "./components/TeofiloChat";
import HomeDashboard from "./components/HomeDashboard";
import UserProfile from "./components/UserProfile";
import Donations from "./components/Donations";
import AdminPanel from "./components/AdminPanel";
import { TRADITIONAL_PRAYERS } from "./data/prayers";
import { BLOG_POSTS } from "./data/blog";
import { Saint, Liturgy, StudyGuide, TraditionalPrayer, BlogPost, AdminConfig, UserLog } from "./types";
import { onAuthStateChanged, signOut, User as FirebaseUser } from "firebase/auth";
import { auth } from "./firebase";
import AuthModal from "./components/AuthModal";


export default function App() {
  const [activeTab, setActiveTab] = useState<string>("home");
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);
  const [chatPrompt, setChatPrompt] = useState<string>("");
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
const [userProfile, setUserProfile] = useState<any>(null);
const [authChecked, setAuthChecked] = useState(false);
const [showAuthModal, setShowAuthModal] = useState(false);

useEffect(() => {
  const unsubscribe = onAuthStateChanged(auth, async (user) => {
setFirebaseUser(user);
    setAuthChecked(true);
    setShowAuthModal(!user);

    if (!user) {
      setUserProfile(null);
      return;
    }

    try {
      const idToken = await user.getIdToken();

      const response = await fetch("/api/users/me", {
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

        const response = await fetch("/api/users/me", {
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
  const firestoreCredits = Number(userProfile?.credits ?? 0);
  setOffers(firestoreCredits);
}, [userProfile?.credits]);



  // System states (Durable Local Storage Sync)
  const [offers, setOffers] = useState<number>(0);

  const [favorites, setFavorites] = useState<TraditionalPrayer[]>(() => {
    const saved = localStorage.getItem("teofilo_favorites");
    return saved ? JSON.parse(saved) : [];
  });

 const [userLogs, setUserLogs] = useState<UserLog[]>([]);

  const [config, setConfig] = useState<AdminConfig>(() => {
    const saved = localStorage.getItem("teofilo_config");
    return saved ? JSON.parse(saved) : {
      costPerQuestion: 5,
      package50Price: 49,
package100Price: 120,
package200Price: 120,
      isAutoApprovalEnabled: false,
      seoTitleDefault: "Manual Católico - Orações, Liturgia e Inteligência Artificial",
      seoDescDefault: "Consulte a Bíblia, Catecismo e converse com o Irmão Teófilo."
    };
  });

  const [blogPosts, setBlogPosts] = useState<BlogPost[]>(() => {
    return BLOG_POSTS;
  });

  const [draftArticles, setDraftArticles] = useState<BlogPost[]>(() => {
    return [
      {
        id: "vida-contemplativa-teresinha",
        title: "A Pequena Via de Santa Teresinha do Menino Jesus",
        category: "Santos",
        summary: "Como atingir a santidade através das pequenas coisas do cotidiano, com amor extraordinário e abandono filial.",
        content: `Santa Teresinha do Menino Jesus, conhecida também como a Santa da Pequena Via, revolucionou a espiritualidade moderna ao mostrar que a santidade não está reservada apenas para aqueles que realizam grandes feitos heroicos, mas sim para quem realiza cada pequena ação do dia a dia com um amor extraordinário.

### O que é a Pequena Via?
Não se trata de um caminho fácil ou sem sacrifícios, mas de um caminho de infância espiritual. Teresinha reconhecia a sua pequenez espiritual e, em vez de desanimar, lançava-se com total confiança nos braços de Jesus, como uma criança que se deixa carregar pelo pai.

### Práticas diárias da Pequena Via:
1. **Fazer o bem em silêncio**: Sorria para aquela pessoa difícil ou faça um favor sem esperar nenhum agradecimento.
2. **Oferecer pequenos sacrifícios**: Ofereça o cansaço do trabalho ou um pequeno contratempo pela conversão dos pecadores.
3. **Confiança cega no Amor**: Não desanime com suas quedas diárias. Peça perdão e recomece imediatamente com alegria.`,
        readTime: "4 min de leitura",
        author: "Irmão Teófilo (Sugerido via IA)",
        date: "08 de Julho, 2026",
        imageUrl: "https://images.unsplash.com/photo-1544427920-c49ccfb85579?auto=format&fit=crop&q=80&w=600"
      }
    ];
  });

  // Local storage persistence side-effects
  

  useEffect(() => {
    localStorage.setItem("teofilo_favorites", JSON.stringify(favorites));
  }, [favorites]);

  

  useEffect(() => {
    localStorage.setItem("teofilo_config", JSON.stringify(config));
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

  const handleApproveArticle = (id: string) => {
    const article = draftArticles.find(a => a.id === id);
    if (article) {
      setBlogPosts(prev => [article, ...prev]);
      setDraftArticles(prev => prev.filter(a => a.id !== id));
      addLog("sistema", `Artigo "${article.title}" aprovado e publicado`);
    }
  };

  const handleRejectArticle = (id: string) => {
    setDraftArticles(prev => prev.filter(a => a.id !== id));
    addLog("sistema", `Rascunho de artigo rejeitado pelo administrador`);
  };

  const handleRemoveFavorite = (id: string) => {
    setFavorites(prev => prev.filter(p => p.id !== id));
  };

  const handleToggleFavorite = (prayer: TraditionalPrayer) => {
    setFavorites(prev => {
      const exists = prev.find(p => p.id === prayer.id);
      if (exists) {
        addLog("sistema", `Removeu oração "${prayer.title}" dos favoritos`);
        return prev.filter(p => p.id !== prayer.id);
      } else {
        addLog("sistema", `Adicionou oração "${prayer.title}" aos favoritos`);
        return [...prev, prayer];
      }
    });
  };

  // States for dynamic data fetching
  const [santoDate, setSantoDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [santo, setSanto] = useState<Saint | null>(null);
  const [loadingSanto, setLoadingSanto] = useState<boolean>(false);

  const [liturgiaDate, setLiturgiaDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [liturgia, setLiturgia] = useState<Liturgy | null>(null);
  const [loadingLiturgia, setLoadingLiturgia] = useState<boolean>(false);

  // States for studies
  const [studyTopic, setStudyTopic] = useState<string>("Sacramentos");
  const [studyGuide, setStudyGuide] = useState<StudyGuide | null>(null);
  const [loadingStudy, setLoadingStudy] = useState<boolean>(false);

  // Search and filter states
  const [prayerSearch, setPrayerSearch] = useState<string>("");
  const [selectedPrayerCategory, setSelectedPrayerCategory] = useState<string>("Todos");
  const [selectedPrayer, setSelectedPrayer] = useState<TraditionalPrayer | null>(null);

  const [blogSearch, setBlogSearch] = useState<string>("");
  const [selectedBlogPost, setSelectedBlogPost] = useState<BlogPost | null>(null);

  // Dynamic SEO Title, Meta Description and Schema.org JSON-LD structured data injection
  useEffect(() => {
    if (selectedBlogPost) {
      document.title = `${selectedBlogPost.title} | Manual Católico Irmão Teófilo`;
      
      let metaDesc = document.querySelector('meta[name="description"]');
      if (!metaDesc) {
        metaDesc = document.createElement('meta');
        metaDesc.setAttribute('name', 'description');
        document.head.appendChild(metaDesc);
      }
      metaDesc.setAttribute('content', selectedBlogPost.metaDescription || selectedBlogPost.summary);

      let schemaScript = document.getElementById("blog-post-schema");
      if (!schemaScript) {
        schemaScript = document.createElement("script");
        schemaScript.id = "blog-post-schema";
        schemaScript.setAttribute("type", "application/ld+json");
        document.head.appendChild(schemaScript);
      }
      
      const defaultSchema = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": selectedBlogPost.title,
        "description": selectedBlogPost.summary,
        "author": {
          "@type": "Person",
          "name": selectedBlogPost.author
        },
        "datePublished": selectedBlogPost.date || "2026-07-08",
        "publisher": {
          "@type": "Organization",
          "name": "Manual Católico - Irmão Teófilo"
        }
      };
      
      schemaScript.innerHTML = selectedBlogPost.schemaMarkup || JSON.stringify(defaultSchema);
    } else {
      document.title = "Manual Católico — Irmão Teófilo (Orações, Liturgia e Formação Inteligente)";
      const schemaScript = document.getElementById("blog-post-schema");
      if (schemaScript) {
        schemaScript.remove();
      }
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) {
        metaDesc.setAttribute('content', 'Plataforma Católica Tradicional Integrada com Inteligência Artificial para Orações, Estudos, Liturgia Diária e Santo do Dia.');
      }
    }
  }, [selectedBlogPost]);

  // Fetch Santo do Dia
  const fetchSanto = async (dateStr: string) => {
    setLoadingSanto(true);
    try {
      const res = await fetch("/api/santo-do-dia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: dateStr })
      });
      if (res.ok) {
        const data = await res.json();
        setSanto(data);
      }
    } catch (e) {
      console.error("Erro ao carregar santo do dia:", e);
    } finally {
      setLoadingSanto(false);
    }
  };

  // Fetch Liturgia
  const fetchLiturgia = async (dateStr: string) => {
    setLoadingLiturgia(true);
    try {
      const res = await fetch("/api/liturgia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: dateStr })
      });
      if (res.ok) {
        const data = await res.json();
        setLiturgia(data);
      }
    } catch (e) {
      console.error("Erro ao carregar liturgia:", e);
    } finally {
      setLoadingLiturgia(false);
    }
  };

  // Fetch Study Guide
  const fetchStudyGuide = async (topicStr: string) => {
    setLoadingStudy(true);
    try {
      const res = await fetch("/api/estudo-sugestao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topicStr })
      });
      if (res.ok) {
        const data = await res.json();
        setStudyGuide(data);
      }
    } catch (e) {
      console.error("Erro ao carregar guia de estudo:", e);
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
  const handleSantoDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSantoDate(val);
    fetchSanto(val);
  };

  const handleLiturgiaDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setLiturgiaDate(val);
    fetchLiturgia(val);
  };

  const handleStudyTopicChange = (topic: string) => {
    setStudyTopic(topic);
    fetchStudyGuide(topic);
  };

  // Pre-fill chat with request to study prayer or study topic
  const startChatWithPrompt = (prompt: string) => {
    setChatPrompt(prompt);
    setActiveTab("chat");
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

  // Filter blog posts
  const filteredBlogPosts = BLOG_POSTS.filter(post => 
    post.title.toLowerCase().includes(blogSearch.toLowerCase()) ||
    post.summary.toLowerCase().includes(blogSearch.toLowerCase()) ||
    post.category.toLowerCase().includes(blogSearch.toLowerCase())
  );

  return (
    <div className={`min-h-screen flex ${isDarkMode ? "bg-stone-950 text-stone-200" : "bg-nature-bg text-nature-text"}`} id="app-container">
     {authChecked && showAuthModal && (
  <AuthModal onClose={() => setShowAuthModal(false)} />
)} 
      {/* Sidebar Navigation */}
      <aside className={`w-80 border-r flex flex-col justify-between shrink-0 hidden md:flex ${isDarkMode ? "bg-stone-900 border-stone-800" : "bg-nature-sidebar border-nature-border"}`} id="app-sidebar">
        <div className="p-6">
          
          



{/* Logo / Brand Header */}
<div className="mb-8 text-center" id="sidebar-brand">

  <img
    src="/images/irmao-teofilo.png"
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
          <nav className="space-y-1 overflow-y-auto max-h-[60vh] pr-1" id="sidebar-nav">
            <div className={`text-[10px] uppercase tracking-widest font-bold mb-3 px-3 ${isDarkMode ? "text-stone-400" : "text-nature-muted"}`}>
              Módulos e Recursos
            </div>
            
            <button 
              onClick={() => { setActiveTab("home"); setSelectedPrayer(null); setSelectedBlogPost(null); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                activeTab === "home" 
                  ? (isDarkMode ? "bg-stone-800 text-white shadow-xs border border-stone-700" : "bg-white text-nature-primary shadow-xs border border-nature-border") 
                  : (isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]")
              }`}
              id="nav-home-btn"
            >
              <Home className="w-4 h-4 shrink-0 text-nature-primary" />
              Início / Dashboard
            </button>

            <button 
              onClick={() => { setActiveTab("chat"); setSelectedPrayer(null); setSelectedBlogPost(null); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                activeTab === "chat" 
                  ? (isDarkMode ? "bg-stone-800 text-white shadow-xs border border-stone-700" : "bg-white text-nature-primary shadow-xs border border-nature-border") 
                  : (isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]")
              }`}
              id="nav-chat-btn"
            >
              <MessageSquare className="w-4 h-4 shrink-0 text-nature-primary" />
              Diálogo Espiritual
            </button>

            <button 
              onClick={() => { setActiveTab("liturgia"); setSelectedPrayer(null); setSelectedBlogPost(null); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                activeTab === "liturgia" 
                  ? (isDarkMode ? "bg-stone-800 text-white shadow-xs border border-stone-700" : "bg-white text-nature-primary shadow-xs border border-nature-border") 
                  : (isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]")
              }`}
              id="nav-liturgia-btn"
            >
              <Calendar className="w-4 h-4 shrink-0 text-nature-primary" />
              Liturgia Diária
            </button>

            <button 
              onClick={() => { setActiveTab("santo"); setSelectedPrayer(null); setSelectedBlogPost(null); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                activeTab === "santo" 
                  ? (isDarkMode ? "bg-stone-800 text-white shadow-xs border border-stone-700" : "bg-white text-nature-primary shadow-xs border border-nature-border") 
                  : (isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]")
              }`}
              id="nav-santo-btn"
            >
              <Sparkles className="w-4 h-4 shrink-0 text-nature-primary" />
              Santo do Dia
            </button>

            <button 
              onClick={() => { setActiveTab("estudos"); setSelectedPrayer(null); setSelectedBlogPost(null); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                activeTab === "estudos" 
                  ? (isDarkMode ? "bg-stone-800 text-white shadow-xs border border-stone-700" : "bg-white text-nature-primary shadow-xs border border-nature-border") 
                  : (isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]")
              }`}
              id="nav-estudos-btn"
            >
              <BookOpen className="w-4 h-4 shrink-0 text-nature-primary" />
              Guia de Estudos (Bíblia/CIC)
            </button>

            <button 
              onClick={() => { setActiveTab("oracoes"); setSelectedBlogPost(null); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                activeTab === "oracoes" 
                  ? (isDarkMode ? "bg-stone-800 text-white shadow-xs border border-stone-700" : "bg-white text-nature-primary shadow-xs border border-nature-border") 
                  : (isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]")
              }`}
              id="nav-oracoes-btn"
            >
              <Heart className="w-4 h-4 shrink-0 text-nature-primary" />
              Devocionário (Orações)
            </button>

            <button 
              onClick={() => { setActiveTab("blog"); setSelectedPrayer(null); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                activeTab === "blog" 
                  ? (isDarkMode ? "bg-stone-800 text-white shadow-xs border border-stone-700" : "bg-white text-nature-primary shadow-xs border border-nature-border") 
                  : (isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]")
              }`}
              id="nav-blog-btn"
            >
              <FileText className="w-4 h-4 shrink-0 text-nature-primary" />
              Artigos & Formação
            </button>

            <button 
              onClick={() => { setActiveTab("donations"); setSelectedPrayer(null); setSelectedBlogPost(null); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                activeTab === "donations" 
                  ? (isDarkMode ? "bg-stone-800 text-white shadow-xs border border-stone-700" : "bg-white text-nature-primary shadow-xs border border-nature-border") 
                  : (isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]")
              }`}
              id="nav-donations-btn"
            >
              <Gift className="w-4 h-4 shrink-0 text-nature-primary" />
              Doações & Ofertas
            </button>

            <button 
              onClick={() => { setActiveTab("profile"); setSelectedPrayer(null); setSelectedBlogPost(null); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
                activeTab === "profile" 
                  ? (isDarkMode ? "bg-stone-800 text-white shadow-xs border border-stone-700" : "bg-white text-nature-primary shadow-xs border border-nature-border") 
                  : (isDarkMode ? "text-stone-400 hover:bg-stone-800/50" : "text-nature-secondary hover:bg-[#EAE5D8]")
              }`}
              id="nav-profile-btn"
            >
              <User className="w-4 h-4 shrink-0 text-nature-primary" />
              Perfil & Ofertas
            </button>



{userProfile?.role === "admin" && (
  <button
    onClick={() => {
      setActiveTab("admin");
      setSelectedPrayer(null);
      setSelectedBlogPost(null);
    }}
    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 text-left ${
      activeTab === "admin"
        ? isDarkMode
          ? "bg-stone-800 text-white shadow-xs border border-stone-700"
          : "bg-white text-nature-primary shadow-xs border border-nature-border"
        : isDarkMode
          ? "text-stone-400 hover:bg-stone-800/50"
          : "text-nature-secondary hover:bg-[#EAE5D8]"
    }`}
    id="nav-admin-btn"
  >
    <Shield className="w-4 h-4 shrink-0 text-amber-600" />
    Painel Admin
  </button>
)}




           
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
      <div className="flex-1 flex flex-col h-screen overflow-hidden" id="main-content-wrapper">
        
        {/* Header / Status Bar */}
        <header className={`h-16 flex items-center justify-between px-6 border-b shrink-0 ${isDarkMode ? "bg-stone-900 border-stone-800" : "bg-white border-nature-border"}`} id="app-header">
          <div className="flex items-center gap-3">
            {/* Mobile Nav Toggle / Tab Icons (fallback for small viewports) */}
            <div className="flex md:hidden items-center gap-1.5" id="mobile-nav">
              <button 
                onClick={() => setActiveTab("chat")} 
                className={`p-2 rounded-lg text-xs font-serif ${activeTab === 'chat' ? 'bg-[#5A5A40] text-white' : 'text-nature-secondary'}`}
                title="Conversar"
              >
                †
              </button>
              <button 
                onClick={() => setActiveTab("liturgia")} 
                className={`p-2 rounded-lg text-xs font-serif ${activeTab === 'liturgia' ? 'bg-[#5A5A40] text-white' : 'text-nature-secondary'}`}
                title="Liturgia"
              >
                📅
              </button>
              <button 
                onClick={() => setActiveTab("santo")} 
                className={`p-2 rounded-lg text-xs font-serif ${activeTab === 'santo' ? 'bg-[#5A5A40] text-white' : 'text-nature-secondary'}`}
                title="Santos"
              >
                🕯️
              </button>
              <button 
                onClick={() => setActiveTab("estudos")} 
                className={`p-2 rounded-lg text-xs font-serif ${activeTab === 'estudos' ? 'bg-[#5A5A40] text-white' : 'text-nature-secondary'}`}
                title="Estudos"
              >
                📖
              </button>
              <button 
                onClick={() => setActiveTab("oracoes")} 
                className={`p-2 rounded-lg text-xs font-serif ${activeTab === 'oracoes' ? 'bg-[#5A5A40] text-white' : 'text-nature-secondary'}`}
                title="Orações"
              >
                ❤️
              </button>
              <button 
                onClick={() => setActiveTab("blog")} 
                className={`p-2 rounded-lg text-xs font-serif ${activeTab === 'blog' ? 'bg-[#5A5A40] text-white' : 'text-nature-secondary'}`}
                title="Artigos"
              >
                ✍️
              </button>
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

{firebaseUser && (
  <button
    onClick={() => signOut(auth)}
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

        {/* Main Workspace content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8 animate-fade-in" id="tab-container">
          
          {/* TAB 0: HOME / INÍCIO DASHBOARD */}
          {activeTab === "home" && (
            <HomeDashboard 
              saint={santo}
              liturgia={liturgia}
              loadingSaint={loadingSanto}
              loadingLiturgia={loadingLiturgia}
              onNavigateToTab={(tab, arg) => {
                if (tab === "estudos" && arg) {
                  handleStudyTopicChange(arg);
                } else if (tab === "blog" && arg) {
                  setSelectedBlogPost(arg);
                } else if (tab === "oracoes" && arg) {
                  setSelectedPrayerCategory(arg);
                }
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
{activeTab === "profile" && (
  <UserProfile
    isDarkMode={isDarkMode}
    setIsDarkMode={setIsDarkMode}
    
    
    favorites={favorites}
    onRemoveFavorite={handleRemoveFavorite}
    userLogs={userLogs}
    isPremium={offers >= 200}
    userProfile={userProfile}
    onNavigateToTab={(tab, arg) => {
      if (tab === "estudos" && arg) {
        handleStudyTopicChange(arg);
      } else if (tab === "oracoes" && arg) {
        setSelectedPrayerCategory(arg);
      }

      setActiveTab(tab);
    }}
    config={config}
  />
)}



          {/* TAB: ADMIN PANEL */}
          {activeTab === "admin" && userProfile?.role === "admin" && (
            <AdminPanel 
              config={config}
              onUpdateConfig={setConfig}
              userLogs={userLogs}
              isDarkMode={isDarkMode}
              draftArticles={draftArticles}
              onApproveArticle={handleApproveArticle}
              onRejectArticle={handleRejectArticle}
              onAddDraftArticle={(article) => setDraftArticles(prev => [article, ...prev])}
            />
          )}

          {/* TAB 2: LITURGIA DIÁRIA */}
          {activeTab === "liturgia" && (
            <div className="max-w-4xl mx-auto space-y-6 animate-fade-in" id="liturgia-tab-pane">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-nature-heading">Liturgia Diária</h2>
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
                  <span className="font-serif italic text-sm">O Irmão Teófilo está preparando os textos litúrgicos...</span>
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
                  </div>

                  {/* Right Column: Homily & actions */}
                  <div className="space-y-6">
                    <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                      <h4 className="font-serif text-lg font-bold text-nature-heading mb-3 flex items-center gap-2">
                        <span>🕊️</span> Reflexão Espiritual
                      </h4>
                      <p className="text-xs text-nature-secondary italic mb-4">Meditação guiada pelo Irmão Teófilo</p>
                      <div className="text-sm text-nature-text dark:text-stone-200 leading-relaxed space-y-3 whitespace-pre-line">
                        {liturgia.reflexao}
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
                <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-8 text-center" id="liturgia-error">
                  <p className="text-sm text-nature-secondary">Não foi possível carregar as leituras para a data selecionada.</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SANTO DO DIA */}
          {activeTab === "santo" && (
            <div className="max-w-3xl mx-auto space-y-6 animate-fade-in" id="santo-tab-pane">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-nature-heading">Santo do Dia</h2>
                  <p className="text-sm text-nature-secondary">Conheça o exemplo heróico de santidade, virtude e fé daqueles que nos precederam.</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-nature-muted">Selecione o Dia:</span>
                  <input 
                    type="date" 
                    value={santoDate} 
                    onChange={handleSantoDateChange}
                    className="border border-nature-border rounded-lg p-2 text-sm bg-[#F9F7F2] dark:bg-stone-950 text-nature-text dark:text-stone-200 outline-none focus:border-nature-primary"
                  />
                </div>
              </div>

              {loadingSanto ? (
                <div className="flex flex-col items-center justify-center py-20 text-nature-secondary gap-3">
                  <RefreshCw className="w-8 h-8 animate-spin text-nature-primary" />
                  <span className="font-serif italic text-sm">O Irmão Teófilo está buscando a história dos santos nos arquivos e documentos...</span>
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
                  <h2 className="font-serif text-2xl font-bold text-nature-heading">Guia Temático de Estudos</h2>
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
                  <span className="font-serif italic text-sm">O Irmão Teófilo está reunindo os dados do Catecismo e as citações bíblicas...</span>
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
                    <h2 className="font-serif text-2xl font-bold text-nature-heading">Devocionário Católico</h2>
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
                  {["Todos", "Diárias", "Marianas", "Ao Espírito Santo", "Devocionais", "Salmos"].map((cat) => (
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

                  <div className="text-center space-y-1 pb-4 border-b border-nature-border/60">
                    <span className="text-[9px] uppercase tracking-widest font-bold text-nature-muted">{selectedPrayer.category}</span>
                    <h3 className="font-serif text-2xl font-bold text-nature-heading">{selectedPrayer.title}</h3>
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
                      <div 
                        key={p.id}
                        onClick={() => setSelectedPrayer(p)}
                        className="bg-white dark:bg-stone-900 border border-nature-border hover:border-nature-primary rounded-2xl p-5 cursor-pointer shadow-xs hover:shadow-sm transition-all duration-200 flex flex-col justify-between h-44 group"
                        id={`prayer-card-${p.id}`}
                      >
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
                      </div>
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
              
              {selectedBlogPost ? (
                /* Detailed article reading pane */
                <article className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl overflow-hidden shadow-xs animate-fade-in" id="blog-detail-pane">
                  {selectedBlogPost.imageUrl && (
                    <div className="h-64 md:h-80 w-full overflow-hidden relative border-b border-nature-border">
                      <img 
                        src={selectedBlogPost.imageUrl} 
                        alt={selectedBlogPost.title} 
                        className="w-full h-full object-cover brightness-95"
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
                      onClick={() => setSelectedBlogPost(null)}
                      className="text-xs text-nature-primary hover:underline font-bold"
                    >
                      ← Voltar aos Artigos
                    </button>

                    <div className="space-y-2">
                      <h2 className="font-serif text-3xl font-bold text-nature-heading leading-tight">{selectedBlogPost.title}</h2>
                      <div className="flex items-center gap-4 text-xs text-nature-secondary font-medium">
                        <span>Por {selectedBlogPost.author}</span>
                        <span>•</span>
                        <span>{selectedBlogPost.date}</span>
                        <span>•</span>
                        <span>{selectedBlogPost.readTime}</span>
                      </div>
                    </div>

                    <div className="prose prose-stone max-w-none text-nature-text dark:text-stone-200 leading-relaxed text-sm whitespace-pre-wrap space-y-4">
                      {selectedBlogPost.content}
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
                      <h2 className="font-serif text-2xl font-bold text-nature-heading">Artigos & Formação</h2>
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

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" id="blog-grid">
                    {filteredBlogPosts.length > 0 ? (
                      filteredBlogPosts.map((post) => (
                        <div 
                          key={post.id}
                          onClick={() => setSelectedBlogPost(post)}
                          className="bg-white dark:bg-stone-900 border border-nature-border hover:border-nature-primary rounded-2xl overflow-hidden shadow-xs hover:shadow-sm cursor-pointer transition-all duration-200 flex flex-col h-full group"
                          id={`blog-card-${post.id}`}
                        >
                          {post.imageUrl && (
                            <div className="h-44 overflow-hidden relative shrink-0 border-b border-nature-border">
                              <img 
                                src={post.imageUrl} 
                                alt={post.title} 
                                className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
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
                        </div>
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

        </div>
      </div>

    </div>
  );
}
