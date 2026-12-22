/**
 * Smooth requestAnimationFrame KPI count-up hook with easeOutCubic easing.
 * Respects prefers-reduced-motion and supports both integer and decimal targets.
 */
import { useEffect, useRef, useState } from 'react';

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function useCountUp(target, duration = 900, active = true) {
  const numericTarget = Number(target);
  const isValid = Number.isFinite(numericTarget);
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [displayValue, setDisplayValue] = useState(
    !isValid ? target : prefersReduced || !active ? numericTarget : 0
  );
  const frameRef = useRef(null);
  const prevTargetRef = useRef(0);

  useEffect(() => {
    if (!isValid) {
      setDisplayValue(target);
      return undefined;
    }

    if (prefersReduced) {
      setDisplayValue(numericTarget);
      prevTargetRef.current = numericTarget;
      return undefined;
    }

    if (!active) {
      return undefined;
    }

    const startValue = prevTargetRef.current;
    const delta = numericTarget - startValue;
    if (Math.abs(delta) < 0.001) {
      setDisplayValue(numericTarget);
      return undefined;
    }

    const startTime = performance.now();
    const isInteger = Number.isInteger(numericTarget);
    const decimals = isInteger
      ? 0
      : Math.min(2, (String(numericTarget).split('.')[1] || '').length);

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / Math.max(1, duration));
      const eased = easeOutCubic(progress);
      const current = startValue + delta * eased;

      if (progress < 1) {
        setDisplayValue(isInteger ? Math.round(current) : Number(current.toFixed(decimals)));
        frameRef.current = requestAnimationFrame(tick);
      } else {
        setDisplayValue(numericTarget);
        prevTargetRef.current = numericTarget;
      }
    };

    frameRef.current = requestAnimationFrame(tick);

    return () => {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, [numericTarget, isValid, target, duration, active, prefersReduced]);

  return displayValue;
}

export default useCountUp;
