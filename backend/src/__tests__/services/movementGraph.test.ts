import { describe, it, expect } from 'vitest';
import {
  toKm,
  areaUnitToKm2,
  nodeRadiusKm,
  weightKm,
  edgeAllowed,
  reachableWithin,
  reconstructPath,
  type MovementGraph,
  type MovementNode,
} from '../../services/story/movementGraph';
import type { IMovement } from '../../types/character.types';

function node(partial: Partial<MovementNode> & { id: string }): MovementNode {
  return {
    tierType: 'location',
    level: 4,
    pos: { x: 0.5, y: 0.5 },
    connectedNodeIds: [],
    ...partial,
  };
}

const foot: IMovement = { mode: 'foot', range: 10, unit: 'km', costPerKm: 1 };

describe('movementGraph units', () => {
  it('converts movement ranges to km', () => {
    expect(toKm(0, 'km')).toBe(Infinity);
    expect(toKm(5, 'km')).toBe(5);
    expect(toKm(1000, 'm')).toBe(1);
    expect(toKm(1, 'thiên lý')).toBe(500);
    expect(toKm(1, 'vũ trụ')).toBe(Infinity);
  });

  it('converts areas to km² and derives radius', () => {
    expect(areaUnitToKm2(1, 'ha')).toBeCloseTo(0.01);
    expect(areaUnitToKm2(1, 'nghìn km²')).toBe(1000);
    expect(nodeRadiusKm(0)).toBe(0);
    expect(nodeRadiusKm(Math.PI, 'km²')).toBeCloseTo(1);
  });
});

describe('weightKm', () => {
  it('uses an explicit edge override when present', () => {
    const a = node({ id: 'a', edgeMeta: { b: { weightKm: 42 } } });
    const b = node({ id: 'b' });
    expect(weightKm(a, b)).toBe(42);
  });

  it('falls back to a positive heuristic', () => {
    const a = node({ id: 'a', area: Math.PI, areaUnit: 'km²' });
    const b = node({ id: 'b', area: Math.PI, areaUnit: 'km²', pos: { x: 0.9, y: 0.5 } });
    expect(weightKm(a, b)).toBeGreaterThan(0);
  });

  it('charges outer space between separate planet-level branches', () => {
    const a = node({ id: 'a', tierType: 'planet', level: 2, area: 1e9, areaUnit: 'tỷ km²' });
    const b = node({ id: 'b', tierType: 'planet', level: 2, area: 1e9, areaUnit: 'tỷ km²' });
    expect(weightKm(a, b)).toBeGreaterThan(1e12);
  });

  it('charges little to move within a parent (planet -> its super-continent)', () => {
    const planet = node({ id: 'p', tierType: 'planet', level: 2, area: 1e9, areaUnit: 'tỷ km²' });
    const sc = node({
      id: 's',
      tierType: 'super-continent',
      level: 2,
      parentId: 'p',
      area: 2e8,
      areaUnit: 'tỷ km²',
      pos: { x: 0.5, y: 0.5 },
    });
    expect(weightKm(planet, sc)).toBeLessThan(1000);
  });

  it('keeps low-tier siblings (regions) cheap', () => {
    const a = node({ id: 'a', tierType: 'region', level: 3, area: 1, areaUnit: 'triệu km²', pos: { x: 0.2, y: 0.5 } });
    const b = node({ id: 'b', tierType: 'region', level: 3, area: 1, areaUnit: 'triệu km²', pos: { x: 0.8, y: 0.5 } });
    expect(weightKm(a, b)).toBeLessThan(1e6);
  });

  it('charges space between low-tier nodes in different branches', () => {
    const a = node({ id: 'a', tierType: 'region', level: 3, parentId: 'p1', area: 1, areaUnit: 'triệu km²' });
    const b = node({ id: 'b', tierType: 'region', level: 3, parentId: 'p2', area: 1, areaUnit: 'triệu km²' });
    expect(weightKm(a, b)).toBeGreaterThan(1e12);
  });
});

describe('edgeAllowed (portal gating)', () => {
  const a = node({ id: 'a', edgeMeta: { b: { portal: true } } });
  const b = node({ id: 'b' });

  it('blocks portal edges for normal movement', () => {
    expect(edgeAllowed(a, b, foot)).toBe(false);
  });

  it('gives portal edges near-zero weight so finite-range teleporters can cross planets', () => {
    const p1 = node({ id: 'p1', tierType: 'planet', level: 2, area: 1e9, areaUnit: 'tỷ km²', connectedNodeIds: ['p2'], edgeMeta: { p2: { portal: true } } });
    const p2 = node({ id: 'p2', tierType: 'planet', level: 2, area: 1e9, areaUnit: 'tỷ km²', connectedNodeIds: ['p1'], edgeMeta: { p1: { portal: true } } });
    expect(weightKm(p1, p2)).toBeLessThan(1);

    const graph: MovementGraph = new Map([['p1', p1], ['p2', p2]]);
    const teleporter: IMovement = { mode: 'teleport', range: 5, unit: 'km' };
    expect(reachableWithin('p1', teleporter, graph).has('p2')).toBe(true);
    // Foot mode still cannot use the portal at all.
    expect(reachableWithin('p1', foot, graph).has('p2')).toBe(false);
  });

  it('allows portal edges for teleport mode', () => {
    const tp: IMovement = { mode: 'teleport', range: 0, unit: 'km' };
    expect(edgeAllowed(a, b, tp)).toBe(true);
  });
});

describe('reachableWithin (Dijkstra)', () => {
  it('reaches only nodes within range', () => {
    const graph: MovementGraph = new Map();
    graph.set('S', node({ id: 'S', connectedNodeIds: ['A', 'B'] }));
    graph.set('A', node({ id: 'A', connectedNodeIds: ['S', 'C'] }));
    graph.set('B', node({ id: 'B', connectedNodeIds: ['S'] }));
    graph.set('C', node({ id: 'C', connectedNodeIds: ['A'] }));
    // Give explicit cheap edges so the test is deterministic.
    for (const [u, n] of graph) {
      n.edgeMeta = {};
      for (const v of n.connectedNodeIds) n.edgeMeta[v] = { weightKm: u === 'S' && v === 'B' ? 100 : 3 };
    }

    const reach = reachableWithin('S', foot, graph);
    expect(reach.has('S')).toBe(true);
    expect(reach.has('A')).toBe(true);
    expect(reach.has('C')).toBe(true); // S->A->C = 6km ≤ 10
    expect(reach.has('B')).toBe(false); // 100km > 10
    expect(reach.get('C')!.costKm).toBeCloseTo(6);
  });

  it('treats range 0 as unlimited within the graph', () => {
    const graph: MovementGraph = new Map();
    graph.set('S', node({ id: 'S', connectedNodeIds: ['A'], edgeMeta: { A: { weightKm: 1e9 } } }));
    graph.set('A', node({ id: 'A', connectedNodeIds: ['S'] }));
    const tp: IMovement = { mode: 'teleport', range: 0, unit: 'km' };
    const reach = reachableWithin('S', tp, graph);
    expect(reach.has('A')).toBe(true);
  });

  it('reconstructs a path', () => {
    const graph: MovementGraph = new Map();
    graph.set('S', node({ id: 'S', connectedNodeIds: ['A'], edgeMeta: { A: { weightKm: 3 } } }));
    graph.set('A', node({ id: 'A', connectedNodeIds: ['S', 'C'], edgeMeta: { C: { weightKm: 3 } } }));
    graph.set('C', node({ id: 'C', connectedNodeIds: ['A'] }));
    const reach = reachableWithin('S', foot, graph);
    expect(reconstructPath(reach, 'S', 'C')).toEqual(['S', 'A', 'C']);
  });

  it('does not cross a portal edge in foot mode', () => {
    const graph: MovementGraph = new Map();
    graph.set('S', node({ id: 'S', connectedNodeIds: ['P'], edgeMeta: { P: { portal: true } } }));
    graph.set('P', node({ id: 'P', connectedNodeIds: ['S'] }));
    const reach = reachableWithin('S', foot, graph);
    expect(reach.has('P')).toBe(false);
  });
});