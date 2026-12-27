import { Link } from 'react-router';

/**
 * The mark: a bougainvillea-pink bud rising between two leaves.
 * Leaf and bloom are the two things the nursery sells, and the two brand colours.
 * Three plain shapes, so it stays clear at favicon size and in a single colour.
 * `onField` is the light version for the deep green footer.
 */
export function LogoMark({ className = 'size-8', onField = false }) {
  return (
    <svg viewBox="5 4.5 54 54" className={className} aria-hidden="true" focusable="false">
      <path className={onField ? 'fill-field-ink' : 'fill-field'} d="M30.6 55.5C14 55 5.5 42 7.5 22.5 21 25 29.5 36.5 30.6 55.5z" />
      <path className={onField ? 'fill-field-muted' : 'fill-leaf'} d="M33.4 55.5C50 55 58.5 42 56.5 22.5 43 25 34.5 36.5 33.4 55.5z" />
      <path className={onField ? 'fill-accent-soft' : 'fill-accent'} d="M32 7.5C42.5 18.5 43 33 32 47 21 33 21.5 18.5 32 7.5z" />
    </svg>
  );
}

/** Mark and name together: "Leafy" in the brand green, "Paradise" in the brand pink. */
export default function Logo({ onField = false }) {
  return (
    <Link to="/" aria-label="Leafy Paradise, home" className="inline-flex shrink-0 items-center gap-2 rounded-lg">
      <LogoMark className="size-7 sm:size-8" onField={onField} />
      <span className="font-display text-xl leading-none tracking-[-0.01em] sm:text-2xl">
        <span className={onField ? 'text-field-ink' : 'text-field'}>Leafy</span>{' '}
        <span className={onField ? 'text-accent-soft' : 'text-accent'}>Paradise</span>
      </span>
    </Link>
  );
}
