import { useEffect, type RefObject } from 'react';
import { observePaintingSize } from '../design-system/painting';

export function usePaintingSize(
  canvas: RefObject<HTMLCanvasElement | null>,
  render: RefObject<((seconds: number) => void) | null>,
  elapsed: RefObject<number>,
  ready: boolean,
) {
  useEffect(() => {
    const surface = canvas.current;
    const draw = render.current;
    if (!surface || !ready || !draw) return;
    return observePaintingSize(surface, surface.width, surface.height, () => draw(elapsed.current));
  }, [ready, canvas, render, elapsed]);
}
