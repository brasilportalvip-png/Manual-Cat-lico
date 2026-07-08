import React, { useState } from "react";
import { Heart, Gift, ShieldAlert, Sparkles, Check, DollarSign } from "lucide-react";

interface DonationsProps {
  onDonate: (amount: number) => void;
  isDarkMode: boolean;
}

export default function Donations({ onDonate, isDarkMode }: DonationsProps) {
  const [donateAmount, setDonateAmount] = useState<string>("50.00");
  const [customAmount, setCustomAmount] = useState<string>("");
  const [donateStatus, setDonateStatus] = useState<"idle" | "submitting" | "success">("idle");

  const PRESETS = ["15.00", "30.00", "50.00", "100.00"];

  const handleSubmitDonation = (e: React.FormEvent) => {
    e.preventDefault();
    const finalAmt = parseFloat(customAmount || donateAmount);
    if (isNaN(finalAmt) || finalAmt <= 0) return;

    setDonateStatus("submitting");
    setTimeout(() => {
      onDonate(finalAmt);
      setDonateStatus("success");
    }, 1500);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8 animate-fade-in" id="donations-view">
      
      {/* Intro explanation banner */}
      <section className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-8 shadow-xs text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-red-50 dark:bg-stone-850 flex items-center justify-center mx-auto text-red-500 border border-nature-border shadow-xs">
          <Heart className="w-8 h-8 animate-pulse" />
        </div>
        <h2 className="font-serif text-3xl font-bold text-nature-heading">Dízimo e Doação ao Manual Católico</h2>
        <p className="text-sm text-nature-secondary max-w-xl mx-auto leading-relaxed">
          O Manual Católico é uma obra de evangelização digital sem fins lucrativos. Nós não veiculamos anúncios comerciais de nenhuma espécie, para preservar o recolhimento espiritual de nossos usuários. 
        </p>
        <p className="text-xs text-nature-muted max-w-lg mx-auto leading-relaxed italic">
          Os recursos arrecadados nesta página são destinados exclusivamente para cobrir os custos operacionais do servidor na nuvem, o tráfego de dados e as consultas do modelo de inteligência artificial do Irmão Teófilo.
        </p>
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
                <strong>Desenvolvimento Sem Parar</strong>: Adicionamos constantemente novas orações, guias teológicos e melhorias na IA.
              </p>
            </div>

            <div className="flex gap-3">
              <span className="text-nature-primary font-bold">✔</span>
              <p className="leading-relaxed">
                <strong>Prestação de Contas</strong>: Em breve disponibilizaremos um relatório financeiro transparente das despesas e doações recebidas pelo apostolado.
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
                    placeholder="Digite o valor personalizado"
                    value={customAmount}
                    onChange={(e) => { setCustomAmount(e.target.value); setDonateAmount(""); }}
                    className="w-full pl-8 pr-4 py-2 border border-nature-border rounded-xl text-xs bg-nature-bg/30 outline-none focus:border-nature-primary font-mono"
                  />
                  <DollarSign className="w-3.5 h-3.5 text-nature-muted absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {/* Submit button */}
              <button
                type="submit"
                disabled={donateStatus === "submitting"}
                className="w-full py-3 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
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
