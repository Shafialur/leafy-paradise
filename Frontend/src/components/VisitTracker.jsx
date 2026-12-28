import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { markStaffDevice, pageOpened } from '../lib/visits';

/**
 * Counts shop visits for the admin's Visitors page (see lib/visits.js).
 * Renders nothing. A browser that signs in as admin is remembered as the
 * owner's and is left out from then on.
 */
export default function VisitTracker() {
  const { pathname } = useLocation();
  const { isAdmin } = useAuth();

  useEffect(() => {
    if (isAdmin) markStaffDevice();
  }, [isAdmin]);

  useEffect(() => {
    pageOpened(pathname);
  }, [pathname]);

  return null;
}
