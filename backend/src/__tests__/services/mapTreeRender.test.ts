import { describe, it, expect } from 'vitest';
import {
  renderFullMapTree,
  buildMapGeographyBlock,
} from '../../services/story/mapTreeRender';
import type { IMapNodeRef, IWorldSnapshot } from '../../types/agent.types';

type T = IWorldSnapshot['mapTree'];

function n(partial: Partial<IMapNodeRef> & { id: string; name: string }): IMapNodeRef {
  return {
    tierType: 'location',
    level: 4,
    description: '',
    status: 'active',
    pos: { x: 0.5, y: 0.5 },
    parentId: null,
    neighborIds: [],
    connectedNodeIds: [],
    ...partial,
  };
}

const tree: T = {
  scale: 'planet',
  currentNodeId: 'r4',
  nodes: [
    n({ id: 'r0', name: 'VuTru', tierType: 'multiverse', level: 0, parentId: null }),
    n({ id: 'r1', name: 'ThienHa', tierType: 'world', level: 1, parentId: 'r0' }),
    n({ id: 'r2', name: 'TraiDat', tierType: 'planet', level: 2, parentId: 'r1', area: 510, areaUnit: 'triệu km²' }),
    n({ id: 'r3', name: 'ChauA', tierType: 'region', level: 3, parentId: 'r2', area: 44, areaUnit: 'triệu km²' }),
    n({
      id: 'r4',
      name: 'VietNam',
      tierType: 'location',
      level: 4,
      parentId: 'r3',
      area: 0.33,
      areaUnit: 'triệu km²',
      dynamicStats: { danger: 'high', pop: 100 },
    }),
    n({ id: 'r5', name: 'Campuchia', tierType: 'location', level: 4, parentId: 'r3', area: 0.18, areaUnit: 'triệu km²' }),
    n({ id: 'r6', name: 'ChauAu', tierType: 'region', level: 3, parentId: 'r2', area: 10, areaUnit: 'triệu km²' }),
  ],
};

describe('renderFullMapTree', () => {
  it('renders every branch and tier as an indented tree', () => {
    const out = renderFullMapTree(tree);
    expect(out).toContain('VuTru (multiverse)');
    expect(out).toContain('ThienHa (world)');
    expect(out).toContain('ChauAu (region'); // other branch is present
    expect(out).toContain('[id:r6]');
    // Indentation reflects depth: root no indent, location (depth 4) indented by 8 spaces.
    expect(out).toMatch(/^ {8}\* VietNam/m);
  });

  it('marks the current node with *', () => {
    const out = renderFullMapTree(tree);
    expect(out).toContain('* VietNam');
  });

  it('shows dynamicStats for current, ancestors and same-level nodes only', () => {
    const withAnc = { ...tree, nodes: tree.nodes.map((x) =>
      x.id === 'r3' ? { ...x, mandatory: { climate: 'tropical' } } : x,
    ) };
    const out = renderFullMapTree(withAnc);
    // current node stats
    expect(out).toContain('danger=high');
    // ancestor stats
    expect(out).toContain('climate=tropical');
    // other region (same level as ancestor r3) has no stats to show -> no braces
    expect(out).not.toContain('ChauAu (region, 10 triệu km²) [id:r6] {');
  });

  it('hides area for unbounded tiers (multiverse/world)', () => {
    const out = renderFullMapTree(tree);
    expect(out).toContain('VuTru (multiverse)');
    expect(out).not.toContain('VuTru (multiverse,');
  });
});

describe('buildMapGeographyBlock', () => {
  it('includes current, chain, movement and the full tree', () => {
    const movement: IWorldSnapshot['movement'] = {
      mode: 'foot',
      range: 10,
      unit: 'km',
      reachable: [{ id: 'r5', name: 'Campuchia', tierType: 'location', level: 4, costKm: 2, direction: 'SW', path: ['r5'] }],
    };
    const out = buildMapGeographyBlock(tree, movement);
    expect(out).toContain('Current: VietNam');
    expect(out).toContain('Location in the world:');
    expect(out).toContain('Travel capability: mode=foot');
    expect(out).toContain('Reachable by movement:');
    expect(out).toContain('── FULL MAP TREE ──');
    expect(out).toContain('[id:r6]');
  });

  it('states area is infinite for multiverse / world scales', () => {
    const mv = buildMapGeographyBlock({ ...tree, scale: 'multiverse' });
    expect(mv).toContain('Area: infinite');
    const wd = buildMapGeographyBlock({ ...tree, scale: 'world' });
    expect(wd).toContain('Area: infinite');
    // planet scale has a finite area -> no infinite note
    expect(buildMapGeographyBlock(tree)).not.toContain('Area: infinite');
  });

  it('returns empty string when there are no nodes', () => {
    expect(buildMapGeographyBlock(undefined)).toBe('');
    expect(buildMapGeographyBlock({ scale: 'planet', nodes: [], currentNodeId: null })).toBe('');
  });

  it('respects reachableLimit (0 = unlimited)', () => {
    const movement: IWorldSnapshot['movement'] = {
      mode: 'foot',
      range: 10,
      unit: 'km',
      reachable: [
        { id: 'r5', name: 'A', tierType: 'location', level: 4, costKm: 1, direction: 'S', path: [] },
        { id: 'r6', name: 'B', tierType: 'region', level: 3, costKm: 2, direction: 'N', path: [] },
      ],
    };
    const limited = buildMapGeographyBlock(tree, movement, { reachableLimit: 1 });
    expect(limited).toContain('A (location');
    expect(limited).not.toContain('B (region');
    const all = buildMapGeographyBlock(tree, movement, { reachableLimit: 0 });
    expect(all).toContain('A (location');
    expect(all).toContain('B (region');
  });
});