import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import useMediaQuery from '../hooks/useMediaQuery';
import { useToast } from './ToastContext';

const MotionContext = createContext({ reduce: false, deviceAsksForLess: false, setMotion: () => {} });
const CHOICE_KEY = 'lp_motion';
const NOTICE_KEY = 'lp_motion_notice';

/**
 * Decides whether the site animates.
 *
 * By default it follows the device: if the operating system asks for reduced
 * motion, parallax, tilt and sliding are switched off. A visitor can override
 * that either way with the "Animations" switch in the footer, and the choice
 * is remembered on this device.
 */
export function MotionProvider({ children }) {
  const toast = useToast();
  const deviceAsksForLess = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [choice, setChoice] = useState(() => {
    const stored = localStorage.getItem(CHOICE_KEY);
    return stored === 'on' || stored === 'off' ? stored : null;
  });
  const reduce = choice ? choice === 'off' : deviceAsksForLess;

  const setMotion = useCallback((on) => {
    const value = on ? 'on' : 'off';
    localStorage.setItem(CHOICE_KEY, value);
    setChoice(value);
  }, []);

  // CSS transitions and keyframes read these classes (see the end of index.css).
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('motion-on', !reduce);
    root.classList.toggle('motion-off', reduce);
  }, [reduce]);

  // Tell the visitor once why nothing is moving, and let them switch it on.
  useEffect(() => {
    if (!deviceAsksForLess || choice || localStorage.getItem(NOTICE_KEY)) return;
    localStorage.setItem(NOTICE_KEY, '1');
    toast.info('Animations are off because this device asks for less motion.', {
      duration: 12000,
      action: { label: 'Turn on', onClick: () => setMotion(true) },
    });
  }, [deviceAsksForLess, choice, toast, setMotion]);

  const value = useMemo(() => ({ reduce, deviceAsksForLess, setMotion }), [reduce, deviceAsksForLess, setMotion]);

  return (
    <MotionContext.Provider value={value}>
      <MotionConfig reducedMotion={reduce ? 'always' : 'never'}>{children}</MotionConfig>
    </MotionContext.Provider>
  );
}

export function useMotionPref() {
  return useContext(MotionContext);
}
