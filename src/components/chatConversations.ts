import type { Message } from "../types";

// Conversas do Irmão Teófilo guardadas no próprio aparelho (localStorage),
// separadas por usuário. Cada conversa tem título (1ª pergunta) e data.

export interface Conversation {
  id: string;
  title: string;
  updatedAt: number;
  messages: Message[];
}

export const MAX_CONVERSATIONS = 30;

export const conversationsKey = (uid?: string | null) =>
  `teofilo_conversations_${uid || "guest"}`;
export const currentConversationKey = (uid?: string | null) =>
  `teofilo_current_conversation_${uid || "guest"}`;
/** Chave antiga (uma conversa só), usada para migrar o histórico existente. */
export const legacyHistoryKey = (uid?: string | null) =>
  uid ? `teofilo_chat_history_${uid}` : "teofilo_chat_history_guest";

export function newConversationId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `c-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function titleFromMessages(messages: Message[]): string {
  const first = messages.find((m) => m.role === "user")?.content?.trim() || "Nova conversa";
  const oneLine = first.replace(/\s+/g, " ");
  return oneLine.length > 60 ? `${oneLine.slice(0, 57)}…` : oneLine;
}

function isMessage(value: any): value is Message {
  return (
    value &&
    typeof value.id === "string" &&
    (value.role === "user" || value.role === "assistant") &&
    typeof value.content === "string"
  );
}

export function loadConversations(storage: Storage, uid?: string | null): Conversation[] {
  let list: Conversation[] = [];
  try {
    const raw = storage.getItem(conversationsKey(uid));
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      list = parsed
        .filter((c) => c && typeof c.id === "string" && Array.isArray(c.messages))
        .map((c) => ({
          id: c.id,
          title: typeof c.title === "string" ? c.title : titleFromMessages(c.messages),
          updatedAt: Number(c.updatedAt) || 0,
          messages: c.messages.filter(isMessage),
        }));
    }
  } catch {
    list = [];
  }

  // Migra a conversa antiga (antes havia uma só) para a lista.
  try {
    const legacyRaw = storage.getItem(legacyHistoryKey(uid));
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (Array.isArray(legacy) && legacy.some(isMessage)) {
        const messages = legacy.filter(isMessage);
        list.unshift({ id: newConversationId(), title: titleFromMessages(messages), updatedAt: Date.now(), messages });
      }
      storage.removeItem(legacyHistoryKey(uid));
      saveConversations(storage, uid, list);
    }
  } catch {
    storage.removeItem(legacyHistoryKey(uid));
  }

  return sortConversations(list);
}

export function sortConversations(list: Conversation[]): Conversation[] {
  return [...list].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CONVERSATIONS);
}

export function saveConversations(storage: Storage, uid: string | null | undefined, list: Conversation[]) {
  const clean = sortConversations(list.filter((c) => c.messages.length > 0));
  try {
    if (clean.length) storage.setItem(conversationsKey(uid), JSON.stringify(clean));
    else storage.removeItem(conversationsKey(uid));
  } catch {
    // Aparelho sem espaço: mantém só as 10 mais recentes.
    try {
      storage.setItem(conversationsKey(uid), JSON.stringify(clean.slice(0, 10)));
    } catch {
      /* sem armazenamento disponível */
    }
  }
}

/** Grava (ou cria) a conversa com as mensagens atuais e devolve a lista nova. */
export function upsertConversation(list: Conversation[], id: string, messages: Message[], now = Date.now()): Conversation[] {
  if (!messages.length) return list.filter((c) => c.id !== id);
  const existing = list.find((c) => c.id === id);
  // Só abrir uma conversa não muda a data dela.
  if (
    existing &&
    existing.messages.length === messages.length &&
    existing.messages[existing.messages.length - 1]?.id === messages[messages.length - 1]?.id
  ) {
    return list;
  }
  const updated: Conversation = {
    id,
    title: existing?.title && existing.title !== "Nova conversa" ? existing.title : titleFromMessages(messages),
    updatedAt: now,
    messages,
  };
  return sortConversations([updated, ...list.filter((c) => c.id !== id)]);
}

export function removeConversation(list: Conversation[], id: string): Conversation[] {
  return list.filter((c) => c.id !== id);
}

export function formatConversationDate(timestamp: number): string {
  if (!timestamp) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}
