import React, { useEffect, useMemo, useState } from "react";
import { 
  Users, 
  TrendingUp, 
  DollarSign, 
  ShieldCheck, 
  Settings, 
  FileText, 
  Check, 
  X, 
  Shield, 
  BookOpen,
  Calendar,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Globe,
  Key,
  Info,
  Search,
  UserCog,
  Ban,
  Unlock
} from "lucide-react";
import { AdminConfig, UserLog, BlogPost } from "../types";
import SEOConfig from "./SEOConfig";
import { getAuth } from "firebase/auth";


// Mesmo endereço do site (produção, Preview da Vercel e app Android, que abre o site).
const API_URL = "";


interface AdminUser {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  plan: string;
  credits: number;
  disabled: boolean;
  promotionalCreditsBlocked: boolean;
  createdAt: string | null;
}






interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  blockedUsers: number;
  usersCreatedToday: number;
  totalCredits: number;
  totalCreditsSold: number;
  monthlyRevenue: number;
  totalRevenue: number;
}




interface AdminPanelProps {
  config: AdminConfig;
  onUpdateConfig: (newConfig: AdminConfig) => void;
  userLogs: UserLog[];
  isDarkMode: boolean;
}



export default function AdminPanel({
  config,
  onUpdateConfig,
  userLogs,
  isDarkMode,
}: AdminPanelProps) {

  
  const [activeSubTab, setActiveSubTab] = useState<"dashboard" | "users" | "packages" | "blog" | "logs" | "seo">("dashboard");



  // Gestão de usuários reais do Firestore
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);



const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
const [isLoadingStats, setIsLoadingStats] = useState(false);
const [statsError, setStatsError] = useState<string | null>(null);



  const loadAdminUsers = async () => {
    setIsLoadingUsers(true);
    setUsersError(null);

    try {
      const currentUser = getAuth().currentUser;
      if (!currentUser) {
        throw new Error("Administrador não autenticado.");
      }

      const token = await currentUser.getIdToken();
      const response = await fetch(`${API_URL}/api/admin/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Não foi possível carregar os usuários.");
      }

      setAdminUsers(Array.isArray(data.users) ? data.users : []);
    } catch (error: any) {
      setUsersError(error?.message || "Erro ao carregar usuários.");
    } finally {
      setIsLoadingUsers(false);
    }
  };






const loadAdminStats = async () => {
  setIsLoadingStats(true);
  setStatsError(null);

  try {
    const currentUser = getAuth().currentUser;

    if (!currentUser) {
      throw new Error("Administrador não autenticado.");
    }

    const token = await currentUser.getIdToken();

    const response = await fetch(`${API_URL}/api/admin/stats`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error ||
          "Não foi possível carregar as estatísticas."
      );
    }

    setAdminStats(data.stats);
  } catch (error: any) {
    setStatsError(
      error?.message ||
        "Erro ao carregar estatísticas."
    );
  } finally {
    setIsLoadingStats(false);
  }
};






 useEffect(() => {
  if (activeSubTab === "users") {
    void loadAdminUsers();
  }

  if (activeSubTab === "dashboard") {
    void loadAdminStats();
  }

  if (activeSubTab === "blog") {
    void loadBlogArticles();
  }
}, [activeSubTab]);






  const filteredAdminUsers = useMemo(() => {
    const search = userSearch.trim().toLowerCase();
    if (!search) return adminUsers;

    return adminUsers.filter((user) =>
      [user.displayName, user.email, user.uid, user.plan]
        .join(" " )
        .toLowerCase()
        .includes(search)
    );
  }, [adminUsers, userSearch]);

  const updateAdminUser = async (
  user: AdminUser,
  updates: Record<string, unknown>
) => {
  try {
    const currentUser = getAuth().currentUser;

    if (!currentUser) {
      throw new Error("Administrador não autenticado.");
    }

    const token = await currentUser.getIdToken();

    const response = await fetch(
      `${API_URL}/api/admin/users/${encodeURIComponent(user.uid)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updates),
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
        data?.error || "Não foi possível atualizar o usuário."
      );
    }

    await loadAdminUsers();
  } catch (error: any) {
    alert(error?.message || "Erro ao atualizar usuário.");
  }
};
  const handleEditCredits = async (user: AdminUser) => {
    const value = window.prompt(
      `Informe o novo saldo de créditos para ${user.displayName}:`,
      String(user.credits)
    );
    if (value === null) return;

    const credits = Number(value);
    if (!Number.isInteger(credits) || credits < 0) {
      alert("Digite um número inteiro igual ou maior que zero.");
      return;
    }

    await updateAdminUser(user, { credits });
  };


    // State for form controls
  const [costPerQuestion, setCostPerQuestion] = useState(config.costPerQuestion.toString());
  const [p50, setP50] = useState(config.package50Price.toString());
  const [p100, setP100] = useState(config.package100Price.toString());
  const [p200, setP200] = useState(config.package200Price.toString());

 





 
// Blog Inteligente Generator States
const [genTopic, setGenTopic] = useState("");
const [genCategory, setGenCategory] = useState<
  "Espiritualidade" | "Teologia" | "Liturgia" | "Santos"
>("Espiritualidade");
const [isGenerating, setIsGenerating] = useState(false);
const [genError, setGenError] = useState<string | null>(null);

const [adminBlogArticles, setAdminBlogArticles] = useState<BlogPost[]>([]);
const [isLoadingBlogArticles, setIsLoadingBlogArticles] = useState(false);
const [blogArticlesError, setBlogArticlesError] = useState<string | null>(null);

const loadBlogArticles = async () => {
  setIsLoadingBlogArticles(true);
  setBlogArticlesError(null);

  try {
    const currentUser = getAuth().currentUser;

    if (!currentUser) {
      throw new Error("Administrador não autenticado.");
    }

    const token = await currentUser.getIdToken();

    const response = await fetch(`${API_URL}/api/admin/blog`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    let data: any = null;

    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      throw new Error(
        data?.error ||
          "Não foi possível carregar os artigos do Blog."
      );
    }

    const articles = Array.isArray(data?.articles)
      ? data.articles
      : Array.isArray(data?.posts)
        ? data.posts
        : Array.isArray(data)
          ? data
          : [];

    setAdminBlogArticles(articles);
  } catch (error: unknown) {
    console.error("Erro ao carregar artigos do Blog:", error);

    setBlogArticlesError(
      error instanceof Error
        ? error.message
        : "Erro ao carregar os artigos do Blog."
    );
  








  } finally {
    setIsLoadingBlogArticles(false);
  }
};




const handlePublishBlogArticle = async (articleId: string) => {
  try {
    const currentUser = getAuth().currentUser;

    if (!currentUser) {
      throw new Error("Administrador não autenticado.");
    }

    const token = await currentUser.getIdToken();

    const response = await fetch(
      `${API_URL}/api/admin/blog/${encodeURIComponent(articleId)}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: "published",
        }),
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
        data?.error || "Não foi possível publicar o artigo."
      );
    }

    await loadBlogArticles();

    alert("Artigo publicado com sucesso!");
  } catch (error: unknown) {
    console.error("Erro ao publicar artigo:", error);

    alert(
      error instanceof Error
        ? error.message
        : "Erro ao publicar o artigo."
    );
  }
};






const handleRejectBlogArticle = async (articleId: string) => {
  const confirmed = window.confirm(
    "Tem certeza de que deseja rejeitar este artigo?"
  );

  if (!confirmed) {
    return;
  }

  try {
    const currentUser = getAuth().currentUser;

    if (!currentUser) {
      throw new Error("Administrador não autenticado.");
    }

    const token = await currentUser.getIdToken();

    const response = await fetch(
      `${API_URL}/api/admin/blog/${encodeURIComponent(articleId)}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: "rejected",
        }),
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
        data?.error || "Não foi possível rejeitar o artigo."
      );
    }

    await loadBlogArticles();

    alert("Artigo rejeitado com sucesso!");
  } catch (error: unknown) {
    console.error("Erro ao rejeitar artigo:", error);

    alert(
      error instanceof Error
        ? error.message
        : "Erro ao rejeitar o artigo."
    );
  }
};

const handleGenerateArticle = async (e: React.FormEvent) => {







e.preventDefault();

  const topic = genTopic.trim();

  if (!topic) {
    return;
  }

  setIsGenerating(true);
  setGenError(null);

  try {
    const currentUser = getAuth().currentUser;

    if (!currentUser) {
      throw new Error("Administrador não autenticado.");
    }

    const token = await currentUser.getIdToken();

    const generationResponse = await fetch(
`${API_URL}/api/generate-article`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          topic,
          category: genCategory
        })
      }
    );

    const generatedArticle =
      await generationResponse.json();

    if (!generationResponse.ok) {
      throw new Error(
        generatedArticle?.error ||
          "Não foi possível gerar o artigo."
      );
    }

    const saveResponse = await fetch(
      `${API_URL}/api/admin/blog`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          ...generatedArticle,
          status: "draft"
        })
      }
    );

    const savedArticleData =
      await saveResponse.json();

    if (!saveResponse.ok) {
      throw new Error(
        savedArticleData?.error ||
          "O artigo foi gerado, mas não pôde ser salvo."
      );
    }

    setGenTopic("");

    alert(
      "Artigo gerado e salvo no Firestore como rascunho!"
    );
  } catch (error: unknown) {
    console.error(
      "Erro ao gerar e salvar artigo:",
      error
    );

    setGenError(
      error instanceof Error
        ? error.message
        : "Não foi possível gerar e salvar o artigo."
    );
  } finally {
    setIsGenerating(false);
  }
};









  const handleSaveConfig = (e: React.FormEvent) => {
  e.preventDefault();

  const parsedCostPerQuestion = Number.parseInt(costPerQuestion, 10);
  const parsedPackage50Price = Number.parseFloat(p50);
  const parsedPackage100Price = Number.parseFloat(p100);
  const parsedPackage200Price = Number.parseFloat(p200);

  onUpdateConfig({
    costPerQuestion:
      Number.isFinite(parsedCostPerQuestion) && parsedCostPerQuestion > 0
        ? parsedCostPerQuestion
        : config.costPerQuestion,

    package50Price:
      Number.isFinite(parsedPackage50Price) && parsedPackage50Price > 0
        ? parsedPackage50Price
        : config.package50Price,

    package100Price:
      Number.isFinite(parsedPackage100Price) && parsedPackage100Price > 0
        ? parsedPackage100Price
        : config.package100Price,

    package200Price:
      Number.isFinite(parsedPackage200Price) && parsedPackage200Price > 0
        ? parsedPackage200Price
        : config.package200Price,

    isAutoApprovalEnabled: config.isAutoApprovalEnabled,
    seoTitleDefault: config.seoTitleDefault,
    seoDescDefault: config.seoDescDefault,
  });

  alert(
    "Configurações do Manual Católico salvas e aplicadas globalmente com sucesso!"
  );
};

  // Mock Admin Dashboard Stats
  const formatMoney = (value: number): string => {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
};

const stats = [
  {
    label: "Usuários Cadastrados",
    value: isLoadingStats
      ? "..."
      : String(adminStats?.totalUsers ?? 0),
    description: `${adminStats?.usersCreatedToday ?? 0} novos hoje`,
    icon: Users,
    color: "text-blue-600 bg-blue-50",
  },
  {
    label: "Usuários Ativos",
    value: isLoadingStats
      ? "..."
      : String(adminStats?.activeUsers ?? 0),
    description: `${adminStats?.blockedUsers ?? 0} bloqueados`,
    icon: ShieldCheck,
    color: "text-emerald-600 bg-emerald-50",
  },
  {
    label: "Vendas do Mês",
    value: isLoadingStats
      ? "..."
      : formatMoney(adminStats?.monthlyRevenue ?? 0),
    description: `${adminStats?.totalCreditsSold ?? 0} créditos vendidos`,
    icon: DollarSign,
    color: "text-indigo-600 bg-indigo-50",
  },
  {
    label: "Faturamento Total",
    value: isLoadingStats
      ? "..."
      : formatMoney(adminStats?.totalRevenue ?? 0),
    description: `${adminStats?.totalCredits ?? 0} créditos em contas`,
    icon: TrendingUp,
    color: "text-amber-600 bg-amber-50",
  },
];

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in" id="admin-panel">
      
      {/* Title Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-stone-900 text-white rounded-3xl p-6 border border-stone-800">
        <div>
          <h2 className="font-serif text-2xl font-bold flex items-center gap-2">
            <Shield className="w-6 h-6 text-amber-500" /> Painel de Administração Apostólica
          </h2>
          <p className="text-xs text-stone-400 mt-0.5">Gestão de pacotes de ofertas, aprovação de artigos de IA, SEO e auditorias.</p>
        </div>
        
        {/* Navigation subtabs */}
        <div className="flex flex-wrap gap-1 bg-stone-800 p-1.5 rounded-xl text-xs font-semibold">
          {[
            { id: "dashboard", label: "Dashboard" },
            { id: "users", label: "Usuários" },
            { id: "packages", label: "Preços & Ofertas" },
            {
  id: "blog",
  label: `Blog (${adminBlogArticles.length})`,
},
            { id: "logs", label: "Logs" },
            { id: "seo", label: "SEO Cockpit" }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeSubTab === tab.id 
                  ? "bg-white text-stone-900 shadow-xs" 
                  : "text-stone-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB 1: DASHBOARD STATS */}
      



{activeSubTab === "dashboard" && (
  <>
    {statsError && (
      <div className="p-3 mb-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-2 text-red-700 text-xs">
          <AlertCircle className="w-4 h-4" />
          <span>{statsError}</span>
        </div>

        <button
          type="button"
          onClick={() => void loadAdminStats()}
          className="text-xs font-bold text-red-700 hover:underline"
        >
          Tentar novamente
        </button>
      </div>
    )}

    <div
      className="space-y-6 animate-fade-in"
      id="admin-dashboard-pane"
    >




          {/* Key metrics grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((metric, idx) => {
              const Icon = metric.icon;
              return (
                <div key={idx} className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-5 shadow-xs flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-widest text-nature-muted block">{metric.label}</span>
                    <span className="text-xl font-serif font-bold text-nature-heading block mt-1">{metric.value}</span>
                    <span className="text-[10px] text-emerald-600 font-bold">{metric.description}</span>
                  </div>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${metric.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Activity graphs / visuals simulation */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Left simulated chart */}
            <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs lg:col-span-2 space-y-4">
              <h3 className="font-serif text-sm font-bold text-nature-heading uppercase tracking-wider text-nature-muted">Estatísticas Financeiras de Benfeitores</h3>
              
              {/* Custom SVG line chart simulation */}
              <div className="h-44 w-full flex items-end justify-between gap-1 pt-6" id="mock-financial-chart">
                {[45, 60, 52, 70, 85, 98, 120, 110, 140, 135, 150, 180].map((val, idx) => (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <div 
                      className="w-full bg-nature-primary/80 hover:bg-nature-primary rounded-t-sm transition-all duration-300 cursor-help"
                      style={{ height: `${(val / 200) * 100}%` }}
                      title={`R$ ${(val * 25).toFixed(2)}`}
                    />
                    <span className="text-[8px] font-mono font-bold text-nature-muted">
                      {["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"][idx]}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right system info list */}
            <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs space-y-4">
              <h3 className="font-serif text-sm font-bold text-nature-heading uppercase tracking-wider text-nature-muted">Estado do Ecossistema</h3>
              
              <div className="space-y-3 text-xs" id="system-info-list">
                <div className="flex justify-between items-center py-2 border-b border-nature-border/40">
                  <span className="font-medium text-nature-secondary">Banco de Dados (Firestore)</span>
                  <span className="text-emerald-600 font-bold">● Ativo e Saudável</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-nature-border/40">
                  <span className="font-medium text-nature-secondary">Modelo IA (Gemini 3.8 Flash · reservas 3.7 e 3.6)</span>
                  <span className="text-emerald-600 font-bold">● Conectado</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-nature-border/40">
                  <span className="font-medium text-nature-secondary">Webhook Mercado Pago</span>
                  <span className="text-emerald-600 font-bold">● Pronto</span>
                </div>
                

<div className="flex justify-between items-center py-2">
  <span className="font-medium text-nature-secondary">Versão da Plataforma</span>
  <span className="font-mono text-nature-muted font-bold">v2.4.0-consagrado</span>
</div>
</div>

</div>
</div>
</div>
</>
)}









    {/* SUBTAB: GESTÃO DE USUÁRIOS */}
      {activeSubTab === "users" && (
        <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-5 animate-fade-in" id="admin-users-pane">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="font-serif text-lg font-bold text-nature-heading flex items-center gap-2">
                <UserCog className="w-5 h-5 text-nature-primary" /> Gestão de Usuários
              </h3>
              <p className="text-xs text-nature-secondary">Dados reais da coleção users do Firestore.</p>
            </div>

            <div className="flex gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-nature-muted" />
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Nome, e-mail, UID ou plano"
                  className="w-full md:w-72 pl-9 pr-3 py-2.5 border border-nature-border rounded-xl bg-nature-bg/30 text-xs outline-none focus:border-nature-primary"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadAdminUsers()}
                disabled={isLoadingUsers}
                className="px-3 py-2.5 rounded-xl bg-nature-primary text-white disabled:opacity-50"
                title="Atualizar lista"
              >
                <RefreshCw className={`w-4 h-4 ${isLoadingUsers ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {usersError && (
            <div className="p-3 bg-red-50 text-red-700 border border-red-100 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4" /> {usersError}
            </div>
          )}

          <div className="border border-nature-border rounded-2xl overflow-x-auto">
            <table className="w-full min-w-[900px] text-xs">
              <thead className="bg-nature-sidebar dark:bg-stone-850 text-nature-heading">
                <tr>
                  <th className="text-left p-3">Usuário</th>
                  <th className="text-left p-3">Plano</th>
                  <th className="text-center p-3">Créditos</th>
                  <th className="text-left p-3">Cadastro</th>
                  <th className="text-center p-3">Estado</th>
                  <th className="text-right p-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-nature-border/50">
                {isLoadingUsers ? (
                  <tr><td colSpan={6} className="p-10 text-center text-nature-muted">Carregando usuários...</td></tr>
                ) : filteredAdminUsers.length === 0 ? (
                  <tr><td colSpan={6} className="p-10 text-center text-nature-muted">Nenhum usuário encontrado.</td></tr>
                ) : (
                  filteredAdminUsers.map((user) => (
                    <tr key={user.uid} className="hover:bg-nature-bg/30">
                      <td className="p-3">
                        <div className="font-semibold text-nature-heading">{user.displayName}</div>
                        <div className="text-nature-muted">{user.email || "Sem e-mail"}</div>
                        <div className="font-mono text-[9px] text-nature-muted mt-0.5">{user.uid}</div>
                      </td>
                      <td className="p-3">
                        <select
                          value={user.plan}
                          onChange={(e) => void updateAdminUser(user, { plan: e.target.value })}
                          className="border border-nature-border rounded-lg px-2 py-1.5 bg-transparent"
                        >
                          <option value="free">Free</option>
                          <option value="prata">Prata</option>
                          <option value="ouro">Ouro</option>
                          <option value="diamante">Diamante</option>
                        </select>
                      </td>
                      <td className="p-3 text-center font-mono font-bold">{user.credits}</td>
                      <td className="p-3 text-nature-secondary">
                        {user.createdAt ? new Date(user.createdAt).toLocaleDateString("pt-BR") : "Não informado"}
                      </td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${
                          user.disabled ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"
                        }`}>
                          {user.disabled ? "Bloqueado" : "Ativo"}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => void handleEditCredits(user)}
                            className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold hover:bg-blue-100"
                          >
                            Editar créditos
                          </button>





                          
<button
  type="button"
  onClick={async () => {
    try {
      const currentUser = getAuth().currentUser;

      if (!currentUser) {
        throw new Error("Administrador não autenticado.");
      }

      const token = await currentUser.getIdToken();

      const response = await fetch(
        `${API_URL}/api/admin/users/${encodeURIComponent(
          user.uid
        )}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            disabled: !user.disabled,
          }),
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
            "Não foi possível alterar o status do usuário."
        );
      }

      await loadAdminUsers();
    } catch (error: any) {
      alert(
        error?.message ||
          "Erro ao bloquear ou desbloquear usuário."
      );
    }
  }}
  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 ${
    user.disabled
      ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
      : "bg-red-50 text-red-700 hover:bg-red-100"
  }`}
>
  {user.disabled ? (
    <Unlock className="w-3.5 h-3.5" />
  ) : (
    <Ban className="w-3.5 h-3.5" />
  )}

  {user.disabled ? "Desbloquear" : "Bloquear"}
</button>











    



                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 2: CONFIG RATES & PACKAGES */}
      {activeSubTab === "packages" && (
        <form onSubmit={handleSaveConfig} className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-6 animate-fade-in" id="admin-packages-pane">
          <div>
            <h3 className="font-serif text-lg font-bold text-nature-heading">Preços, Ofertas e Parâmetros Doutrinários</h3>
            <p className="text-xs text-nature-secondary">Defina os valores dos pacotes de ofertas e o custo de ofertas consumidas por diálogo com o Irmão Teófilo.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            
            {/* AI cost inputs */}
            <div className="space-y-4">
              <span className="text-[10px] font-bold text-nature-muted uppercase block border-b border-nature-border pb-1">IA Parâmetros</span>
              
              <div className="space-y-1.5">
                <label className="font-semibold text-nature-secondary block">Consumo de Ofertas por Pergunta:</label>
                <div className="flex items-center gap-2">
                  <input 
                    type="number" 
                    value={costPerQuestion}
                    onChange={(e) => setCostPerQuestion(e.target.value)}
                    className="w-24 p-2 border border-nature-border rounded-xl outline-none focus:border-nature-primary font-mono text-center bg-nature-bg/30"
                  />
                  <span className="text-nature-secondary">Ofertas por resposta do Irmão Teófilo</span>
                </div>
              </div>
            </div>

            {/* Pricing packages inputs */}
            <div className="space-y-4">
              <span className="text-[10px] font-bold text-nature-muted uppercase block border-b border-nature-border pb-1">Pacotes do Mercado Pago (BRL)</span>
              
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <label className="font-semibold text-nature-secondary">Pacote Básico (50 Ofertas):</label>
                  <div className="flex items-center gap-1">
                    <span className="text-nature-muted">R$</span>
                    <input 
                      type="number" 
                      step="0.01" 
                      value={p50}
                      onChange={(e) => setP50(e.target.value)}
                      className="w-24 p-2 border border-nature-border rounded-xl outline-none focus:border-nature-primary font-mono text-center bg-nature-bg/30"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <label className="font-semibold text-nature-secondary">Pacote Devoto (100 Ofertas):</label>
                  <div className="flex items-center gap-1">
                    <span className="text-nature-muted">R$</span>
                    <input 
                      type="number" 
                      step="0.01" 
                      value={p100}
                      onChange={(e) => setP100(e.target.value)}
                      className="w-24 p-2 border border-nature-border rounded-xl outline-none focus:border-nature-primary font-mono text-center bg-nature-bg/30"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <label className="font-semibold text-nature-secondary">Pacote Teólogo (200 Ofertas):</label>
                  <div className="flex items-center gap-1">
                    <span className="text-nature-muted">R$</span>
                    <input 
                      type="number" 
                      step="0.01" 
                      value={p200}
                      onChange={(e) => setP200(e.target.value)}
                      className="w-24 p-2 border border-nature-border rounded-xl outline-none focus:border-nature-primary font-mono text-center bg-nature-bg/30"
                    />
                  </div>
                </div>
              </div>
            </div>

          </div>

          <div className="pt-4 border-t border-nature-border flex justify-end">
            <button
              type="submit"
              className="py-2.5 px-6 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              Salvar Alterações Globais
            </button>
          </div>
        </form>
      )}

      {/* SUBTAB 3: BLOG APPROVAL QUEUE */}
      {activeSubTab === "blog" && (
        <div className="space-y-6 animate-fade-in" id="admin-blog-pane">
          
          {/* AI Blog Article Generator Form */}
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2 text-nature-primary">
              <Sparkles className="w-5 h-5 text-amber-500 animate-pulse" />
              <h3 className="font-serif text-lg font-bold text-nature-heading">Blog Inteligente — Gerador de Artigos Otimizados via IA</h3>
            </div>
            <p className="text-xs text-nature-secondary leading-relaxed">
              Escreva um tema ou palavra-chave principal abaixo. A inteligência do Irmão Teófilo irá pesquisar as fontes tradicionais (Magistério, Catecismo e Tradição) para redigir um artigo completo estruturado em H2/H3, com sugestões de imagens, tags Schema.org e análise Yoast SEO automática.
            </p>

            <form onSubmit={handleGenerateArticle} className="space-y-3 pt-2 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2 space-y-1">
                  <label className="font-semibold text-nature-secondary block">Tema ou Assunto do Artigo:</label>
                  <input 
                    type="text" 
                    value={genTopic}
                    onChange={(e) => setGenTopic(e.target.value)}
                    placeholder="Ex: A Teologia da Eucaristia em São Tomás de Aquino, O Dogma da Imaculada Conceição..."
                    className="w-full p-2.5 border border-nature-border rounded-xl outline-none focus:border-nature-primary bg-nature-bg/30"
                    disabled={isGenerating}
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-nature-secondary block">Categoria Canônica:</label>
                  <select
                    value={genCategory}
                    onChange={(e) => setGenCategory(e.target.value as any)}
                    className="w-full p-2.5 border border-nature-border rounded-xl outline-none focus:border-nature-primary bg-nature-bg/30"
                    disabled={isGenerating}
                  >
                    <option value="Espiritualidade">Espiritualidade</option>
                    <option value="Teologia">Teologia</option>
                    <option value="Liturgia">Liturgia</option>
                    <option value="Santos">Santos</option>
                  </select>
                </div>
              </div>

              {genError && (
                <div className="p-3 bg-red-50 text-red-700 rounded-xl text-xs flex items-center gap-2 border border-red-100">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{genError}</span>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isGenerating || !genTopic.trim()}
                  className="py-2.5 px-6 bg-amber-600 hover:bg-amber-700 disabled:bg-stone-300 disabled:text-stone-500 text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Redigindo Artigo e Analisando SEO...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Gerar Artigo de Formação
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Draft Approval List */}
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-6">
            <div>
              <h3 className="font-serif text-lg font-bold text-nature-heading">Fila de Aprovação e Publicação</h3>
              <p className="text-xs text-nature-secondary">Abaixo estão os rascunhos gerados. Revise o conteúdo teológico e as configurações de SEO antes de publicá-los no apostolado.</p>
            </div>

           




{isLoadingBlogArticles ? (
  <div className="p-12 border border-dashed border-nature-border rounded-2xl text-center">
    <RefreshCw className="w-8 h-8 text-nature-primary mx-auto mb-3 animate-spin" />

    <p className="text-xs text-nature-secondary">
      Carregando artigos do Firestore...
    </p>
  </div>
) : blogArticlesError ? (
  <div className="p-5 bg-red-50 border border-red-200 rounded-2xl space-y-3">
    <div className="flex items-center gap-2 text-red-700 text-xs">
      <AlertCircle className="w-4 h-4 shrink-0" />

      <span>{blogArticlesError}</span>
    </div>

    <button
      type="button"
      onClick={() => void loadBlogArticles()}
      className="px-4 py-2 bg-red-700 hover:bg-red-800 text-white text-xs font-bold rounded-xl"
    >
      Tentar novamente
    </button>
  </div>
) : adminBlogArticles.length > 0 ? (
  <div className="space-y-6" id="draft-articles-list">










    {adminBlogArticles.map((article) => (
                  <div key={article.id} className="p-5 border border-nature-border rounded-2xl space-y-4 bg-nature-bg/10 dark:bg-stone-850/10">
                    <div className="flex justify-between items-start gap-4 flex-col sm:flex-row border-b border-nature-border/60 pb-3">
                      <div>
                        <span className="px-2.5 py-0.5 bg-nature-accent text-nature-primary rounded-full text-[9px] font-bold uppercase">
                          {article.category}
                        </span>
                        <h4 className="font-serif text-base font-bold text-nature-heading mt-1">{article.title}</h4>
                        <p className="text-xs text-nature-muted mt-0.5">Sugestão de Autor: {article.author} • {article.readTime} • Data: {article.date}</p>
                      </div>
                      
                      <div className="flex gap-2 shrink-0">
                        



<button
  type="button"
  onClick={() => void handlePublishBlogArticle(article.id)}
  className="p-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
  title="Aprovar e Publicar"
>
  <Check className="w-3.5 h-3.5" />
  Publicar Artigo
</button>




                        
<button
  type="button"
  onClick={() => void handleRejectBlogArticle(article.id)}
  className="p-2 px-3 bg-red-50 hover:bg-red-100 text-red-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
  title="Rejeitar Rascunho"
>
  <X className="w-3.5 h-3.5" />
  Rejeitar
</button>





                      </div>
                    </div>

                    <div className="space-y-3 text-xs">
                      <p className="text-nature-secondary leading-relaxed border-l-2 border-nature-primary/30 pl-3">
                        <strong>Resumo do Artigo:</strong> {article.summary}
                      </p>

                      {/* SEO Cockpit Panel */}
                      <div className="bg-stone-50 dark:bg-stone-950 border border-nature-border/60 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between border-b border-nature-border/40 pb-2">
                          <span className="font-serif font-bold text-nature-heading flex items-center gap-1">
                            <Globe className="w-4 h-4 text-nature-primary" /> Cockpit Yoast SEO & Schema.org
                          </span>
                          <div className="flex gap-2 text-[10px]">
                            <span className="flex items-center gap-1 font-bold">
                              Legibilidade: 
                              <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full inline-block" title="Excelente" />
                              <span className="text-emerald-600">Excelente</span>
                            </span>
                            <span className="flex items-center gap-1 font-bold">
                              SEO: 
                              <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full inline-block" title="Excelente" />
                              <span className="text-emerald-600">Excelente</span>
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px] leading-relaxed">
                          <div className="space-y-1.5">
                            <p className="text-nature-secondary"><strong className="text-nature-heading flex items-center gap-1"><Key className="w-3 h-3 text-amber-600" /> Palavra-chave principal:</strong> {article.primaryKeyword || "Não definida"}</p>
                            <p className="text-nature-secondary"><strong>Palavras-chave secundárias:</strong> {article.secondaryKeywords?.join(", ") || "Nenhuma"}</p>
                            <p className="text-nature-secondary"><strong>Meta descrição:</strong> {article.metaDescription || article.summary}</p>
                            <p className="text-nature-secondary"><strong>Sugestão visual de Imagem:</strong> {article.imageSuggestions || "Uma imagem clássica sacra"}</p>
                          </div>

                          <div className="bg-white dark:bg-stone-900 border border-nature-border/40 rounded-lg p-2.5 space-y-1">
                            <span className="text-[10px] uppercase font-bold text-nature-muted block border-b border-nature-border/20 pb-0.5">Pontos de Otimização Yoast</span>
                            <ul className="space-y-1 text-[10px] text-nature-secondary list-disc pl-3">
                              {article.seoScore?.notes.map((note, idx) => (
                                <li key={idx}>{note}</li>
                              )) || (
                                <>
                                  <li>Palavra-chave inclusa no Título.</li>
                                  <li>Parágrafos curtos facilitando o Core Web Vitals.</li>
                                  <li>Semântica H2, H3 para excelente escaneabilidade.</li>
                                </>
                              )}
                            </ul>
                          </div>
                        </div>

                        {/* Schema.org markup box */}
                        {article.schemaMarkup && (
                          <details className="text-[10px] text-nature-secondary">
                            <summary className="font-semibold text-nature-primary cursor-pointer hover:underline">Ver Código Estruturado Schema.org (JSON-LD)</summary>
                            <pre className="mt-2 p-2.5 bg-stone-900 text-stone-200 rounded-lg font-mono overflow-x-auto text-[9px] max-h-32">
                              {article.schemaMarkup}
                            </pre>
                          </details>
                        )}
                      </div>

                      {/* Content details */}
                      <details className="text-xs text-nature-secondary cursor-pointer">
                        <summary className="font-semibold text-nature-primary hover:underline">Visualizar conteúdo completo do artigo (Markdown)</summary>
                        <div className="mt-2.5 p-4 bg-white dark:bg-stone-900 border border-nature-border rounded-xl whitespace-pre-wrap max-h-80 overflow-y-auto font-sans leading-relaxed text-[11px] text-nature-text dark:text-stone-200">
                          {article.content}
                        </div>
                      </details>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-12 border border-dashed border-nature-border rounded-2xl text-center">
                <FileText className="w-10 h-10 text-nature-muted mx-auto mb-2" />
                <p className="text-xs text-nature-secondary italic">Não existem artigos ou rascunhos de IA na fila de moderação de hoje.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 4: USER AUDIT LOGS */}
      {activeSubTab === "logs" && (
        <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4 animate-fade-in" id="admin-logs-pane">
          <div>
            <h3 className="font-serif text-lg font-bold text-nature-heading">Logs e Registro de Auditoria do Sistema</h3>
            <p className="text-xs text-nature-secondary">Acompanhe as transações do Mercado Pago, consumo de IA e atividade de logins em tempo real.</p>
          </div>

          <div className="border border-nature-border rounded-2xl overflow-hidden text-xs">
            <div className="bg-nature-sidebar dark:bg-stone-850 p-3 grid grid-cols-3 font-bold text-nature-heading border-b border-nature-border">
              <span>Carimbo de Data/Hora</span>
              <span>Atividade Realizada</span>
              <span className="text-right">Ação / Ofertas</span>
            </div>
            
            <div className="divide-y divide-nature-border/40 max-h-96 overflow-y-auto" id="admin-audit-logs">
              {userLogs.map((log) => (
                <div key={log.id} className="p-3 grid grid-cols-3 text-nature-secondary">
                  <span className="font-mono text-[10px]">{log.timestamp}</span>
                  <span className="font-medium text-nature-heading">{log.description}</span>
                  <span className={`text-right font-mono font-bold ${
                    log.type === "compra_ofertas" || log.type === "doacao" ? "text-emerald-600" : "text-nature-muted"
                  }`}>
                    {log.amount ? `${log.amount} Ofertas` : "Ação de Sistema"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 5: SEO COCKPIT (Reusable embedded component) */}
      {activeSubTab === "seo" && (
        <SEOConfig isDarkMode={isDarkMode} />
      )}

    </div>
  );
}
