import { Mail, MapPin, Phone, Truck, UserRound } from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import { LeafShape, PetalShape, SprigShape } from './Botanicals';
import Drift from './Drift';
import InstagramCard from './InstagramCard';
import { site, whatsappLink } from '../lib/site';

export default function ContactSection() {
  return (
    <section id="contact" className="relative overflow-hidden bg-blossom pb-24 pt-24 lg:pb-36 lg:pt-36" aria-labelledby="contact-title">
      <Drift className="-left-10 bottom-6 w-28 text-accent/15 lg:w-40" distance={120} turn={20} sway={10}>
        <SprigShape className="-rotate-28" />
      </Drift>
      <Drift className="left-1/2 top-10 w-6 text-accent/60" distance={170} turn={70}>
        <PetalShape />
      </Drift>
      <div className="shell relative grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-6">
          <h2 id="contact-title" className="text-section">
            Talk to Moumita before you buy
          </h2>
          <p className="mt-5 max-w-[46ch] text-lead text-ink-2">
            Ask about size, pots or delivery.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              className="btn btn-primary"
              href={whatsappLink(`Hi ${site.name}, I would like some help choosing a plant.`)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <WhatsAppIcon size={20} />
              Chat on WhatsApp
            </a>
            <a className="btn btn-quiet" href={site.phoneHref}>
              <Phone size={18} aria-hidden="true" />
              Call the nursery
            </a>
          </div>
          <InstagramCard className="mt-8 max-w-md" />
        </div>

        <div className="lg:col-span-6 xl:col-span-5 xl:col-start-8">
          <div className="card relative overflow-hidden p-6 shadow-float sm:p-8">
            <LeafShape className="pointer-events-none absolute -right-8 -top-10 w-36 rotate-28 text-mint" />
            <LeafShape className="pointer-events-none absolute -bottom-14 right-16 w-24 -rotate-38 text-blossom" />
            <dl className="relative divide-y divide-rule">
              <ContactRow icon={UserRound} label="Contact person">
                {site.owner}
              </ContactRow>
              <ContactRow icon={Phone} label="Phone and WhatsApp">
                <a className="link-quiet tabular" href={site.phoneHref}>
                  {site.phoneDisplay}
                </a>
                <a
                  className="ml-3 inline-flex items-center gap-1.5 text-sm font-semibold text-leaf hover:text-leaf-deep"
                  href={whatsappLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <WhatsAppIcon size={16} />
                  WhatsApp
                </a>
              </ContactRow>
              <ContactRow icon={Mail} label="Email">
                {/* Stays on one line on phones; if it ever must wrap, it breaks at the @, never mid-word. */}
                <a className="link-quiet text-base sm:text-lg" href={site.emailHref}>
                  {site.email.split('@')[0]}
                  <wbr />@{site.email.split('@')[1]}
                </a>
              </ContactRow>
              <ContactRow icon={MapPin} label="Location">
                <address className="not-italic">
                  {site.locationLines.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </address>
              </ContactRow>
              <ContactRow icon={Truck} label="Delivery">
                {site.serviceNote}
              </ContactRow>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}

function ContactRow({ icon: Icon, label, children }) {
  return (
    <div className="flex gap-4 py-4 first:pt-0 last:pb-0">
      <Icon size={20} className="mt-1 shrink-0 text-leaf" aria-hidden="true" />
      <div className="min-w-0">
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="mt-0.5 text-lg font-semibold text-ink">{children}</dd>
      </div>
    </div>
  );
}
