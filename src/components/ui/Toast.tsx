"use client";

import { X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

const DISMISS_MS = 5000;

export type ToastAction = { label: string; onClick: () => void };
type ToastItem = { id: number; message: string; action?: ToastAction };
type ToastApi = { show: (message: string, options?: { action?: ToastAction }) => void };

const ToastContext = createContext<ToastApi | null>(null);

// One floating pill. Its timer pauses while hovered and resumes with the remaining time.
function ToastPill({
  message,
  action,
  onDone,
}: {
  message: string;
  action?: ToastAction;
  onDone: () => void;
}) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(DISMISS_MS);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = setTimeout(() => onDoneRef.current(), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (Date.now() - started));
    };
  }, [paused]);

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="glass-thick pointer-events-auto flex items-center gap-2 rounded-full py-1 pr-1 pl-5 font-sans text-sm text-foreground animate-in fade-in-0 slide-in-from-bottom-2 duration-200 ease-out motion-reduce:slide-in-from-bottom-0"
    >
      <span className="py-2 font-medium">{message}</span>
      {action ? (
        <button
          type="button"
          onClick={() => {
            action.onClick();
            onDone();
          }}
          className="inline-flex min-h-11 items-center rounded-full px-3 font-sub text-sm font-semibold text-primary underline underline-offset-4 outline-none transition-transform hover:bg-primary/10 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring"
        >
          {action.label}
        </button>
      ) : null}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDone}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground outline-none transition-transform hover:bg-foreground/10 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const show = useCallback((message: string, options?: { action?: ToastAction }) => {
    nextId.current += 1;
    const id = nextId.current;
    setToasts((prev) => [...prev, { id, message, action: options?.action }]);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const api = useMemo<ToastApi>(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Bottom on every size: top placement covered the header project row on phones. */}
      <div
        aria-live="polite"
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        {toasts.map((t) => (
          <ToastPill
            key={t.id}
            message={t.message}
            action={t.action}
            onDone={() => dismiss(t.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}

export function useOptionalToast(): ToastApi | null {
  return useContext(ToastContext);
}
