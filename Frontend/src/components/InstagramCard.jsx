import { QRCodeSVG } from 'qrcode.react';
import InstagramIcon from './InstagramIcon';
import { site } from '../lib/site';

/**
 * The nursery's Instagram page. On a computer it shows a QR code, in the
 * site's own emerald, that opens the page on a phone; on a phone, where a
 * code cannot be scanned from its own screen, it is simply a button.
 */
export default function InstagramCard({ className = '' }) {
  return (
    <div className={`card flex items-center gap-5 p-4 shadow-soft sm:p-5 ${className}`}>
      <div className="relative hidden shrink-0 text-field md:block">
        {/* Level H keeps the code readable with the glyph covering its centre. */}
        <QRCodeSVG
          value={site.instagramUrl}
          size={112}
          level="H"
          marginSize={0}
          bgColor="transparent"
          fgColor="currentColor"
          title={`QR code that opens Instagram @${site.instagramHandle}`}
        />
        <span className="absolute left-1/2 top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg bg-surface text-accent">
          <InstagramIcon size={22} />
        </span>
      </div>

      <div className="min-w-0">
        <h3 className="text-title">Follow us on Instagram</h3>
        <p className="mt-1 hidden text-ink-2 md:block">Scan with your phone.</p>
        <a
          className="btn btn-sm btn-quiet mt-3"
          href={site.instagramUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <InstagramIcon size={18} className="text-accent" />@{site.instagramHandle}
        </a>
      </div>
    </div>
  );
}
