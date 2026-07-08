import React, { useState, useRef, useEffect } from "react";
import { Send, Compass, Sparkles, BookOpen, Heart, Trash2, Shield, AlertCircle } from "lucide-react";
import { Message } from "../types";

interface TeofiloChatProps {
  initialPrompt?: string;
  onNavigateToTab?: (tab: string) => void;
  offers?: number;
  onConsumeOffer?: () => boolean;
  costPerQuestion?: number;
}

export default function TeofiloChat({ 
  initialPrompt, 
  onNavigateToTab,
  offers = 150,
  onConsumeOffer,
  costPerQuestion = 5
}: TeofiloChatProps) {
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

  // Load chat history from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("teofilo_chat_history");
    if (saved) {
      try {
        setMessages(JSON.parse(saved));
      } catch (e) {
        console.error("Erro ao carregar histórico do chat", e);
      }
    }
  }, []);

  // Save chat history to localStorage
  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem("teofilo_chat_history", JSON.stringify(messages));
    } else {
      localStorage.removeItem("teofilo_chat_history");
    }
  }, [messages]);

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
    if (!textToSend.trim() || isLoading) return;

    // Check offers balance before sending query to AI
    if (offers < costPerQuestion) {
      setError(`Seu saldo de ofertas acabou (${offers}/${costPerQuestion} necessárias). Por favor, adquira um novo pacote na aba 'Perfil & Ofertas' ou faça uma doação para continuar consultando o Irmão Teófilo.`);
      return;
    }

    setError(null);

    // Consume the offers
    if (onConsumeOffer) {
      const consumed = onConsumeOffer();
      if (!consumed) {
        setError("Erro ao processar o consumo de ofertas de diálogo.");
        return;
      }
    }

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: textToSend,
      timestamp: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    };

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: updatedMessages.map(m => ({ role: m.role, content: m.content }))
        }),
      });

      if (!response.ok) {
        throw new Error("Erro na comunicação com o servidor.");
      }

      const data = await response.json();
      
      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: data.content,
        timestamp: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages(prev => [...prev, assistantMsg]);
    } catch (e: any) {
      console.error(e);
      setError("Não foi possível conectar com o Irmão Teófilo agora. Verifique sua conexão ou tente novamente.");
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    if (window.confirm("Deseja limpar todo o histórico de conversa com o Irmão Teófilo?")) {
      setMessages([]);
      localStorage.removeItem("teofilo_chat_history");
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-180px)] w-full bg-white rounded-2xl border border-nature-border shadow-sm overflow-hidden" id="chat-section">
      {/* Chat Header */}
      <div className="flex justify-between items-center px-6 py-4 bg-nature-sidebar border-b border-nature-border" id="chat-header">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#5A5A40] flex items-center justify-center border border-nature-border shadow-xs">
            <span className="text-lg font-serif text-white font-semibold">†</span>
          </div>
          <div>
            <h2 className="font-serif font-bold text-nature-heading text-lg flex items-center gap-2">
              Conversar com Irmão Teófilo
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse"></span>
            </h2>
            <p className="text-xs text-nature-secondary font-medium">Conselheiro de Fé & Doutrina</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <span className="text-[10px] text-nature-muted uppercase font-bold tracking-wider block">Saldo de Ofertas</span>
            <p className="text-xs font-mono font-bold text-nature-primary">{offers} disponíveis</p>
          </div>
          {messages.length > 0 && (
            <button
              onClick={clearChat}
              className="p-2 text-nature-muted hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              title="Limpar Conversa"
              id="clear-chat-btn"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Chat Feed */}
      <div className="flex-1 overflow-y-auto p-6 bg-[#FBFBFA] space-y-6" id="chat-feed">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-center items-center text-center max-w-lg mx-auto py-8 animate-fade-in" id="welcome-chat-screen">
            <div className="w-16 h-16 rounded-2xl bg-nature-accent flex items-center justify-center border border-nature-border shadow-xs mb-6">
              <Sparkles className="w-8 h-8 text-nature-primary" />
            </div>
            <h3 className="font-serif text-2xl font-bold text-nature-heading mb-2">
              Salve Maria! Sou o Irmão Teófilo.
            </h3>
            <p className="text-nature-secondary text-sm leading-relaxed mb-8">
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
                  <div className="w-8 h-8 rounded-full bg-nature-accent flex-shrink-0 flex items-center justify-center border border-nature-border shadow-xs">
                    <span className="text-xs font-serif font-bold text-nature-primary">†</span>
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl px-5 py-4 ${
                    msg.role === "user"
                      ? "bg-nature-primary text-white rounded-tr-none shadow-sm"
                      : "bg-white border border-nature-border text-nature-text rounded-tl-none shadow-xs"
                  }`}
                  id={`message-bubble-${msg.id}`}
                >
                  <div className="prose prose-stone prose-sm leading-relaxed whitespace-pre-wrap font-sans text-sm">
                    {msg.content}
                  </div>
                  <span className="block text-[10px] mt-2 text-right opacity-60">
                    {msg.timestamp}
                  </span>
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-4 justify-start animate-pulse" id="loading-message">
                <div className="w-8 h-8 rounded-full bg-nature-accent flex-shrink-0 flex items-center justify-center border border-nature-border">
                  <span className="text-xs font-serif font-bold text-nature-primary">†</span>
                </div>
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
              <div className="p-4 bg-red-50 text-red-800 border border-red-200 rounded-xl flex items-center gap-3 max-w-2xl mx-auto" id="chat-error-alert">
                <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-600" />
                <span className="text-sm font-medium">{error}</span>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage(input);
        }}
        className="p-4 bg-white border-t border-nature-border flex items-center gap-2"
        id="chat-input-form"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Consulte a Bíblia, o Catecismo ou peça uma orientação..."
          disabled={isLoading}
          className="flex-1 bg-white border border-nature-border text-nature-text text-sm rounded-xl px-4 py-3 focus:outline-none focus:border-nature-primary focus:ring-1 focus:ring-nature-primary transition-all placeholder:text-nature-muted"
          id="chat-input-field"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="p-3 bg-nature-primary hover:bg-nature-heading text-white rounded-xl transition-all shadow-xs active:scale-95 disabled:opacity-40 disabled:scale-100 disabled:pointer-events-none"
          title="Enviar Mensagem"
          id="chat-send-btn"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Small disclaimer footer */}
      <div className="bg-[#F1EDE4] text-[10px] text-nature-secondary text-center py-2 px-4 border-t border-nature-border/50">
        O Manual Católico é um assistente de estudo e não substitui a orientação de um sacerdote ou os sacramentos.
      </div>
    </div>
  );
}
