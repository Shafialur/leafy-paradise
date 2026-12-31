import { MapPinned, PackageCheck, PackageX, QrCode, ShoppingBag, Smartphone, Truck, Wallet } from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import Drift from './Drift';
import { LeafShape, PetalShape } from './Botanicals';
import { useOffers } from '../context/OffersContext';
import { rupees } from '../lib/format';
import { policy, site, whatsappLink } from '../lib/site';

const OWNER = site.owner.split(' ')[0];

const PLACE = { icon: ShoppingBag, title: 'Place your order', text: 'With your delivery address.' };
const DISPATCH = { icon: Truck, title: 'Next-day dispatch', text: `Sent by ${site.courier.name} courier.` };
const TRACK = { icon: MapPinned, title: 'Track it', text: 'Your tracking ID arrives on WhatsApp.' };

// Paying by QR code on WhatsApp, the only way while online payment is switched off.
const BY_WHATSAPP = [
  PLACE,
  { icon: WhatsAppIcon, title: 'Send on WhatsApp', text: `One tap, straight to ${OWNER}.` },
  { icon: QrCode, title: 'Pay by QR code', text: 'Scan the code she sends.' },
  DISPATCH,
  TRACK,
];

// With online payment on, the customer picks how to pay as they place the order.
const WITH_ONLINE = [
  PLACE,
  { icon: Wallet, title: 'Choose how to pay', text: `Online, or on WhatsApp with ${OWNER}.` },
  { icon: Smartphone, title: 'Pay', text: 'Any UPI app or card, or the QR code she sends.' },
  DISPATCH,
  TRACK,
];

/**
 * The buying sequence, start to finish, with the rules a customer must know
 * before paying: payment comes before dispatch, plants are not returnable,
 * and the smallest order the shop sends.
 */
export default function OrderingSteps() {
  const { checkout: rules } = useOffers();
  const steps = rules.online_payment ? WITH_ONLINE : BY_WHATSAPP;
  const hasMinimum = rules.min_order_amount > 0;

  return (
    <section id="ordering" className="relative overflow-x-clip pb-28 pt-24 lg:pb-44 lg:pt-32" aria-labelledby="ordering-title">
      <Drift className="-right-8 top-12 w-24 text-leaf/20 lg:w-32" distance={140} turn={28} sway={12}>
        <LeafShape className="-rotate-28" />
      </Drift>
      <Drift className="left-4 bottom-24 w-5 text-accent/70 lg:left-12" distance={190} turn={70}>
        <PetalShape />
      </Drift>

      <div className="shell relative">
        <h2 id="ordering-title" className="max-w-[18ch] text-section">
          Five steps from cart to door
        </h2>

        <ol className="mt-12 grid grid-cols-1 gap-y-8 lg:grid-cols-5 lg:gap-x-8">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative flex gap-5 lg:block">
              {/* The vine that links one step to the next: down the side on phones, across on wide screens. */}
              {i < steps.length - 1 && (
                <>
                  <span className="absolute -bottom-8 left-6 top-12 w-px bg-leaf/40 lg:hidden" aria-hidden="true" />
                  <span className="absolute -right-8 left-12 top-6 hidden h-px bg-leaf/40 lg:block" aria-hidden="true" />
                </>
              )}
              <span className="tabular relative grid size-12 shrink-0 place-items-center rounded-full bg-field font-display text-xl text-field-ink">
                {i + 1}
              </span>
              <div className="lg:mt-6">
                <h3 className="flex items-start gap-2 text-xl leading-snug">
                  <Icon size={20} className="mt-1 shrink-0 text-leaf" aria-hidden="true" />
                  {title}
                </h3>
                <p className="mt-2 max-w-[30ch] text-ink-2">{text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className={`mt-14 grid grid-cols-1 gap-x-12 gap-y-5 rounded-card bg-mint p-6 sm:p-8 ${hasMinimum ? 'lg:grid-cols-3 lg:gap-x-10' : 'md:grid-cols-2'}`}>
          <p className="flex gap-3 text-ink">
            <QrCode size={24} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
            <span>{rules.online_payment ? policy.paymentWithOnline : policy.payment}</span>
          </p>
          {hasMinimum && (
            <p className="flex gap-3 text-ink">
              <PackageCheck size={24} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
              <span>
                Orders start at <span className="tabular">{rupees(rules.min_order_amount)}</span>, so your plants travel together in one safely packed box.
              </span>
            </p>
          )}
          <p className="flex gap-3 text-ink">
            <PackageX size={24} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
            <span>
              {policy.returns}{' '}
              <a
                className="link-quiet whitespace-nowrap"
                href={whatsappLink(`Hi ${site.name}, I have a question before I order.`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ask before you pay
              </a>
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
