import React, { useState } from "react";
import {
  Heart,
  Gift,
  ShieldAlert,
  Sparkles,
  Check,
  DollarSign,
} from "lucide-react";
import { openCheckout } from "../site/checkout";

// Mesmo endereço do site (produção, Preview da Vercel e app Android, que abre o site).
const API_URL = "";

interface DonationsProps {
  onDonate: (amount: number) => void;
  isDarkMode: boolean;
}

export default function Donations({ onDonate, isDarkMode }: DonationsProps) {
  const [donateAmount, setDonateAmount] = useState<string>("50.00");
  const [customAmount, setCustomAmount] = useState<string>("");
  const [donateStatus, setDonateStatus] = useState<"idle" | "submitting" | "success">("idle");
  const [donateError, setDonateError] = useState("");

  const PRESETS = ["15.00", "30.00", "50.00", "100.00"];

  






const handleSubmitDonation = async (
  e: React.FormEvent
) => {
  e.preventDefault();

  const finalAmt = Number(
    String(customAmount || donateAmount).replace(",", ".")
  );

  setDonateError("");

  if (
    !Number.isFinite(finalAmt) ||
    finalAmt < 1 ||
    finalAmt > 10000
  ) {
    setDonateError(
      "Informe um valor entre R$ 1,00 e R$ 10.000,00."
    );
    return;
  }

  setDonateStatus("submitting");

  try {
    const response = await fetch(
      `${API_URL}/api/donations/create-preference`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: finalAmt,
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
          "Não foi possível iniciar a doação."
      );
    }

    if (
      typeof data?.checkoutUrl !== "string" ||
      !data.checkoutUrl.trim()
    ) {
      throw new Error(
        "O Mercado Pago não retornou o endereço do pagamento."
      );
    }

    onDonate(finalAmt);

    await openCheckout(data.checkoutUrl);

    setDonateStatus("idle");
  } catch (error: unknown) {
    console.error(
      "Erro ao abrir doação:",
      error
    );

   






    setDonateError(
      error instanceof Error
        ? error.message
        : "Não foi possível abrir o Mercado Pago."
    );

    setDonateStatus("idle");
  }
};

return (
  <div className="max-w-3xl mx-auto space-y-8 animate-fade-in" id="donations-view">

    {/* Intro explanation banner */}
<section className="relative overflow-hidden rounded-3xl border border-amber-500/40 bg-white px-5 py-7 text-center shadow-[0_0_30px_rgba(245,158,11,0.16)] dark:bg-stone-900 sm:px-8 sm:py-9 md:px-10">
 











{/* Decoração suave */}
  <div className="pointer-events-none absolute -left-16 -top-16 h-40 w-40 rounded-full bg-amber-300/15 blur-3xl" />
  <div className="pointer-events-none absolute -bottom-16 -right-16 h-40 w-40 rounded-full bg-amber-500/10 blur-3xl" />

  <div className="relative mx-auto flex max-w-2xl flex-col items-center">
    <div className="relative">
      <div className="absolute inset-0 rounded-full bg-amber-400/25 blur-xl" />

      <img
        src="/images/irmao-teofilo-avatar.webp"
        alt="Irmão Teófilo"
        className="relative h-24 w-24 rounded-full border-4 border-amber-500 object-cover shadow-xl sm:h-28 sm:w-28 md:h-32 md:w-32"
      />
    </div>

    <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.22em] text-amber-700 sm:text-xs">
      Manual Católico
    </p>

    <h1 className="mt-2 font-serif text-2xl font-bold leading-tight text-nature-heading sm:text-3xl md:text-4xl">
      Seja um Benfeitor desta Missão
    </h1>

    <p className="mt-4 max-w-xl text-sm leading-relaxed text-nature-secondary sm:text-base">
      O Manual Católico é uma obra de evangelização digital criada para
      levar oração, formação, liturgia e orientação espiritual às pessoas
      que desejam crescer na fé.
    </p>

    <p className="mt-3 max-w-xl text-xs leading-relaxed text-nature-muted sm:text-sm">
      Sua contribuição ajuda na manutenção da plataforma, dos servidores,
      dos conteúdos católicos e das melhorias necessárias para que esta
      missão continue disponível e alcance cada vez mais irmãos.
    </p>

    <div className="mt-5 rounded-2xl border border-amber-500/30 bg-amber-50/70 px-4 py-3 dark:bg-stone-800 sm:px-6">
      <p className="font-serif text-sm italic leading-relaxed text-stone-700 dark:text-stone-300 sm:text-base">
        “Deus ama a quem dá com alegria.”
      </p>

      <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-amber-800">
        II Coríntios 9,7
      </p>
    </div>
  </div>
</section>

      {/* Main Donation panel */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="donation-panel-grid">
        
        {/* Left Side: Mission & Transparency */}
        <div className="bg-nature-sidebar dark:bg-stone-900 border border-nature-border rounded-3xl p-6 space-y-4">
          <h3 className="font-serif text-base font-bold text-nature-heading">Nossos Compromissos</h3>
          
          <div className="space-y-4 text-xs text-nature-secondary" id="mission-items">
            <div className="flex gap-3">
              <span className="text-nature-primary font-bold">✔</span>
              <p className="leading-relaxed">
                <strong>Manutenção de Servidores</strong>: Garantimos um ambiente rápido, limpo e disponível 24 horas por dia.
              </p>
            </div>

            <div className="flex gap-3">
              <span className="text-nature-primary font-bold">✔</span>
              <p className="leading-relaxed">
                <strong>Desenvolvimento Sem Parar</strong>: Adicionamos constantemente novas orações, guias teológicos e melhorias no atendimento do Irmão Teófilo.
              </p>
            </div>

            <div className="flex gap-3">
              <span className="text-nature-primary font-bold">✔</span>
              <p className="leading-relaxed">
                <strong>Pagamento Seguro</strong>: A doação é feita no checkout oficial do Mercado Pago (Pix, cartão ou boleto). Não recebemos nem guardamos dados do seu cartão.
              </p>
            </div>

            <div className="p-3 bg-white dark:bg-stone-850 border border-nature-border rounded-xl">
              <p className="text-[10px] text-nature-muted leading-relaxed">
                "Dê cada um conforme o impulso do seu coração, não de má vontade ou por constrangimento, pois Deus ama a quem dá com alegria." — II Coríntios 9, 7
              </p>
            </div>
          </div>
        </div>

        {/* Right Side: Form (Link & Mercado Pago Integration) */}
        <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs flex flex-col justify-between">
          {donateStatus === "success" ? (
            <div className="text-center py-8 space-y-4 animate-fade-in" id="donation-success-pane">
              <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-stone-850 border border-nature-border text-emerald-600 flex items-center justify-center mx-auto">
                <Check className="w-6 h-6" />
              </div>
              <h4 className="font-serif text-lg font-bold text-nature-heading">Deus lhe pague!</h4>
              <p className="text-xs text-nature-secondary leading-relaxed">
                Sua generosa contribuição foi registrada com sucesso! Agradecemos imensamente por apoiar nosso apostolado digital. Em sua união de orações, lembramos de todos os nossos benfeitores diários.
              </p>
              <button
                onClick={() => setDonateStatus("idle")}
                className="py-2 px-4 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all"
              >
                Fazer Outra Contribuição
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitDonation} className="space-y-4" id="donation-form">
              <h3 className="font-serif text-sm font-bold text-nature-heading uppercase tracking-wider">Escolha o Valor do Apoio</h3>

              {/* Amount preset chips */}
              <div className="grid grid-cols-2 gap-2" id="donation-presets">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => { setDonateAmount(p); setCustomAmount(""); }}
                    className={`py-2 px-3 border rounded-xl text-xs font-bold transition-all ${
                      donateAmount === p && !customAmount
                        ? "bg-nature-primary border-nature-primary text-white shadow-xs"
                        : "bg-[#FBFBFA] dark:bg-stone-850 border-nature-border text-nature-secondary hover:border-nature-primary"
                    }`}
                  >
                    R$ {p}
                  </button>
                ))}
              </div>

              {/* Custom amount */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-nature-secondary block">Outro Valor (R$):</label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="1.00"
                    max="10000"
                    inputMode="decimal"
                    aria-label="Outro valor em reais"
                    placeholder="Digite o valor personalizado"
                    value={customAmount}
                    onChange={(e) => { setCustomAmount(e.target.value); setDonateAmount(""); }}
                    className="w-full pl-8 pr-4 py-2 border border-nature-border rounded-xl text-xs bg-nature-bg/30 outline-none focus:border-nature-primary font-mono"
                  />
                  <DollarSign className="w-3.5 h-3.5 text-nature-muted absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {donateError && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{donateError}</p>
              )}

              {/* Submit button */}
              <button
                type="submit"
                disabled={donateStatus === "submitting"}
                className="mc-cta w-full py-3 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
              >
                {donateStatus === "submitting" ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Processando Doação no Mercado Pago...
                  </>
                ) : (
                  <>Fazer Doação Segura via Mercado Pago</>
                )}
              </button>
            </form>
          )}
        </div>

      </div>

    </div>
  );
}
