import React, { useState, useRef, useEffect } from "react";
import ChatMarkdown from "./ChatMarkdown";
import {
  Conversation,
  currentConversationKey,
  formatConversationDate,
  loadConversations,
  newConversationId,
  removeConversation,
  saveConversations,
  upsertConversation,
} from "./chatConversations";
import { buildSuggestionsDocument } from "../../lib/teofilo";
import {
  Send,
  Compass,
  Sparkles,
  BookOpen,
  Heart,
  Trash2,
  Plus,
  History,
  X,
  Shield,
  AlertCircle,
  LogIn,
  Coins,
} from "lucide-react";
import { Message } from "../types";
import { auth } from "../firebase";

// Mesmo endereço do site (produção, Preview da Vercel e app Android, que abre o site).
const API_URL = "";

interface TeofiloChatProps {
  initialPrompt?: string;
  onCreditsChange?: (remainingCredits: number) => void;
  isSignedIn?: boolean;
  onRequestLogin?: () => void;
  onBuyCredits?: () => void;
}








export default function TeofiloChat({
  initialPrompt,
  onCreditsChange,
  isSignedIn = true,
  onRequestLogin,
  onBuyCredits,
}: TeofiloChatProps) {
  const [errorKind, setErrorKind] = useState<"login" | "credits" | null>(null);



  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const SUGGESTED_TOPICS = [
    { text: "Como rezar o Santo Terço com frutos?", icon: Heart, desc: "Espiritualidade" },
    { text: "O que é estar em Estado de Graça?", icon: Shield, desc: "Sacramentos" },
    { text: "Como ler e estudar a Bíblia diariamente?", icon: BookOpen, desc: "Estudos" },
    { text: "Como encontrar paz nos dias de ansiedade?", icon: Compass, desc: "Aconselhamento" },
  ];




const userId = auth.currentUser?.uid || null;
const [conversations, setConversations] = useState<Conversation[]>([]);
const [currentId, setCurrentId] = useState<string>(() => newConversationId());
const [showConversations, setShowConversations] = useState(false);
const loadedForRef = useRef<string | null | undefined>(undefined);
const justLoadedRef = useRef(false);

// Carrega as conversas do usuário (e migra o histórico antigo, se houver)
useEffect(() => {
  let list: Conversation[] = [];
  let savedCurrent: string | null = null;
  try {
    list = loadConversations(localStorage, userId);
    savedCurrent = localStorage.getItem(currentConversationKey(userId));
  } catch {
    list = [];
  }
  const current = list.find((c) => c.id === savedCurrent) || list[0];
  setConversations(list);
  if (current) {
    setCurrentId(current.id);
    setMessages(current.messages);
  } else {
    setCurrentId(newConversationId());
    setMessages([]);
  }
  loadedForRef.current = userId;
  justLoadedRef.current = true;
}, [userId]);

// Salva a conversa atual sempre que ela muda
useEffect(() => {
  if (loadedForRef.current !== userId) return;
  // No mesmo ciclo da troca de usuário as mensagens ainda são as antigas: não grava.
  if (justLoadedRef.current) {
    justLoadedRef.current = false;
    return;
  }
  setConversations((previous) => {
    const next = upsertConversation(previous, currentId, messages);
    try { saveConversations(localStorage, userId, next); } catch { /* sem espaço ou navegação privada */ }
    return next;
  });
  try { localStorage.setItem(currentConversationKey(userId), currentId); } catch { /* idem */ }
}, [messages, currentId, userId]);

const startNewConversation = () => {
  if (isLoading) return;
  setCurrentId(newConversationId());
  setMessages([]);
  setInput("");
  setError(null);
  setShowConversations(false);
};

const openConversation = (conversation: Conversation) => {
  if (isLoading) return;
  setCurrentId(conversation.id);
  setMessages(conversation.messages);
  setError(null);
  setShowConversations(false);
};

const deleteConversation = (conversation: Conversation) => {
  if (isLoading) return;
  if (!window.confirm(`Excluir a conversa "${conversation.title}"? Esta ação não pode ser desfeita.`)) return;
  const next = removeConversation(conversations, conversation.id);
  setConversations(next);
  saveConversations(localStorage, userId, next);
  if (conversation.id === currentId) {
    setCurrentId(newConversationId());
    setMessages([]);
  }
};




  // Handle passed initial prompts (e.g., from prayers or studies)
  useEffect(() => {
    if (initialPrompt) {
      handleSendMessage(initialPrompt);
    }
  }, [initialPrompt]);

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  




const handleSendMessage = async (textToSend: string) => {
  const cleanText = textToSend.trim();

  if (!cleanText || isLoading) {
    return;
  }

  setError(null);
  setErrorKind(null);

  const currentUser = auth.currentUser;

  if (!currentUser || !currentUser.emailVerified) {
    setInput(cleanText);
    setErrorKind("login");
    setError(
      "Entre na sua conta (é grátis) para conversar com o Irmão Teófilo."
    );
    onRequestLogin?.();
    return;
  }

  setIsLoading(true);
  let sentMessageId: string | null = null;

  try {
    const idToken = await currentUser.getIdToken();

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: cleanText,
      timestamp: new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const updatedMessages = [...messages, userMsg];
    sentMessageId = userMsg.id;

    setMessages(updatedMessages);
    setInput("");

    const response = await fetch(`${API_URL}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        messages: updatedMessages.map((message) => ({
          role: message.role,
          content: message.content,
        })),
      }),
    });

    let data: any = null;

    try {
      data = await response.json();
    } catch {
      data = null;
    }

    


if (!response.ok) {
  /**
   * O backend pode devolver o saldo atualizado mesmo quando ocorreu
   * uma falha, por exemplo quando os créditos foram devolvidos após
   * um erro temporário do Gemini.
   */
  if (
    typeof data?.remainingCredits === "number" &&
    Number.isFinite(data.remainingCredits)
  ) {
    onCreditsChange?.(data.remainingCredits);
  }

  if (response.status === 402) setErrorKind("credits");
  if (response.status === 401) setErrorKind("login");

  throw new Error(
    data?.error ||
      data?.message ||
      "Não foi possível obter uma resposta do Irmão Teófilo."
  );
}








if (
  typeof data?.content !== "string" ||
  !data.content.trim()
) {
  throw new Error(
    "O servidor não enviou uma resposta válida."
  );
}

if (
  typeof data?.remainingCredits === "number" &&
  Number.isFinite(data.remainingCredits)
) {
  onCreditsChange?.(data.remainingCredits);
}

const assistantMsg: Message = {
  id: crypto.randomUUID(),
  role: "assistant",
  content: data.content.trim(),
  sources: Array.isArray(data?.sources)
    ? data.sources
        .filter(
          (source: any) =>
            typeof source?.url === "string" &&
            /^https:\/\//i.test(source.url) &&
            typeof source?.title === "string"
        )
        .slice(0, 6)
    : undefined,
  searchSuggestionsHtml:
    typeof data?.searchSuggestionsHtml === "string" &&
    data.searchSuggestionsHtml.trim() &&
    data.searchSuggestionsHtml.length <= 20000
      ? data.searchSuggestionsHtml
      : undefined,
  timestamp: new Date().toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }),
};










setMessages((previousMessages) => [
  ...previousMessages,
  assistantMsg,
]);






  } catch (error: unknown) {
    console.error("Erro ao enviar mensagem:", error);

    // A pergunta sem resposta volta para a caixa de texto (pode reenviar).
    if (sentMessageId) {
      const failedId = sentMessageId;
      setMessages((previous) => previous.filter((message) => message.id !== failedId));
      setInput(cleanText);
    }

    setError(
      error instanceof Error
        ? error.message
        : "Não foi possível conectar com o Irmão Teófilo."
    );
  } finally {
    setIsLoading(false);
  }
};







  const clearChat = () => {
    if (isLoading || messages.length === 0) return;
    if (!window.confirm("Apagar esta conversa com o Irmão Teófilo? Esta ação não pode ser desfeita.")) return;
    const next = removeConversation(conversations, currentId);
    setConversations(next);
    try { saveConversations(localStorage, userId, next); } catch { /* ignora */ }
    setCurrentId(newConversationId());
    setMessages([]);
    setError(null);
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-110px)] min-h-[460px] md:h-[calc(100dvh-140px)] w-full bg-white rounded-2xl border border-nature-border shadow-sm overflow-hidden" id="chat-section">
      {/* Chat Header */}
      <div className="flex justify-between items-center gap-2 px-4 sm:px-6 py-3 sm:py-4 bg-nature-sidebar border-b border-nature-border" id="chat-header">
        <div className="flex items-center gap-3">
          <img
  src="/images/irmao-teofilo-avatar.webp"
  alt="Irmão Teófilo"
  className="w-11 h-11 sm:w-14 sm:h-14 shrink-0 rounded-full object-cover border-2 border-amber-500 shadow-lg"
/>
          <div>
            <h2 className="font-serif font-bold text-nature-heading text-base sm:text-lg flex items-center gap-2 leading-tight">
              <span className="sm:hidden">Irmão Teófilo</span>
              <span className="hidden sm:inline">Conversar com Irmão Teófilo</span>
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse"></span>
            </h2>
            <p className="hidden sm:block text-xs text-nature-secondary font-medium">Conselheiro de Fé & Doutrina</p>
          </div>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          





          <div className="flex items-center gap-1.5 sm:gap-2" id="chat-actions">
            <button
              onClick={startNewConversation}
              disabled={isLoading}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-bold bg-nature-primary text-white hover:bg-nature-heading transition-colors cursor-pointer disabled:opacity-50"
              title="Nova conversa"
              id="new-chat-btn"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nova conversa</span>
            </button>
            <button
              onClick={() => setShowConversations((open) => !open)}
              className={`relative flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                showConversations ? "bg-white border-nature-primary text-nature-primary" : "bg-white/70 border-nature-border text-nature-secondary hover:text-nature-primary"
              }`}
              title="Minhas conversas"
              aria-expanded={showConversations}
              id="history-chat-btn"
            >
              <History className="w-4 h-4" />
              <span className="hidden sm:inline">Conversas</span>
              {conversations.length > 0 && (
                <span className="min-w-4 h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] leading-4 text-center">
                  {conversations.length}
                </span>
              )}
            </button>
            {messages.length > 0 && (
              <button
                onClick={clearChat}
                disabled={isLoading}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-bold border border-red-200 text-red-700 bg-white/70 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
                title="Apagar esta conversa"
                id="clear-chat-btn"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">Apagar</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {showConversations && (
        <div className="border-b border-nature-border bg-[#FBFAF6] max-h-[45%] overflow-y-auto" id="conversations-panel">
          <div className="flex items-center justify-between px-4 sm:px-6 py-3 sticky top-0 bg-[#FBFAF6] border-b border-nature-border/60">
            <span className="text-[11px] font-bold uppercase tracking-widest text-nature-muted">Minhas conversas</span>
            <button onClick={() => setShowConversations(false)} className="p-1 rounded-md text-nature-muted hover:text-nature-primary cursor-pointer" title="Fechar">
              <X className="w-4 h-4" />
            </button>
          </div>
          {conversations.length === 0 ? (
            <p className="px-4 sm:px-6 py-4 text-sm text-nature-secondary">Nenhuma conversa salva ainda. Faça uma pergunta ao Irmão Teófilo para começar.</p>
          ) : (
            <ul className="divide-y divide-nature-border/60">
              {conversations.map((conversation) => (
                <li key={conversation.id} className={`flex items-center gap-2 px-4 sm:px-6 py-2.5 ${conversation.id === currentId ? "bg-amber-50" : ""}`}>
                  <button
                    onClick={() => openConversation(conversation)}
                    disabled={isLoading}
                    className="flex-1 min-w-0 text-left cursor-pointer disabled:opacity-50"
                    title="Abrir conversa"
                  >
                    <span className="block text-sm font-semibold text-nature-heading truncate">{conversation.title}</span>
                    <span className="block text-[11px] text-nature-muted">
                      {formatConversationDate(conversation.updatedAt)} · {conversation.messages.length} mensagens
                      {conversation.id === currentId ? " · aberta" : ""}
                    </span>
                  </button>
                  <button
                    onClick={() => deleteConversation(conversation)}
                    disabled={isLoading}
                    className="p-2 rounded-lg text-nature-muted hover:text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                    title="Excluir conversa"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Main Chat Feed */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#FBFBFA] space-y-6" id="chat-feed">
        {messages.length === 0 ? (
          <div className="min-h-full flex flex-col justify-center items-center text-center max-w-lg mx-auto py-4 sm:py-8 animate-fade-in" id="welcome-chat-screen">
            <img
  src="/images/irmao-teofilo-avatar.webp"
  alt="Irmão Teófilo"
  className="w-20 h-20 [@media(min-height:820px)]:w-28 [@media(min-height:820px)]:h-28 rounded-full object-cover border-4 border-amber-500 shadow-xl mb-4 [@media(min-height:820px)]:mb-6"
/>
            <h3 className="font-serif text-2xl font-bold text-nature-heading mb-2">
              Salve Maria! Sou o Irmão Teófilo.
            </h3>
            <p className="text-nature-secondary text-sm leading-relaxed mb-5 [@media(min-height:820px)]:mb-8">
              Estou aqui para lhe auxiliar com estudo bíblico, dúvidas do Catecismo, história dos Santos e reflexão espiritual. O que gostaria de perguntar hoje?
            </p>

            <div className="w-full text-left" id="suggestions-container">
              <span className="text-[10px] font-bold text-nature-muted uppercase tracking-widest block mb-3">Tópicos Sugeridos</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SUGGESTED_TOPICS.map((topic, idx) => {
                  const Icon = topic.icon;
                  return (
                    <button
                      key={idx}
                      onClick={() => handleSendMessage(topic.text)}
                      className="p-4 bg-white border border-nature-border rounded-xl text-left hover:border-nature-primary hover:shadow-xs transition-all duration-200 group"
                      id={`suggested-topic-${idx}`}
                    >
                      <div className="flex items-center gap-2 text-nature-primary mb-1.5">
                        <Icon className="w-4 h-4" />
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-nature-muted">{topic.desc}</span>
                      </div>
                      <p className="text-sm font-semibold text-nature-heading group-hover:text-nature-primary">
                        {topic.text}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6" id="messages-list">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-4 ${msg.role === "user" ? "justify-end" : "justify-start"} animate-fade-in`}
                id={`message-container-${msg.id}`}
              >
                {msg.role !== "user" && (
                  <img
  src="/images/irmao-teofilo-avatar.webp"
  alt="Irmão Teófilo"
  className="w-10 h-10 rounded-full object-cover border border-amber-500 shadow-md flex-shrink-0"
/>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl px-5 py-4 ${
                    msg.role === "user"
                      ? "bg-nature-primary text-white rounded-tr-none shadow-sm"
                      : "bg-white border border-nature-border text-nature-text rounded-tl-none shadow-xs"
                  }`}
                  id={`message-bubble-${msg.id}`}
                >
                  {msg.role === "assistant" ? (
                    <ChatMarkdown content={msg.content} />
                  ) : (
                    <div className="prose prose-stone prose-sm leading-relaxed whitespace-pre-wrap font-sans text-sm">
                      {msg.content}
                    </div>
                  )}
                  {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-nature-border text-[11px] text-nature-secondary" id={`message-sources-${msg.id}`}>
                      <span className="font-semibold">Fontes: </span>
                      {msg.sources.map((source, index) => (
                        <span key={source.url}>
                          {index > 0 && " · "}
                          <a
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="underline hover:text-nature-primary"
                          >
                            {source.title}
                          </a>
                        </span>
                      ))}
                    </div>
                  )}
                  {msg.role === "assistant" && msg.searchSuggestionsHtml && (
                    // Sugestões de pesquisa do Google, exibidas como o Google envia.
                    // Iframe isolado: sem scripts e sem acesso ao site; links abrem em nova aba.
                    <iframe
                      title="Sugestões de pesquisa do Google"
                      srcDoc={buildSuggestionsDocument(msg.searchSuggestionsHtml)}
                      sandbox="allow-popups allow-popups-to-escape-sandbox"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="mt-2 w-full h-16 border-0 bg-transparent"
                      id={`message-search-suggestions-${msg.id}`}
                    />
                  )}
                  <span className="block text-[10px] mt-2 text-right opacity-60">
                    {msg.timestamp}
                  </span>
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-4 justify-start animate-pulse" id="loading-message">
                <img
  src="/images/irmao-teofilo-avatar.webp"
  alt="Irmão Teófilo"
  className="w-10 h-10 rounded-full object-cover border border-amber-500 shadow-md flex-shrink-0"
/>
                <div className="bg-white border border-nature-border text-nature-secondary rounded-2xl rounded-tl-none px-5 py-4 shadow-xs text-sm flex items-center gap-2">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 rounded-full bg-nature-primary animate-bounce" style={{ animationDelay: '0ms' }}></span>
                    <span className="w-2 h-2 rounded-full bg-nature-primary animate-bounce" style={{ animationDelay: '150ms' }}></span>
                    <span className="w-2 h-2 rounded-full bg-nature-primary animate-bounce" style={{ animationDelay: '300ms' }}></span>
                  </div>
                  <span className="font-serif italic text-xs ml-1 text-nature-secondary">Irmão Teófilo está meditando na sua resposta...</span>
                </div>
              </div>
            )}

            {error && (
              <div className="p-4 bg-red-50 text-red-800 border border-red-200 rounded-xl flex flex-col sm:flex-row sm:items-center gap-3 max-w-2xl mx-auto" id="chat-error-alert">
                <div className="flex items-center gap-3 flex-1">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-600" />
                  <span className="text-sm font-medium">{error}</span>
                </div>
                {errorKind === "credits" && onBuyCredits && (
                  <button type="button" onClick={onBuyCredits} className="mc-cta flex items-center justify-center gap-2 rounded-xl bg-nature-primary px-4 py-2 text-xs font-bold">
                    <Coins className="w-4 h-4" /> Comprar créditos
                  </button>
                )}
                {errorKind === "login" && onRequestLogin && (
                  <button type="button" onClick={onRequestLogin} className="mc-cta flex items-center justify-center gap-2 rounded-xl bg-nature-primary px-4 py-2 text-xs font-bold">
                    <LogIn className="w-4 h-4" /> Entrar
                  </button>
                )}
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      




{error && messages.length === 0 && (
  <div className="mx-3 sm:mx-4 mt-3 p-4 bg-red-50 text-red-800 border border-red-200 rounded-xl flex flex-col sm:flex-row sm:items-center gap-3" id="chat-error-alert-empty">
    <div className="flex items-center gap-3 flex-1">
      <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-600" />
      <span className="text-sm font-medium">{error}</span>
    </div>
    {errorKind === "login" && onRequestLogin && (
      <button type="button" onClick={onRequestLogin} className="mc-cta flex items-center justify-center gap-2 rounded-xl bg-nature-primary px-4 py-2 text-xs font-bold">
        <LogIn className="w-4 h-4" /> Entrar
      </button>
    )}
    {errorKind === "credits" && onBuyCredits && (
      <button type="button" onClick={onBuyCredits} className="mc-cta flex items-center justify-center gap-2 rounded-xl bg-nature-primary px-4 py-2 text-xs font-bold">
        <Coins className="w-4 h-4" /> Comprar créditos
      </button>
    )}
  </div>
)}

{!isSignedIn && messages.length === 0 && !error && (
  <div className="mx-3 sm:mx-4 mt-3 rounded-xl border border-amber-500/50 p-3 text-center text-xs" id="chat-login-hint">
    Para conversar, <button type="button" onClick={onRequestLogin} className="font-bold underline">entre ou crie sua conta grátis</button> — você ganha créditos de boas-vindas.
  </div>
)}

{/* Input Form */}
<form
  onSubmit={(e) => {
    e.preventDefault();
    handleSendMessage(input);
  }}
  className="relative border-t border-amber-500/50 bg-[#FFF9E9] p-3 sm:p-4"
  id="chat-input-form"
>
  <div className="pointer-events-none absolute inset-x-3 top-1/2 h-10 -translate-y-1/2 rounded-2xl bg-amber-400/10 blur-lg animate-pulse sm:inset-x-4" />

  <div className="relative flex flex-col gap-3 rounded-2xl border-2 border-amber-500 bg-white p-2 shadow-[0_0_18px_rgba(245,158,11,0.45)] transition-all duration-300 focus-within:border-yellow-400 focus-within:shadow-[0_0_25px_rgba(250,204,21,0.65)] sm:flex-row sm:items-center">
    <div className="flex min-w-0 flex-1 items-center px-3">
      <input
        type="text"
        value={input}
        onChange={(e) => {
          const newValue = e.target.value;

          if (newValue.length <= 4000) {
            setInput(newValue);
          }
        }}
        maxLength={4000}
        placeholder="Escreva sua mensagem ao Irmão Teófilo..."
        disabled={isLoading}
        className="min-w-0 flex-1 bg-transparent px-1 py-3 text-sm font-medium text-nature-text outline-none placeholder:text-amber-700/80 sm:text-base md:text-lg [@media(max-height:760px)]:py-2"
        id="chat-input-field"
      />
    </div>

    <button
      type="submit"
      disabled={isLoading || !input.trim()}
      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-yellow-300 bg-linear-to-r from-amber-500 via-yellow-400 to-amber-600 px-5 py-3 font-bold text-stone-950 shadow-[0_0_18px_rgba(245,158,11,0.55)] transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_25px_rgba(250,204,21,0.75)] active:scale-95 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none sm:w-auto md:min-h-14 md:px-7 md:text-base [@media(max-height:760px)]:min-h-10 [@media(max-height:760px)]:py-2"
      title="Enviar mensagem ao Irmão Teófilo"
      id="chat-send-btn"
    >
      <Send className="h-5 w-5 shrink-0" />
      <span>Enviar</span>
    </button>
  </div>

  <div className="relative mt-2 flex items-center justify-between gap-3 px-1 [@media(max-height:700px)]:hidden">
    <p className="text-[10px] font-bold uppercase tracking-widest text-amber-800 sm:text-xs">
      Faça sua pergunta ao Irmão Teófilo
    </p>

    <span
      className={`text-[10px] font-semibold ${
        input.length >= 3800
          ? "text-red-700"
          : "text-amber-800"
      }`}
    >
      {input.length}/4000
    </span>
  </div>
</form>






      {/* Small disclaimer footer */}
      <div className="bg-[#F1EDE4] text-[10px] text-nature-secondary text-center py-2 px-4 border-t border-nature-border/50">
        As orientações do Irmão Teófilo não substituem a direção de um sacerdote nem os sacramentos.
      </div>
    </div>
  );
}
