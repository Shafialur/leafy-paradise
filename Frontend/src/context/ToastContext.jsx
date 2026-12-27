import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, CircleAlert, Info, X } from 'lucide-react';

const ToastContext = createContext(null);
let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback((toast) => {
    const id = nextId++;
    // Keep at most three on screen; the oldest leaves first.
    setToasts((list) => [...list.slice(-2), { id, tone: 'success', duration: 4500, ...toast }]);
    return id;
  }, []);

  const value = useMemo(
    () => ({
      success: (message, options) => push({ message, tone: 'success', ...options }),
      info: (message, options) => push({ message, tone: 'info', ...options }),
      error: (message, options) => push({ message, tone: 'error', duration: 7000, ...options }),
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-(--z-toast) flex flex-col items-center gap-2 px-4 pb-6"
        aria-live="polite"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <Toast key={toast.id} toast={toast} onDismiss={dismiss} />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

const ICONS = { success: Check, error: CircleAlert, info: Info };

function Toast({ toast, onDismiss }) {
  const { id, tone, message, action, duration } = toast;
  const Icon = ICONS[tone] || Info;
  const timer = useRef(null);
  const [paused, setPaused] = useState(false);

  // Auto-dismiss, paused while the pointer or focus is on the toast.
  useEffect(() => {
    if (paused) return undefined;
    timer.current = setTimeout(() => onDismiss(id), duration);
    return () => clearTimeout(timer.current);
  }, [paused, duration, id, onDismiss]);

  return (
    <motion.div
      layout
      role={tone === 'error' ? 'alert' : 'status'}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8, transition: { duration: 0.16 } }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="on-field pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl py-2 pl-4 pr-2 shadow-float"
    >
      <span
        className={`grid size-7 shrink-0 place-items-center rounded-full ${
          tone === 'error' ? 'bg-accent text-accent-ink' : 'bg-field-ink text-field'
        }`}
      >
        <Icon size={16} aria-hidden="true" />
      </span>
      <p className="min-w-0 flex-1 py-2 text-sm leading-snug">{message}</p>
      {action && (
        <button
          type="button"
          className="btn btn-sm btn-quiet shrink-0"
          onClick={() => {
            action.onClick();
            onDismiss(id);
          }}
        >
          {action.label}
        </button>
      )}
      <button type="button" className="icon-btn shrink-0 text-field-ink hover:text-field" onClick={() => onDismiss(id)} aria-label="Dismiss message">
        <X size={18} aria-hidden="true" />
      </button>
    </motion.div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
