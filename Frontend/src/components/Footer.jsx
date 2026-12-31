import { Link } from 'react-router';
import Logo from './Logo';
import WhatsAppIcon from './WhatsAppIcon';
import InstagramIcon from './InstagramIcon';
import { useCatalog } from '../context/CatalogContext';
import { useMotionPref } from '../context/MotionContext';
import { useOffers } from '../context/OffersContext';
import { rupees } from '../lib/format';
import { site, whatsappLink } from '../lib/site';

export default function Footer() {
  const { categories } = useCatalog();
  const { checkout: rules } = useOffers();
  const { reduce, setMotion } = useMotionPref();

  return (
    <footer className="on-field">
      <div className="shell grid grid-cols-1 gap-12 py-16 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8 lg:pb-20 lg:pt-24">
        <div className="sm:col-span-2 lg:col-span-1">
          <Logo onField />
          <p className="mt-8 font-display text-section text-field-ink" aria-label="Plants, Greenery, Good Vibes">
            {site.taglineWords.map((word) => (
              <span key={word} className="block" aria-hidden="true">
                {word}
              </span>
            ))}
          </p>
          <ul className="mt-8 flex gap-3">
            <li>
              <a
                className="icon-btn border border-field-ink/30 text-field-ink"
                href={whatsappLink()}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chat with Leafy Paradise on WhatsApp"
              >
                <WhatsAppIcon size={20} />
              </a>
            </li>
            <li>
              <a
                className="icon-btn border border-field-ink/30 text-field-ink"
                href={site.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Leafy Paradise on Instagram, @${site.instagramHandle}`}
              >
                <InstagramIcon size={20} />
              </a>
            </li>
          </ul>
        </div>

        <nav aria-labelledby="footer-shop">
          <h2 id="footer-shop" className="font-sans text-sm font-semibold text-field-muted">
            Shop
          </h2>
          <ul className="mt-4 space-y-3">
            <li>
              <Link className="hover:underline" to="/plants">
                All plants
              </Link>
            </li>
            {categories.map((cat) => (
              <li key={cat.id}>
                <Link className="hover:underline" to={`/category/${cat.slug}`}>
                  {cat.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="font-sans text-sm font-semibold text-field-muted">Good to know</h2>
          <ul className="mt-4 space-y-3">
            <li>{rules.online_payment ? 'Pay online or by WhatsApp QR, before dispatch' : 'QR payment before dispatch'}</li>
            {rules.min_order_amount > 0 && <li className="tabular">Orders start at {rupees(rules.min_order_amount)}</li>}
            <li>Next-day dispatch by {site.courier.name}</li>
            <li>No returns on plants</li>
            <li>
              <Link className="underline underline-offset-4 hover:text-blossom" to="/#ordering">
                How ordering works
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-sans text-sm font-semibold text-field-muted">Reach the nursery</h2>
          <ul className="mt-4 space-y-3">
            <li>{site.owner}</li>
            <li>
              <a className="tabular hover:underline" href={site.phoneHref}>
                {site.phoneDisplay}
              </a>
            </li>
            <li>
              <a className="break-all hover:underline" href={site.emailHref}>
                {site.email}
              </a>
            </li>
            <li>
              <address className="not-italic">
                {site.locationLines.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </address>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-field-ink/15">
        <div className="shell flex flex-col gap-4 pb-20 pt-6 text-sm text-field-muted lg:flex-row lg:items-center lg:justify-between lg:pb-6 lg:pr-28">
          <p>
            © {new Date().getFullYear()} {site.name}
          </p>
          <p className="flex items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={!reduce}
              aria-label="Animations"
              className="switch"
              onClick={() => setMotion(reduce)}
            />
            <span>Animations {reduce ? 'off' : 'on'}</span>
          </p>
          <p>
            Plant photographs by contributors on{' '}
            <a
              className="underline underline-offset-2 hover:text-field-ink"
              href="https://unsplash.com/?utm_source=leafy_paradise&utm_medium=referral"
              target="_blank"
              rel="noopener noreferrer"
            >
              Unsplash
            </a>
            .
          </p>
        </div>
      </div>
    </footer>
  );
}
