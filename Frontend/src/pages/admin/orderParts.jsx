import { useState } from 'react';
import api from '../../lib/api';
import { rupees } from '../../lib/format';
import { whatsappTo } from '../../lib/site';
import { useToast } from '../../context/ToastContext';
import WhatsAppIcon from '../../components/WhatsAppIcon';
import { ConfirmDialog } from './ui';

export const STATUSES = ['Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'];

// Emerald for progress, pink for the parcel on its way, red only for cancelled.
const TONES = {
  Pending: 'bg-warn-soft text-warn',
  Confirmed: 'bg-mint text-field',
  Dispatched: 'bg-blossom text-accent-deep',
  Delivered: 'bg-field text-field-ink',
  Cancelled: 'bg-error-soft text-error',
};

/**
 * Status dropdown that saves the moment it changes. Cancelling asks first,
 * because it returns the plants to stock and cannot be undone.
 */
export function StatusSelect({ order, onChanged }) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function save(status) {
    setSaving(true);
    try {
      const { data } = await api.patch(`/admin/orders/${order.id}/status`, { status });
      onChanged(data.order);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
      setConfirming(false);
    }
  }

  function onChange(event) {
    const next = event.target.value;
    if (next === order.status) return;
    if (next === 'Cancelled') setConfirming(true);
    else save(next);
  }

  return (
    <>
      <select
        className={`field field-sm w-36 border-transparent font-semibold ${TONES[order.status]}`}
        value={order.status}
        onChange={onChange}
        disabled={saving || order.status === 'Cancelled'}
        aria-label={`Status of order ${order.order_code}`}
        aria-busy={saving}
      >
        {STATUSES.map((status) => (
          <option key={status} value={status}>
            {status}
          </option>
        ))}
      </select>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => save('Cancelled')}
        busy={saving}
        title={`Cancel order ${order.order_code}?`}
        confirmLabel="Cancel order"
      >
        <p>The plants in this order go back into stock.</p>
        <p>A cancelled order cannot be reopened.</p>
        {order.payment?.status === 'paid' && (
          <p className="rounded-field bg-warn-soft p-3 text-sm text-warn">
            This order was paid online: <span className="tabular font-semibold">{rupees(order.payment.amount)}</span>. Cancelling here does not send
            the money back. Refund it in your Razorpay dashboard, payment{' '}
            <span className="tabular select-all font-semibold">{order.payment.payment_id}</span>.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}

/** One click opens WhatsApp with the customer's number and a greeting about their order. */
export function ChatButton({ order, compact = false }) {
  const firstName = order.customer_name.split(' ')[0];
  const href = whatsappTo(order.phone, `Hi ${firstName}, this is Leafy Paradise about your order ${order.order_code}.`);
  return (
    <a
      className={compact ? 'icon-btn size-10 text-leaf' : 'btn btn-sm btn-soft'}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat with ${order.customer_name} on WhatsApp`}
    >
      <WhatsAppIcon size={compact ? 20 : 16} />
      {!compact && 'Chat'}
    </a>
  );
}
