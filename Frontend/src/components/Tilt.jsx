import { useRef } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';
import { useMotionPref } from '../context/MotionContext';

// Critically damped: the card follows the pointer and settles without bouncing.
const SPRING = { stiffness: 220, damping: 26, mass: 0.6 };
const GLOW = { leaf: 'hover:shadow-glow-leaf', pink: 'hover:shadow-glow-pink' };

/**
 * Mouse-tracked 3D tilt with a soft glow underneath and a light sheen that
 * follows the pointer. Only transform and opacity move. Touch input and
 * reduced-motion users get the card flat.
 */
export default function Tilt({ children, className = '', glow = 'leaf', max = 6 }) {
  const { reduce } = useMotionPref();
  const ref = useRef(null);
  const rotateX = useSpring(0, SPRING);
  const rotateY = useSpring(0, SPRING);
  const sheenX = useMotionValue(50);
  const sheenY = useMotionValue(50);
  const sheen = useMotionTemplate`radial-gradient(22rem circle at ${sheenX}% ${sheenY}%, var(--color-surface), transparent 65%)`;

  function onPointerMove(event) {
    if (reduce || event.pointerType !== 'mouse' || !ref.current) return;
    const box = ref.current.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    rotateY.set((x - 0.5) * 2 * max);
    rotateX.set((0.5 - y) * 2 * max);
    sheenX.set(x * 100);
    sheenY.set(y * 100);
  }

  function onPointerLeave() {
    rotateX.set(0);
    rotateY.set(0);
  }

  return (
    <div className="h-full perspective-distant">
      <motion.div
        ref={ref}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        style={{ rotateX, rotateY }}
        className={`group/tilt relative h-full rounded-card transition-shadow duration-300 ease-out ${GLOW[glow]} ${className}`}
      >
        {children}
        <motion.span
          aria-hidden="true"
          style={{ background: sheen }}
          className="pointer-events-none absolute inset-0 rounded-card opacity-0 mix-blend-soft-light transition-opacity duration-300 ease-out group-hover/tilt:opacity-70"
        />
      </motion.div>
    </div>
  );
}
