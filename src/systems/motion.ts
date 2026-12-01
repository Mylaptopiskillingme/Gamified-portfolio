/**
 * Reactive `prefers-reduced-motion` helper.
 *
 * Scenes, particles, ambient creatures, and iris transitions check this
 * so users who prefer reduced motion get a calm, non-animated experience
 * with crisp shortened transitions.
 */

let reducedMotion =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const onChange = (e: MediaQueryListEvent): void => {
    reducedMotion = e.matches;
  };
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', onChange);
  }
}

export function prefersReducedMotion(): boolean {
  return reducedMotion;
}
