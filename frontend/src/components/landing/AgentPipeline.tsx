import { useEffect, useRef } from 'react';
import {
  ScanSearch,
  Feather,
  Wrench,
  Sparkles,
  Navigation,
  Flag,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from '../../i18n';
import { ScrollReveal } from './ScrollReveal';

interface PhaseDef {
  key: 'context' | 'writing' | 'tools' | 'effects' | 'travel' | 'complete';
  icon: LucideIcon;
  /** Icon + node accent (semantic token text class). */
  tone: string;
  /** Soft node background. */
  ring: string;
}

/** The six phases a chapter moves through (mirrors backend ChapterGenerationState). */
const PHASES: readonly PhaseDef[] = [
  { key: 'context', icon: ScanSearch, tone: 'text-info', ring: 'bg-info/10 border-info/30' },
  { key: 'writing', icon: Feather, tone: 'text-accent', ring: 'bg-accent/10 border-accent/30' },
  { key: 'tools', icon: Wrench, tone: 'text-ember', ring: 'bg-ember/10 border-ember/30' },
  { key: 'effects', icon: Sparkles, tone: 'text-highlight', ring: 'bg-highlight/10 border-highlight/30' },
  { key: 'travel', icon: Navigation, tone: 'text-nature', ring: 'bg-nature/10 border-nature/30' },
  { key: 'complete', icon: Flag, tone: 'text-success', ring: 'bg-success/10 border-success/30' },
];

/**
 * AgentPipeline — scroll-driven "how a chapter is made" section.
 *
 * A vertical rail fills as the section scrolls through the viewport
 * (`--pipeline-progress`, 0→1), and each phase card reveals in turn via
 * ScrollReveal. The rail fill is a CSS transform driven by a single CSS
 * variable set from a rAF-throttled scroll listener, so there is no per-frame
 * React re-render. When layout is unavailable (jsdom) the fill defaults to 1.
 */
export function AgentPipeline() {
  const t = useTranslation();
  const sectionRef = useRef<HTMLDivElement>(null);
  const phases = t.pipeline.phases;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const total = rect.height + vh;
      const passed = vh - rect.top;
      const raw = total > 0 ? passed / total : 1;
      const progress = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 1;
      el.style.setProperty('--pipeline-progress', String(progress));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={sectionRef} className="relative mx-auto max-w-3xl">
      <p className="inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
        <span aria-hidden="true" className="h-px w-8 bg-accent" />
        {t.pipeline.eyebrow}
      </p>
      <h2 className="mt-4 font-display text-3xl text-ink">{t.pipeline.title}</h2>
      <p className="mt-3 text-ink-2">{t.pipeline.subtitle}</p>

      <ol className="relative mt-10 space-y-5 before:absolute before:bottom-2 before:left-4 before:top-2 before:w-0.5 before:bg-line">
        {/* Scroll-driven rail fill */}
        <div
          aria-hidden="true"
          className="absolute bottom-2 left-4 top-2 w-0.5 origin-top scale-y-[var(--pipeline-progress,1)] bg-gradient-to-b from-info via-accent to-success motion-reduce:scale-y-100"
        />
        {PHASES.map((phase, i) => {
          const Icon = phase.icon;
          const copy = phases[i];
          return (
            <li key={phase.key} className="relative pl-14">
              <span
                aria-hidden="true"
                className={`absolute left-4 top-1 flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border ${phase.ring}`}
              >
                <Icon className={`h-4 w-4 ${phase.tone}`} />
              </span>
              <ScrollReveal delay={i % 3 === 0 ? 0 : i % 3 === 1 ? 100 : 200}>
                <div className="rounded-2xl border border-line bg-surface p-4 transition-colors duration-fast ease-standard hover:border-accent/40">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-2/50 tabular-nums">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <h3 className="font-display text-base text-ink">{copy?.title}</h3>
                  </div>
                  <p className="mt-1.5 text-sm leading-6 text-ink-2">{copy?.description}</p>
                </div>
              </ScrollReveal>
            </li>
          );
        })}
      </ol>
    </div>
  );
}