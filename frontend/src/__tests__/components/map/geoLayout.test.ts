import { describe, it, expect } from 'vitest';
import { project, formatArea, compassDirection } from '../../../components/map/geoLayout';

describe('geoLayout', () => {
  it('projects normalised points into the 0..100 frame with padding', () => {
    expect(project({ x: 0, y: 0 })).toEqual({ cx: 10, cy: 10 });
    expect(project({ x: 1, y: 1 })).toEqual({ cx: 90, cy: 90 });
    expect(project({ x: 0.5, y: 0.5 })).toEqual({ cx: 50, cy: 50 });
    expect(project(undefined)).toEqual({ cx: 50, cy: 50 });
  });

  it('formats area with its unit', () => {
    expect(formatArea(1234.6)).toBe('1,235 km²');
    expect(formatArea(1234.6, 'năm ánh sáng')).toBe('1,235 năm ánh sáng');
    expect(formatArea(null)).toBe('');
  });

  it('derives compass direction from centre', () => {
    expect(compassDirection({ x: 0.5, y: 0.5 })).toBe('C');
    expect(compassDirection({ x: 0.9, y: 0.5 })).toBe('E');
    expect(compassDirection({ x: 0.5, y: 0.1 })).toBe('N');
    expect(compassDirection({ x: 0.1, y: 0.9 })).toBe('SW');
    expect(compassDirection(undefined)).toBe('C');
  });
});