import React, { useEffect, useState } from "react";
import { LogIn, Lock } from "lucide-react";
import { SITE_NAME } from "./routes";

const CONSENT_KEY = "mc-cookie-consent-v1";

declare global {
  interface Window { adsbygoogle?: any; }
}

/** Aplica a escolha: recusou → o Google mostra só anúncios não personalizados. */
export function applyAdsConsent(choice: string | null): void {
  if (typeof window === "undefined") return;
  window.adsbygoogle = window.adsbygoogle || [];
  window.adsbygoogle.requestNonPersonalizedAds = choice === "accepted" ? 0 : 1;
}

export function readConsent(): string | null {
  try { return localStorage.getItem(CONSENT_KEY); } catch { return null; }
}

export function CookieConsent({ forceOpen, onClose, onNavigate }: { forceOpen: boolean; onClose: () => void; onNavigate: (tab: string) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const saved = readConsent();
    applyAdsConsent(saved);
    if (!saved) setOpen(true);
  }, []);
  useEffect(() => { if (forceOpen) setOpen(true); }, [forceOpen]);
  if (!open) return null;
  const choose = (value: "accepted" | "rejected") => {
    try { localStorage.setItem(CONSENT_KEY, value); } catch { /* navegação privada */ }
    applyAdsConsent(value);
    setOpen(false);
    onClose();
  };
  return (
    <div role="dialog" aria-live="polite" aria-label="Aviso de cookies" className="mc-cookie fixed left-3 right-3 bottom-3 z-[60] mx-auto max-w-2xl rounded-2xl border border-nature-border bg-white text-nature-text shadow-2xl p-4 flex flex-col sm:flex-row gap-3 sm:items-center text-sm">
      <p className="flex-1 leading-relaxed">
        Usamos cookies essenciais para o login e, com sua permissão, cookies de anúncios do Google.{" "}
        <button type="button" className="underline font-semibold text-nature-primary" onClick={() => onNavigate("cookies")}>Saiba mais</button>
      </p>
      <div className="flex gap-2 shrink-0">
        <button type="button" onClick={() => choose("rejected")} className="px-4 py-2 rounded-xl bg-nature-sidebar text-nature-heading font-semibold">Recusar</button>
        <button type="button" onClick={() => choose("accepted")} className="mc-glow px-4 py-2 rounded-xl bg-nature-primary text-white font-semibold">Aceitar</button>
      </div>
    </div>
  );
}

export function SiteFooter({ isDarkMode, onNavigate }: { isDarkMode: boolean; onNavigate: (tab: string) => void }) {
  const link = (tab: string, label: string, href: string) => (
    <a href={href} onClick={(e) => { e.preventDefault(); onNavigate(tab); }} className="hover:underline mx-2 whitespace-nowrap">{label}</a>
  );
  return (
    <footer className={`mt-12 border-t pt-6 pb-24 md:pb-6 text-center text-xs ${isDarkMode ? "border-stone-800 text-stone-400" : "border-nature-border text-nature-muted"}`}>
      <nav aria-label="Links institucionais" className="mb-3 flex flex-wrap justify-center gap-y-2">
        {link("privacidade", "Privacidade", "/privacidade")}
        {link("termos", "Termos de Uso", "/termos")}
        {link("cookies", "Cookies", "/cookies")}
        {link("contato", "Contato", "/contato")}
        <a href="/excluir-conta" className="hover:underline mx-2 whitespace-nowrap">Excluir conta</a>
        {link("blog", "Artigos", "/blog")}
        {link("oracoes", "Orações", "/oracoes")}
        {link("liturgia", "Liturgia", "/liturgia")}
      </nav>
      <p>© {new Date().getFullYear()} {SITE_NAME}. Feito com fé e dedicação.</p>
    </footer>
  );
}


/** Aviso amigável para áreas que exigem conta (perfil, painel). */
export function SignInRequired({ title, text, onLogin }: { title: string; text: string; onLogin?: () => void }) {
  return (
    <section className="mc-enter max-w-xl mx-auto mt-6 rounded-3xl border border-nature-border bg-white p-8 text-center shadow-xs">
      <div className="mc-halo mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full">
        <Lock className="h-7 w-7 text-nature-primary" />
      </div>
      <h1 className="font-serif text-2xl font-bold text-nature-heading">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-nature-secondary">{text}</p>
      {onLogin && (
        <button type="button" onClick={onLogin} className="mc-cta mt-6 inline-flex items-center gap-2 rounded-xl bg-nature-primary px-6 py-3 text-sm font-bold">
          <LogIn className="h-4 w-4" /> Entrar ou criar conta grátis
        </button>
      )}
    </section>
  );
}
