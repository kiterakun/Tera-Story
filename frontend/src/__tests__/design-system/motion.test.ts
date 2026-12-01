import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  DURATION,
  EASING,
  motionClass,
  motionProps,
  transitionStyle,
  prefersReducedMotion,
} from '../../design-system/motion';
import {
  MOTION_DURATION as NEW_DURATION,
  MOTION_EASING as NEW_EASING,
} from '../../design-system/tokens/motion';

describe('Motion — constants', () => {
  it('DURATION has the expected named durations', () => {
    expect(DURATION.fast).toBe(160);
    expect(DURATION.base).toBe(200);
    expect(DURATION.slow).toBe(240);
    expect(DURATION.slower).toBe(240);
    expect(DURATION.flyUp).toBe(240);
    expect(DURATION.pulse).toBe(240);
  });

  it('EASING has the expected named easings', () => {
    expect(EASING.linear).toBe('linear');
    expect(EASING.standard).toBe('cubic-bezier(.22,.61,.36,1)');
    expect(EASING.decelerate).toBe('cubic-bezier(.22,.61,.36,1)');
    expect(EASING.accelerate).toBe('cubic-bezier(.22,.61,.36,1)');
    expect(EASING.spring).toBe('cubic-bezier(.22,.61,.36,1)');
  });

  it('matches DESIGN.md §1.4 scale: 160ms micro / 200ms base / 240ms panel', () => {
    // New tokens (tokens/motion.ts) are the ones new UI must use.
    expect(NEW_DURATION.micro).toBe(160);
    expect(NEW_DURATION.base).toBe(200);
    expect(NEW_DURATION.panel).toBe(240);
    expect(NEW_EASING.easeOut).toBe('cubic-bezier(.22,.61,.36,1)');
    // Legacy aliases point at the same values so nothing drifts.
    expect(DURATION.fast).toBe(NEW_DURATION.micro);
    expect(DURATION.base).toBe(NEW_DURATION.base);
    expect(DURATION.slow).toBe(NEW_DURATION.panel);
  });

  it('DURATION constants match --duration-* CSS variables in index.css', () => {
    const css = readFileSync(
      resolve(__dirname, '../../../src/index.css'),
      'utf-8',
    );
    // Spot-check: --duration-base: 200ms ↔ DURATION.base === 200
    expect(css).toMatch(/--duration-base:\s*200ms/);
    expect(DURATION.base).toBe(200);
    // Spot-check: --duration-slow: 240ms ↔ DURATION.slow === 240
    expect(css).toMatch(/--duration-slow:\s*240ms/);
    expect(DURATION.slow).toBe(240);
    // Spot-check: --duration-fast: 160ms ↔ DURATION.fast === 160
    expect(css).toMatch(/--duration-fast:\s*160ms/);
    expect(DURATION.fast).toBe(160);
    // Spot-check: --duration-panel: 240ms ↔ DURATION.slower === 240
    expect(css).toMatch(/--duration-panel:\s*240ms/);
    expect(DURATION.slower).toBe(240);
  });

  it('EASING constants match --ease-* CSS variables in index.css', () => {
    const css = readFileSync(
      resolve(__dirname, '../../../src/index.css'),
      'utf-8',
    );
    expect(css).toMatch(/--ease-standard:\s*cubic-bezier\(\.22,\s*\.61,\s*\.36,\s*1\)/);
    expect(css).toMatch(/--ease-out:\s*cubic-bezier\(\.22,\s*\.61,\s*\.36,\s*1\)/);
    expect(css).toMatch(/--ease-decelerate:\s*cubic-bezier\(\.22,\s*\.61,\s*\.36,\s*1\)/);
    expect(css).toMatch(/--ease-accelerate:\s*cubic-bezier\(\.22,\s*\.61,\s*\.36,\s*1\)/);
    expect(css).toMatch(/--ease-spring:\s*cubic-bezier\(\.22,\s*\.61,\s*\.36,\s*1\)/);
  });
});

describe('Motion — helpers', () => {
  it('motionClass returns Tailwind animation class', () => {
    expect(motionClass('fade-in')).toBe('animate-fade-in');
    expect(motionClass('scale-in')).toBe('animate-scale-in');
    expect(motionClass('unfold')).toBe('animate-unfold');
    expect(motionClass('enter')).toBe('animate-enter');
    expect(motionClass('slide-in-right')).toBe('animate-slide-in-right');
    expect(motionClass('fade-out')).toBe('animate-fade-out');
  });

  it('motionProps handles single variant', () => {
    expect(motionProps('fade-in')).toBe('animate-fade-in');
  });

  it('motionProps handles array of variants', () => {
    expect(motionProps(['fade-in', 'scale-in'])).toMatch(/animate-fade-in/);
    expect(motionProps(['fade-in', 'scale-in'])).toMatch(/animate-scale-in/);
  });

  it('motionProps returns empty string for undefined', () => {
    expect(motionProps(undefined)).toBe('');
    expect(motionProps()).toBe('');
  });

  it('transitionStyle composes valid CSS transition string', () => {
    expect(transitionStyle('opacity', 'base', 'standard')).toBe(
      'opacity 200ms cubic-bezier(.22,.61,.36,1)',
    );
    expect(transitionStyle('transform', 'slow', 'decelerate')).toBe(
      'transform 240ms cubic-bezier(.22,.61,.36,1)',
    );
    expect(transitionStyle('all', 'fast')).toBe('all 160ms cubic-bezier(.22,.61,.36,1)');
    expect(transitionStyle()).toBe('all 200ms cubic-bezier(.22,.61,.36,1)');
  });
});

describe('Motion — prefersReducedMotion', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('returns true when prefers-reduced-motion is set', () => {
    expect(prefersReducedMotion()).toBe(true);
  });

  it('returns false when prefers-reduced-motion is not set', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    expect(prefersReducedMotion()).toBe(false);
  });
});
