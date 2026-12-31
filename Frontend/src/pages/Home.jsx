import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { BadgePercent, Droplets, Sun, Truck } from 'lucide-react';
import useApi from '../hooks/useApi';
import useMediaQuery from '../hooks/useMediaQuery';
import useTitle from '../hooks/useTitle';
import { useCatalog } from '../context/CatalogContext';
import { useMotionPref } from '../context/MotionContext';
import Tilt from '../components/Tilt';
import Drift from '../components/Drift';
import PlantImage from '../components/PlantImage';
import ProductGrid from '../components/ProductGrid';
import Reassurance from '../components/Reassurance';
import OfferBand from '../components/OfferBand';
import { OccasionPetals, OccasionPill } from '../components/OccasionGreeting';
import OrderingSteps from '../components/OrderingSteps';
import ContactSection from '../components/ContactSection';
import WhatsAppIcon from '../components/WhatsAppIcon';
import { LeafShape, PetalShape, SprigShape } from '../components/Botanicals';
import { ErrorState } from '../components/StateBlocks';
import { plural, rupees } from '../lib/format';
import { site, whatsappLink } from '../lib/site';

const EASE = [0.16, 1, 0.3, 1];
// Follows the scroll closely and settles without bouncing.
const GLIDE = { stiffness: 110, damping: 26, mass: 0.4 };

export default function Home() {
  useTitle('');
  const featured = useApi('/products', { featured: 'true', limit: 8 });
  const everything = useApi('/products', { limit: 100, sort: 'price_asc' });
  const plants = everything.data?.products || [];
  const bestDiscount = plants.reduce((max, p) => Math.max(max, p.discount_percent), 0);

  return (
    <>
      <Hero featured={featured.data?.products || []} loading={featured.loading} />
      <OfferBand plants={featured.data?.products || []} />
      <ShopByNeed plants={plants} />
      <CategoryExplorer />
      <Featured state={featured} />
      <StoryBand bestDiscount={bestDiscount} plantCount={everything.data?.pagination.total || 0} />
      <OrderingSteps />
      <ContactSection />
    </>
  );
}

/* ------------------------------------------------------------------ Hero */

const SHOWCASE = ['monstera-deliciosa', 'bougainvillea-pink-pixie', 'mogra-arabian-jasmine'];

function pickShowcase(featured) {
  const wanted = SHOWCASE.map((slug) => featured.find((p) => p.slug === slug)).filter(Boolean);
  const rest = featured.filter((p) => !wanted.includes(p));
  return [...wanted, ...rest].slice(0, 3);
}

function Hero({ featured, loading }) {
  const ref = useRef(null);
  const { reduce } = useMotionPref();
  const { categories } = useCatalog();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const progress = useSpring(scrollYProgress, GLIDE);

  // Each layer travels a different distance as the hero scrolls away: that is the depth.
  const depth = (distance) => [0, reduce ? 0 : distance];
  const yFront = useTransform(progress, [0, 1], depth(-40));
  const yBackLeft = useTransform(progress, [0, 1], depth(-120));
  const yBackRight = useTransform(progress, [0, 1], depth(-190));
  const yArch = useTransform(progress, [0, 1], depth(50));
  const yLeafFar = useTransform(progress, [0, 1], depth(110));
  const yLeafNear = useTransform(progress, [0, 1], depth(-280));
  const yPetals = useTransform(progress, [0, 1], depth(-210));
  const turn = useTransform(progress, [0, 1], depth(34));
  const turnBack = useTransform(progress, [0, 1], depth(-46));

  const [front, backLeft, backRight] = pickShowcase(featured);

  return (
    <section ref={ref} className="relative">
      <div className="hero relative overflow-hidden">
      <div className="shell grid grid-cols-1 items-center gap-10 pb-16 pt-10 lg:grid-cols-12 lg:gap-8 lg:pb-20 lg:pt-6">
        <motion.div
          className="relative z-(--z-raised) lg:col-span-6"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE }}
        >
          {/* On an occasion, its greeting sits above the headline and opens the celebration again. */}
          <OccasionPill />
          <h1 className="max-w-[12ch] text-display">{site.tagline}</h1>
          <p className="mt-6 max-w-[42ch] text-lead text-ink-2">
            Nursery-grown plants priced below retail MRP, packed safely and delivered across India.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/plants" className="btn btn-primary">
              Shop all plants
            </Link>
            <a
              className="btn btn-quiet"
              href={whatsappLink(`Hi ${site.name}, I would like to order some plants.`)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <WhatsAppIcon size={18} />
              Order on WhatsApp
            </a>
          </div>
          {categories.length > 0 && (
            <ul className="mt-8 flex flex-wrap gap-2" aria-label="Shop by category">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link to={`/category/${cat.slug}`} className="chip">
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </motion.div>

        <div className="relative mx-auto h-116 w-full max-w-md sm:h-128 lg:col-span-6 lg:h-140 lg:max-w-none">
          {/* A blossom-pink arch gives the plants a doorway to stand in. */}
          <motion.div
            aria-hidden="true"
            style={{ y: yArch }}
            className="absolute inset-x-8 -bottom-24 top-6 rounded-t-full bg-blossom sm:inset-x-12 lg:inset-x-24"
          />

          <motion.div aria-hidden="true" style={{ y: yLeafFar, rotate: turn }} className="absolute -left-12 top-0 w-32 text-leaf/25 lg:-left-16 lg:w-44">
            <SprigShape className="-rotate-28" />
          </motion.div>

          {/* While the catalogue loads, empty frames stand where the photos will be, so nothing jumps. */}
          {(backLeft || loading) && (
            <motion.div style={{ y: yBackLeft }} className="absolute left-0 top-12 w-36 sm:w-44 lg:left-2 lg:top-16 lg:w-52">
              {backLeft ? <ShowcasePhoto plant={backLeft} tilt="-rotate-8" /> : <ShowcaseFrame tilt="-rotate-8" />}
            </motion.div>
          )}
          {(backRight || loading) && (
            <motion.div style={{ y: yBackRight }} className="absolute right-0 top-0 w-32 sm:w-40 lg:right-2 lg:top-2 lg:w-48">
              {backRight ? <ShowcasePhoto plant={backRight} tilt="rotate-6" /> : <ShowcaseFrame tilt="rotate-6" />}
            </motion.div>
          )}

          <motion.div
            style={{ y: yFront }}
            className="absolute bottom-0 left-1/2 w-60 -translate-x-1/2 sm:w-64 lg:w-76"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.1, ease: EASE }}
          >
            {front ? <ShowcaseCard plant={front} /> : loading ? <ShowcaseFrame tall /> : null}
          </motion.div>

          <motion.div aria-hidden="true" style={{ y: yLeafNear, rotate: turnBack }} className="absolute -right-5 bottom-12 w-20 text-leaf lg:-right-2 lg:w-28">
            <LeafShape className="rotate-28" />
          </motion.div>
          <motion.div aria-hidden="true" style={{ y: yPetals, rotate: turn }} className="absolute bottom-24 left-4 w-6 text-accent lg:left-14 lg:w-7">
            <PetalShape className="-rotate-28" />
          </motion.div>
          <motion.div aria-hidden="true" style={{ y: yLeafNear, rotate: turn }} className="absolute left-28 top-2 w-5 text-accent lg:left-60">
            <PetalShape className="rotate-45" />
          </motion.div>
          <motion.div aria-hidden="true" style={{ y: yPetals, rotate: turnBack }} className="absolute right-6 top-60 w-6 text-accent/60 lg:right-12 lg:top-72">
            <PetalShape className="rotate-38" />
          </motion.div>
        </div>
      </div>
      {/* After the photographs and before the headline in depth: petals fall in front of one and behind the other. */}
      <OccasionPetals />
      </div>
      <Reassurance />
    </section>
  );
}

/** The empty print a photo will land in. */
function ShowcaseFrame({ tilt = '', tall = false }) {
  return (
    <div className={`rounded-card border-4 border-surface bg-surface shadow-float ${tilt}`} aria-hidden="true">
      <div className={`skeleton ${tall ? 'aspect-3/4' : 'aspect-4/5'}`} />
    </div>
  );
}

function ShowcasePhoto({ plant, tilt }) {
  return (
    <Link
      to={`/plant/${plant.slug}`}
      aria-label={plant.name}
      className={`block rounded-card border-4 border-surface bg-surface shadow-float ${tilt}`}
    >
      <PlantImage src={plant.image_url} alt="" widths={[240, 420]} sizes="208px" className="aspect-4/5 rounded-inner" />
    </Link>
  );
}

/** The signature: a real plant with its MRP struck beside the Leafy Paradise price. */
function ShowcaseCard({ plant }) {
  return (
    <Tilt glow="pink" max={8}>
      <Link to={`/plant/${plant.slug}`} className="card block p-2 shadow-float">
        <PlantImage
          src={plant.image_url}
          alt={`${plant.name} in a pot`}
          widths={[420, 640]}
          sizes="304px"
          priority
          className="aspect-4/5 rounded-inner"
        />
        <div className="px-2 pb-2 pt-3">
          <p className="truncate font-display text-xl leading-tight text-field">{plant.name}</p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="flex items-baseline gap-2">
              <span className="price text-2xl">{rupees(plant.selling_price)}</span>
              <span className="mrp text-sm">
                <span className="visually-hidden">Retail MRP </span>
                {rupees(plant.retail_price)}
              </span>
            </p>
            {plant.discount_percent > 0 && <span className="pill-off">{plant.discount_percent}% off</span>}
          </div>
        </div>
      </Link>
    </Tilt>
  );
}

/* ----------------------------------------------------------- Shop by need */

const NEEDS = [
  { key: 'easy', title: 'Easy for beginners', to: '/plants?difficulty=Easy', match: (p) => p.care.difficulty === 'Easy', pick: 'last' },
  { key: 'budget', title: 'Under ₹299', to: '/plants?max_price=299', match: (p) => p.selling_price <= 299, pick: 'first' },
  { key: 'air', title: 'Air purifying', sub: 'air-purifying' },
  { key: 'low', title: 'Happy in low light', sub: 'low-light-foliage' },
  { key: 'fragrant', title: 'Fragrant and climbing', sub: 'fragrant-climbers' },
  { key: 'sacred', title: 'For the puja corner', sub: 'sacred-herbal' },
];

/** Shortcuts for people who know what they need, not which plant they want. */
function ShopByNeed({ plants }) {
  const { bySlug } = useCatalog();
  if (plants.length === 0) return null;

  const used = new Set();
  const tiles = NEEDS.map((need) => {
    let matches;
    let to = need.to;
    if (need.sub) {
      const sub = bySlug.get(need.sub);
      if (!sub?.parent) return null;
      matches = plants.filter((p) => p.subcategory?.slug === need.sub);
      to = `/category/${sub.parent.slug}/${sub.slug}`;
    } else {
      matches = plants.filter(need.match);
    }
    if (matches.length === 0) return null;
    // Show a different plant on every tile.
    const ordered = need.pick === 'last' ? [...matches].reverse() : matches;
    const cover = ordered.find((p) => !used.has(p.id)) || ordered[0];
    used.add(cover.id);
    return { ...need, to, count: matches.length, cover };
  }).filter(Boolean);

  if (tiles.length < 3) return null;

  return (
    <section className="relative overflow-x-clip py-20 lg:py-28" aria-labelledby="need-title">
      <Drift className="-left-12 top-2 w-24 text-leaf/20 lg:w-32" distance={130} turn={30} sway={10}>
        <LeafShape className="rotate-38" />
      </Drift>
      <Drift className="right-6 top-24 w-6 text-accent/70 lg:right-24" distance={180} turn={60}>
        <PetalShape />
      </Drift>

      <div className="shell relative">
        <h2 id="need-title" className="max-w-[20ch] text-section">
          Start with what you need
        </h2>
        <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {tiles.map((tile) => (
            <li key={tile.key} className="min-w-0">
              <Link
                to={tile.to}
                className="card flex h-full flex-col items-start gap-3 p-3 shadow-soft transition-[border-color,box-shadow] duration-200 ease-out hover:border-leaf hover:shadow-glow-leaf sm:flex-row sm:items-center sm:gap-4 sm:p-4"
              >
                <PlantImage
                  src={tile.cover.image_url}
                  alt=""
                  widths={[160, 240]}
                  sizes="88px"
                  className="size-16 shrink-0 rounded-full sm:size-22"
                />
                <span className="min-w-0">
                  <span className="block font-display text-xl leading-tight text-field">{tile.title}</span>
                  <span className="tabular mt-1 block text-sm text-muted">{plural(tile.count, 'plant')}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ----------------------------------------------------- Category explorer */

function CategoryExplorer() {
  const { categories, loading, error, reload } = useCatalog();
  const [activeSlug, setActiveSlug] = useState(null);
  const [subSlug, setSubSlug] = useState(null);
  const active = categories.find((c) => c.slug === activeSlug) || categories[0];
  const sub = active?.subcategories.find((s) => s.slug === subSlug) || null;

  const { data, loading: loadingPlants } = useApi(
    active ? '/products' : null,
    active ? { category: active.slug, ...(sub ? { subcategory: sub.slug } : {}), limit: 4 } : undefined
  );

  // Keep the previous plants on screen while the next set loads, so the grid never collapses.
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (data) setShown(data.products);
  }, [data]);

  if (error) {
    return (
      <section className="shell py-20">
        <ErrorState message={error} onRetry={reload} />
      </section>
    );
  }

  const total = sub ? sub.plant_count : active?.plant_count || 0;
  const allHref = active ? `/category/${active.slug}${sub ? `/${sub.slug}` : ''}` : '/plants';

  return (
    <section className="relative overflow-x-clip border-t border-rule py-20 lg:py-28" aria-labelledby="explore-title">
      <Drift className="-right-10 top-16 w-28 text-leaf/20 lg:w-40" distance={150} turn={24} sway={12}>
        <SprigShape className="rotate-28" />
      </Drift>
      <Drift className="left-3 top-1/2 w-5 text-accent/70 lg:left-10" distance={220} turn={80}>
        <PetalShape />
      </Drift>

      <div className="shell relative">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <h2 id="explore-title" className="max-w-[18ch] text-section">
            Five corners of the nursery
          </h2>
          <p className="max-w-[40ch] text-lead text-ink-2">Pick a corner to see what grows there.</p>
        </div>

        <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-5">
          {(loading ? Array.from({ length: 5 }) : categories).map((cat, i) =>
            cat ? (
              <li key={cat.id} className="min-w-0 last:col-span-2 md:last:col-span-1">
                <CategoryTile
                  category={cat}
                  active={cat.slug === active?.slug}
                  glow={i % 2 === 0 ? 'leaf' : 'pink'}
                  wide={i === categories.length - 1}
                  onSelect={() => {
                    setActiveSlug(cat.slug);
                    setSubSlug(null);
                  }}
                />
              </li>
            ) : (
              <li key={i} className="skeleton aspect-4/5 rounded-card" aria-hidden="true" />
            )
          )}
        </ul>

        {active && (
          <div className="mt-10 border-t border-rule pt-10">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="max-w-xl">
                <h3 className="text-title">{active.name}</h3>
                <p className="mt-2 text-ink-2">{active.description}</p>
              </div>
              <ul className="flex flex-wrap gap-2" aria-label={`${active.name} subcategories`}>
                <li>
                  <button type="button" className="chip" aria-pressed={!sub} onClick={() => setSubSlug(null)}>
                    All
                  </button>
                </li>
                {active.subcategories.map((s) => (
                  <li key={s.id}>
                    <button type="button" className="chip" aria-pressed={sub?.slug === s.slug} onClick={() => setSubSlug(s.slug)}>
                      {s.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8">
              {shown && shown.length === 0 && !loadingPlants ? (
                <p className="py-10 text-ink-2">No plants here yet. New stock is added through the season.</p>
              ) : (
                <ProductGrid products={shown} loading={loadingPlants} skeletons={4} />
              )}
            </div>

            <p className="mt-8">
              <Link to={allHref} className="link-quiet">
                See all {plural(total, 'plant')} in {sub ? sub.name : active.name}
              </Link>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function CategoryTile({ category, active, glow, wide, onSelect }) {
  return (
    <Tilt glow={glow}>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={active}
        className={`relative block w-full overflow-hidden rounded-card text-left outline-offset-4 transition-shadow duration-200 ${
          wide ? 'aspect-2/1 md:aspect-4/5' : 'aspect-4/5'
        } ${active ? 'ring-2 ring-leaf ring-offset-4 ring-offset-paper' : ''}`}
      >
        <PlantImage
          src={category.image_url}
          alt=""
          widths={[320, 480]}
          sizes="(min-width: 64rem) 18vw, 45vw"
          className="absolute inset-0 size-full"
        />
        <span className="absolute inset-0 bg-linear-to-t from-ink/85 via-ink/25 to-transparent" aria-hidden="true" />
        <span className="absolute inset-x-0 bottom-0 p-4">
          <span className="block font-display text-xl leading-tight text-field-ink lg:text-2xl">{category.name}</span>
          <span className="mt-1 block text-sm text-field-muted">{plural(category.plant_count, 'plant')}</span>
        </span>
      </button>
    </Tilt>
  );
}

/* --------------------------------------------------------------- Featured */

function Featured({ state }) {
  const products = state.data?.products;
  const count = products?.length || 0;

  return (
    <section className="relative overflow-x-clip border-y border-rule bg-paper-2 py-20 lg:py-28" aria-labelledby="featured-title">
      <Drift className="-left-6 bottom-24 w-24 text-leaf/20 lg:w-32" distance={160} turn={34} sway={14}>
        <LeafShape className="-rotate-38" />
      </Drift>
      <Drift className="right-4 top-16 w-6 text-accent/70 lg:right-16" distance={200} turn={70}>
        <PetalShape className="rotate-28" />
      </Drift>

      <div className="shell relative">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <h2 id="featured-title" className="max-w-[20ch] text-section">
            {count > 0 ? `${count} nursery favourites, all below MRP` : 'Nursery favourites, all below MRP'}
          </h2>
          <Link to="/plants" className="link-quiet">
            Browse every plant
          </Link>
        </div>
        <div className="mt-10">
          {state.error ? (
            <ErrorState message={state.error.message} onRetry={state.retry} />
          ) : (
            <ProductGrid products={products} loading={state.loading} skeletons={8} />
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- Story band */

function useStory(bestDiscount, plantCount) {
  return [
    {
      icon: BadgePercent,
      figure: bestDiscount > 0 ? `${bestDiscount}%` : null,
      title: bestDiscount > 0 ? 'Up to that much below retail MRP' : 'Priced below retail MRP',
      text: 'The MRP sits struck through beside our price on every plant.',
    },
    {
      icon: Truck,
      title: `Dispatched next day by ${site.courier.name}`,
      text: 'Packed at the nursery, with a tracking ID sent on WhatsApp.',
    },
    {
      icon: WhatsAppIcon,
      title: 'Confirmed by a person on WhatsApp',
      text: `${site.owner.split(' ')[0]} confirms your order, sends the payment QR code and dispatches.`,
    },
    {
      icon: Sun,
      secondIcon: Droplets,
      title: 'A care guide with every plant',
      text: plantCount > 0
        ? `Sunlight, water and difficulty, listed for all ${plantCount} plants.`
        : 'Sunlight, water and difficulty, listed for each plant.',
    },
  ];
}

function StoryBand({ bestDiscount, plantCount }) {
  const story = useStory(bestDiscount, plantCount);
  const { reduce } = useMotionPref();
  const wide = useMediaQuery('(min-width: 64rem)');
  return wide && !reduce ? <StoryPinned story={story} /> : <StoryStacked story={story} />;
}

/** Desktop: the band pins and its panels glide in from the right as you scroll. */
function StoryPinned({ story }) {
  const sectionRef = useRef(null);
  const viewportRef = useRef(null);
  const trackRef = useRef(null);
  const [distance, setDistance] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      if (!trackRef.current || !viewportRef.current) return;
      setDistance(Math.max(0, trackRef.current.scrollWidth - viewportRef.current.clientWidth));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewportRef.current);
    observer.observe(trackRef.current);
    return () => observer.disconnect();
  }, [story.length]);

  // Progress runs exactly while the pane is stuck under the nav.
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start 72px', 'end end'] });
  const x = useTransform(scrollYProgress, [0, 1], [0, -distance]);
  const leafY = useTransform(scrollYProgress, [0, 1], [60, -160]);
  const leafTurn = useTransform(scrollYProgress, [0, 1], [-20, 40]);

  return (
    <section
      ref={sectionRef}
      className="on-field relative"
      style={{ height: `calc(100svh - var(--nav-h) + ${Math.round(distance * 1.6)}px)` }}
      aria-labelledby="story-title"
    >
      <div className="story-pin sticky flex flex-col justify-center overflow-hidden">
        <motion.div aria-hidden="true" style={{ y: leafY, rotate: leafTurn }} className="pointer-events-none absolute -right-10 bottom-0 w-56 text-field-2">
          <SprigShape />
        </motion.div>

        <div className="shell relative">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h2 id="story-title" className="text-section">
              Why Leafy Paradise
            </h2>
            <p className="max-w-[36ch] text-lead text-field-muted">Four things you get with every order.</p>
          </div>

          <div ref={viewportRef} className="story-viewport mt-14">
            <motion.ol ref={trackRef} style={{ x }} className="flex w-max gap-8 pr-28">
              {story.map((item, i) => (
                <StoryPanel key={item.title} item={item} index={i} count={story.length} progress={scrollYProgress} />
              ))}
            </motion.ol>
          </div>

          <div className="mt-16 h-px bg-field-ink/20" aria-hidden="true">
            <motion.div style={{ scaleX: scrollYProgress }} className="h-px origin-left bg-blossom" />
          </div>
        </div>
      </div>
    </section>
  );
}

function StoryPanel({ item, index, count, progress }) {
  // Each panel settles upward and brightens as its turn arrives.
  const start = Math.max(0, (index - 1) / count);
  const end = Math.min(1, (index + 0.4) / count);
  const y = useTransform(progress, [start, end], [index === 0 ? 0 : 56, 0]);
  const opacity = useTransform(progress, [start, end], [index === 0 ? 1 : 0.35, 1]);

  return (
    <motion.li style={{ y, opacity }} className="w-112 shrink-0 border-l border-field-ink/20 pl-8">
      <StoryContent item={item} />
    </motion.li>
  );
}

/** Phones and reduced motion: the same four panels, stacked, each sliding in once. */
function StoryStacked({ story }) {
  return (
    <section className="on-field relative overflow-hidden py-20 lg:py-28" aria-labelledby="story-title">
      <Drift className="-right-12 top-10 w-40 text-field-2 lg:w-56" distance={140} turn={22}>
        <SprigShape />
      </Drift>
      <div className="shell relative">
        <h2 id="story-title" className="text-section">
          Why Leafy Paradise
        </h2>
        <p className="mt-4 max-w-[36ch] text-lead text-field-muted">Four things you get with every order.</p>
        <ol className="mt-12 grid grid-cols-1 gap-x-10 gap-y-12 sm:grid-cols-2">
          {story.map((item, i) => (
            <motion.li
              key={item.title}
              className="border-l border-field-ink/20 pl-6"
              initial={{ opacity: 0, x: i % 2 === 0 ? -24 : 24, y: 16 }}
              whileInView={{ opacity: 1, x: 0, y: 0 }}
              viewport={{ once: true, margin: '0px 0px -12% 0px' }}
              transition={{ duration: 0.5, ease: EASE }}
            >
              <StoryContent item={item} />
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function StoryContent({ item }) {
  const Icon = item.icon;
  const Second = item.secondIcon;
  return (
    <>
      {item.figure ? (
        <p className="tabular font-display text-display leading-none text-blossom">{item.figure}</p>
      ) : (
        <p className="flex h-20 items-end gap-3 text-blossom">
          <Icon size={44} strokeWidth={1.5} aria-hidden="true" />
          {Second && <Second size={44} strokeWidth={1.5} aria-hidden="true" />}
        </p>
      )}
      <h3 className="mt-6 max-w-[16ch] text-3xl leading-tight lg:text-4xl">{item.title}</h3>
      <p className="mt-4 max-w-[34ch] text-field-muted lg:text-lg">{item.text}</p>
    </>
  );
}
