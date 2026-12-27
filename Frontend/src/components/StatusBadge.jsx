const TONES = {
  Pending: 'bg-warn-soft text-warn',
  Confirmed: 'bg-mint text-field',
  Dispatched: 'bg-blossom text-accent-deep',
  Delivered: 'bg-field text-field-ink',
  Cancelled: 'bg-error-soft text-error',
};

export default function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-sm font-semibold leading-none ${TONES[status] || TONES.Pending}`}>
      {status}
    </span>
  );
}
