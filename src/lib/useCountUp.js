// 숫자가 0에서 올라가는 효과. 움직임 줄이기 설정이거나 matchMedia 가 없는 환경에서는 바로 최종 값
import { useEffect, useState } from 'react';

const canAnimate = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useCountUp(target, ms = 900) {
  const [v, setV] = useState(() => (canAnimate() ? 0 : target));
  useEffect(() => {
    if (!canAnimate()) {
      setV(target);
      return undefined;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now) => {
      // 첫 프레임의 now 는 t0 보다 이를 수 있다 → 0 밑으로 내려가면 마이너스 금액이 잠깐 보인다
      const p = Math.max(0, Math.min(1, (now - t0) / ms));
      setV(target * (1 - (1 - p) ** 3));
      if (p < 1) raf = requestAnimationFrame(tick);
      else setV(target);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}
