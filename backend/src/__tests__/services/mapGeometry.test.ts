import { describe, it, expect } from 'vitest';
import {
  directionBetween,
  buildAdjacencyMatrix,
  validateMapInvariants,
  clampPoint,
} from '../../services/story/mapGeometry';

describe('mapGeometry', () => {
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

  it('flags asymmetric edges', () => {
    const issues = validateMapInvariants({
      points: [{ x: 0.5, y: 0.5 }],
      edges: [{ from: 'a', to: 'b' }],
    });
    const messages = issues.map((i) => i.message).join('|');
    expect(messages).toContain('asymmetric');
  });

  it('flags out-of-range points', () => {
    const issues = validateMapInvariants({
      points: [{ x: -0.2, y: 1.4 }],
      edges: [],
    });
    expect(issues.length).toBe(1);
    expect(issues[0]!.message).toContain('out of [0,1]');
  });

  it('passes a well-formed map', () => {
    const issues = validateMapInvariants({
      points: [{ x: 0.2, y: 0.2 }],
      edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }],
    });
    expect(issues).toHaveLength(0);
  });
});