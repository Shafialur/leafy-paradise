import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GoogleLogin } from '@react-oauth/google';
import { Eye, EyeOff, LoaderCircle, X } from 'lucide-react';
import { LogoMark } from './Logo';
import useDialog from '../hooks/useDialog';
import { useAuth } from '../context/AuthContext';
import { site } from '../lib/site';

const GOOGLE_ENABLED = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
const TABS = [
  { id: 'signin', label: 'Sign in' },
  { id: 'signup', label: 'Create account' },
];
const BLANK = { name: '', email: '', phone: '', password: '' };

export default function AuthModal() {
  const { modal, closeAuth, signIn, signUp, signInWithGoogle } = useAuth();
  const ref = useDialog(modal.open, closeAuth, { initialFocus: 'input' });
  const googleBox = useRef(null);

  const [tab, setTab] = useState('signin');
  const [form, setForm] = useState(BLANK);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A first guess from the screen (the box has 80px of padding around it on a phone); measured exactly once open.
  const [googleWidth, setGoogleWidth] = useState(() => Math.min(400, Math.max(200, window.innerWidth - 80)));

  // Every opening starts clean, on the tab the caller asked for.
  useEffect(() => {
    if (!modal.open) return;
    setTab(modal.tab || 'signin');
    setForm(BLANK);
    setError('');
    setBusy(false);
    setShowPassword(false);
  }, [modal.open, modal.tab]);

  // Google's button takes a pixel width (200 to 400), so match it to the panel.
  useEffect(() => {
    if (!modal.open || !googleBox.current) return;
    setGoogleWidth(Math.min(400, Math.max(200, Math.floor(googleBox.current.clientWidth))));
  }, [modal.open]);

  const update = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));

  async function run(task) {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  function onSubmit(event) {
    event.preventDefault();
    if (tab === 'signin') {
      run(() => signIn(form.email, form.password));
    } else {
      run(() => signUp({ name: form.name, email: form.email, password: form.password, phone: form.phone || undefined }));
    }
  }

  return (
    <AnimatePresence>
      {modal.open && (
        <div className="fixed inset-0 z-(--z-modal) grid place-items-center overflow-y-auto p-4">
          <motion.div
            className="fixed inset-0 bg-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: 0.3 }}
            onClick={closeAuth}
            aria-hidden="true"
          />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-title"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.2, ease: [0.7, 0, 0.84, 0] } }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="card relative w-full min-w-0 max-w-md p-6 shadow-float sm:p-8"
          >
            <button type="button" className="icon-btn absolute right-3 top-3" onClick={closeAuth} aria-label="Close sign in">
              <X size={22} aria-hidden="true" />
            </button>

            <LogoMark className="size-10" />
            <h2 id="auth-title" className="mt-4 text-title">
              {tab === 'signin' ? 'Welcome back' : 'Join Leafy Paradise'}
            </h2>
            <p className="mt-2 text-ink-2">
              {modal.reason || 'Sign in to save plants, fill your cart and place orders.'}
            </p>

            {GOOGLE_ENABLED && (
              <>
                <div ref={googleBox} className="mt-6 flex min-h-11 justify-center overflow-hidden">
                  <GoogleLogin
                    onSuccess={(response) => run(() => signInWithGoogle(response.credential))}
                    onError={() => setError('Google sign-in did not finish. Please try again.')}
                    text="continue_with"
                    shape="pill"
                    size="large"
                    logo_alignment="center"
                    width={String(googleWidth)}
                  />
                </div>
                <div className="my-6 flex items-center gap-4 text-sm text-muted" role="separator">
                  <span className="h-px flex-1 bg-rule" />
                  or use your email
                  <span className="h-px flex-1 bg-rule" />
                </div>
              </>
            )}

            <div
              role="tablist"
              aria-label="Sign in or create an account"
              className={`grid grid-cols-2 rounded-full bg-paper-2 p-1 ${GOOGLE_ENABLED ? '' : 'mt-6'}`}
            >
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`auth-tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls="auth-panel"
                  onClick={() => {
                    setTab(t.id);
                    setError('');
                  }}
                  className={`relative min-h-10 rounded-full text-sm font-semibold transition-colors duration-200 ${
                    tab === t.id ? 'text-field' : 'text-muted hover:text-ink'
                  }`}
                >
                  {tab === t.id && (
                    <motion.span
                      layoutId="auth-tab-pill"
                      className="absolute inset-0 rounded-full bg-surface shadow-soft"
                      transition={{ duration: 0.22, ease: [0.65, 0, 0.35, 1] }}
                    />
                  )}
                  <span className="relative">{t.label}</span>
                </button>
              ))}
            </div>

            <form id="auth-panel" role="tabpanel" aria-labelledby={`auth-tab-${tab}`} onSubmit={onSubmit} className="mt-5 space-y-4">
              {tab === 'signup' && (
                <div>
                  <label className="label" htmlFor="auth-name">
                    Full name
                  </label>
                  <input id="auth-name" className="field" type="text" name="name" autoComplete="name" required maxLength={120} value={form.name} onChange={update('name')} />
                </div>
              )}

              <div>
                <label className="label" htmlFor="auth-email">
                  Email
                </label>
                <input id="auth-email" className="field" type="email" name="email" autoComplete="email" inputMode="email" required value={form.email} onChange={update('email')} />
              </div>

              {tab === 'signup' && (
                <div>
                  <label className="label" htmlFor="auth-phone">
                    Mobile number <span className="font-normal text-muted">(optional)</span>
                  </label>
                  <input id="auth-phone" className="field" type="tel" name="phone" autoComplete="tel" inputMode="tel" placeholder="98765 43210" value={form.phone} onChange={update('phone')} />
                </div>
              )}

              <div>
                <label className="label" htmlFor="auth-password">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    className="field pr-12"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                    required
                    minLength={tab === 'signup' ? 8 : undefined}
                    maxLength={72}
                    value={form.password}
                    onChange={update('password')}
                    aria-describedby="auth-password-help"
                  />
                  <button
                    type="button"
                    className="icon-btn absolute right-0.5 top-1/2 -translate-y-1/2 text-muted"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
                <p id="auth-password-help" className="help">
                  {tab === 'signup' ? 'At least 8 characters.' : ''}
                </p>
              </div>

              <p className="help" data-tone="error" role="alert">
                {error}
              </p>

              <button type="submit" className="btn btn-primary w-full" disabled={busy} aria-busy={busy}>
                {busy && <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />}
                {tab === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            </form>

            <p className="mt-4 text-sm text-muted" data-visit-notice>
              While you are signed in, we note your visits to the shop, and {site.ownerFirst} may message you with plant suggestions.
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
