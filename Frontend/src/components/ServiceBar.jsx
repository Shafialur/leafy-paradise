import { Link } from 'react-router';
import { Gift, Truck } from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import { useOffers } from '../context/OffersContext';
import { site, whatsappLink } from '../lib/site';

/** Slim bar above the nav: the delivery promise and the quickest way to reach the nursery. */
export default function ServiceBar() {
  const { primary: offer } = useOffers();
  return (
    <div className="on-field text-sm">
      <div className="shell flex min-h-10 items-center justify-center gap-6 sm:justify-between">
        {offer ? (
          // A running offer takes the bar; the delivery promise stays in the strip under the hero.
          <Link to="/#offer" className="flex items-center gap-2 rounded-sm font-semibold hover:underline">
            <Gift size={16} className="shrink-0 text-blossom" aria-hidden="true" />
            {offer.title}
          </Link>
        ) : (
          <p className="flex items-center gap-2">
            <Truck size={16} className="shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Safe nursery dispatch across India</span>
            <span className="hidden sm:inline">Safe nursery dispatch and delivery across India</span>
          </p>
        )}
        <a
          className="hidden items-center gap-2 rounded-sm hover:underline sm:inline-flex"
          href={whatsappLink(`Hi ${site.name}, I need help with an order.`)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WhatsAppIcon size={16} />
          Order help on WhatsApp
          <span className="tabular font-semibold">{site.phoneDisplay}</span>
        </a>
      </div>
    </div>
  );
}
