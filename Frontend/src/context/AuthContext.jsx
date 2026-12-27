import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { googleLogout } from '@react-oauth/google';
import api, { tokenStore } from '../lib/api';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);
const USER_KEY = 'lp_user';

function readStoredUser() {
  try {
    return tokenStore.get() ? JSON.parse(localStorage.getItem(USER_KEY)) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(readStoredUser);
  // True until a stored session has been checked with the server once.
  const [checking, setChecking] = useState(() => Boolean(tokenStore.get()));
  const [modal, setModal] = useState({ open: false, reason: '', tab: 'signin' });

  // The action a guest tried (add to cart, wishlist, checkout). It runs right after sign-in.
  const pending = useRef(null);
  const userRef = useRef(user);
  userRef.current = user;

  const clearSession = useCallback(() => {
    tokenStore.clear();
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  // Refresh the stored user on load so a role change (e.g. admin) shows up.
  useEffect(() => {
    if (!tokenStore.get()) return;
    let alive = true;
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (!alive) return;
        setUser(data.user);
        localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      })
      .catch((err) => {
        if (alive && err.status === 401) clearSession();
      })
      .finally(() => alive && setChecking(false));
    return () => {
      alive = false;
    };
  }, [clearSession]);

  // The API client raises this when the server rejects our token.
  useEffect(() => {
    const onUnauthorized = () => {
      if (!userRef.current) return;
      clearSession();
      toast.info('Your session ended. Please sign in again.');
    };
    window.addEventListener('lp:unauthorized', onUnauthorized);
    return () => window.removeEventListener('lp:unauthorized', onUnauthorized);
  }, [clearSession, toast]);

  const openAuth = useCallback((options = {}) => {
    setModal({ open: true, reason: options.reason || '', tab: options.tab || 'signin' });
  }, []);

  const closeAuth = useCallback(() => {
    pending.current = null;
    setModal((m) => ({ ...m, open: false }));
  }, []);

  /**
   * Run `action` now if signed in. Otherwise open the auth modal, remember the
   * action, and run it as soon as sign-in succeeds. The action receives
   * { replayed: true } in that case so it can confirm with a toast.
   */
  const requireAuth = useCallback(
    (action, options = {}) => {
      if (userRef.current) return action({ replayed: false });
      pending.current = action;
      openAuth(options);
      return undefined;
    },
    [openAuth]
  );

  const finishSignIn = useCallback(
    async ({ token, user: signedIn }) => {
      tokenStore.set(token);
      localStorage.setItem(USER_KEY, JSON.stringify(signedIn));
      userRef.current = signedIn;
      setUser(signedIn);
      setModal((m) => ({ ...m, open: false }));

      const action = pending.current;
      pending.current = null;
      if (action) {
        await action({ replayed: true });
      } else {
        toast.success(`Signed in as ${signedIn.name.split(' ')[0]}.`);
      }
    },
    [toast]
  );

  const signIn = useCallback(
    async (email, password) => finishSignIn((await api.post('/auth/login', { email, password })).data),
    [finishSignIn]
  );

  const signUp = useCallback(
    async (form) => finishSignIn((await api.post('/auth/signup', form)).data),
    [finishSignIn]
  );

  const signInWithGoogle = useCallback(
    async (credential) => finishSignIn((await api.post('/auth/google', { credential })).data),
    [finishSignIn]
  );

  const signOut = useCallback(() => {
    try {
      googleLogout();
    } catch {
      /* Google script not loaded: nothing to revoke. */
    }
    clearSession();
    toast.info('You are signed out.');
  }, [clearSession, toast]);

  const value = useMemo(
    () => ({
      user,
      checking,
      isAdmin: user?.role === 'admin',
      modal,
      openAuth,
      closeAuth,
      requireAuth,
      signIn,
      signUp,
      signInWithGoogle,
      signOut,
    }),
    [user, checking, modal, openAuth, closeAuth, requireAuth, signIn, signUp, signInWithGoogle, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
