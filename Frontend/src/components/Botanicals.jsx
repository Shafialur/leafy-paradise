/** Leaf and petal silhouettes for the hero. Decorative, so hidden from assistive tech. */

export function LeafShape({ className = '' }) {
  return (
    <svg viewBox="0 0 100 140" className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M50 4C18 34 6 78 50 136C94 78 82 34 50 4Z" />
      <path
        className="stroke-paper/40"
        fill="none"
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M50 16V126M50 46L31 32M50 46L69 32M50 70L25 54M50 70L75 54M50 94L29 80M50 94L71 80"
      />
    </svg>
  );
}

export function PetalShape({ className = '' }) {
  return (
    <svg viewBox="0 0 60 90" className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M30 2C52 26 56 58 30 88C4 58 8 26 30 2Z" />
    </svg>
  );
}

/** A stem with paired leaves. */
export function SprigShape({ className = '' }) {
  return (
    <svg viewBox="0 0 120 200" className={className} aria-hidden="true" focusable="false">
      <path d="M60 196C57 140 63 76 60 20" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path
        fill="currentColor"
        d="M60 160C38 158 22 144 18 124C40 124 56 138 60 160ZM60 160C82 158 98 144 102 124C80 124 64 138 60 160ZM60 116C42 114 29 102 26 86C44 86 57 98 60 116ZM60 116C78 114 91 102 94 86C76 86 63 98 60 116ZM60 76C46 74 36 64 34 52C48 52 58 62 60 76ZM60 76C74 74 84 64 86 52C72 52 62 62 60 76ZM60 4C50 18 50 36 60 48C70 36 70 18 60 4Z"
      />
    </svg>
  );
}

/** A four-pointed star, for the twinkle of an occasion. */
export function StarShape({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M12 0C12.9 7 17 11.1 24 12C17 12.9 12.9 17 12 24C11.1 17 7 12.9 0 12C7 11.1 11.1 7 12 0Z" />
    </svg>
  );
}
