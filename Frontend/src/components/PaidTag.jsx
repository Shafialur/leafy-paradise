import { BadgeCheck } from 'lucide-react';

/** Marks an order whose money came in online, beside its status. Draws nothing for any other order. */
export default function PaidTag({ order, className = '' }) {
  if (order.payment?.status !== 'paid') return null;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-mint px-2.5 py-1 text-sm font-semibold leading-none text-field ${className}`}>
      <BadgeCheck size={14} aria-hidden="true" />
      Paid online
    </span>
  );
}
