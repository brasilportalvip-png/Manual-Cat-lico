import React, { useState } from "react";
import {
  User,
  Heart,
  History,
  Sun,
  Moon,
  Globe,
  Award,
  Check,
  Bookmark,
  AlertCircle,
  Loader2
} from "lucide-react";
import { TraditionalPrayer, UserLog } from "../types";
import { auth } from "../firebase";
import { Browser } from "@capacitor/browser";

// Mesmo endereço do site (produção, Preview da Vercel e app Android, que abre o site).
const API_URL = "";

interface UserProfileProps {
  isDarkMode: boolean;
  setIsDarkMode: (val: boolean) => void;

  /**
   * Compatibilidade temporária com o App antigo.
   * O saldo principal deve vir de userProfile.credits (Firestore).
   */
  offers?: number;

  /**
   * Compatibilidade temporária com o App antigo.
   * Não é mais utilizado para creditar saldo no navegador.
   */
  onBuyOffers?: (qty: number, cost: number) => void;

  favorites: TraditionalPrayer[];
  onRemoveFavorite: (id: string) => void;
  userLogs: UserLog[];
  isPremium: boolean;
  userProfile: any;
  onNavigateToTab: (tab: string, arg?: any) => void;

  /**
   * Compatibilidade temporária com o App antigo.
   * Os valores oficiais agora estão definidos pelos planos do backend.
   */
  config?: {
    package50Price: number;
    package100Price: number;
    package200Price: number;
  };
}

type CheckoutPlan = "prata" | "ouro" | "diamante";

export default function UserProfile({
  isDarkMode,
  setIsDarkMode,
  offers = 0,
  favorites,
  onRemoveFavorite,
  userLogs,
  isPremium,
  userProfile
}: UserProfileProps) {
  const [language, setLanguage] = useState<"pt" | "la" | "en">("pt");
  const [checkoutLoading, setCheckoutLoading] =
    useState<CheckoutPlan | null>(null);
  const [checkoutError, setCheckoutError] = useState("");

  const credits =
    typeof userProfile?.credits === "number"
      ? userProfile.credits
      : offers;

  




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

    const checkoutUrl =
      data?.checkoutUrl ||
      data?.init_point ||
      data?.initPoint ||
      data?.url;

    if (
      typeof checkoutUrl !== "string" ||
      !checkoutUrl.trim()
    ) {
      throw new Error(
        "O Mercado Pago não retornou o endereço do checkout."
      );
    }

    await Browser.open({
      url: checkoutUrl.trim(),
      presentationStyle: "fullscreen",
    });

    setCheckoutLoading(null);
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
              <h2 className="font-serif text-xl font-bold text-nature-heading">
                {userProfile?.displayName || "Devoto Fiel Católico"}
              </h2>

              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-nature-primary text-white">
                {userProfile?.role || "Membro Ordinário"}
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
            Cada pergunta ao Irmão Teófilo consome 5 créditos.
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
                  <span className="text-[9px] font-bold text-nature-muted uppercase">
                    Inicial
                  </span>

                  <h4 className="font-serif text-2xl font-black text-nature-heading mt-1">
                    Free
                  </h4>

                  <span className="text-[10px] font-bold text-nature-secondary uppercase tracking-widest">
                    15 créditos
                  </span>

                  <p className="text-[10px] text-nature-muted mt-2 leading-tight">
                    Liberado gratuitamente no cadastro.
                  </p>
                </div>

                <div>
                  <span className="text-lg font-serif font-bold text-nature-primary block mb-3">
                    Grátis
                  </span>

                  <button
                    type="button"
                    disabled
                    className="w-full py-2 px-3 bg-stone-200 dark:bg-stone-800 text-nature-muted text-xs font-bold rounded-xl cursor-not-allowed"
                  >
                    Plano inicial
                  </button>
                </div>
              </div>

              {/* Prata */}
              <div className="border-2 border-amber-500/80 rounded-2xl p-5 hover:shadow-xs transition-all text-center flex flex-col justify-between min-h-56 gap-3 bg-amber-50/20 dark:bg-amber-950/5 relative">
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-amber-500 text-white text-[8px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                  Recomendado
                </span>

                <div>
                  <span className="text-[9px] font-bold text-amber-700 dark:text-amber-400 uppercase">
                    Plano
                  </span>

                  <h4 className="font-serif text-2xl font-black text-nature-heading mt-1">
                    Prata
                  </h4>

                  <span className="text-[10px] font-bold text-nature-secondary uppercase tracking-widest">
                    50 créditos
                  </span>

                  <p className="text-[10px] text-nature-muted mt-2 leading-tight">
                    Equivale a até 10 perguntas.
                  </p>
                </div>

                <div>
                  <span className="text-lg font-serif font-bold text-nature-primary block mb-3">
                    R$ 49,00
                  </span>

                  <button
                    type="button"
                    onClick={() => startCheckout("prata")}
                    disabled={checkoutLoading !== null}
                    className="w-full py-2 px-3 bg-nature-primary hover:bg-nature-heading disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
                  >
                    {checkoutLoading === "prata" && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}

                    {checkoutLoading === "prata"
                      ? "Abrindo checkout..."
                      : "Comprar"}
                  </button>
                </div>
              </div>

              


{/* Ouro */}
<div className="border border-nature-border rounded-2xl p-5 hover:border-nature-primary hover:shadow-xs transition-all text-center flex flex-col justify-between min-h-56 gap-3 bg-nature-bg/30 dark:bg-stone-850/30">
  <div>
    <span className="text-[9px] font-bold text-nature-muted uppercase">
      Plano
    </span>

    <h4 className="font-serif text-2xl font-black text-nature-heading mt-1">
      Ouro
    </h4>

    <span className="text-[10px] font-bold text-nature-secondary uppercase tracking-widest">
      100 créditos
    </span>

    <p className="text-[10px] text-nature-muted mt-2 leading-tight">
      Equivale a até 20 perguntas.
    </p>
  </div>

  <div>
    <span className="text-lg font-serif font-bold text-nature-primary block mb-3">
      R$ 120,00
    </span>

    <button
      type="button"
      onClick={() => startCheckout("ouro")}
      disabled={checkoutLoading !== null}
      className="w-full py-2 px-3 bg-nature-primary hover:bg-nature-heading disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
    >
      {checkoutLoading === "ouro" && (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      )}

      {checkoutLoading === "ouro"
        ? "Abrindo checkout..."
        : "Comprar"}
    </button>
  </div>
</div>













{/* Diamante */}
<div className="border border-nature-border rounded-2xl p-5 hover:border-nature-primary hover:shadow-xs transition-all text-center flex flex-col justify-between min-h-56 gap-3 bg-nature-bg/30 dark:bg-stone-850/30">
  <div>
    <span className="text-[9px] font-bold text-nature-muted uppercase">
      Plano
    </span>

    <h4 className="font-serif text-2xl font-black text-nature-heading mt-1">
      Diamante
    </h4>

    <span className="text-[10px] font-bold text-nature-secondary uppercase tracking-widest">
      200 créditos
    </span>

    <p className="text-[10px] text-nature-muted mt-2 leading-tight">
      Equivale a até 40 perguntas.
    </p>
  </div>

  <div>
    <span className="text-lg font-serif font-bold text-nature-primary block mb-3">
      R$ 200,00
    </span>

    <button
      type="button"
      onClick={() => startCheckout("diamante")}
      disabled={checkoutLoading !== null}
      className="w-full py-2 px-3 bg-nature-primary hover:bg-nature-heading disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
    >
      {checkoutLoading === "diamante" && (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      )}

      {checkoutLoading === "diamante"
        ? "Abrindo checkout..."
        : "Comprar"}
    </button>
  </div>
</div>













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
              <strong>Mercado Pago</strong>. Os créditos são adicionados ao
              Firestore somente após a confirmação recebida pelo webhook.
            </p>
          </div>
        </div>

        {/* Right 1 Column: Preferences */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4">
            <h3 className="font-serif text-sm font-bold text-nature-heading uppercase tracking-wider">
              Aparência e Idioma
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

            {/* Language Selection */}
            <div className="space-y-2 pt-2 border-t border-nature-border/40">
              <span className="text-xs font-semibold text-nature-secondary block">
                Idioma do App (Doutrina):
              </span>

              <div className="space-y-1.5">
                {[
                  { code: "pt", label: "Português (Brasil)" },
                  { code: "la", label: "Lingua Latina (Vaticano)" },
                  { code: "en", label: "English (United States)" }
                ].map((lang) => (
                  <button
                    type="button"
                    key={lang.code}
                    onClick={() =>
                      setLanguage(lang.code as "pt" | "la" | "en")
                    }
                    className={`w-full py-1.5 px-3 rounded-lg border text-xs text-left font-medium transition-all flex items-center justify-between ${
                      language === lang.code
                        ? "bg-nature-accent border-nature-border text-nature-primary"
                        : "border-transparent text-nature-secondary hover:bg-stone-100/50"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Globe className="w-3.5 h-3.5" />
                      {lang.label}
                    </span>

                    {language === lang.code && (
                      <Check className="w-3 h-3 text-nature-primary" />
                    )}
                  </button>
                ))}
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
                    {fav.title}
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
              Você ainda não salvou nenhuma oração ou devocionário. Toque no
              coração ao lado de qualquer oração para guardá-la.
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

        {userLogs.length > 0 ? (
          <div
            className="divide-y divide-nature-border/40"
            id="activity-log"
          >
            {userLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="py-3 flex justify-between items-center text-xs gap-4"
              >
                <div>
                  <span className="text-[10px] text-nature-muted block">
                    {log.timestamp}
                  </span>

                  <span className="font-medium text-nature-heading">
                    {log.description}
                  </span>
                </div>

                {log.amount && (
                  <span
                    className={`font-mono font-bold ${
                      log.type === "pergunta_ia"
                        ? "text-red-600"
                        : "text-emerald-600"
                    }`}
                  >
                    {log.type === "pergunta_ia" ? "-" : "+"}
                    {log.amount} Créditos
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-nature-secondary italic text-center py-6">
            Nenhuma atividade registrada ainda nesta sessão.
          </p>
        )}
      </section>
    </div>
  );
}
