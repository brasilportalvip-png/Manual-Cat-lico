import React, { useState } from "react";
import { 
  User, 
  Heart, 
  History, 
  CreditCard, 
  Sun, 
  Moon, 
  Globe, 
  Award, 
  Check, 
  Loader2, 
  QrCode, 
  Bookmark,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { TraditionalPrayer, BlogPost, UserLog } from "../types";

interface UserProfileProps {
  isDarkMode: boolean;
  setIsDarkMode: (val: boolean) => void;
  offers: number;
  onBuyOffers: (qty: number, cost: number) => void;
  favorites: TraditionalPrayer[];
  onRemoveFavorite: (id: string) => void;
  userLogs: UserLog[];
  isPremium: boolean;
  onNavigateToTab: (tab: string, arg?: any) => void;
  config: {
    package50Price: number;
    package100Price: number;
    package200Price: number;
  };
}

export default function UserProfile({
  isDarkMode,
  setIsDarkMode,
  offers,
  onBuyOffers,
  favorites,
  onRemoveFavorite,
  userLogs,
  isPremium,
  onNavigateToTab,
  config
}: UserProfileProps) {
  
  const [paymentModal, setPaymentModal] = useState<{
    isOpen: boolean;
    packageQty: number;
    price: number;
    method: "pix" | "card" | "boleto" | null;
    step: "select" | "processing" | "qr_or_form" | "success";
  }>({
    isOpen: false,
    packageQty: 0,
    price: 0,
    method: null,
    step: "select"
  });

  const [cardForm, setCardForm] = useState({
    number: "",
    name: "",
    expiry: "",
    cvv: ""
  });

  const [language, setLanguage] = useState<"pt" | "la" | "en">("pt");

  const openPurchase = (qty: number, price: number) => {
    setPaymentModal({
      isOpen: true,
      packageQty: qty,
      price: price,
      method: null,
      step: "select"
    });
  };

  const handleSelectMethod = (method: "pix" | "card" | "boleto") => {
    setPaymentModal(prev => ({ ...prev, method, step: "processing" }));
    setTimeout(() => {
      setPaymentModal(prev => ({ ...prev, step: "qr_or_form" }));
    }, 1200);
  };

  const handleCompletePayment = () => {
    setPaymentModal(prev => ({ ...prev, step: "processing" }));
    setTimeout(() => {
      onBuyOffers(paymentModal.packageQty, paymentModal.price);
      setPaymentModal(prev => ({ ...prev, step: "success" }));
    }, 1500);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-fade-in" id="user-profile">
      
      {/* Profile Header Header */}
      <section className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 md:p-8 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-6" id="profile-identity-card">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#EAE5D8] dark:bg-stone-800 flex items-center justify-center border-2 border-nature-primary text-nature-primary relative shadow-xs">
            <User className="w-8 h-8" />
            {isPremium && (
              <span className="absolute -top-1 -right-1 bg-amber-500 text-white rounded-full p-1 border border-white text-[8px] font-bold uppercase tracking-wider" title="Benfeitor Consagrado">
                †
              </span>
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-xl font-bold text-nature-heading">Devoto Fiel Católico</h2>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-nature-primary text-white">
                Membro Ordinário
              </span>
            </div>
            <p className="text-xs text-nature-secondary font-medium mt-0.5">brasilportalvip@gmail.com</p>
            <p className="text-[10px] text-nature-muted mt-1 flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-amber-500" /> Benfeitor desde Julho, 2026
            </p>
          </div>
        </div>

        {/* Offers Balance Summary */}
        <div className="bg-nature-sidebar dark:bg-stone-850 p-4 rounded-2xl border border-nature-border flex flex-col items-center justify-center shrink-0 w-full md:w-auto text-center">
          <span className="text-[9px] uppercase font-bold tracking-widest text-nature-muted">Suas Ofertas Disponíveis</span>
          <span className="text-3xl font-serif font-black text-nature-primary my-1">{offers}</span>
          <p className="text-[9px] text-nature-secondary italic leading-none max-w-[160px]">
            Ofertas são consumidas para diálogos com o Irmão Teófilo.
          </p>
        </div>
      </section>

      {/* Grid: Buy Offers (Mercado Pago System) & Theme Preferences */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6" id="profile-grid">
        
        {/* Left 2 Columns: Offer Packages */}
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4">
            <div>
              <h3 className="font-serif text-lg font-bold text-nature-heading">Adquirir Ofertas</h3>
              <p className="text-xs text-nature-secondary">
                Contribua para os custos de manutenção da plataforma e garanta mais interações espirituais com o Irmão Teófilo.
              </p>
            </div>

            {/* Packages Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" id="offers-packages">
              {/* Package 50 */}
              <div className="border border-nature-border rounded-2xl p-5 hover:border-nature-primary hover:shadow-xs transition-all text-center flex flex-col justify-between h-56 bg-nature-bg/30 dark:bg-stone-850/30">
                <div>
                  <span className="text-[9px] font-bold text-nature-muted uppercase">Básico</span>
                  <h4 className="font-serif text-2xl font-black text-nature-heading mt-1">50</h4>
                  <span className="text-[10px] font-bold text-nature-secondary uppercase tracking-widest">Ofertas</span>
                  <p className="text-[10px] text-nature-muted mt-2 leading-tight">Ideal para dúvidas ocasionais.</p>
                </div>
                <div>
                  <span className="text-lg font-serif font-bold text-nature-primary block mb-3">
                    R$ {config.package50Price.toFixed(2)}
                  </span>
                  <button 
                    onClick={() => openPurchase(50, config.package50Price)}
                    className="w-full py-2 px-3 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
                  >
                    Contribuir
                  </button>
                </div>
              </div>

              {/* Package 100 */}
              <div className="border-2 border-amber-500/80 rounded-2xl p-5 hover:shadow-xs transition-all text-center flex flex-col justify-between h-56 bg-amber-50/20 dark:bg-amber-950/5 relative">
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-amber-500 text-white text-[8px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                  Recomendado
                </span>
                <div>
                  <span className="text-[9px] font-bold text-amber-700 dark:text-amber-400 uppercase">Devoto</span>
                  <h4 className="font-serif text-2xl font-black text-nature-heading mt-1">100</h4>
                  <span className="text-[10px] font-bold text-nature-secondary uppercase tracking-widest">Ofertas</span>
                  <p className="text-[10px] text-nature-muted mt-2 leading-tight">Melhor custo benefício de estudos.</p>
                </div>
                <div>
                  <span className="text-lg font-serif font-bold text-nature-primary block mb-3">
                    R$ {config.package100Price.toFixed(2)}
                  </span>
                  <button 
                    onClick={() => openPurchase(100, config.package100Price)}
                    className="w-full py-2 px-3 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
                  >
                    Contribuir
                  </button>
                </div>
              </div>

              {/* Package 200 */}
              <div className="border border-nature-border rounded-2xl p-5 hover:border-nature-primary hover:shadow-xs transition-all text-center flex flex-col justify-between h-56 bg-nature-bg/30 dark:bg-stone-850/30">
                <div>
                  <span className="text-[9px] font-bold text-nature-muted uppercase">Teólogo</span>
                  <h4 className="font-serif text-2xl font-black text-nature-heading mt-1">200</h4>
                  <span className="text-[10px] font-bold text-nature-secondary uppercase tracking-widest">Ofertas</span>
                  <p className="text-[10px] text-nature-muted mt-2 leading-tight">Para seminaristas e catechistas.</p>
                </div>
                <div>
                  <span className="text-lg font-serif font-bold text-nature-primary block mb-3">
                    R$ {config.package200Price.toFixed(2)}
                  </span>
                  <button 
                    onClick={() => openPurchase(200, config.package200Price)}
                    className="w-full py-2 px-3 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
                  >
                    Contribuir
                  </button>
                </div>
              </div>
            </div>

            <p className="text-[10px] text-nature-secondary text-center leading-relaxed">
              * O processamento é realizado de forma segura através da integração simulada com o <strong>Mercado Pago</strong> (PIX, Cartão e Boleto). Suas ofertas são inseridas na conta imediatamente após a confirmação do pagamento.
            </p>
          </div>
        </div>

        {/* Right 1 Column: Preferences */}
        <div className="space-y-6">
          
          {/* Preferences Card */}
          <div className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4">
            <h3 className="font-serif text-sm font-bold text-nature-heading uppercase tracking-wider">Aparência e Idioma</h3>
            
            {/* Theme preferences */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-nature-secondary block">Tema Visual:</span>
              <div className="flex gap-2">
                <button
                  onClick={() => setIsDarkMode(false)}
                  className={`flex-1 py-2 px-3 border rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    !isDarkMode 
                      ? "bg-nature-primary border-nature-primary text-white shadow-xs" 
                      : "bg-stone-50 border-nature-border text-nature-secondary hover:bg-stone-100"
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" /> Modo Claro
                </button>
                <button
                  onClick={() => setIsDarkMode(true)}
                  className={`flex-1 py-2 px-3 border rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    isDarkMode 
                      ? "bg-stone-850 border-stone-700 text-amber-400 shadow-xs" 
                      : "bg-stone-50 border-nature-border text-nature-secondary hover:bg-stone-100"
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" /> Modo Escuro
                </button>
              </div>
            </div>

            {/* Language Selection (Structure ready) */}
            <div className="space-y-2 pt-2 border-t border-nature-border/40">
              <span className="text-xs font-semibold text-nature-secondary block">Idioma do App (Doutrina):</span>
              <div className="space-y-1.5">
                {[
                  { code: "pt", label: "Português (Brasil)" },
                  { code: "la", label: "Lingua Latina (Vaticano)" },
                  { code: "en", label: "English (United States)" }
                ].map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => setLanguage(lang.code as any)}
                    className={`w-full py-1.5 px-3 rounded-lg border text-xs text-left font-medium transition-all flex items-center justify-between ${
                      language === lang.code
                        ? "bg-nature-accent border-nature-border text-nature-primary"
                        : "border-transparent text-nature-secondary hover:bg-stone-100/50"
                    }`}
                  >
                    <span>{lang.label}</span>
                    {language === lang.code && <Check className="w-3 h-3 text-nature-primary" />}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Favorites & Saved Articles Section */}
      <section className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4" id="favorites-section">
        <h3 className="font-serif text-lg font-bold text-nature-heading flex items-center gap-2">
          <Heart className="w-5 h-5 text-nature-primary" /> Devoções Favoritas
        </h3>
        
        {favorites.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" id="favorites-grid">
            {favorites.map((fav) => (
              <div 
                key={fav.id}
                className="p-4 bg-nature-bg/40 dark:bg-stone-850/30 border border-nature-border rounded-2xl flex items-start justify-between gap-4"
              >
                <div>
                  <span className="text-[9px] uppercase font-bold tracking-wider text-nature-muted">{fav.category}</span>
                  <h4 className="font-serif text-sm font-bold text-nature-heading">{fav.title}</h4>
                  <p className="text-xs text-nature-secondary line-clamp-2 mt-1 italic">{fav.text}</p>
                </div>
                <button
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
            <p className="text-xs text-nature-secondary italic">Você ainda não salvou nenhuma oração ou devocionário. Toque no coração ao lado de qualquer oração para guardá-la.</p>
          </div>
        )}
      </section>

      {/* History of IA questions and Offers actions */}
      <section className="bg-white dark:bg-stone-900 border border-nature-border rounded-3xl p-6 shadow-xs space-y-4" id="history-section">
        <h3 className="font-serif text-lg font-bold text-nature-heading flex items-center gap-2">
          <History className="w-5 h-5 text-nature-primary" /> Histórico de Transações e Atividades
        </h3>
        
        {userLogs.length > 0 ? (
          <div className="divide-y divide-nature-border/40" id="activity-log">
            {userLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="py-3 flex justify-between items-center text-xs gap-4">
                <div>
                  <span className="text-[10px] text-nature-muted block">{log.timestamp}</span>
                  <span className="font-medium text-nature-heading">{log.description}</span>
                </div>
                {log.amount && (
                  <span className={`font-mono font-bold ${log.type === "pergunta_ia" ? "text-red-600" : "text-emerald-600"}`}>
                    {log.type === "pergunta_ia" ? "-" : "+"}{log.amount} Ofertas
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-nature-secondary italic text-center py-6">Nenhuma atividade registrada ainda nesta sessão.</p>
        )}
      </section>

      {/* PAYMENT MODAL (Mercado Pago Simulation Flow) */}
      {paymentModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" id="mercado-pago-modal">
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-nature-border max-w-md w-full overflow-hidden shadow-2xl">
            
            {/* Modal Header */}
            <div className="bg-nature-sidebar dark:bg-stone-850 px-6 py-4 border-b border-nature-border flex justify-between items-center">
              <div>
                <h4 className="font-serif text-sm font-bold text-nature-heading flex items-center gap-1">
                  <CreditCard className="w-4 h-4 text-nature-primary" /> Mercado Pago Seguro
                </h4>
                <p className="text-[10px] text-nature-secondary">Contribuindo com a plataforma</p>
              </div>
              <button 
                onClick={() => setPaymentModal(prev => ({ ...prev, isOpen: false }))}
                className="text-nature-muted hover:text-nature-text font-bold"
              >
                ✕
              </button>
            </div>

            {/* Modal Content depending on steps */}
            <div className="p-6 space-y-6">
              
              {/* Step 1: Select Method */}
              {paymentModal.step === "select" && (
                <div className="space-y-4">
                  <div className="text-center">
                    <span className="text-[10px] font-bold text-nature-muted uppercase block">Pacote Escolhido</span>
                    <h5 className="font-serif text-xl font-bold text-nature-heading">
                      {paymentModal.packageQty} Ofertas de Diálogo
                    </h5>
                    <p className="text-xl font-serif font-black text-nature-primary mt-1">
                      R$ {paymentModal.price.toFixed(2)}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-nature-secondary block text-center">Selecione o meio de pagamento do Mercado Pago:</span>
                    
                    <button 
                      onClick={() => handleSelectMethod("pix")}
                      className="w-full py-3 px-4 border border-nature-border rounded-xl flex items-center justify-between hover:border-nature-primary hover:bg-stone-50 cursor-pointer"
                    >
                      <span className="text-xs font-bold text-nature-heading flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-emerald-600" /> PIX (Confirmação Imediata)
                      </span>
                      <span className="text-[9px] font-bold text-emerald-600 uppercase">Popular</span>
                    </button>

                    <button 
                      onClick={() => handleSelectMethod("card")}
                      className="w-full py-3 px-4 border border-nature-border rounded-xl flex items-center justify-between hover:border-nature-primary hover:bg-stone-50 cursor-pointer"
                    >
                      <span className="text-xs font-bold text-nature-heading flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-sky-600" /> Cartão de Crédito
                      </span>
                      <span className="text-[9px] text-nature-muted">Até 3x</span>
                    </button>

                    <button 
                      onClick={() => handleSelectMethod("boleto")}
                      className="w-full py-3 px-4 border border-nature-border rounded-xl flex items-center justify-between hover:border-nature-primary hover:bg-stone-50 cursor-pointer"
                    >
                      <span className="text-xs font-bold text-nature-heading flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-amber-600" /> Boleto Bancário
                      </span>
                      <span className="text-[9px] text-nature-muted">Compensação 1 dia</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Step 2: Processing state */}
              {paymentModal.step === "processing" && (
                <div className="py-8 text-center space-y-4">
                  <Loader2 className="w-10 h-10 animate-spin text-nature-primary mx-auto" />
                  <p className="font-serif italic text-sm text-nature-heading">
                    Comunicando-se com os servidores do Mercado Pago...
                  </p>
                  <p className="text-[10px] text-nature-secondary">Criptografia SSL de 256 bits ativa.</p>
                </div>
              )}

              {/* Step 3: Qr Code, Card form or Boleto instructions */}
              {paymentModal.step === "qr_or_form" && (
                <div className="space-y-4">
                  {paymentModal.method === "pix" && (
                    <div className="space-y-4 text-center">
                      <p className="text-xs text-nature-secondary">
                        Escaneie o QR Code abaixo com o aplicativo do seu banco ou copie a chave Pix Copia e Cola.
                      </p>
                      
                      {/* Fake QR code representation */}
                      <div className="w-40 h-40 bg-stone-100 border border-nature-border rounded-xl mx-auto flex flex-col items-center justify-center relative p-3">
                        <QrCode className="w-full h-full text-stone-700" />
                        <span className="text-[9px] bg-emerald-600 text-white rounded-full px-2 py-0.5 absolute -bottom-2 font-bold uppercase tracking-wider">
                          PIX ATIVO
                        </span>
                      </div>

                      <div className="bg-nature-bg dark:bg-stone-850 p-3 rounded-xl border border-nature-border text-xs text-left break-all font-mono select-all">
                        00020101021226870014br.gov.bcb.pix2565mp-manualcatolicomercadopago-2026-07-08
                      </div>

                      <button 
                        onClick={handleCompletePayment}
                        className="w-full py-2.5 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs"
                      >
                        Já realizei a transferência PIX
                      </button>
                    </div>
                  )}

                  {paymentModal.method === "card" && (
                    <div className="space-y-3">
                      <span className="text-xs font-bold text-nature-secondary block">Preencha os dados do cartão:</span>
                      
                      <div className="space-y-2">
                        <input 
                          type="text" 
                          placeholder="Número do Cartão" 
                          value={cardForm.number}
                          onChange={(e) => setCardForm(prev => ({ ...prev, number: e.target.value }))}
                          className="w-full p-2.5 border border-nature-border rounded-lg text-xs outline-none focus:border-nature-primary bg-nature-bg/30"
                        />
                        <input 
                          type="text" 
                          placeholder="Nome impresso no Cartão" 
                          value={cardForm.name}
                          onChange={(e) => setCardForm(prev => ({ ...prev, name: e.target.value }))}
                          className="w-full p-2.5 border border-nature-border rounded-lg text-xs outline-none focus:border-nature-primary bg-nature-bg/30"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input 
                            type="text" 
                            placeholder="Validade (MM/AA)" 
                            value={cardForm.expiry}
                            onChange={(e) => setCardForm(prev => ({ ...prev, expiry: e.target.value }))}
                            className="p-2.5 border border-nature-border rounded-lg text-xs outline-none focus:border-nature-primary bg-nature-bg/30"
                          />
                          <input 
                            type="text" 
                            placeholder="CVV" 
                            value={cardForm.cvv}
                            onChange={(e) => setCardForm(prev => ({ ...prev, cvv: e.target.value }))}
                            className="p-2.5 border border-nature-border rounded-lg text-xs outline-none focus:border-nature-primary bg-nature-bg/30"
                          />
                        </div>
                      </div>

                      <button 
                        onClick={handleCompletePayment}
                        className="w-full py-2.5 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs mt-3"
                      >
                        Pagar R$ {paymentModal.price.toFixed(2)}
                      </button>
                    </div>
                  )}

                  {paymentModal.method === "boleto" && (
                    <div className="space-y-4 text-center">
                      <p className="text-xs text-nature-secondary leading-relaxed">
                        Seu boleto bancário foi gerado com sucesso pelo Mercado Pago. Copie o código de barras abaixo para efetuar o pagamento.
                      </p>

                      <div className="bg-nature-bg dark:bg-stone-850 p-4 rounded-xl border border-nature-border text-center font-mono font-bold text-sm tracking-widest break-all select-all">
                        34191.79001 01043.513184 91020.150008 7 982000000{paymentModal.price.toFixed(0)}0
                      </div>

                      <button 
                        onClick={handleCompletePayment}
                        className="w-full py-2.5 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs"
                      >
                        Concluir e gerar boleto em PDF
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Step 4: Success confirmation */}
              {paymentModal.step === "success" && (
                <div className="text-center space-y-4 py-4">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mx-auto text-emerald-600">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h5 className="font-serif text-lg font-bold text-nature-heading">
                    Contribuição Confirmada!
                  </h5>
                  <p className="text-xs text-nature-secondary leading-relaxed max-w-xs mx-auto">
                    Agradecemos profundamente sua caridade. Suas <strong>{paymentModal.packageQty} ofertas</strong> já foram creditadas ao seu saldo e registradas na sessão. Deus lhe pague!
                  </p>
                  <button 
                    onClick={() => setPaymentModal(prev => ({ ...prev, isOpen: false }))}
                    className="py-2.5 px-6 bg-nature-primary hover:bg-nature-heading text-white text-xs font-bold rounded-xl transition-all shadow-xs mt-2"
                  >
                    Retornar ao Perfil
                  </button>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

    </div>
  );
}
