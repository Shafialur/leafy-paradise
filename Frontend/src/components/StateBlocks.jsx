import { CircleAlert, Sprout } from 'lucide-react';

/** What is empty, why it matters, and the one action that fills it. */
export function EmptyState({ icon: Icon = Sprout, title, children, action }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <Icon size={32} className="text-leaf" aria-hidden="true" />
      <h2 className="text-title">{title}</h2>
      {children && <p className="text-ink-2">{children}</p>}
      {action}
    </div>
  );
}

/** What broke and what to do about it. */
export function ErrorState({ message, onRetry }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center" role="alert">
      <CircleAlert size={32} className="text-error" aria-hidden="true" />
      <h2 className="text-title">We could not load this</h2>
      <p className="text-ink-2">{message || 'Please check your connection and try again.'}</p>
      {onRetry && (
        <button type="button" className="btn btn-quiet" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
