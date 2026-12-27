import { useEffect, useRef } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Spinner } from './ui';

/**
 * Guards the owner dashboard. Anyone who is not signed in as an admin is sent
 * back to the shop with a short notice. The API enforces the same rule on
 * every /api/admin call, so this only decides what the browser shows.
 */
export default function AdminRoute({ children }) {
  const { user, checking, isAdmin } = useAuth();
  const toast = useToast();
  const notified = useRef(false);
  const denied = !checking && !isAdmin;

  useEffect(() => {
    if (!denied || notified.current) return;
    notified.current = true;
    toast.error(
      user ? 'The admin panel is only for the nursery owner.' : 'Sign in with the nursery owner account to open the admin panel.'
    );
  }, [denied, user, toast]);

  if (checking) {
    return (
      <div className="grid min-h-dvh place-items-center text-muted" role="status">
        <span className="flex items-center gap-2">
          <Spinner />
          Checking your access…
        </span>
      </div>
    );
  }
  if (denied) return <Navigate to="/" replace />;
  return children;
}
