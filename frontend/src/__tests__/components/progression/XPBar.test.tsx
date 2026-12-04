import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { XPBar } from '../../../components/progression/XPBar';

describe('XPBar', () => {
  it('renders a progressbar with proper aria values', () => {
    render(<XPBar currentXp={75} xpToNextLevel={100} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '75');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
  });

  it('clamps percent between 0 and 100', () => {
    const { rerender } = render(<XPBar currentXp={150} xpToNextLevel={100} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');

    rerender(<XPBar currentXp={-10} xpToNextLevel={100} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('treats a zero target as already full instead of NaN (W4-S04 must-do)', () => {
    render(<XPBar currentXp={0} xpToNextLevel={0} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '100');
    expect(bar.getAttribute('aria-valuetext')).toBe('100%');
  });

  it('names the bar from a token, not a hardcoded English string', () => {
    render(<XPBar currentXp={50} xpToNextLevel={100} />);
    // setup.ts pins the language to Vietnamese.
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-label',
      'XP tích lũy để lên cấp tiếp theo',
    );
  });

  it('uses the theme accent token rather than a fixed gold hex', () => {
    render(<XPBar currentXp={50} xpToNextLevel={100} />);
    const fill = screen.getByRole('progressbar').firstElementChild!;
    expect(fill.className).toContain('bg-accent');
    expect(fill.className).not.toMatch(/gold|amber|yellow/);
  });

  it('has no axe violations', async () => {
    const { container } = render(<XPBar currentXp={50} xpToNextLevel={100} animated />);
    expect((await axe(container)).violations).toEqual([]);
  });
});