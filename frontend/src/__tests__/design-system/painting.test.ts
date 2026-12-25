import { describe, expect, it, vi } from 'vitest';
import { observePaintingSize, refineLuminance } from '../../design-system/painting';

function sample(center: number, left = 120, right = 120) {
  const values = [120, 120, 120, left, center, right, 120, 120, 120];
  const data = new Uint8ClampedArray(values.flatMap(v => [v + 8, v, v - 8, 255]));
  refineLuminance({ data, width: 3, height: 3, colorSpace: 'srgb' });
  return Array.from(data.slice(16, 20));
}

describe('painting detail', () => {
  it('preserves flat colors and softens paper grain without tinting it', () => {
    expect(sample(120)).toEqual([128, 120, 112, 255]);
    expect(sample(126)).toEqual([131, 123, 115, 255]);
    expect(sample(114)).toEqual([125, 117, 109, 255]);
  });

  it('strengthens fine silhouettes with a bounded correction', () => {
    expect(sample(55, 50, 170)).toEqual([51, 43, 35, 255]);
    expect(sample(195, 50, 200)).toEqual([215, 207, 199, 255]);
  });

  it('fits a cover without upscaling and stops tracking after unmount', () => {
    const canvas = document.createElement('canvas');
    const ctx = { setTransform: vi.fn() };
    Object.defineProperty(canvas, 'getContext', { value: () => ctx });
    let width = 390;
    Object.defineProperties(canvas, {
      clientWidth: { get: () => width },
      clientHeight: { value: 219 },
    });
    const draw = vi.fn();
    const stop = observePaintingSize(canvas, 1344, 756, draw);
    expect(canvas.width).toBe(390);
    width = 1920;
    window.dispatchEvent(new Event('resize'));
    expect(canvas.width).toBe(1344);
    stop?.();
    width = 320;
    window.dispatchEvent(new Event('resize'));
    expect(draw).toHaveBeenCalledTimes(2);
  });
});
