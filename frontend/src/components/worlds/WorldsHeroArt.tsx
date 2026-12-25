import { useEffect, useRef, useState } from 'react';
import { usePaintingSize } from '../../hooks/usePaintingSize';
import { Painting } from '../journal/Painting';
import { Pause, Play } from 'lucide-react';
import { createValleyScene } from '../landing/valleyScene';
import { THEME_ART, THEME_BACKDROP } from '../../design-system/themeArtwork';
import { useInView } from '../../hooks/useInView';
import { useUIStore, type AppTheme } from '../../stores/uiStore';
import { useTranslation } from '../../i18n';
import { createThemeBannerScene } from './themeBannerScenes';

const motionPreference = () => window.matchMedia?.('(prefers-reduced-motion: reduce)');

/** Key the scene by artwork, keeping the viewer's pause preference across themes. */
export function WorldsHeroArt() {
  const theme = useUIStore(s => s.theme);
  const [paused, setPaused] = useState(false);
  return <Scene key={theme} theme={theme} paused={paused} toggle={() => setPaused(p => !p)} />;
}

interface SceneProps {
  theme: AppTheme;
  paused: boolean;
  toggle: () => void;
}

function Scene({ theme, paused, toggle }: SceneProps) {
  const t = useTranslation();
  const { ref, inView } = useInView<HTMLDivElement>({ once: false, rootMargin: '0px', threshold: 0.05 });
  const [reduced, setReduced] = useState(() => motionPreference()?.matches ?? false);
  const [hidden, setHidden] = useState(() => document.hidden);
  const [status, setStatus] = useState<'waiting' | 'ready' | 'static'>('waiting');
  const image = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<((seconds: number) => void) | null>(null);
  const elapsed = useRef(0);
  usePaintingSize(canvas, renderer, elapsed, status === 'ready');
  const visible = inView && !hidden && !reduced;

  useEffect(() => {
    const media = motionPreference();
    const preference = () => setReduced(media?.matches ?? false);
    const visibility = () => setHidden(document.hidden);
    media?.addEventListener?.('change', preference);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      media?.removeEventListener?.('change', preference);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  useEffect(() => {
    const painting = image.current;
    const target = canvas.current;
    if (!visible || status !== 'waiting' || !painting?.decode || !target) return;
    let cancelled = false;
    async function initialize(img: HTMLImageElement, surface: HTMLCanvasElement) {
      // The observatory animates light on the painting itself.
      let backdrop = null;
      if (theme !== 'astra') {
        backdrop = new Image();
        backdrop.src = THEME_BACKDROP[theme];
      }
      await Promise.all([img.decode(), backdrop?.decode()]);
      if (cancelled) return;
      surface.width = img.naturalWidth;
      surface.height = img.naturalHeight;
      const ctx = surface.getContext('2d');
      if (!ctx) { setStatus('static'); return; }
      const draw = theme === 'voyage'
        ? createValleyScene(ctx, img, backdrop!)
        : createThemeBannerScene(theme, ctx, img, backdrop);
      draw(0);
      renderer.current = draw;
      setStatus('ready');
    }
    void initialize(painting, target).catch(() => { if (!cancelled) setStatus('static'); });
    return () => { cancelled = true; };
  }, [theme, visible, status]);

  // Stop just the clock outside the viewport. Keep the decoded layers and time.
  useEffect(() => {
    const draw = renderer.current;
    if (!visible || paused || status !== 'ready' || !draw) return;
    let previous = performance.now();
    let frame: number;
    const tick = (time: number) => {
      const delta = time - previous;
      if (delta >= 1000 / 30 - 1) {
        previous = time;
        elapsed.current += Math.min(delta, 70) / 1000;
        draw(elapsed.current);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [paused, status, visible]);

  const animated = status === 'ready' && !reduced;
  const label = paused ? t.worldList.playBanner : t.worldList.pauseBanner;
  return (
    <>
      <div ref={ref} className={'rb-hero-art rb-hero-art-' + theme} data-banner-theme={theme} aria-hidden="true">
        <Painting imageRef={image} src={THEME_ART[theme]} className="rb-hero-media"
          hidden={animated} still={reduced || status === 'static'} />
        <canvas ref={canvas} className="rb-hero-media" hidden={!animated} />
      </div>
      <button type="button" className="rb-hero-pause" hidden={!animated}
        onClick={toggle} aria-label={label} title={label}>
        {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
      </button>
    </>
  );
}
