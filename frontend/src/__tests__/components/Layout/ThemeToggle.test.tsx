import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeToggle } from '../../../components/Layout/ThemeToggle';
import type { AppTheme } from '../../../stores/uiStore';

// Mock the UI store — selector-aware so it matches the new ThemeToggle usage.
const mockSetTheme = vi.fn();
const mockState = { theme: 'mist' as AppTheme, setTheme: mockSetTheme };
vi.mock('../../../stores/uiStore', () => ({
  useUIStore: vi.fn((selector?: (s: typeof mockState) => unknown) =>
    typeof selector === 'function' ? selector(mockState) : mockState,
  ),
}));

describe('ThemeToggle', () => {
  beforeEach(() => {
    mockSetTheme.mockClear();
  });

  it('renders as a button with aria-label', () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole('button');
    expect(btn).toHaveAttribute('aria-label');
    expect(btn.getAttribute('aria-label')).toMatch(/switch theme/i);
  });

  it('has min-h and min-w of 44px for touch target', () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole('button');
    expect(btn).toHaveClass('min-h-[44px]');
    expect(btn).toHaveClass('min-w-[44px]');
  });

  it('calls setTheme with the next theme in cycle', () => {
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole('button'));
    // mist → dusk (Design cycle: mist → dusk → library → moon → mist)
    expect(mockSetTheme).toHaveBeenCalledWith('dusk');
  });

  it('exposes the current theme for styling/debugging', () => {
    render(<ThemeToggle />);
    expect(screen.getByRole('button')).toHaveAttribute('data-theme-current', 'mist');
  });

  it('has focus-visible ring for keyboard accessibility', () => {
    render(<ThemeToggle />);
    expect(screen.getByRole('button').className).toMatch(/focus-visible:ring/);
  });
});
