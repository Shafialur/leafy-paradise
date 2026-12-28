import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { customerSignedIn, markStaffDevice, pageOpened } from '../lib/visits';

/**
 * Counts shop visits for the admin's Visitors page (see lib/visits.js).
 * Renders nothing. A browser that signs in as admin is remembered as the
 * owner's and is left out from then on.
 */
export default function VisitTracker() {
  const { pathname } = useLocation();
  const { user, isAdmin } = useAuth();
  const customerId = user && !isAdmin ? user.id : null;
  const knownCustomer = useRef(customerId);

  useEffect(() => {
    if (isAdmin) markStaffDevice();
  }, [isAdmin]);

  // Someone already signed in is named by the first note of the visit; this is for a sign-in part-way through.
  useEffect(() => {
    if (knownCustomer.current === customerId) return;
    knownCustomer.current = customerId;
    if (customerId) customerSignedIn();
  }, [customerId]);

  useEffect(() => {
    pageOpened(pathname);
  }, [pathname]);

  return null;
}
