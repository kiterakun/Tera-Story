// Work at the dimensions of the original brush strokes, before CSS scales the
// picture or the scene renderer separates moving parts from the background.
export function refineLuminance({ data, width, height }: ImageData) {
  const luma = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
    luma[i] = (54 * data[p]! + 183 * data[p + 1]! + 19 * data[p + 2]!) >> 8;
  }

  // Use the same correction for all channels. Smooth low-contrast paper grain,
  // strengthen drawn edges, and cap the gain to avoid outlines in bright skies.
  for (let y = 1; y < height - 1; y++) {
    for (let i = y * width + 1; i < (y + 1) * width - 1; i++) {
      const top = i - width;
      const bottom = i + width;
      const left = luma[i - 1]!;
      const right = luma[i + 1]!;
      const up = luma[top]!;
      const down = luma[bottom]!;
      const neighbors = (2 * (left + right + up + down)
        + luma[top - 1]! + luma[top + 1]! + luma[bottom - 1]! + luma[bottom + 1]!) / 12;
      const detail = luma[i]! - neighbors;
      const gradient = Math.abs(left - right) + Math.abs(up - down);
      const edge = Math.min(1, (gradient + Math.abs(detail)) / 36);
      const correction = Math.max(-12, Math.min(12, detail * (1.32 * edge - 0.65)));
      const p = i * 4;
      data[p] = data[p]! + correction;
      data[p + 1] = data[p + 1]! + correction;
      data[p + 2] = data[p + 2]! + correction;
    }
  }
}

/** One pass per decoded layer. Never read pixels back during animation. */
export function renderPainting(image: HTMLImageElement) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const target = document.createElement('canvas');
  target.width = width;
  target.height = height;
  const ctx = target.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, width, height);
  refineLuminance(pixels);
  ctx.putImageData(pixels, 0, 0);
  return target;
}

// CSS uses object-fit: cover. Downsample with the canvas resampler before
// compositing so fine strokes don't alias on small, low-density screens.
export function observePaintingSize(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  redraw: () => void,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !width || !height) return;
  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const scale = Math.min(1, window.devicePixelRatio * Math.max(clientWidth / width, clientHeight / height));
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    if (w === canvas.width && h === canvas.height) return;
    canvas.width = w;
    canvas.height = h;
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    redraw();
  };
  resize();
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  window.addEventListener('resize', resize);
  return () => {
    observer?.disconnect();
    window.removeEventListener('resize', resize);
  };
}
