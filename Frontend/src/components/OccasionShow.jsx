import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { X } from 'lucide-react';
import useApi from '../hooks/useApi';
import useDialog from '../hooks/useDialog';
import { useMotionPref } from '../context/MotionContext';
import { useOffers } from '../context/OffersContext';
import ScratchCard from './ScratchCard';
import { CART_ADD_EVENT, PLAY_EVENT, isPreview, markOpeningSeen, occasion, openingSeen } from '../lib/occasions';

// Where a customer is paying or reading an order: the celebration waits for another page.
const BUSY_PAGES = /^\/(checkout|order|orders)(\/|$)/;

// The drawing code is fetched only when there is something to celebrate, so an ordinary day never pays for it.
const loadShow = () => import('../lib/bloomShow');

/** The word is drawn in the display face: wait for it, but not for long. */
function fontReady() {
  const patience = new Promise((resolve) => setTimeout(resolve, 500));
  const face = document.fonts?.load ? document.fonts.load('400 96px Fraunces').catch(() => {}) : Promise.resolve();
  return Promise.race([face, patience]);
}

/** The festive layer of the storefront. On an ordinary day it is nothing at all. */
export default function OccasionShow() {
  if (!occasion) return null;
  return (
    <>
      <Opening />
      <CartPuffs />
    </>
  );
}

/**
 * The opening of an occasion. Night falls over the shop, stems grow and bloom,
 * the lights spell the occasion's word, and then a scratch card flies in with
 * the running offer under its gold. It plays once for each visitor; the
 * greeting on the home page plays it again.
 *
 * A visitor who has asked for less motion is not given the show: the card
 * simply appears, and opens without fireworks.
 */
function Opening() {
  const { reduce } = useMotionPref();
  const { primary, ready } = useOffers();
  const offer = occasion.card ? primary : null;
  const busyPage = BUSY_PAGES.test(useLocation().pathname);
  const titleId = useId();

  // 'intro': the night sky and the word. 'card': the scratch card. 'lift': the night rising. null: nothing on screen.
  const [phase, setPhase] = useState(() => ((isPreview || !openingSeen()) && !reduce && !busyPage ? 'intro' : null));
  const [calm, setCalm] = useState(false); // opened without the show
  const [replayed, setReplayed] = useState(false); // not the first thing the page painted, so the night fades in
  const [greeting, setGreeting] = useState(false);
  const [introOver, setIntroOver] = useState(false);
  const opened = useRef(phase !== null); // one opening by itself per visit

  const canvasRef = useRef(null);
  const wordRef = useRef(null);
  const showRef = useRef(null);
  // What is true right now, for callbacks that are set up once.
  const now = useRef({});
  now.current = { phase, calm, reduce, offer, ready };

  // Fetched while the sky is still busy, so the card arrives with its plants.
  const catalogue = useApi(phase && offer ? '/products' : null, { limit: 100, sort: 'price_asc' });

  const finish = useCallback(() => {
    setPhase(null);
    setCalm(false);
    setGreeting(false);
    setIntroOver(false);
  }, []);

  const begin = useCallback(() => {
    if (now.current.phase) return;
    if (now.current.reduce) {
      // Without the show there is only the card, and only when there is an offer to put under it.
      if (!now.current.offer) return;
      setCalm(true);
      setPhase('card');
    } else {
      setCalm(false);
      setReplayed(true);
      setPhase('intro');
    }
  }, []);

  /** The visitor has had enough: the night lifts and is not shown to them again by itself. */
  const close = useCallback(() => {
    if (!now.current.phase || now.current.phase === 'lift') return;
    markOpeningSeen();
    if (now.current.calm) finish();
    else setPhase('lift');
  }, [finish]);

  // By itself, once: on the first page that is not in the middle of a payment.
  useEffect(() => {
    if (opened.current || busyPage || !(isPreview || !openingSeen())) return;
    if (reduce && !ready) return; // not yet known whether there is an offer to show
    opened.current = true;
    begin();
  }, [busyPage, reduce, ready, offer, begin]);

  // And again whenever it is asked for.
  useEffect(() => {
    window.addEventListener(PLAY_EVENT, begin);
    return () => window.removeEventListener(PLAY_EVENT, begin);
  }, [begin]);

  // The canvas lives from the first star to the last falling petal.
  const live = phase !== null && !calm;
  useEffect(() => {
    if (!live) return undefined;
    let gone = false;
    let show = null;
    Promise.all([loadShow(), fontReady()])
      .then(([{ createBloomShow }]) => {
        if (gone || !canvasRef.current) return;
        show = createBloomShow(canvasRef.current, occasion.palette);
        showRef.current = show;
        show.onIdle = () => {
          if (now.current.phase === 'lift') finish();
        };
        if (now.current.phase === 'lift') {
          finish(); // closed before the first star
        } else if (now.current.phase === 'card') {
          show.sky(); // tapped straight through to the card
        } else {
          const box = wordRef.current.getBoundingClientRect();
          show.intro({
            word: occasion.word,
            box: { cx: box.left + box.width / 2, cy: box.top + box.height / 2, w: box.width, h: box.height },
            onGreeting: () => setGreeting(true),
            onReady: () => setIntroOver(true),
          });
        }
      })
      .catch(() => {
        // The drawing code could not be fetched. The card does not need it; a bare greeting does.
        if (gone) return;
        if (now.current.offer) {
          setCalm(true);
          setPhase('card');
        } else finish();
      });
    return () => {
      gone = true;
      show?.destroy();
      showRef.current = null;
    };
  }, [live, finish]);

  // After the word: the card if an offer is running, otherwise the greeting holds a moment and the night lifts.
  useEffect(() => {
    if (phase !== 'intro' || !introOver) return undefined;
    if (offer) {
      setPhase('card');
      return undefined;
    }
    // While the shop has not said whether an offer is running, wait a little longer for it.
    const wait = setTimeout(
      () => {
        if (now.current.ready) markOpeningSeen();
        setPhase('lift');
      },
      ready ? 1300 : 3500
    );
    return () => clearTimeout(wait);
  }, [phase, introOver, offer, ready]);

  useEffect(() => {
    if (phase !== 'card') return undefined;
    if (!offer) {
      close(); // the offer was switched off while the card was open
      return undefined;
    }
    markOpeningSeen();
    setGreeting(false);
    // The word lets go as the card arrives, and its lights fall around it as petals.
    const drop = setTimeout(() => showRef.current?.releaseWord(), 260);
    return () => clearTimeout(drop);
  }, [phase, offer, close]);

  useEffect(() => {
    if (phase !== 'lift') return undefined;
    setGreeting(false);
    if (!showRef.current) {
      finish();
      return undefined;
    }
    showRef.current.lift();
    // Whatever the canvas does, the layer never outstays the night.
    const limit = setTimeout(finish, 5000);
    return () => clearTimeout(limit);
  }, [phase, finish]);

  const up = phase === 'intro' || phase === 'card';
  const dialogRef = useDialog(up, close, { initialFocus: '[data-open-focus]' });

  if (!phase) return null;

  const line = `transition-[opacity,transform] duration-700 ease-out keep-motion ${greeting ? 'opacity-100' : 'translate-y-3 opacity-0'}`;

  return (
    <div
      ref={dialogRef}
      data-occasion={occasion.id}
      data-phase={phase}
      role={up ? 'dialog' : undefined}
      aria-modal={up ? 'true' : undefined}
      aria-labelledby={phase === 'card' ? titleId : undefined}
      aria-label={phase === 'intro' ? `${occasion.greeting} ${occasion.word}` : undefined}
      aria-hidden={up ? undefined : 'true'}
      className={`fixed inset-0 z-(--z-curtain) ${up ? '' : 'pointer-events-none'}`}
      // A tap during the show means "go on": straight to the card.
      onPointerDown={phase === 'intro' ? () => setIntroOver(true) : undefined}
    >
      <div
        className={`night-garden keep-motion absolute inset-0 transition-opacity duration-700 ease-out ${up ? 'opacity-100' : 'opacity-0'} ${
          up && replayed ? 'animate-night-in' : ''
        }`}
      />

      {/* Read out once, and where focus rests so the first Tab reaches the way out. */}
      <p className="visually-hidden" tabIndex={-1} data-open-focus>
        {occasion.greeting} {occasion.word}. {occasion.wish}.
      </p>

      {!calm && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center">
          <div>
            <p className={`font-display text-[clamp(2.1rem,9.5vw,4.25rem)] leading-[1.05] text-field-ink ${line}`}>{occasion.greeting}</p>
            {/* The space the word is drawn in, in lights, on the canvas above. */}
            <div ref={wordRef} className="mx-auto h-[clamp(6.5rem,31vw,14.5rem)] w-[min(84vw,46rem)]" />
            <p className={`text-lead text-field-muted ${line}`}>{occasion.wish}</p>
          </div>
        </div>
      )}

      {phase === 'card' && offer && (
        <div className="absolute inset-0 overflow-y-auto overscroll-contain">
          <div className="flex min-h-full items-center justify-center px-4 pb-4 pt-14">
            <ScratchCard
              offer={offer}
              card={occasion.card}
              plants={catalogue.data?.products}
              titleId={titleId}
              flyIn={!calm}
              onScratch={(x, y) => showRef.current?.dust(x, y)}
              onReveal={(x, y) => showRef.current?.cheer(x, y)}
              onLeave={close}
            />
          </div>
        </div>
      )}

      {/* Above the card, so gold dust falls from the finger and petals cross in front. It never takes a touch. */}
      {!calm && <canvas ref={canvasRef} aria-hidden="true" className="bloom-tones pointer-events-none absolute inset-0 size-full" />}

      {up && (
        <button
          type="button"
          onClick={close}
          onPointerDown={(event) => event.stopPropagation()}
          aria-label={phase === 'card' ? 'Close the gift card' : 'Skip the greeting'}
          // Its own dark disc, so it stays visible when a tall card on a small phone scrolls up underneath it.
          className="icon-btn absolute right-3 top-3 bg-ink/55 text-field-ink [--color-focus:var(--color-blossom)] hover:bg-ink/80 hover:text-field-ink sm:right-5 sm:top-5"
        >
          <X size={22} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ cart puffs */

const PUFF = { width: 520, height: 460, x: 260, y: 340 };
let puffCount = 0;

/** While an occasion runs, a plant going into the cart throws a few petals from where the button was pressed. */
function CartPuffs() {
  const { reduce } = useMotionPref();
  const [puffs, setPuffs] = useState([]);

  useEffect(() => {
    if (reduce) return undefined;
    let press = null;
    const note = (event) => {
      press = { x: event.clientX, y: event.clientY, at: performance.now() };
    };
    const added = () => {
      // An add that did not start with a press close by in time (a keyboard, a sign-in first) goes without.
      if (!press || performance.now() - press.at > 6000) return;
      puffCount += 1;
      const puff = { id: puffCount, x: press.x, y: press.y };
      setPuffs((list) => [...list.slice(-2), puff]);
    };
    window.addEventListener('pointerdown', note, { capture: true, passive: true });
    window.addEventListener(CART_ADD_EVENT, added);
    return () => {
      window.removeEventListener('pointerdown', note, { capture: true });
      window.removeEventListener(CART_ADD_EVENT, added);
    };
  }, [reduce]);

  return puffs.map((puff) => (
    <Puff key={puff.id} x={puff.x} y={puff.y} onDone={() => setPuffs((list) => list.filter((p) => p.id !== puff.id))} />
  ));
}

function Puff({ x, y, onDone }) {
  const ref = useRef(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let gone = false;
    let show = null;
    loadShow()
      .then(({ createBloomShow }) => {
        if (gone || !ref.current) return;
        show = createBloomShow(ref.current, occasion.palette);
        show.onIdle = () => done.current();
        show.puff(PUFF.x, PUFF.y, { power: 0.8 });
      })
      .catch(() => done.current());
    return () => {
      gone = true;
      show?.destroy();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-cart-puff
      className="bloom-tones pointer-events-none fixed z-(--z-toast)"
      style={{ left: x - PUFF.x, top: y - PUFF.y, width: PUFF.width, height: PUFF.height }}
    />
  );
}
