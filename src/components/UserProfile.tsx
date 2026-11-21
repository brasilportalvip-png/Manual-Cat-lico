import React, { useEffect, useState } from "react";
import {
  User,
  Heart,
  History,
  Sun,
  Moon,
  Award,
  Check,
  Bookmark,
  AlertCircle,
  Loader2,
  Trash2,
  ShieldAlert,
} from "lucide-react";
import { EmailAuthProvider, reauthenticateWithCredential, signOut } from "firebase/auth";
import { TraditionalPrayer, UserLog } from "../types";
import { auth } from "../firebase";
import { openCheckout } from "../site/checkout";
import { PRAYER_PREFIX } from "../site/routes";
import type { ToastKind } from "../site/Toasts";

// Mesmo endereço do site (produção, Preview da Vercel e app Android, que abre o site).
const API_URL = "";

interface UserProfileProps {
  isDarkMode: boolean;
  setIsDarkMode: (val: boolean) => void;
  /** Compatibilidade com o App antigo (o saldo vem de userProfile.credits). */
  offers?: number;
  onBuyOffers?: (qty: number, cost: number) => void;
  favorites: TraditionalPrayer[];
  onRemoveFavorite: (id: string) => void;
  userLogs: UserLog[];
  isPremium: boolean;
  userProfile: any;
  onNavigateToTab: (tab: string, arg?: any) => void;
  config?: unknown;
  onNotify?: (kind: ToastKind, title: string, message?: string) => void;
  onProfileRefresh?: () => void | Promise<void>;
}

type CheckoutPlan = "prata" | "ouro" | "diamante";

interface PlanInfo {
  id: CheckoutPlan;
  price: number;
  credits: number;
  questions: number;
}

// Usado só até a lista oficial chegar do servidor (mesmos valores do checkout).
const DEFAULT_PLANS: PlanInfo[] = [
  { id: "prata", price: 49, credits: 50, questions: 10 },
  { id: "ouro", price: 120, credits: 100, questions: 20 },
  { id: "diamante", price: 200, credits: 200, questions: 40 },
];

const PLAN_NAMES: Record<CheckoutPlan, string> = { prata: "Prata", ouro: "Ouro", diamante: "Diamante" };

interface ActivityItem {
  id: string;
  type: string;
  description: string;
  amount: number | null;
  createdAt: string | null;
}

const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

export default function UserProfile({
  isDarkMode,
  setIsDarkMode,
  offers = 0,
  favorites,
  onRemoveFavorite,
  isPremium,
  userProfile,
  onNavigateToTab,
  onNotify,
  onProfileRefresh,
}: UserProfileProps) {
  const [checkoutLoading, setCheckoutLoading] =
    useState<CheckoutPlan | null>(null);
  const [checkoutError, setCheckoutError] = useState("");
  const [plans, setPlans] = useState<PlanInfo[]>(DEFAULT_PLANS);
  const [freeCredits, setFreeCredits] = useState(15);
  const [creditsPerQuestion, setCreditsPerQuestion] = useState(5);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");
  const [showDelete, setShowDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const credits =
    typeof userProfile?.credits === "number"
      ? userProfile.credits
      : offers;

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_URL}/api/plans`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.plans)) return;
        const valid = data.plans.filter((p: any) => p && (p.id === "prata" || p.id === "ouro" || p.id === "diamante") && Number.isFinite(p.price) && Number.isFinite(p.credits));
        if (valid.length) setPlans(valid);
        if (Number.isFinite(data.freeCredits)) setFreeCredits(data.freeCredits);
        if (Number.isFinite(data.creditsPerQuestion)) setCreditsPerQuestion(data.creditsPerQuestion);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const loadActivity = async () => {
    setActivityLoading(true);
    setActivityError("");
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error("Entre na sua conta para ver o histórico.");
      const token = await currentUser.getIdToken();
      const response = await fetch(`${API_URL}/api/users/me/activity`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Não foi possível carregar o histórico.");
      setActivity(Array.isArray(data?.items) ? data.items : []);
    } catch (error) {
      setActivityError(error instanceof Error ? error.message : "Não foi possível carregar o histórico.");
    } finally {
      setActivityLoading(false);
    }
  };

  useEffect(() => {
    void loadActivity();
    // recarrega quando o saldo muda (nova pergunta ou compra)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile?.credits]);

  const handleDeleteAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setDeleteError("");
    const currentUser = auth.currentUser;
    if (!currentUser?.email) {
      setDeleteError("Entre novamente na sua conta.");
      return;
    }
    if (deleteConfirmText.trim().toUpperCase() !== "EXCLUIR") {
      setDeleteError('Digite EXCLUIR para confirmar.');
      return;
    }
    setDeleting(true);
    try {
      // Confirma a senha (exigência de segurança para excluir a conta).
      await reauthenticateWithCredential(currentUser, EmailAuthProvider.credential(currentUser.email, deletePassword));
      const token = await currentUser.getIdToken(true);
      const response = await fetch(`${API_URL}/api/users/me`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Não foi possível excluir a conta.");
      await signOut(auth).catch(() => undefined);
      onNotify?.("success", "Conta excluída", "Seus dados foram apagados. Que Deus te abençoe!");
      onNavigateToTab("home");
    } catch (error: any) {
      const code = error?.code as string | undefined;
      setDeleteError(
        code === "auth/invalid-credential" || code === "auth/wrong-password"
          ? "Senha incorreta."
          : code === "auth/too-many-requests"
            ? "Muitas tentativas. Aguarde alguns minutos."
            : error instanceof Error
              ? error.message
              : "Não foi possível excluir a conta."
      );
    } finally {
      setDeleting(false);
    }
  };

const startCheckout = async (plan: CheckoutPlan) => {
  if (checkoutLoading) {
    return;
  }

  setCheckoutError("");
  setCheckoutLoading(plan);

  try {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      throw new Error(
        "Você precisa entrar na sua conta antes de comprar créditos."
      );
    }

    const token = await currentUser.getIdToken(true);

    const response = await fetch(
      `${API_URL}/api/payments/create-preference`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planId: plan,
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
          data?.message ||
          "Não foi possível iniciar o pagamento."
      );
    }

    const checkoutUrl = data?.checkoutUrl;

    if (
      typeof checkoutUrl !== "string" ||
      !checkoutUrl.trim()
    ) {
      throw new Error(
        "O Mercado Pago não retornou o endereço do checkout."
      );
    }

    await openCheckout(checkoutUrl);

    setCheckoutLoading(null);
    void onProfileRefresh?.();
  } catch (error: unknown) {
    console.error(
      "Erro ao iniciar checkout do Mercado Pago:",
      error
    );

    setCheckoutError(
      error instanceof Error
        ? error.message
        : "Não foi possível iniciar o pagamento."
    );

    setCheckoutLoading(null);
  }
};

  const cheapestPerCredit = Math.min(...plans.map((p) => p.price / p.credits));
  return (
    <div
      className="max-w-4xl mx-auto space-y-8 animate-fade-in"
      id="user-profile"
    >
      {/* Profile Header */}
      <section
        className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 md:p-8 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-6"
        id="profile-identity-card"
      >
        <div className="flex items-center gap-4">
          <div className="relative">
  <img
    src={userProfile?.photoURL || "/images/pombabrancaperfil.png"}
    alt="Foto do usuário"
    className="w-16 h-16 rounded-full object-cover border-2 border-nature-primary shadow-xs"
  />

  {isPremium && (
    <span
      className="absolute -top-1 -right-1 bg-amber-500 text-white rounded-full p-1 border border-white text-[8px] font-bold uppercase tracking-wider"
      title="Benfeitor Consagrado"
    >
      †
    </span>
  )}
</div>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-xl font-bold text-nature-heading">
                {userProfile?.displayName || "Devoto Fiel Católico"}
              </h1>

              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-nature-primary text-white">
                {userProfile?.role === "admin" ? "Administrador" : "Membro"}
              </span>
            </div>

            <p className="text-xs text-nature-secondary font-medium mt-0.5">
              {userProfile?.email || "E-mail não informado"}
            </p>

            <p className="text-[10px] text-nature-muted mt-1 flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-amber-500" />
              Benfeitor desde {(() => {
                const created = userProfile?.createdAt ? new Date(userProfile.createdAt) : null;
                if (!created || Number.isNaN(created.getTime())) return "o início";
                const text = created.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
                return text.charAt(0).toUpperCase() + text.slice(1);
              })()}
            </p>
          </div>
        </div>

        {/* Credits Balance Summary */}
        <div className="bg-nature-sidebar dark:bg-stone-850 p-4 rounded-2xl border border-nature-border flex flex-col items-center justify-center shrink-0 w-full md:w-auto text-center">
          <span className="text-[9px] uppercase font-bold tracking-widest text-nature-muted">
            Seus Créditos Disponíveis
          </span>

          <span className="text-3xl font-serif font-black text-nature-primary my-1">
            {credits}
          </span>

          <p className="text-[9px] text-nature-secondary italic leading-none max-w-[160px]">
            Cada pergunta ao Irmão Teófilo consome {creditsPerQuestion} créditos.
          </p>
        </div>
      </section>

      {/* Grid: Official Plans & Theme Preferences */}
      <div
        className="grid grid-cols-1 md:grid-cols-3 gap-6"
        id="profile-grid"
      >
        {/* Left 2 Columns: Official Plans */}
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4">
            <div>
              <h3 className="font-serif text-lg font-bold text-nature-heading">
                Planos de Créditos
              </h3>

              <p className="text-xs text-nature-secondary">
                Escolha um plano. O pagamento será realizado no checkout
                oficial e seguro do Mercado Pago.
              </p>
            </div>

       <div
  className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4"
  id="credit-plans"
>
              {/* Free */}
              <div className="border border-nature-border rounded-2xl p-5 text-center flex flex-col justify-between min-h-56 gap-3 bg-nature-bg/30 dark:bg-stone-850/30">
                <div>
                  <span className="text-[9px] font-bold text-nature-muted uppercase">Inicial</span>
                  <h4 className="font-serif text-2xl font-black text-nature-heading mt-1">Grátis</h4>
                  <span className="text-[10px] font-bold text-nature-secondary uppercase tracking-widest">{freeCredits} créditos</span>
                  <p className="text-[10px] text-nature-muted mt-2 leading-tight">Liberado no cadastro com e-mail confirmado.</p>
                </div>
                <button type="button" disabled className="w-full py-2 px-3 bg-stone-200 dark:bg-stone-800 text-nature-muted text-xs font-bold rounded-xl cursor-not-allowed">
                  Plano inicial
                </button>
              </div>

              {plans.map((plan) => {
                const best = Math.abs(plan.price / plan.credits - cheapestPerCredit) < 0.0001;
                return (
                  <div
                    key={plan.id}
                    className={`mc-shine rounded-2xl p-5 transition-all text-center flex flex-col justify-between min-h-56 gap-3 relative ${best ? "border-2 border-amber-500/80 bg-amber-50/20" : "border border-nature-border bg-nature-bg/30"}`}
                  >
                    {best && (
                      <span className="mc-badge-glow absolute -top-2.5 left-1/2 -translate-x-1/2 bg-amber-500 text-white text-[8px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                        Melhor preço por crédito
                      </span>
                    )}
                    <div>
                      <span className="text-[9px] font-bold text-amber-700 uppercase">Plano</span>
                      <h4 className="font-serif text-2xl font-black text-nature-heading mt-1">{PLAN_NAMES[plan.id]}</h4>
                      <span className="text-[10px] font-bold text-nature-secondary uppercase tracking-widest">{plan.credits} créditos</span>
                      <p className="text-[10px] text-nature-muted mt-2 leading-tight">
                        Até {plan.questions ?? Math.floor(plan.credits / creditsPerQuestion)} perguntas · {money(plan.price / plan.credits)} por crédito
                      </p>
                    </div>
                    <div>
                      <span className="text-lg font-serif font-bold text-nature-primary block mb-3">{money(plan.price)}</span>
                      <button
                        type="button"
                        onClick={() => startCheckout(plan.id)}
                        disabled={checkoutLoading !== null}
                        className="mc-cta w-full py-2 px-3 bg-nature-primary hover:bg-nature-heading disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
                      >
                        {checkoutLoading === plan.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {checkoutLoading === plan.id ? "Abrindo checkout..." : "Comprar"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {checkoutError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/20 dark:text-red-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{checkoutError}</span>
              </div>
            )}

            <p className="text-[10px] text-nature-secondary text-center leading-relaxed">
              O pagamento é processado pelo checkout oficial do{" "}
              <strong>Mercado Pago</strong>. Os créditos entram no
              seu saldo automaticamente assim que o Mercado Pago confirma (Pix costuma ser imediato).
            </p>
          </div>
        </div>

        {/* Right 1 Column: Preferences */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4">
            <h3 className="font-serif text-sm font-bold text-nature-heading uppercase tracking-wider">
              Aparência
            </h3>

            {/* Theme preferences */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-nature-secondary block">
                Tema Visual:
              </span>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsDarkMode(false)}
                  className={`flex-1 py-2 px-3 border rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    !isDarkMode
                      ? "bg-nature-primary border-nature-primary text-white shadow-xs"
                      : "bg-stone-50 border-nature-border text-nature-secondary hover:bg-stone-100"
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  Modo Claro
                </button>

                <button
                  type="button"
                  onClick={() => setIsDarkMode(true)}
                  className={`flex-1 py-2 px-3 border rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    isDarkMode
                      ? "bg-stone-850 border-stone-700 text-amber-400 shadow-xs"
                      : "bg-stone-50 border-nature-border text-nature-secondary hover:bg-stone-100"
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  Modo Escuro
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Favorites */}
      <section
        className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4"
        id="favorites-section"
      >
        <h3 className="font-serif text-lg font-bold text-nature-heading flex items-center gap-2">
          <Heart className="w-5 h-5 text-nature-primary" />
          Devoções Favoritas
        </h3>

        {favorites.length > 0 ? (
          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
            id="favorites-grid"
          >
            {favorites.map((fav) => (
              <div
                key={fav.id}
                className="p-4 bg-nature-bg/40 dark:bg-stone-850/30 border border-nature-border rounded-2xl flex items-start justify-between gap-4"
              >
                <div>
                  <span className="text-[9px] uppercase font-bold tracking-wider text-nature-muted">
                    {fav.category}
                  </span>

                  <h4 className="font-serif text-sm font-bold text-nature-heading">
                    <a
                      href={`${PRAYER_PREFIX}${encodeURIComponent(fav.id)}`}
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey) return;
                        event.preventDefault();
                        onNavigateToTab("oracoes", fav.id);
                      }}
                      className="hover:underline"
                    >
                      {fav.title}
                    </a>
                  </h4>

                  <p className="text-xs text-nature-secondary line-clamp-2 mt-1 italic">
                    {fav.text}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveFavorite(fav.id)}
                  className="p-1 text-nature-muted hover:text-red-700 rounded-lg hover:bg-red-50"
                  title="Remover"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 border border-dashed border-nature-border rounded-2xl text-center">
            <Bookmark className="w-8 h-8 text-nature-muted mx-auto mb-2" />

            <p className="text-xs text-nature-secondary italic">
              Você ainda não salvou nenhuma oração. Abra uma oração no
              Devocionário e toque em “Favoritar” para guardá-la aqui.
            </p>
          </div>
        )}
      </section>

      {/* History */}
      <section
        className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4"
        id="history-section"
      >
        <h3 className="font-serif text-lg font-bold text-nature-heading flex items-center gap-2">
          <History className="w-5 h-5 text-nature-primary" />
          Histórico de Transações e Atividades
        </h3>

        {activityLoading ? (
          <div className="space-y-2">{[0, 1, 2].map((n) => <div key={n} className="mc-skeleton h-10 rounded-xl" />)}</div>
        ) : activityError ? (
          <p className="text-xs text-red-700 text-center py-4">
            {activityError}{" "}
            <button type="button" className="underline font-bold" onClick={() => void loadActivity()}>Tentar novamente</button>
          </p>
        ) : activity.length > 0 ? (
          <div className="divide-y divide-nature-border/40" id="activity-log">
            {activity.map((log) => {
              const positive = log.type === "compra_ofertas" || log.type === "estorno_ia";
              return (
                <div key={log.id} className="py-3 flex justify-between items-center text-xs gap-4">
                  <div>
                    <span className="text-[10px] text-nature-muted block">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }) : ""}
                    </span>
                    <span className="font-medium text-nature-heading">{log.description}</span>
                  </div>
                  {typeof log.amount === "number" && (
                    <span className={`font-mono font-bold ${positive ? "text-emerald-600" : "text-red-600"}`}>
                      {positive ? "+" : "-"}{log.amount} créditos
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-nature-secondary italic text-center py-6">
            Nenhuma atividade ainda. Faça sua primeira pergunta ao Irmão Teófilo!
          </p>
        )}
      </section>

      {/* Exclusão da conta (LGPD) */}
      <section className="border border-red-300/40 rounded-3xl p-6 space-y-3" id="delete-account-section">
        <h3 className="font-serif text-base font-bold text-nature-heading flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-red-600" /> Privacidade e conta
        </h3>
        <p className="text-xs text-nature-secondary leading-relaxed">
          Você pode excluir sua conta a qualquer momento. Apagamos seu perfil, saldo de créditos e histórico.
          Comprovantes de pagamento são guardados apenas pelo prazo exigido pela lei fiscal. Créditos não usados não são reembolsados.
        </p>
        {!showDelete ? (
          <button type="button" onClick={() => setShowDelete(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-red-300 text-red-700 text-xs font-bold hover:bg-red-50">
            <Trash2 className="w-4 h-4" /> Excluir minha conta
          </button>
        ) : (
          <form onSubmit={handleDeleteAccount} className="space-y-3 max-w-sm">
            <label className="block text-xs font-semibold text-nature-secondary">
              Sua senha
              <input type="password" required autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} className="mt-1 w-full rounded-xl border border-nature-border bg-transparent px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-semibold text-nature-secondary">
              Digite EXCLUIR para confirmar
              <input type="text" required value={deleteConfirmText} onChange={(e) => setDeleteConfirmText(e.target.value)} className="mt-1 w-full rounded-xl border border-nature-border bg-transparent px-3 py-2 text-sm" />
            </label>
            {deleteError && <p role="alert" className="text-xs font-semibold text-red-700">{deleteError}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={deleting} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-60">
                {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Excluir definitivamente
              </button>
              <button type="button" onClick={() => { setShowDelete(false); setDeleteError(""); }} className="px-4 py-2 rounded-xl border text-xs font-bold">
                Cancelar
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
