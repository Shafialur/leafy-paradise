import { Minus, Plus } from 'lucide-react';

/** Minus / count / plus. `onChange` receives the next quantity. */
export default function QtyStepper({ value, onChange, min = 1, max = 50, disabled = false, name = 'item', size = 'md' }) {
  const button = size === 'sm' ? 'size-9' : 'size-10';
  return (
    <div className="inline-flex items-center rounded-full border border-rule bg-surface">
      <button
        type="button"
        className={`icon-btn ${button}`}
        disabled={disabled || value <= min}
        onClick={() => onChange(value - 1)}
        aria-label={`Reduce quantity of ${name}`}
      >
        <Minus size={16} aria-hidden="true" />
      </button>
      <span className="tabular w-7 text-center font-semibold" aria-live="polite" aria-label={`Quantity ${value}`}>
        {value}
      </span>
      <button
        type="button"
        className={`icon-btn ${button}`}
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
        aria-label={`Increase quantity of ${name}`}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
