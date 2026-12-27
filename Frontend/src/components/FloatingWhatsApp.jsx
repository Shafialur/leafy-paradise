import { useLocation } from 'react-router';
import WhatsAppIcon from './WhatsAppIcon';
import { site, whatsappLink } from '../lib/site';

export default function FloatingWhatsApp() {
  // Plant, checkout and order pages carry their own actions along the bottom of a phone
  // screen, so the floating button steps aside there instead of covering a price or a total.
  const busyPage = /^\/(plant|checkout|order)\//.test(`${useLocation().pathname}/`);
  return (
    <a
      href={whatsappLink(`Hi ${site.name}, I have a question about your plants.`)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat with ${site.name} on WhatsApp`}
      title="Chat on WhatsApp"
      className={`fixed bottom-5 right-4 z-(--z-sticky) ${busyPage ? 'hidden lg:grid' : 'grid'} size-12 place-items-center rounded-full sm:size-14 bg-leaf text-leaf-ink shadow-float transition-[background-color,transform] duration-200 ease-out hover:bg-leaf-deep active:translate-y-px sm:right-6`}
    >
      <WhatsAppIcon size={26} />
    </a>
  );
}
