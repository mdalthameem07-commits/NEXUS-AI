/**
 * Lightweight IntersectionObserver hook to trigger chart and section animations
 * when they enter the viewport. Immediately resolves true under prefers-reduced-motion.
 */
import { useEffect, useRef, useState } from 'react';

export function useInView(options = { threshold: 0.15, triggerOnce: true }) {
  const ref = useRef(null);
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [inView, setInView] = useState(prefersReduced);

  useEffect(() => {
    if (prefersReduced) {
      setInView(true);
      return undefined;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setInView(true);
          if (options.triggerOnce !== false) {
            observer.unobserve(node);
          }
        } else if (options.triggerOnce === false) {
          setInView(false);
        }
      },
      {
        threshold: options.threshold ?? 0.15,
        rootMargin: options.rootMargin ?? '0px 0px -24px 0px',
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [prefersReduced, options.threshold, options.rootMargin, options.triggerOnce]);

  return [ref, inView];
}

export default useInView;
