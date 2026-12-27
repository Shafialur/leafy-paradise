import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { LeafShape } from './Botanicals';
import { useMotionPref } from '../context/MotionContext';

/**
 * A leaf that rides a thin vine down the edge of the window. Its position is
 * the page's scroll position: scroll down and it glides down, scroll up and
 * it floats back, swaying a little on the way. Wide screens only, where the
 * page gutter has room for it.
 */
export default function ScrollLeaf() {
  const { reduce } = useMotionPref();
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 28, mass: 0.4 });
  const y = useTransform(progress, [0, 1], ['0%', '100%']);
  const rotate = useTransform(progress, [0, 0.25, 0.5, 0.75, 1], [-26, 20, -18, 22, -14]);
  const sway = useTransform(progress, [0, 0.25, 0.5, 0.75, 1], [0, 5, -5, 5, 0]);

  if (reduce) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed bottom-28 right-3 top-32 z-(--z-raised) hidden w-7 xl:block">
      <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-muted/25" />
      <motion.div style={{ scaleY: progress }} className="absolute inset-y-0 left-1/2 w-px origin-top -translate-x-1/2 bg-leaf" />
      {/* This layer is as tall as the vine, so sliding it by its own height carries the leaf end to end. */}
      <motion.div style={{ y }} className="absolute inset-0">
        <motion.div
          style={{ rotate, x: sway }}
          className="absolute left-0 top-0 -mt-3.5 grid size-7 place-items-center rounded-full border border-rule bg-surface text-leaf shadow-soft"
        >
          <LeafShape className="h-4 w-3" />
        </motion.div>
      </motion.div>
    </div>
  );
}
