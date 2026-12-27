import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, LoaderCircle, X } from 'lucide-react';
import useDialog from '../../hooks/useDialog';

/** Page title with optional actions on the right. */
export function PageHeader({ title, description, children }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-sans text-2xl font-semibold text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** On/off control that saves immediately. Green by default, pink with tone="pink". */
export function Switch({ checked, onChange, label, tone, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-tone={tone}
      disabled={disabled}
      className="switch"
      onClick={() => onChange(!checked)}
    />
  );
}

/**
 * Copies text to the clipboard. The label itself confirms it ("Copied") for a
 * moment, so no separate message is needed. `text` may be a function, so the
 * text is built only when the button is pressed.
 */
export function CopyButton({ text, label, className = 'btn btn-sm btn-quiet', iconOnly = false, ariaLabel }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const value = typeof text === 'function' ? text() : text;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Older browsers and non-secure pages: fall back to a hidden text box.
      const box = document.createElement('textarea');
      box.value = value;
      box.style.cssText = 'position:fixed;opacity:0;';
      document.body.appendChild(box);
      box.select();
      document.execCommand('copy');
      box.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button type="button" className={className} onClick={copy} aria-label={iconOnly ? (copied ? 'Copied' : ariaLabel || label) : ariaLabel} title={iconOnly ? ariaLabel || label : undefined}>
      {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      {!iconOnly && (copied ? 'Copied' : label)}
    </button>
  );
}

export function Spinner({ size = 18 }) {
  return <LoaderCircle size={size} className="animate-spin" aria-hidden="true" />;
}

/** Slide-over panel from the right: the add / edit plant form lives in one. */
export function Drawer({ open, onClose, title, children, footer }) {
  const ref = useDialog(open, onClose, { initialFocus: 'input, select, textarea' });
  // Rendered at the top of the page, so nothing around the caller can clip or reposition it.
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-(--z-modal)">
          <motion.div
            className="absolute inset-0 bg-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.aside
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            tabIndex={-1}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%', transition: { duration: 0.2, ease: [0.7, 0, 0.84, 0] } }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col bg-surface shadow-float"
          >
            <header className="flex items-center justify-between gap-4 border-b border-rule px-5 py-3 sm:px-6">
              <h2 id="drawer-title" className="font-sans text-lg font-semibold text-ink">
                {title}
              </h2>
              <button type="button" className="icon-btn -mr-2" onClick={onClose} aria-label="Close">
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
            {footer && <footer className="flex justify-end gap-2 border-t border-rule px-5 py-3 sm:px-6">{footer}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/** Asks before anything that cannot be undone. */
export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel, busy = false, danger = true }) {
  const ref = useDialog(open, onClose, { initialFocus: '[data-cancel]' });
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-(--z-modal) grid place-items-center p-4">
          <motion.div
            className="absolute inset-0 bg-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.16 } }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            ref={ref}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby="confirm-body"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.14 } }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="card relative w-full max-w-md p-6 shadow-float"
          >
            <h2 id="confirm-title" className="font-sans text-lg font-semibold text-ink">
              {title}
            </h2>
            <div id="confirm-body" className="mt-2 space-y-2 text-ink-2">
              {children}
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" data-cancel className="btn btn-sm btn-quiet" onClick={onClose} disabled={busy}>
                Keep it
              </button>
              <button
                type="button"
                className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`}
                onClick={onConfirm}
                disabled={busy}
                aria-busy={busy}
              >
                {busy && <Spinner size={16} />}
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/** Skeleton rows for a table that is still loading. */
export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="space-y-2 p-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-12" />
      ))}
    </div>
  );
}

/** What is empty and the one thing to do about it. */
export function EmptyRow({ title, children, action }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <p className="max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** What broke, and a way to try again. */
export function ErrorRow({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center" role="alert">
      <p className="font-semibold text-error">This did not load</p>
      <p className="max-w-sm text-sm text-muted">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-quiet" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
