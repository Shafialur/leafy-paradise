import { Gift, Play } from 'lucide-react';
import { useMotionPref } from '../context/MotionContext';
import { useOffers } from '../context/OffersContext';
import { LeafShape, PetalShape, StarShape } from './Botanicals';
import { occasion, playOpening } from '../lib/occasions';

/**
 * The occasion's greeting at the top of the home page. It is also the way back
 * to the opening: press it and the night falls again, with the gift card when
 * an offer is running.
 */
export function OccasionPill() {
  const { reduce } = useMotionPref();
  const { primary: offer } = useOffers();
  if (!occasion) return null;

  const hasGift = Boolean(occasion.card && offer);
  const greeting = (
    <>
      <StarShape className="size-4 shrink-0 animate-twinkle text-gold-deep" />
      <span className="font-display text-lg leading-none sm:text-xl">{occasion.hero}</span>
    </>
  );
  const shape = 'mb-5 inline-flex min-h-11 items-center gap-2.5 rounded-full border border-accent/25 bg-blossom py-1.5 pl-4 text-accent-deep';

  // With animations off and no offer running there is nothing to open, so it is a greeting and no more.
  if (reduce && !hasGift) {
    return (
      <p className={`${shape} pr-4`} data-occasion-pill>
        {greeting}
      </p>
    );
  }
  const Icon = hasGift ? Gift : Play;
  return (
    <button
      type="button"
      onClick={playOpening}
      data-occasion-pill
      aria-label={`${occasion.hero}. ${hasGift ? 'Open your gift' : 'Play the celebration'}`}
      className={`${shape} pr-1.5 transition-colors duration-200 ease-out hover:border-accent hover:bg-accent hover:text-accent-ink`}
    >
      {greeting}
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface text-accent-deep" aria-hidden="true">
        <Icon size={16} strokeWidth={2.25} />
      </span>
    </button>
  );
}

// Where each petal falls, how long it takes and how it turns. Negative delays start them mid-air.
const FALLING = [
  { left: '4%', fall: 17, sway: 3.4, delay: -3, size: 'w-3', tone: 'text-accent', show: 0.7 },
  { left: '15%', fall: 23, sway: 4.2, delay: -14, size: 'w-2.5', tone: 'text-gold-deep', show: 0.75 },
  { left: '27%', fall: 19, sway: 3.8, delay: -8, size: 'w-3.5', tone: 'text-accent-soft', show: 0.8, wide: true },
  { left: '39%', fall: 26, sway: 4.6, delay: -19, size: 'w-3', tone: 'text-leaf', show: 0.55, leaf: true },
  { left: '52%', fall: 18, sway: 3.2, delay: -11, size: 'w-2.5', tone: 'text-accent', show: 0.65 },
  { left: '63%', fall: 24, sway: 4.4, delay: -5, size: 'w-3.5', tone: 'text-gold-deep', show: 0.7, wide: true },
  { left: '74%', fall: 20, sway: 3.6, delay: -16, size: 'w-3', tone: 'text-accent-soft', show: 0.8 },
  { left: '85%', fall: 27, sway: 4.8, delay: -9, size: 'w-3', tone: 'text-leaf', show: 0.5, leaf: true, wide: true },
  { left: '94%', fall: 21, sway: 3.9, delay: -1, size: 'w-2.5', tone: 'text-accent', show: 0.7 },
];

/**
 * Petals drifting down through the hero while an occasion runs. Each one is a
 * column as tall as the hero that slides down by its own height, with the
 * petal swaying at its head: transform and opacity only. With animations off
 * they are simply not there.
 */
export function OccasionPetals() {
  if (!occasion) return null;
  return (
    <div aria-hidden="true" data-occasion-petals className="pointer-events-none absolute inset-0 overflow-hidden">
      {FALLING.map((petal) => {
        const Shape = petal.leaf ? LeafShape : PetalShape;
        return (
          <div
            key={petal.left}
            // A phone shows fewer of them: the hero is narrow and the text fills it.
            className={`absolute top-0 h-full animate-petal-fall opacity-0 ${petal.wide ? 'hidden sm:block' : ''}`}
            style={{ left: petal.left, animationDuration: `${petal.fall}s`, animationDelay: `${petal.delay}s`, '--petal-show': petal.show }}
          >
            <div className="animate-petal-sway" style={{ animationDuration: `${petal.sway}s`, animationDelay: `${petal.delay}s` }}>
              <Shape className={`${petal.size} ${petal.tone}`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
