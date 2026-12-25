import { useEffect, useRef, useState } from 'react';
import { usePaintingSize } from '../../hooks/usePaintingSize';
import { Painting } from '../journal/Painting';
import { Pause, Play } from 'lucide-react';
import valley from '../../assets/landing/valley.webp';
import backdropUrl from '../../assets/landing/valley-backdrop.webp';
import { useInView } from '../../hooks/useInView';
import type { Translations } from '../../i18n';
import { createValleyScene } from './valleyScene';

export function HeroArt({ t }: { t: Translations }) {
  const [paused, setPaused] = useState(false);
  const [reduce, setReduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const { ref, inView } = useInView<HTMLDivElement>({ once: false, rootMargin: '0px' });
  const image = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const render = useRef<ReturnType<typeof createValleyScene> | null>(null);
  const elapsed = useRef(0);
  usePaintingSize(canvas, render, elapsed, status === 'ready');
  const label = paused ? t.hero.play : t.hero.pause;

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduce(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const painting = image.current;
    const target = canvas.current;
    if (!painting?.decode || !target || !inView || reduce || status !== 'loading') return;

    let cancelled = false;
    const backdrop = new Image();
    backdrop.src = backdropUrl;
    Promise.all([painting.decode(), backdrop.decode()]).then(() => {
      if (cancelled) return;
      const ctx = target.getContext('2d');
      if (!ctx) {
        setStatus('failed');
        return;
      }
      render.current = createValleyScene(ctx, painting, backdrop);
      render.current(0);
      setStatus('ready');
    }).catch(() => {
      // Leave the original illustration visible if an asset cannot be decoded.
      if (!cancelled) setStatus('failed');
    });
    return () => { cancelled = true; };
  }, [inView, reduce, status]);

  useEffect(() => {
    const draw = render.current;
    if (status !== 'ready' || !draw || paused || reduce || !inView) return;
    let previous = performance.now();
    let frame: number;
    const tick = (now: number) => {
      const delta = now - previous;
      if (delta >= 1000 / 30 - 1) {
        elapsed.current += Math.min(delta, 70) / 1000;
        draw(elapsed.current);
        previous = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status, paused, reduce, inView]);

  const animated = status === 'ready' && !reduce;
  return (
    <>
      <div className="ts-landscape" ref={ref} aria-hidden="true">
        <Painting imageRef={image} src={valley} hidden={animated} still={reduce || status === 'failed'} />
        <canvas ref={canvas} width="1672" height="941" hidden={!animated} />
      </div>
      <button className="ts-pause" type="button" hidden={reduce || status === 'failed'} onClick={() => setPaused(!paused)}
        aria-label={label} title={label}>
        {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
      </button>
    </>
  );
}
