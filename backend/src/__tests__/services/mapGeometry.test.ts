import { describe, it, expect } from 'vitest';
import {
  normalizePercents,
  directionBetween,
  buildAdjacencyMatrix,
  validateMapInvariants,
  continentAreaKm2,
  regionAreaKm2,
  locationAreaKm2,
  clampPoint,
} from '../../services/story/mapGeometry';

describe('mapGeometry', () => {
  it('normalizes percentages to sum to 100', () => {
    const p = normalizePercents([1, 1, 1]);
    expect(Math.round(p.reduce((a, b) => a + b, 0))).toBe(100);
  });

  it('distributes evenly when all zero', () => {
    const p = normalizePercents([0, 0, 0, 0]);
    expect(p.every((v) => Math.round(v) === 25)).toBe(true);
    expect(Math.round(p.reduce((a, b) => a + b, 0))).toBe(100);
  });

  it('computes nested areas', () => {
    expect(continentAreaKm2(1000, 50)).toBe(500);
    expect(regionAreaKm2(1000, 50, 40)).toBe(200);
    expect(locationAreaKm2(1000, 50, 40, 25)).toBe(50);
  });

  it('clamps points into [0,1]', () => {
    expect(clampPoint({ x: -1, y: 2 })).toEqual({ x: 0, y: 1 });
    expect(clampPoint(undefined)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('derives compass directions', () => {
    expect(directionBetween({ x: 0.5, y: 0.5 }, { x: 0.9, y: 0.5 })).toBe('E');
    expect(directionBetween({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.1 })).toBe('N');
    expect(directionBetween({ x: 0.5, y: 0.5 }, { x: 0.1, y: 0.9 })).toBe('SW');
  });

  it('builds a symmetric adjacency matrix', () => {
    const m = buildAdjacencyMatrix(['a', 'b', 'c'], new Map([['a', ['b']]]));
    expect(m[0]![1]).toBe(true);
    expect(m[1]![0]).toBe(true);
    expect(m[0]![2]).toBe(false);
  });

  it('flags asymmetric edges and bad sums', () => {
    const issues = validateMapInvariants({
      continentPercents: [60, 60],
      regionPercentsByContinent: [],
      locationPercentsByRegion: [],
      points: [{ x: 0.5, y: 0.5 }],
      edges: [{ from: 'a', to: 'b' }],
    });
    const messages = issues.map((i) => i.message).join('|');
    expect(messages).toContain('continent areaPercent sum');
    expect(messages).toContain('asymmetric');
  });

  it('passes a well-formed map', () => {
    const issues = validateMapInvariants({
      continentPercents: [50, 50],
      regionPercentsByContinent: [[100]],
      locationPercentsByRegion: [[100]],
      points: [{ x: 0.2, y: 0.2 }],
      edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }],
    });
    expect(issues).toHaveLength(0);
  });
});