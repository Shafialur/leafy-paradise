import { Link } from 'react-router';
import { Sprout } from 'lucide-react';
import useTitle from '../hooks/useTitle';
import { EmptyState } from '../components/StateBlocks';
import PageNav from '../components/PageNav';

export default function NotFound() {
  useTitle('Page not found');
  return (
    <div className="shell pb-16 pt-8 lg:pt-12">
      <PageNav />
      <EmptyState
        icon={Sprout}
        title="This page has not sprouted"
        action={
          <Link to="/plants" className="btn btn-primary">
            Browse all plants
          </Link>
        }
      >
        The link may be old, or the plant may have been removed from the nursery.
      </EmptyState>
    </div>
  );
}
