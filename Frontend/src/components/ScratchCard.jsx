import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Gift, Pointer } from 'lucide-react';
import PlantImage from './PlantImage';
import { LogoMark } from './Logo';
import { rupees } from '../lib/format';

const BRUSH = 23; // half the width of a scratch, about a fingertip
const ENOUGH = 0.33; // this much of the gold gone and the rest lifts by itself

/** "Buy 3 plants, get 1 surprise plant free", from the offer the admin has switched on. */
function offerLine(offer) {
  const gift = /free/i.test(offer.gift_label) ? offer.gift_label : `${offer.gift_label} free`;
  return `Buy ${offer.min_plants} ${offer.min_plants === 1 ? 'plant' : 'plants'}, get ${gift}`;
}

/** Three plants that can be ordered today, a different three each time the card opens. */
function pickPlants(plants, upTo) {
  const ready = plants.filter((p) => p.in_stock);
  const within = upTo > 0 ? ready.filter((p) => p.selling_price <= upTo) : ready;
  const pool = within.length >= 3 ? within : ready;
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const picks = shuffled.slice(0, 3);
  return { picks, capped: upTo > 0 && picks.length > 0 && picks.every((p) => p.selling_price <= upTo) };
}

/**
 * The gift card of an occasion. Its prize is hidden under gold foil that the
 * visitor rubs away with a finger or the mouse; "Open it for me" does the same
 * for anyone who would rather not, or cannot. What is underneath is the offer
 * that is running in the shop, with three plants to begin with (`plants` is
 * the catalogue, which the caller loads ahead of time so the card arrives whole).
 *
 * `onScratch(x, y)` and `onReveal(x, y)` report where on the screen things are
 * happening, so the celebration around the card can answer. `onLeave` closes
 * the card; a link to a plant or to the catalogue calls it on the way out.
 */
export default function ScratchCard({ offer, card, plants, titleId, flyIn, onScratch, onReveal, onLeave }) {
  const foilRef = useRef(null);
  const actionRef = useRef(null);
  const [touched, setTouched] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const { picks, capped } = useMemo(() => pickPlants(plants || [], card.picksUpTo || 0), [plants, card.picksUpTo]);

  // Latest callbacks for the pointer handlers, which are attached once.
  const live = useRef({});
  live.current = { onScratch, onReveal, revealed };

  function reveal() {
    if (live.current.revealed) return;
    setRevealed(true);
    const box = foilRef.current?.getBoundingClientRect();
    if (box) live.current.onReveal?.(box.left + box.width / 2, box.top + box.height / 2);
  }
  const revealRef = useRef(reveal);
  revealRef.current = reveal;

  // Once the gift is open, the button is the next thing a keyboard reaches, and on a short screen it is brought into view.
  useEffect(() => {
    if (revealed) actionRef.current?.focus();
  }, [revealed]);

  useEffect(() => {
    const canvas = foilRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    // How much is gone is counted on a coarse grid, which is cheaper than reading the pixels back.
    const cols = 16;
    let width = 0;
    let height = 0;
    let rows = 0;
    let cleared = new Uint8Array(0);
    let gone = 0;
    let begun = false;
    let drawing = false;
    let last = null;
    let lastDust = 0;

    function lay() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      rows = Math.max(8, Math.round((cols * height) / width));
      cleared = new Uint8Array(cols * rows);
      gone = 0;
      paintFoil(canvas, ctx, width, height, card.cover);
    }
    lay();
    // The card grows when its plants arrive. Untouched foil is simply laid again at the new size.
    const watcher = new ResizeObserver(() => {
      if (!begun && (canvas.clientWidth !== width || canvas.clientHeight !== height)) lay();
    });
    watcher.observe(canvas);

    // A point on the screen, in the foil's own measure (the card may be drawn a little larger or smaller than it is laid out).
    const place = (event) => {
      const box = canvas.getBoundingClientRect();
      return { x: ((event.clientX - box.left) / box.width) * width, y: ((event.clientY - box.top) / box.height) * height };
    };
    function rub(from, to) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = BRUSH * 2;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();

      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (BRUSH / 2)));
      for (let s = 0; s <= steps; s += 1) {
        const x = from.x + ((to.x - from.x) * s) / steps;
        const y = from.y + ((to.y - from.y) * s) / steps;
        const c0 = Math.max(0, Math.floor(((x - BRUSH) / width) * cols));
        const c1 = Math.min(cols - 1, Math.floor(((x + BRUSH) / width) * cols));
        const r0 = Math.max(0, Math.floor(((y - BRUSH) / height) * rows));
        const r1 = Math.min(rows - 1, Math.floor(((y + BRUSH) / height) * rows));
        for (let r = r0; r <= r1; r += 1) {
          for (let c = c0; c <= c1; c += 1) {
            const cx = ((c + 0.5) / cols) * width;
            const cy = ((r + 0.5) / rows) * height;
            if (!cleared[r * cols + c] && Math.hypot(cx - x, cy - y) <= BRUSH) {
              cleared[r * cols + c] = 1;
              gone += 1;
            }
          }
        }
      }
      if (gone / cleared.length >= ENOUGH) revealRef.current();
    }

    const down = (event) => {
      if (live.current.revealed) return;
      event.preventDefault();
      canvas.setPointerCapture?.(event.pointerId);
      drawing = true;
      begun = true;
      last = place(event);
      setTouched(true);
      rub(last, last);
    };
    const move = (event) => {
      if (!drawing || live.current.revealed) return;
      const now = place(event);
      rub(last, now);
      last = now;
      if (event.timeStamp - lastDust > 45) {
        lastDust = event.timeStamp;
        live.current.onScratch?.(event.clientX, event.clientY);
      }
    };
    const up = () => {
      drawing = false;
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    return () => {
      watcher.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
    };
  }, [card.cover]);

  return (
    <div className={`w-full max-w-[23.5rem] ${flyIn ? 'animate-card-in' : ''}`} data-scratch-card data-revealed={revealed ? '' : undefined}>
      {/* Until it is touched the card hovers a little, the way something held out to you does. */}
      <div className={`card overflow-hidden shadow-float ${flyIn && !touched && !revealed ? 'animate-card-float' : ''}`}>
        <div className="flex items-center gap-3 bg-blossom px-4 py-3 sm:px-5">
          <LogoMark className="size-9 shrink-0" />
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-xl leading-tight text-field">
              {card.title}
            </h2>
            <p className="text-sm text-ink-2">{card.line}</p>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="relative overflow-hidden rounded-inner bg-mint">
            {/* The prize. It is in the page from the start, but out of reach until the gold is gone. */}
            <div className="flex min-h-72 flex-col items-center justify-center px-3 py-4 text-center" inert={!revealed} aria-hidden={!revealed}>
              <span className="grid size-10 place-items-center rounded-full bg-accent text-accent-ink shadow-glow-pink">
                <Gift size={20} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <p className="mt-3 max-w-[15ch] font-display text-[1.75rem] leading-[1.1] text-field">{offerLine(offer)}</p>
              <p className="mt-2 max-w-[30ch] text-sm text-ink-2">
                Add any {offer.min_plants} {offer.min_plants === 1 ? 'plant' : 'plants'} to your cart and your gift comes with the order.
              </p>

              {picks.length > 0 && (
                <>
                  <p className="mt-3 text-[0.8125rem] font-semibold text-ink-2">
                    {capped ? `In stock now, ${rupees(card.picksUpTo)} or less` : 'In stock now'}
                  </p>
                  {/* Three equal columns that narrow with the card, so they fit the smallest phone. */}
                  <ul className="mt-2 grid w-full max-w-76 grid-cols-3 gap-1">
                    {picks.map((plant) => (
                      <li key={plant.id} className="min-w-0">
                        <Link
                          to={`/plant/${plant.slug}`}
                          onClick={onLeave}
                          className="block rounded-field p-1 transition-colors duration-200 ease-out hover:bg-surface"
                        >
                          <PlantImage
                            src={plant.image_url}
                            alt=""
                            widths={[120, 180]}
                            sizes="56px"
                            priority
                            className="mx-auto size-14 rounded-full border-2 border-surface shadow-soft"
                          />
                          <span className="mt-1.5 block truncate text-[0.8125rem] font-semibold leading-tight text-ink">{plant.name}</span>
                          <span className="price block text-sm">{rupees(plant.selling_price)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <canvas
              ref={foilRef}
              aria-hidden="true"
              data-foil
              className={`bloom-tones absolute inset-0 size-full touch-none select-none transition-[opacity,transform] duration-500 ease-out ${
                revealed ? 'pointer-events-none scale-105 opacity-0' : 'cursor-pointer'
              }`}
            />
            {!touched && !revealed && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[22%] flex justify-center text-field-2">
                <Pointer size={34} strokeWidth={1.75} className={flyIn ? 'animate-scratch-hint' : ''} />
              </span>
            )}
          </div>

          {revealed ? (
            <div className="mt-4 text-center">
              <Link ref={actionRef} to="/plants" onClick={onLeave} className="btn btn-primary w-full">
                {card.action}
              </Link>
              <button type="button" className="link-quiet mt-1 inline-flex min-h-11 items-center px-3 text-sm" onClick={onLeave}>
                Maybe later
              </button>
            </div>
          ) : (
            <div className="mt-4 text-center">
              <p className="flex min-h-12 items-center justify-center font-semibold text-field">Scratch the gold to see what is inside</p>
              <button type="button" className="link-quiet mt-1 inline-flex min-h-11 items-center px-3 text-sm" onClick={reveal}>
                Or open it for me
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** A four-pointed star centred on (x, y). */
function star(ctx, x, y, r) {
  const waist = r * 0.22;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const reach = i % 2 === 0 ? r : waist;
    ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
  }
  ctx.closePath();
  ctx.fill();
}

/** The foil: brand gold with bands of sheen, a scatter of stars and the invitation written across it. */
function paintFoil(canvas, ctx, width, height, words) {
  const css = getComputedStyle(canvas);
  const tone = (name) => css.getPropertyValue(`--bloom-${name}`).trim();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const metal = ctx.createLinearGradient(0, 0, width, height);
  metal.addColorStop(0, tone('gold'));
  metal.addColorStop(0.5, tone('gold-deep'));
  metal.addColorStop(1, tone('gold'));
  ctx.fillStyle = metal;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = tone('cream');
  ctx.globalAlpha = 0.2;
  for (let x = -height; x < width; x += 58) {
    ctx.beginPath();
    ctx.moveTo(x, height);
    ctx.lineTo(x + 20, height);
    ctx.lineTo(x + 20 + height * 0.55, 0);
    ctx.lineTo(x + height * 0.55, 0);
    ctx.closePath();
    ctx.fill();
  }

  // The same scatter every time: placed by arithmetic, not by chance, so the card never redraws differently.
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 16; i += 1) {
    const x = ((i * 0.618 + 0.11) % 1) * width;
    const y = ((i * 0.377 + 0.07) % 1) * height;
    if (Math.abs(y - height * 0.42) < 34 && Math.abs(x - width / 2) < width * 0.36) continue; // keep the words clear
    star(ctx, x, y, 4 + (i % 4) * 2.2);
  }

  ctx.globalAlpha = 1;
  ctx.fillStyle = tone('night');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 ${Math.round(Math.min(40, width * 0.115))}px Fraunces, Georgia, serif`;
  ctx.fillText(words, width / 2, height * 0.42);
}
