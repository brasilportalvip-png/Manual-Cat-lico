import React, { useCallback, useRef, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export type ToastKind = "success" | "error" | "info";

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
}

/** Avisos discretos no canto da tela (somem sozinhos em alguns segundos). */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (kind: ToastKind, title: string, message?: string, durationMs = 6000) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-3), { id, kind, title, message }]);
      if (durationMs > 0) window.setTimeout(() => dismiss(id), durationMs);
    },
    [dismiss]
  );

  return { toasts, show, dismiss };
}

const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info };

export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  if (!toasts.length) return null;
  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto z-[200000] flex flex-col gap-3 sm:w-96" aria-live="polite" role="status">
      {toasts.map((toast) => {
        const Icon = ICONS[toast.kind];
        return (
          <div key={toast.id} className={`mc-toast mc-toast-${toast.kind} rounded-2xl border p-4 shadow-2xl flex gap-3 items-start`}>
            <Icon className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm">{toast.title}</p>
              {toast.message && <p className="text-xs mt-1 leading-relaxed opacity-90">{toast.message}</p>}
            </div>
            <button type="button" onClick={() => onDismiss(toast.id)} className="p-1 rounded-lg opacity-70 hover:opacity-100" aria-label="Fechar aviso">
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
