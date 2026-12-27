import { BadgePercent, QrCode, Truck } from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import { site } from '../lib/site';

const FACTS = [
  { icon: BadgePercent, title: 'Below retail MRP', text: 'On every plant' },
  { icon: WhatsAppIcon, title: 'Confirmed on WhatsApp', text: `By ${site.owner.split(' ')[0]}, in person` },
  { icon: Truck, title: `Next-day ${site.courier.name} dispatch`, text: 'Tracking ID on WhatsApp' },
  { icon: QrCode, title: 'Pay by QR code', text: 'On WhatsApp, before dispatch' },
];

/** Four plain facts, placed where a first-time visitor decides whether to trust the shop. */
export default function Reassurance() {
  return (
    // The foot of the hero, not a section of its own: a list of facts.
    <div className="border-y border-rule bg-surface">
      <ul aria-label="Shopping with Leafy Paradise" className="shell grid grid-cols-2 gap-x-6 gap-y-5 py-6 lg:grid-cols-4 lg:gap-x-0 lg:py-7">
        {FACTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-center gap-3 lg:border-l lg:border-rule lg:px-8 lg:first:border-l-0 lg:first:pl-0 lg:last:pr-0">
            <Icon size={24} className="shrink-0 text-leaf" aria-hidden="true" />
            <p className="min-w-0 leading-snug">
              <span className="block font-semibold text-ink">{title}</span>
              <span className="block text-sm text-muted">{text}</span>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
