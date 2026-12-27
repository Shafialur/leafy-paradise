import { useRef } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { useMotionPref } from '../context/MotionContext';

/**
 * A decorative shape that travels with the scroll. As its spot on the page
 * moves through the window it drifts upward, sways and turns in proportion to
 * how far you have scrolled, and retraces the same path when you scroll back.
 * Only transform moves, eased by a spring that never overshoots.
 */
export default function Drift({ children, className = '', distance = 110, turn = 26, sway = 0 }) {
  const ref = useRef(null);
  const { reduce } = useMotionPref();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const progress = useSpring(scrollYProgress, { stiffness: 90, damping: 24, mass: 0.4 });

  const y = useTransform(progress, [0, 1], reduce ? [0, 0] : [distance, -distance]);
  const rotate = useTransform(progress, [0, 1], reduce ? [0, 0] : [-turn, turn]);
  const x = useTransform(progress, [0, 0.5, 1], reduce ? [0, 0, 0] : [-sway, sway, -sway]);

  return (
    <motion.div ref={ref} aria-hidden="true" style={{ x, y, rotate }} className={`pointer-events-none absolute ${className}`}>
      {children}
    </motion.div>
  );
}
