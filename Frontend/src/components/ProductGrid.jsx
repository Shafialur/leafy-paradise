import ProductCard, { ProductCardSkeleton } from './ProductCard';

const COLS = {
  4: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
  3: 'grid-cols-2 lg:grid-cols-3',
};

/** Responsive plant grid. Tracks use minmax(0, 1fr) so long names never widen a column. */
export default function ProductGrid({ products, loading = false, skeletons = 8, columns = 4, priorityCount = 0 }) {
  const cells = loading && !products?.length
    ? Array.from({ length: skeletons }, (_, i) => <li key={`s${i}`}><ProductCardSkeleton /></li>)
    : (products || []).map((product, i) => (
        <li key={product.id} className="min-w-0">
          <ProductCard product={product} priority={i < priorityCount} glow={i % 2 === 0 ? 'leaf' : 'pink'} />
        </li>
      ));

  return (
    <ul
      className={`grid gap-3 sm:gap-5 lg:gap-6 ${COLS[columns] || COLS[4]} ${loading && products?.length ? 'opacity-60' : ''} transition-opacity duration-200`}
      aria-busy={loading}
    >
      {cells}
    </ul>
  );
}
