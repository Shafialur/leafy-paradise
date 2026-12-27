import { Link } from 'react-router';
import { Heart } from 'lucide-react';
import useTitle from '../hooks/useTitle';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import ProductGrid from '../components/ProductGrid';
import PageNav from '../components/PageNav';
import { EmptyState } from '../components/StateBlocks';
import { plural } from '../lib/format';

export default function WishlistPage() {
  useTitle('Wishlist');
  const { user, checking, openAuth } = useAuth();
  const { items, loading } = useWishlist();

  return (
    <div className="shell pb-24 pt-4 lg:pt-5">
      <PageNav className="mb-2" />
      <h1 className="text-page">Your wishlist</h1>

      {!user && !checking ? (
        <EmptyState
          icon={Heart}
          title="Sign in to see your saved plants"
          action={
            <button type="button" className="btn btn-primary" onClick={() => openAuth({ reason: 'Sign in to see your wishlist.' })}>
              Sign in
            </button>
          }
        >
          Your wishlist is kept with your account, so it follows you to any device.
        </EmptyState>
      ) : !loading && items.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No saved plants yet"
          action={
            <Link to="/plants" className="btn btn-primary">
              Browse plants
            </Link>
          }
        >
          Tap the heart on any plant to keep it here for later.
        </EmptyState>
      ) : (
        <>
          <p className="tabular mt-1.5 text-ink-2">{plural(items.length, 'plant')} saved</p>
          <div className="mt-5">
            <ProductGrid products={items} loading={loading || checking} skeletons={4} />
          </div>
        </>
      )}
    </div>
  );
}
