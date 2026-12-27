import { Link } from 'react-router';
import { Gift } from 'lucide-react';
import PlantImage from './PlantImage';
import Drift from './Drift';
import { PetalShape } from './Botanicals';
import { useOffers } from '../context/OffersContext';

/**
 * The running offer, told as a picture: the plants you choose, plus a wrapped
 * gift for the one the nursery adds. Title and wording come from the admin.
 */
export default function OfferBand({ plants }) {
  const { primary: offer } = useOffers();
  if (!offer) return null;
  const photos = plants.slice(0, Math.min(3, Math.max(1, offer.min_plants)));

  return (
    <section id="offer" className="pt-20 lg:pt-28" aria-labelledby="offer-title">
      <div className="shell">
        <div className="relative overflow-hidden rounded-card bg-blossom px-6 py-10 sm:px-10 lg:grid lg:grid-cols-12 lg:items-center lg:gap-8 lg:px-14 lg:py-14">
          <Drift className="right-1/3 top-4 w-5 text-accent/60" distance={90} turn={70}>
            <PetalShape />
          </Drift>
          <Drift className="bottom-6 left-1/2 w-6 text-accent/40" distance={70} turn={-60}>
            <PetalShape />
          </Drift>

          <div className="relative lg:col-span-7">
            <h2 id="offer-title" className="max-w-[16ch] text-section">
              {offer.title}
            </h2>
            {offer.description && <p className="mt-4 max-w-[46ch] text-lead text-ink-2">{offer.description}</p>}
            <Link to="/plants" className="btn btn-primary mt-8">
              Choose your plants
            </Link>
          </div>

          <div className="relative mt-10 flex items-center justify-center lg:col-span-5 lg:mt-0" aria-hidden="true">
            {photos.map((plant) => (
              <PlantImage
                key={plant.id}
                src={plant.image_url}
                alt=""
                widths={[160, 240]}
                sizes="96px"
                className="-ml-5 size-20 shrink-0 rounded-full border-4 border-surface shadow-soft first:ml-0 sm:size-24"
              />
            ))}
            <span className="mx-3 font-display text-4xl leading-none text-field sm:mx-4">+</span>
            <span className="relative grid size-24 shrink-0 place-items-center rounded-full bg-accent text-accent-ink shadow-glow-pink sm:size-28">
              <Gift size={44} strokeWidth={1.5} />
              <span className="absolute -bottom-2 rounded-full bg-surface px-3 py-1 text-sm font-semibold text-accent-deep shadow-soft">
                Free
              </span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
