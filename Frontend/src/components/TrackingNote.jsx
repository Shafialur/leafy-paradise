import { useState } from 'react';
import { Check, Copy, Truck } from 'lucide-react';
import { site } from '../lib/site';

/**
 * Where a paid order is. Once it is dispatched the customer can follow it on
 * the courier's own website with the tracking ID, which is shown here when the
 * nursery has saved it and is always sent on WhatsApp.
 */
export default function TrackingNote({ order }) {
  const [copied, setCopied] = useState(false);
  const { name, trackUrl } = site.courier;

  if (order.status === 'Pending' || order.status === 'Cancelled') return null;

  if (order.status === 'Confirmed') {
    return (
      <p className="mt-5 flex items-start gap-2.5 rounded-field bg-mint p-4 text-sm text-ink">
        <Truck size={18} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
        <span>
          Confirmed. Your plants go out by {name} the next day, and the tracking ID follows on WhatsApp.
        </span>
      </p>
    );
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(order.tracking_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* Clipboard blocked: the ID is on screen and can be selected by hand. */
    }
  }

  return (
    <div className="mt-5 rounded-field bg-mint p-4">
      <p className="flex items-center gap-2.5 font-semibold text-field">
        <Truck size={18} className="shrink-0 text-leaf" aria-hidden="true" />
        {order.status === 'Delivered' ? `Delivered by ${name}` : `On its way with ${name}`}
      </p>

      {order.tracking_id ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink">
          <span>
            Tracking ID <strong className="tabular select-all font-semibold">{order.tracking_id}</strong>
          </span>
          <button type="button" className="link-quiet inline-flex min-h-8 items-center gap-1.5" onClick={copy}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </p>
      ) : (
        <p className="mt-2 text-sm text-ink-2">Your tracking ID was sent to you on WhatsApp.</p>
      )}

      <a className="btn btn-sm btn-quiet mt-3" href={trackUrl} target="_blank" rel="noopener noreferrer">
        Track on the {name} website
      </a>
    </div>
  );
}
