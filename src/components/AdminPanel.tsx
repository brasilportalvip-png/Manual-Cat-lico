import React, { useEffect, useMemo, useState } from "react";
import {
  Users,
  TrendingUp,
  DollarSign,
  ShieldCheck,
  FileText,
  Check,
  X,
  Shield,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Globe,
  Key,
  Search,
  UserCog,
  Ban,
  Unlock,
  Archive,
  ExternalLink,
  Layers,
  Heart,
  Activity,
} from "lucide-react";
import { AdminConfig, UserLog, BlogPost } from "../types";
import { getAuth } from "firebase/auth";
import { ARTICLE_PREFIX, SITE_URL } from "../site/routes";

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
  totalDonations?: number;
  monthlyDonations?: number;
  revenueByMonth?: Array<{ month: string; sales: number; donations: number }>;
}

type HealthItem = { ok: boolean; detail: string };
type Health = Record<"firestore" | "gemini" | "mercadoPago" | "cron" | "blogAutomation" | "liturgy", HealthItem>;

interface PlanInfo {
  id: string;
  title: string;
  price: number;
  credits: number;
  questions: number;
}

interface LogItem {
  id: string;
  kind: "admin" | "payment" | "error";
  at: string | null;
  description: string;
}

interface DuplicateReport {
  dryRun: boolean;
  totalPublished: number;
  archivedCount: number;
  groups: Array<{ keep: { id: string; slug: string; title: string }; duplicates: Array<{ id: string; slug: string; title: string }> }>;
}

type BlogStatus = "draft" | "pending" | "published" | "rejected" | "archived";

interface AdminPanelProps {
  config: AdminConfig;
  onUpdateConfig: (newConfig: AdminConfig) => void;
  userLogs: UserLog[];
  isDarkMode: boolean;
}

const STATUS_LABEL: Record<BlogStatus, string> = {
  draft: "Rascunho",
  pending: "Em revisão",
  published: "Publicado",
  rejected: "Rejeitado",
  archived: "Arquivado",
};

const STATUS_CLASS: Record<BlogStatus, string> = {
  draft: "bg-amber-100 text-amber-800",
  pending: "bg-blue-100 text-blue-800",
  published: "bg-emerald-100 text-emerald-700",
  rejected: "bg-red-100 text-red-700",
  archived: "bg-stone-200 text-stone-700",
};

const HEALTH_LABEL: Record<keyof Health, string> = {
  firestore: "Banco de dados (Firestore)",
  gemini: "Inteligência artificial (Gemini)",
  mercadoPago: "Mercado Pago (pagamentos)",
  cron: "Tarefas automáticas (cron)",
  blogAutomation: "Artigo diário automático",
  liturgy: "Liturgia de hoje",
};

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const formatMoney = (value: number): string =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);

/** Chamada autenticada à API do painel; lança erro com a mensagem do servidor. */
async function adminFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const currentUser = getAuth().currentUser;
  if (!currentUser) throw new Error("Administrador não autenticado.");
  const token = await currentUser.getIdToken();
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });
  let data: any = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) throw new Error(data?.error || `Erro ${response.status}.`);
  return data as T;
}

function Banner({ kind, children }: { kind: "error" | "info" | "success"; children: React.ReactNode }) {
  const cls = kind === "error" ? "bg-red-50 text-red-700 border-red-200" : kind === "success" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-blue-50 text-blue-800 border-blue-200";
  return <div className={`p-3 border rounded-xl text-xs flex items-start gap-2 ${cls}`}><AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /><div className="flex-1">{children}</div></div>;
}

export default function AdminPanel({ isDarkMode }: AdminPanelProps) {
  const [activeSubTab, setActiveSubTab] = useState<"dashboard" | "users" | "plans" | "blog" | "logs" | "seo">("dashboard");
  const [notice, setNotice] = useState<{ kind: "error" | "success" | "info"; text: string } | null>(null);

  // Dashboard
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);

  // Usuários
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);

  // Planos
  const [plans, setPlans] = useState<PlanInfo[]>([]);
  const [plansInfo, setPlansInfo] = useState<{ creditsPerQuestion: number; freeCredits: number } | null>(null);

  // Blog
  const [genTopic, setGenTopic] = useState("");
  const [genCategory, setGenCategory] = useState<"Espiritualidade" | "Teologia" | "Liturgia" | "Santos">("Espiritualidade");
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [adminBlogArticles, setAdminBlogArticles] = useState<BlogPost[]>([]);
  const [isLoadingBlogArticles, setIsLoadingBlogArticles] = useState(false);
  const [blogArticlesError, setBlogArticlesError] = useState<string | null>(null);
  const [blogFilter, setBlogFilter] = useState<"all" | BlogStatus>("all");
  const [blogSearch, setBlogSearch] = useState("");
  const [busyArticle, setBusyArticle] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateReport | null>(null);
  const [isCheckingDuplicates, setIsCheckingDuplicates] = useState(false);

  // Logs
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setIsLoadingStats(true);
    setStatsError(null);
    try {
      const [statsData, healthData] = await Promise.all([
        adminFetch<{ stats: AdminStats }>("/api/admin/stats"),
        adminFetch<{ health: Health }>("/api/admin/health").catch(() => null),
      ]);
      setAdminStats(statsData.stats);
      if (healthData?.health) setHealth(healthData.health);
    } catch (error: any) {
      setStatsError(error?.message || "Erro ao carregar estatísticas.");
    } finally {
      setIsLoadingStats(false);
    }
  };

  const loadAdminUsers = async () => {
    setIsLoadingUsers(true);
    setUsersError(null);
    try {
      const data = await adminFetch<{ users: AdminUser[] }>("/api/admin/users");
      setAdminUsers(Array.isArray(data.users) ? data.users : []);
    } catch (error: any) {
      setUsersError(error?.message || "Erro ao carregar usuários.");
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const loadPlans = async () => {
    try {
      const response = await fetch(`${API_URL}/api/plans`);
      const data = await response.json();
      if (Array.isArray(data?.plans)) setPlans(data.plans);
      setPlansInfo({ creditsPerQuestion: data?.creditsPerQuestion ?? 5, freeCredits: data?.freeCredits ?? 15 });
    } catch {
      setNotice({ kind: "error", text: "Não foi possível carregar os planos." });
    }
  };

  const loadBlogArticles = async () => {
    setIsLoadingBlogArticles(true);
    setBlogArticlesError(null);
    try {
      const data = await adminFetch<{ articles: BlogPost[] }>("/api/admin/blog");
      setAdminBlogArticles(Array.isArray(data?.articles) ? data.articles : []);
    } catch (error: any) {
      setBlogArticlesError(error?.message || "Erro ao carregar os artigos do Blog.");
    } finally {
      setIsLoadingBlogArticles(false);
    }
  };

  const loadLogs = async () => {
    setIsLoadingLogs(true);
    setLogsError(null);
    try {
      const data = await adminFetch<{ items: LogItem[] }>("/api/admin/logs");
      setLogs(Array.isArray(data.items) ? data.items : []);
    } catch (error: any) {
      setLogsError(error?.message || "Erro ao carregar os registros.");
    } finally {
      setIsLoadingLogs(false);
    }
  };

  useEffect(() => {
    setNotice(null);
    if (activeSubTab === "dashboard") void loadDashboard();
    if (activeSubTab === "users") void loadAdminUsers();
    if (activeSubTab === "plans") void loadPlans();
    if (activeSubTab === "blog" || activeSubTab === "seo") void loadBlogArticles();
    if (activeSubTab === "logs") void loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubTab]);

  const filteredAdminUsers = useMemo(() => {
    const search = userSearch.trim().toLowerCase();
    if (!search) return adminUsers;
    return adminUsers.filter((user) => [user.displayName, user.email, user.uid, user.plan].join(" ").toLowerCase().includes(search));
  }, [adminUsers, userSearch]);

  const blogCounts = useMemo(() => {
    const counts: Record<string, number> = { all: adminBlogArticles.length };
    for (const a of adminBlogArticles) counts[a.status || "draft"] = (counts[a.status || "draft"] || 0) + 1;
    return counts;
  }, [adminBlogArticles]);

  const filteredArticles = useMemo(() => {
    const search = blogSearch.trim().toLowerCase();
    return adminBlogArticles.filter(
      (a) => (blogFilter === "all" || (a.status || "draft") === blogFilter) && (!search || `${a.title} ${a.slug} ${a.primaryKeyword || ""}`.toLowerCase().includes(search))
    );
  }, [adminBlogArticles, blogFilter, blogSearch]);

  const updateAdminUser = async (user: AdminUser, updates: Record<string, unknown>) => {
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(user.uid)}`, { method: "PATCH", body: JSON.stringify(updates) });
      setNotice({ kind: "success", text: `Usuário ${user.displayName} atualizado.` });
      await loadAdminUsers();
    } catch (error: any) {
      setNotice({ kind: "error", text: error?.message || "Erro ao atualizar usuário." });
    }
  };

  const handleEditCredits = async (user: AdminUser) => {
    const value = window.prompt(`Novo saldo de créditos para ${user.displayName}:`, String(user.credits));
    if (value === null) return;
    const credits = Number(value);
    if (!Number.isInteger(credits) || credits < 0) {
      setNotice({ kind: "error", text: "Digite um número inteiro igual ou maior que zero." });
      return;
    }
    await updateAdminUser(user, { credits });
  };

  const toggleUserBlock = async (user: AdminUser) => {
    if (!user.disabled && !window.confirm(`Bloquear ${user.displayName}? A pessoa não conseguirá mais entrar.`)) return;
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(user.uid)}/status`, { method: "PATCH", body: JSON.stringify({ disabled: !user.disabled }) });
      setNotice({ kind: "success", text: user.disabled ? "Usuário desbloqueado." : "Usuário bloqueado." });
      await loadAdminUsers();
    } catch (error: any) {
      setNotice({ kind: "error", text: error?.message || "Erro ao bloquear ou desbloquear usuário." });
    }
  };

  const changeArticleStatus = async (article: BlogPost, status: BlogStatus) => {
    let rejectionReason: string | undefined;
    if (status === "rejected") {
      const reason = window.prompt(`Motivo da rejeição de "${article.title}" (obrigatório):`, "");
      if (reason === null) return;
      if (reason.trim().length < 3) {
        setNotice({ kind: "error", text: "Escreva o motivo da rejeição (pelo menos 3 letras)." });
        return;
      }
      rejectionReason = reason.trim();
    }
    if (status === "archived" && !window.confirm(`Tirar "${article.title}" do ar? O endereço deixará de abrir.`)) return;
    setBusyArticle(article.id);
    try {
      await adminFetch(`/api/admin/blog/${encodeURIComponent(article.id)}/status`, { method: "PATCH", body: JSON.stringify({ status, rejectionReason }) });
      setNotice({ kind: "success", text: `"${article.title}" → ${STATUS_LABEL[status]}.` });
      await loadBlogArticles();
    } catch (error: any) {
      setNotice({ kind: "error", text: error?.message || "Não foi possível alterar o artigo." });
    } finally {
      setBusyArticle(null);
    }
  };

  const handleGenerateArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = genTopic.trim();
    if (!topic) return;
    setIsGenerating(true);
    setGenError(null);
    try {
      const generatedArticle = await adminFetch<any>("/api/generate-article", { method: "POST", body: JSON.stringify({ topic, category: genCategory }) });
      await adminFetch("/api/admin/blog", { method: "POST", body: JSON.stringify({ ...generatedArticle, status: "draft" }) });
      setGenTopic("");
      setNotice(
        generatedArticle?.isFallback
          ? { kind: "info", text: "A IA estava indisponível: foi salvo um texto genérico de reserva como rascunho. Revise ou gere de novo antes de publicar." }
          : { kind: "success", text: "Artigo gerado e salvo como rascunho. Revise abaixo e publique." }
      );
      setBlogFilter("draft");
      await loadBlogArticles();
    } catch (error: any) {
      setGenError(error?.message || "Não foi possível gerar e salvar o artigo.");
    } finally {
      setIsGenerating(false);
    }
  };

  const checkDuplicates = async (apply: boolean) => {
    if (apply && !window.confirm(`Arquivar ${duplicates?.archivedCount || 0} artigo(s) repetido(s)? Cada endereço antigo passa a redirecionar (301) para o artigo principal do mesmo tema.`)) return;
    setIsCheckingDuplicates(true);
    try {
      const report = await adminFetch<DuplicateReport>("/api/admin/blog/consolidate-duplicates", { method: "POST", body: JSON.stringify({ dryRun: !apply }) });
      setDuplicates(report);
      if (apply) {
        setNotice({ kind: "success", text: `${report.archivedCount} artigo(s) duplicado(s) unidos ao principal com redirecionamento 301.` });
        setDuplicates(null);
        await loadBlogArticles();
      } else if (!report.archivedCount) {
        setNotice({ kind: "success", text: "Nenhum artigo duplicado encontrado. 🎉" });
      }
    } catch (error: any) {
      setNotice({ kind: "error", text: error?.message || "Não foi possível verificar os duplicados." });
    } finally {
      setIsCheckingDuplicates(false);
    }
  };

  const revenue = adminStats?.revenueByMonth || [];
  const maxRevenue = Math.max(1, ...revenue.map((r) => r.sales + r.donations));
  const stats = [
    { label: "Usuários cadastrados", value: String(adminStats?.totalUsers ?? 0), description: `${adminStats?.usersCreatedToday ?? 0} novos hoje`, icon: Users, color: "text-blue-600 bg-blue-50" },
    { label: "Usuários ativos", value: String(adminStats?.activeUsers ?? 0), description: `${adminStats?.blockedUsers ?? 0} bloqueados`, icon: ShieldCheck, color: "text-emerald-600 bg-emerald-50" },
    { label: "Vendas do mês", value: formatMoney(adminStats?.monthlyRevenue ?? 0), description: `+ ${formatMoney(adminStats?.monthlyDonations ?? 0)} em doações`, icon: DollarSign, color: "text-indigo-600 bg-indigo-50" },
    { label: "Faturamento total", value: formatMoney(adminStats?.totalRevenue ?? 0), description: `${adminStats?.totalCreditsSold ?? 0} créditos vendidos · ${formatMoney(adminStats?.totalDonations ?? 0)} doados`, icon: TrendingUp, color: "text-amber-600 bg-amber-50" },
  ];

  const tabs: Array<{ id: typeof activeSubTab; label: string }> = [
    { id: "dashboard", label: "Painel" },
    { id: "users", label: "Usuários" },
    { id: "plans", label: "Planos" },
    { id: "blog", label: `Blog${adminBlogArticles.length ? ` (${adminBlogArticles.length})` : ""}` },
    { id: "logs", label: "Registros" },
    { id: "seo", label: "SEO" },
  ];

  const publishedArticles = adminBlogArticles.filter((a) => a.status === "published");

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in" id="admin-panel">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-stone-900 text-white rounded-3xl p-6 border border-stone-800">
        <div>
          <h1 className="font-serif text-2xl font-bold flex items-center gap-2">
            <Shield className="w-6 h-6 text-amber-500" /> Painel de Administração
          </h1>
          <p className="text-xs text-stone-400 mt-0.5">Usuários, vendas, artigos, SEO e saúde do sistema — com dados reais.</p>
        </div>
        <div className="flex flex-wrap gap-1 bg-stone-800 p-1.5 rounded-xl text-xs font-semibold" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeSubTab === tab.id}
              onClick={() => setActiveSubTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${activeSubTab === tab.id ? "bg-white text-stone-900 shadow-xs" : "text-stone-400 hover:text-white"}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="flex items-start gap-2">
          <div className="flex-1"><Banner kind={notice.kind}>{notice.text}</Banner></div>
          <button type="button" onClick={() => setNotice(null)} className="p-2" aria-label="Fechar aviso"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* PAINEL */}
      {activeSubTab === "dashboard" && (
        <div className="space-y-6 animate-fade-in" id="admin-dashboard-pane">
          {statsError && (
            <Banner kind="error">
              {statsError} <button type="button" onClick={() => void loadDashboard()} className="font-bold underline ml-1">Tentar novamente</button>
            </Banner>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((metric) => {
              const Icon = metric.icon;
              return (
                <div key={metric.label} className="mc-shine bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-5 shadow-xs flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold tracking-widest text-nature-muted block">{metric.label}</span>
                    <span className="text-xl font-serif font-bold text-nature-heading block mt-1">{isLoadingStats ? "…" : metric.value}</span>
                    <span className="text-[10px] text-emerald-600 font-bold">{metric.description}</span>
                  </div>
                  <div className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${metric.color}`}><Icon className="w-5 h-5" /></div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-sm font-bold uppercase tracking-wider">Faturamento — últimos 6 meses</h2>
                <span className="flex gap-3 text-[10px]">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-nature-primary inline-block" /> Créditos</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" /> Doações</span>
                </span>
              </div>
              {revenue.length === 0 ? (
                <p className="text-xs text-nature-secondary py-10 text-center">{isLoadingStats ? "Carregando…" : "Sem vendas registradas ainda."}</p>
              ) : (
                <div className="h-48 w-full flex items-end justify-between gap-3 pt-4" id="revenue-chart">
                  {revenue.map((r) => {
                    const total = r.sales + r.donations;
                    const [, m] = r.month.split("-");
                    return (
                      <div key={r.month} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end" title={`${formatMoney(r.sales)} em créditos + ${formatMoney(r.donations)} em doações`}>
                        <span className="text-[9px] font-bold text-nature-muted">{total ? formatMoney(total).replace(",00", "") : ""}</span>
                        <div className="w-full flex flex-col justify-end rounded-t-md overflow-hidden mc-bar" style={{ height: `${Math.max(2, (total / maxRevenue) * 100)}%` }}>
                          <div className="bg-amber-500" style={{ height: `${total ? (r.donations / total) * 100 : 0}%` }} />
                          <div className="bg-nature-primary flex-1" />
                        </div>
                        <span className="text-[9px] font-mono font-bold text-nature-muted">{MONTHS[Number(m) - 1]}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-2xl p-6 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-sm font-bold uppercase tracking-wider flex items-center gap-2"><Activity className="w-4 h-4" /> Saúde do sistema</h2>
                <button type="button" onClick={() => void loadDashboard()} title="Verificar de novo" className="p-1"><RefreshCw className={`w-4 h-4 ${isLoadingStats ? "animate-spin" : ""}`} /></button>
              </div>
              {!health ? (
                <p className="text-xs text-nature-secondary">{isLoadingStats ? "Verificando…" : "Não foi possível verificar."}</p>
              ) : (
                <ul className="space-y-2.5 text-xs" id="system-info-list">
                  {(Object.keys(HEALTH_LABEL) as Array<keyof Health>).map((key) => (
                    <li key={key} className="border-b border-nature-border/40 pb-2">
                      <div className="flex justify-between gap-2">
                        <span className="font-medium">{HEALTH_LABEL[key]}</span>
                        <span className={`font-bold shrink-0 ${health[key]?.ok ? "text-emerald-600" : "text-red-600"}`}>{health[key]?.ok ? "● OK" : "● Atenção"}</span>
                      </div>
                      <p className="text-[10px] text-nature-muted mt-0.5 break-words">{health[key]?.detail}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* USUÁRIOS */}
      {activeSubTab === "users" && (
        <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-5 animate-fade-in" id="admin-users-pane">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-lg font-bold flex items-center gap-2"><UserCog className="w-5 h-5 text-nature-primary" /> Gestão de usuários</h2>
              <p className="text-xs text-nature-secondary">Os 200 cadastros mais recentes.</p>
            </div>
            <div className="flex gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-nature-muted" />
                <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Nome, e-mail, UID ou plano" aria-label="Buscar usuário" className="w-full md:w-72 pl-9 pr-3 py-2.5 border border-nature-border rounded-xl bg-nature-bg/30 text-xs outline-none focus:border-nature-primary" />
              </div>
              <button type="button" onClick={() => void loadAdminUsers()} disabled={isLoadingUsers} className="px-3 py-2.5 rounded-xl bg-nature-primary text-white disabled:opacity-50" title="Atualizar lista">
                <RefreshCw className={`w-4 h-4 ${isLoadingUsers ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
          {usersError && <Banner kind="error">{usersError}</Banner>}
          <div className="border border-nature-border rounded-2xl overflow-x-auto">
            <table className="w-full min-w-[900px] text-xs">
              <thead className="bg-nature-sidebar dark:bg-stone-850">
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
                  <tr><td colSpan={6} className="p-10 text-center text-nature-muted">Carregando usuários…</td></tr>
                ) : filteredAdminUsers.length === 0 ? (
                  <tr><td colSpan={6} className="p-10 text-center text-nature-muted">Nenhum usuário encontrado.</td></tr>
                ) : (
                  filteredAdminUsers.map((user) => (
                    <tr key={user.uid} className="hover:bg-nature-bg/30">
                      <td className="p-3">
                        <div className="font-semibold">{user.displayName} {user.role === "admin" && <span className="ml-1 text-[9px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">admin</span>}</div>
                        <div className="text-nature-muted">{user.email || "Sem e-mail"}</div>
                        <div className="font-mono text-[9px] text-nature-muted mt-0.5">{user.uid}</div>
                        {user.promotionalCreditsBlocked && <div className="text-[9px] text-amber-700 mt-0.5">Créditos grátis bloqueados (cadastro repetido)</div>}
                      </td>
                      <td className="p-3">
                        <select value={user.plan} onChange={(e) => void updateAdminUser(user, { plan: e.target.value })} aria-label={`Plano de ${user.displayName}`} className="border border-nature-border rounded-lg px-2 py-1.5 bg-transparent">
                          <option value="free">Grátis</option>
                          <option value="prata">Prata</option>
                          <option value="ouro">Ouro</option>
                          <option value="diamante">Diamante</option>
                        </select>
                      </td>
                      <td className="p-3 text-center font-mono font-bold">{user.credits}</td>
                      <td className="p-3">{user.createdAt ? new Date(user.createdAt).toLocaleDateString("pt-BR") : "—"}</td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${user.disabled ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>{user.disabled ? "Bloqueado" : "Ativo"}</span>
                      </td>
                      <td className="p-3">
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => void handleEditCredits(user)} className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold hover:bg-blue-100">Editar créditos</button>
                          <button type="button" onClick={() => void toggleUserBlock(user)} className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 ${user.disabled ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-red-50 text-red-700 hover:bg-red-100"}`}>
                            {user.disabled ? <Unlock className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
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

      {/* PLANOS */}
      {activeSubTab === "plans" && (
        <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-5 animate-fade-in" id="admin-plans-pane">
          <div>
            <h2 className="font-serif text-lg font-bold">Planos e créditos em vigor</h2>
            <p className="text-xs text-nature-secondary">Estes são os valores que o checkout do Mercado Pago cobra de verdade. Para mudar preços, altere <code>MERCADO_PAGO_PLANS</code> no servidor (server.ts) e publique.</p>
          </div>
          {plansInfo && (
            <p className="text-xs">Cada pergunta consome <strong>{plansInfo.creditsPerQuestion} créditos</strong> · cadastro novo ganha <strong>{plansInfo.freeCredits} créditos</strong>.</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {plans.map((plan) => (
              <div key={plan.id} className="border border-nature-border rounded-2xl p-5 text-center space-y-1">
                <p className="text-[10px] uppercase font-bold tracking-widest">{plan.id}</p>
                <p className="font-serif text-2xl font-bold">{formatMoney(plan.price)}</p>
                <p className="text-xs">{plan.credits} créditos · até {plan.questions} perguntas</p>
                <p className="text-[10px] text-nature-muted">{formatMoney(plan.price / plan.credits)} por crédito</p>
              </div>
            ))}
          </div>
          {plans.length > 1 && plans.some((p, i) => i > 0 && p.price / p.credits > plans[i - 1].price / plans[i - 1].credits + 0.0001) && (
            <Banner kind="info">
              Atenção: um plano maior está saindo <strong>mais caro por crédito</strong> que um plano menor. Normalmente o plano maior dá desconto — vale revisar os preços.
            </Banner>
          )}
        </div>
      )}

      {/* BLOG */}
      {activeSubTab === "blog" && (
        <div className="space-y-6 animate-fade-in" id="admin-blog-pane">
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4">
            <h2 className="font-serif text-lg font-bold flex items-center gap-2"><Sparkles className="w-5 h-5 text-amber-500" /> Gerar artigo com IA</h2>
            <p className="text-xs text-nature-secondary leading-relaxed">Escreva o tema. O artigo é criado como <strong>rascunho</strong> (com capa, FAQ e dados de SEO) para você revisar antes de publicar.</p>
            <form onSubmit={handleGenerateArticle} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="md:col-span-2 space-y-1 font-semibold block">
                  Tema ou assunto
                  <input type="text" value={genTopic} onChange={(e) => setGenTopic(e.target.value)} maxLength={150} placeholder="Ex.: O dogma da Imaculada Conceição" className="w-full p-2.5 border border-nature-border rounded-xl outline-none focus:border-nature-primary bg-nature-bg/30 font-normal" disabled={isGenerating} />
                </label>
                <label className="space-y-1 font-semibold block">
                  Categoria
                  <select value={genCategory} onChange={(e) => setGenCategory(e.target.value as any)} className="w-full p-2.5 border border-nature-border rounded-xl bg-nature-bg/30 font-normal" disabled={isGenerating}>
                    <option value="Espiritualidade">Espiritualidade</option>
                    <option value="Teologia">Teologia</option>
                    <option value="Liturgia">Liturgia</option>
                    <option value="Santos">Santos</option>
                  </select>
                </label>
              </div>
              {genError && <Banner kind="error">{genError}</Banner>}
              <div className="flex justify-end">
                <button type="submit" disabled={isGenerating || genTopic.trim().length < 2} className="mc-cta py-2.5 px-6 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-2">
                  {isGenerating ? <><RefreshCw className="w-4 h-4 animate-spin" /> Escrevendo (pode levar 1 minuto)…</> : <><Sparkles className="w-4 h-4" /> Gerar artigo</>}
                </button>
              </div>
            </form>
          </div>

          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <h2 className="font-serif text-lg font-bold">Artigos</h2>
              <div className="flex gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-nature-muted" />
                  <input value={blogSearch} onChange={(e) => setBlogSearch(e.target.value)} placeholder="Buscar artigo" aria-label="Buscar artigo" className="pl-9 pr-3 py-2 border border-nature-border rounded-xl bg-nature-bg/30 text-xs outline-none" />
                </div>
                <button type="button" onClick={() => void loadBlogArticles()} className="px-3 py-2 rounded-xl border" title="Atualizar"><RefreshCw className={`w-4 h-4 ${isLoadingBlogArticles ? "animate-spin" : ""}`} /></button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {(["all", "draft", "pending", "published", "rejected", "archived"] as const).map((f) => (
                <button key={f} type="button" onClick={() => setBlogFilter(f)} className={`px-3 py-1.5 rounded-lg border font-bold ${blogFilter === f ? "bg-nature-primary border-nature-primary" : ""}`}>
                  {f === "all" ? "Todos" : STATUS_LABEL[f]} ({blogCounts[f] || 0})
                </button>
              ))}
            </div>

            {isLoadingBlogArticles ? (
              <div className="space-y-3">{[0, 1, 2].map((n) => <div key={n} className="mc-skeleton h-24 rounded-2xl" />)}</div>
            ) : blogArticlesError ? (
              <Banner kind="error">{blogArticlesError} <button type="button" onClick={() => void loadBlogArticles()} className="font-bold underline ml-1">Tentar novamente</button></Banner>
            ) : filteredArticles.length === 0 ? (
              <div className="p-10 border border-dashed border-nature-border rounded-2xl text-center">
                <FileText className="w-10 h-10 text-nature-muted mx-auto mb-2" />
                <p className="text-xs text-nature-secondary italic">Nenhum artigo neste filtro.</p>
              </div>
            ) : (
              <div className="space-y-4" id="draft-articles-list">
                {filteredArticles.map((article) => {
                  const status = (article.status || "draft") as BlogStatus;
                  const busy = busyArticle === article.id;
                  return (
                    <div key={article.id} className="p-5 border border-nature-border rounded-2xl space-y-3">
                      <div className="flex justify-between items-start gap-4 flex-col sm:flex-row">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${STATUS_CLASS[status]}`}>{STATUS_LABEL[status]}</span>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border">{article.category}</span>
                          </div>
                          <h3 className="font-serif text-base font-bold mt-1">{article.title}</h3>
                          <p className="text-[11px] text-nature-muted mt-0.5 break-all">/{ARTICLE_PREFIX.replace(/^\/|\/$/g, "")}/{article.slug} · {article.date} · {article.readTime}</p>
                          {article.rejectionReason && status === "rejected" && <p className="text-[11px] text-red-700 mt-1">Motivo: {article.rejectionReason}</p>}
                        </div>
                        <div className="flex flex-wrap gap-2 shrink-0">
                          {status === "published" && (
                            <a href={`${ARTICLE_PREFIX}${encodeURIComponent(article.slug)}`} target="_blank" rel="noopener" className="p-2 px-3 border rounded-xl text-xs font-bold flex items-center gap-1.5"><ExternalLink className="w-3.5 h-3.5" /> Ver no site</a>
                          )}
                          {status !== "published" && (
                            <button type="button" disabled={busy} onClick={() => void changeArticleStatus(article, "published")} className="p-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"><Check className="w-3.5 h-3.5" /> Publicar</button>
                          )}
                          {(status === "draft" || status === "pending") && (
                            <button type="button" disabled={busy} onClick={() => void changeArticleStatus(article, "rejected")} className="p-2 px-3 bg-red-50 hover:bg-red-100 text-red-700 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"><X className="w-3.5 h-3.5" /> Rejeitar</button>
                          )}
                          {status === "published" && (
                            <button type="button" disabled={busy} onClick={() => void changeArticleStatus(article, "archived")} className="p-2 px-3 border rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"><Archive className="w-3.5 h-3.5" /> Tirar do ar</button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-nature-secondary leading-relaxed border-l-2 border-nature-primary/30 pl-3">{article.summary}</p>
                      <details className="text-xs">
                        <summary className="font-semibold text-nature-primary cursor-pointer">SEO e texto completo</summary>
                        <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                          <div className="space-y-1">
                            <p><strong className="inline-flex items-center gap-1"><Key className="w-3 h-3" /> Palavra-chave:</strong> {article.primaryKeyword || "—"}</p>
                            <p><strong>Secundárias:</strong> {article.secondaryKeywords?.join(", ") || "—"}</p>
                            <p><strong>Meta descrição ({(article.metaDescription || "").length} letras):</strong> {article.metaDescription || article.summary}</p>
                            <p><strong>Perguntas frequentes:</strong> {article.faq?.length || 0}</p>
                          </div>
                          <div className="p-3 border rounded-xl whitespace-pre-wrap max-h-60 overflow-y-auto">{article.content}</div>
                        </div>
                      </details>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* REGISTROS */}
      {activeSubTab === "logs" && (
        <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4 animate-fade-in" id="admin-logs-pane">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-lg font-bold">Registros</h2>
              <p className="text-xs text-nature-secondary">Ações dos administradores, pagamentos do Mercado Pago e erros do webhook.</p>
            </div>
            <button type="button" onClick={() => void loadLogs()} className="px-3 py-2 rounded-xl border" title="Atualizar"><RefreshCw className={`w-4 h-4 ${isLoadingLogs ? "animate-spin" : ""}`} /></button>
          </div>
          {logsError && <Banner kind="error">{logsError}</Banner>}
          <div className="border border-nature-border rounded-2xl overflow-hidden text-xs divide-y divide-nature-border/40 max-h-[32rem] overflow-y-auto" id="admin-audit-logs">
            {isLoadingLogs ? (
              <p className="p-6 text-center">Carregando…</p>
            ) : logs.length === 0 ? (
              <p className="p-6 text-center italic">Nenhum registro ainda.</p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="p-3 grid grid-cols-[8rem_1fr] gap-3">
                  <span className="font-mono text-[10px]">{log.at ? new Date(log.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }) : "—"}</span>
                  <span className={log.kind === "error" ? "text-red-700 font-semibold" : log.kind === "payment" ? "text-emerald-700" : ""}>
                    {log.kind === "payment" ? "💳 " : log.kind === "error" ? "⚠️ " : "🛡️ "}{log.description}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SEO */}
      {activeSubTab === "seo" && (
        <div className="space-y-6 animate-fade-in" id="seo-cockpit">
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4">
            <h2 className="font-serif text-lg font-bold flex items-center gap-2"><Globe className="w-5 h-5 text-nature-primary" /> SEO do site</h2>
            <ul className="text-xs space-y-2">
              <li>✅ <strong>{publishedArticles.length}</strong> artigos publicados no mapa do site, além das páginas principais e de cada oração.</li>
              <li>✅ Cada página chega ao Google com título, descrição, canonical, Open Graph, dados estruturados (Article, FAQ, Breadcrumb) e o texto completo já no HTML.</li>
              <li>✅ Artigo diário automático só publica temas novos e nunca publica o texto genérico de reserva.</li>
            </ul>
            <div className="flex flex-wrap gap-2 text-xs">
              <a className="px-3 py-2 rounded-xl border font-bold flex items-center gap-1.5" href="/sitemap.xml" target="_blank" rel="noopener"><ExternalLink className="w-3.5 h-3.5" /> Mapa do site</a>
              <a className="px-3 py-2 rounded-xl border font-bold flex items-center gap-1.5" href="/robots.txt" target="_blank" rel="noopener"><ExternalLink className="w-3.5 h-3.5" /> robots.txt</a>
              <a className="px-3 py-2 rounded-xl border font-bold flex items-center gap-1.5" href={`https://search.google.com/search-console?resource_id=${encodeURIComponent(`${SITE_URL}/`)}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="w-3.5 h-3.5" /> Google Search Console</a>
              <a className="px-3 py-2 rounded-xl border font-bold flex items-center gap-1.5" href={`https://search.google.com/test/rich-results?url=${encodeURIComponent(`${SITE_URL}/`)}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="w-3.5 h-3.5" /> Teste de resultados avançados</a>
              <a className="px-3 py-2 rounded-xl border font-bold flex items-center gap-1.5" href={`https://pagespeed.web.dev/analysis?url=${encodeURIComponent(`${SITE_URL}/`)}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="w-3.5 h-3.5" /> PageSpeed</a>
            </div>
            <p className="text-[11px] text-nature-secondary">Dica: no Search Console, envie <code>{SITE_URL}/sitemap.xml</code> em “Sitemaps”.</p>
          </div>

          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4">
            <h2 className="font-serif text-lg font-bold flex items-center gap-2"><Layers className="w-5 h-5 text-amber-500" /> Artigos duplicados</h2>
            <p className="text-xs text-nature-secondary leading-relaxed">
              O mesmo tema publicado várias vezes divide a força no Google e pode ser visto como conteúdo repetido.
              A verificação mostra os grupos; ao unir, o artigo principal fica no ar e os repetidos são arquivados com <strong>redirecionamento 301</strong> (quem acessar o endereço antigo cai no principal).
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void checkDuplicates(false)} disabled={isCheckingDuplicates} className="px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 disabled:opacity-50">
                {isCheckingDuplicates ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Verificar duplicados
              </button>
              {duplicates && duplicates.archivedCount > 0 && (
                <button type="button" onClick={() => void checkDuplicates(true)} disabled={isCheckingDuplicates} className="mc-cta px-4 py-2 rounded-xl bg-nature-primary text-xs font-bold flex items-center gap-2 disabled:opacity-50">
                  <Heart className="w-4 h-4" /> Unir {duplicates.archivedCount} duplicado(s)
                </button>
              )}
            </div>
            {duplicates && duplicates.archivedCount > 0 && (
              <div className="space-y-3 max-h-[28rem] overflow-y-auto text-xs">
                <p><strong>{duplicates.groups.length}</strong> temas repetidos · <strong>{duplicates.archivedCount}</strong> artigos a arquivar (de {duplicates.totalPublished} publicados).</p>
                {duplicates.groups.map((g) => (
                  <div key={g.keep.id} className="border border-nature-border rounded-xl p-3">
                    <p className="font-bold text-emerald-700">✔ Fica: {g.keep.title} <span className="font-mono font-normal">({g.keep.slug})</span></p>
                    <ul className="mt-1 space-y-0.5 pl-4 list-disc">
                      {g.duplicates.map((d) => <li key={d.id}>↪ {d.title} <span className="font-mono">({d.slug})</span></li>)}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
