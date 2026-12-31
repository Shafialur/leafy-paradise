import { Check, Lock, MessageCircleHeart, ShieldCheck, Smartphone } from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import { onlineSoon, site } from '../lib/site';

/**
 * The two ways to pay, side by side and equal: neither is the "other" option.
 * WhatsApp comes first, because it is how the shop has always been paid.
 */
const WAYS = [
  {
    value: 'whatsapp',
    icon: WhatsAppIcon,
    title: 'Pay on WhatsApp',
    text: `${site.ownerFirst} sends you the ${site.name} QR code. Scan it with any UPI app.`,
    tags: ['QR code', 'Any UPI app'],
    footIcon: MessageCircleHeart,
    foot: `Confirmed by ${site.ownerFirst}, in person`,
  },
  {
    value: 'online',
    icon: Smartphone,
    title: 'Pay online now',
    text: 'Any UPI app, card or netbanking. Your order is confirmed the moment you pay.',
    // What the same card says while online payment is still being set up.
    soonTitle: 'Pay online',
    soonLead: `Arriving in ${onlineSoon.when}.`,
    soonText: 'Any UPI app, card or netbanking, right here at checkout.',
    tags: ['GPay', 'PhonePe', 'Paytm', 'BHIM', 'Cards'],
    footIcon: Lock,
    foot: 'Secured by Razorpay',
  },
];

/**
 * A radio group drawn as two cards. `value` is 'whatsapp' or 'online'.
 * The real radio buttons stay in the page for keyboards and screen readers;
 * the card around each one is its label. `labelledBy` is the id of the heading that asks the question.
 *
 * With `soon`, paying online is not switched on yet: its card stays in place as an
 * announcement that cannot be chosen, and a line under the cards says why it is worth the wait.
 */
export default function PaymentChoice({ value, onChange, labelledBy, soon = false, disabled = false, className = '' }) {
  return (
    <div className={className}>
      <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {WAYS.map(({ value: way, icon: Icon, title, text, soonTitle, soonLead, soonText, tags, footIcon: FootIcon, foot }) => {
          const waiting = soon && way === 'online';
          const chosen = !waiting && value === way;
          const look = waiting
            ? 'cursor-default border-dashed border-edge bg-paper-2'
            : `${chosen ? 'border-leaf bg-mint shadow-[inset_0_0_0_1px_var(--color-leaf)]' : 'border-rule bg-surface hover:border-leaf'} ${
                disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
              }`;
          return (
            <label
              key={way}
              data-way={way}
              data-soon={waiting ? '' : undefined}
              className={`relative flex flex-col rounded-card border p-5 transition-colors duration-200 ease-out has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus ${look}`}
            >
              <input
                type="radio"
                name="payment-way"
                value={way}
                checked={chosen}
                disabled={disabled || waiting}
                onChange={() => onChange(way)}
                className="visually-hidden"
              />

              <span className="flex items-start justify-between gap-3">
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-200 ease-out ${
                    chosen ? 'bg-leaf text-leaf-ink' : waiting ? 'bg-surface text-leaf' : 'bg-mint text-leaf'
                  }`}
                >
                  <Icon size={22} aria-hidden="true" />
                </span>
                {waiting ? (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-blossom px-3 py-1.5 text-[0.8125rem] font-semibold leading-none text-accent-deep">
                    <span aria-hidden="true" className="size-1.5 animate-shimmer rounded-full bg-accent" />
                    Coming soon
                  </span>
                ) : (
                  // The radio itself, drawn: an empty ring, or a filled one with a tick.
                  <span
                    aria-hidden="true"
                    className={`grid size-6 place-items-center rounded-full border transition-colors duration-200 ease-out ${
                      chosen ? 'border-leaf bg-leaf text-leaf-ink' : 'border-edge bg-surface text-surface'
                    }`}
                  >
                    <Check size={14} strokeWidth={3} />
                  </span>
                )}
              </span>

              <span className="mt-4 font-display text-xl leading-tight text-field">{waiting ? soonTitle : title}</span>
              {waiting ? (
                <span className="mt-1.5 text-sm text-ink-2">
                  {/* The date is the news, so it is the part that stands out. */}
                  <span className="font-semibold text-ink">{soonLead}</span> {soonText}
                </span>
              ) : (
                <span className="mt-1.5 text-sm text-ink-2">{text}</span>
              )}

              <span className="mt-4 flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className={`rounded-full px-2.5 py-1 text-[0.8125rem] font-semibold leading-tight text-ink-2 ${chosen || waiting ? 'bg-surface' : 'bg-paper-2'}`}
                  >
                    {tag}
                  </span>
                ))}
              </span>

              <span className="mt-auto flex items-center gap-1.5 pt-4 text-sm text-muted">
                <FootIcon size={15} className="shrink-0 text-leaf" aria-hidden="true" />
                {foot}
              </span>
            </label>
          );
        })}
      </div>

      {soon && (
        <p data-soon-note className="mt-4 flex gap-2.5 text-sm text-ink-2">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
          <span>
            Your money is safe either way. Online payments will run through Razorpay, so your UPI and card details never pass through our shop. Until
            then, {site.ownerFirst} confirms every payment personally on WhatsApp.
          </span>
        </p>
      )}
    </div>
  );
}
