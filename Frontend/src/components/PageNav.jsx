import { Link, useNavigate } from 'react-router';
import { ArrowLeft, Home } from 'lucide-react';
import Breadcrumbs from './Breadcrumbs';

/**
 * The way out of every sub-page: a Back button, then either the breadcrumb
 * trail (which starts at Home) or a plain Home link.
 */
export default function PageNav({ crumbs, className = '' }) {
  const navigate = useNavigate();

  function goBack() {
    // React Router numbers the entries it creates. Index 0 means this page was
    // opened directly (a shared link, a bookmark), so there is nothing of ours
    // to go back to: go home instead of leaving the shop.
    const index = window.history.state?.idx;
    if (typeof index === 'number' && index > 0) navigate(-1);
    else navigate('/');
  }

  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${className}`}>
      <button type="button" className="btn btn-sm btn-quiet" onClick={goBack}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back
      </button>
      {crumbs ? (
        <Breadcrumbs items={crumbs} />
      ) : (
        <Link to="/" className="link-quiet inline-flex min-h-10 items-center gap-1.5 text-sm">
          <Home size={15} aria-hidden="true" />
          Home
        </Link>
      )}
    </div>
  );
}
