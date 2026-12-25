import { useEffect, useRef, type RefObject } from 'react';
import { observePaintingSize, renderPainting } from '../../design-system/painting';

interface PaintingProps {
  src: string;
  className?: string;
  imageRef?: RefObject<HTMLImageElement | null>;
  hidden?: boolean;
  still?: boolean;
}

/** The original img is also the fallback if decoding or canvas access fails. */
export function Painting({ src, className, imageRef, hidden, still = true }: PaintingProps) {
  const local = useRef<HTMLImageElement>(null);
  const source = imageRef ?? local;
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const image = source.current;
    const surface = canvas.current;
    if (!image?.decode || !surface) return;
    let cancelled = false;
    let disconnect: (() => void) | undefined;
    image.decode().then(() => {
      if (cancelled || !image.naturalWidth) return;
      const ctx = surface.getContext('2d');
      if (!ctx) return;
      const painting = renderPainting(image);
      const draw = () => ctx.drawImage(painting, 0, 0);
      surface.hidden = false;
      surface.width = painting.width;
      surface.height = painting.height;
      draw();
      disconnect = observePaintingSize(surface, painting.width, painting.height, draw);
    }).catch(() => { /* Keep the original poster. */ });
    return () => {
      cancelled = true;
      disconnect?.();
    };
  }, [src, still, source]);

  return (
    <>
      <img ref={source} src={src} alt="" className={className} decoding="async"
        fetchPriority={imageRef ? 'high' : 'auto'} hidden={hidden} />
      {still && <canvas key={src} ref={canvas} className={className} hidden />}
    </>
  );
}
