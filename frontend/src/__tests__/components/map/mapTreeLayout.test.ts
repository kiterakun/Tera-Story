import { describe, expect, it } from 'vitest';
import {
  buildMapTreeModel,
  defaultCollapsedIds,
  layoutMapTree,
  ancestorsOf,
} from '../../../components/map/mapTreeLayout';
import type { MapNode } from '../../../services/mapApi';

function node(partial: Partial<MapNode> & { _id: string }): MapNode {
  return {
    worldId: 'w1',
    parentId: null,
    level: 0,
    tierType: 'planet',
    name: partial._id,
    description: '',
    pos: { x: 0.5, y: 0.5 },
    status: 'known',
    ...partial,
  } as MapNode;
}

const forest: MapNode[] = [
  node({ _id: 'planet', name: 'Planet', tierType: 'planet', level: 2 }),
  node({ _id: 'region-a', name: 'Region A', parentId: 'planet', tierType: 'region', level: 3 }),
  node({ _id: 'region-b', name: 'Region B', parentId: 'planet', tierType: 'region', level: 3 }),
  node({ _id: 'loc-a1', name: 'Camp A1', parentId: 'region-a', tierType: 'location', level: 4 }),
  node({ _id: 'loc-a2', name: 'Camp A2', parentId: 'region-a', tierType: 'location', level: 4 }),
  node({ _id: 'loc-b1', name: 'Camp B1', parentId: 'region-b', tierType: 'location', level: 4 }),
  // Orphan: parent absent from the scoped set → its own root.
  node({ _id: 'orphan', name: 'Orphan', parentId: 'missing', tierType: 'region', level: 3 }),
];

describe('mapTreeLayout', () => {
  it('builds a forest with orphan subtrees as roots', () => {
    const model = buildMapTreeModel(forest);
    expect(model.roots).toEqual(['planet', 'orphan']);
    expect(model.parentOf.get('loc-a1')).toBe('region-a');
    expect(model.parentOf.get('orphan')).toBeNull();
  });

  it('frontier-masks undiscovered subtrees', () => {
    const nodes = forest.map((n) => (n._id === 'region-a' ? { ...n, status: 'undiscovered' } : n));
    const model = buildMapTreeModel(nodes);
    expect(model.parentOf.has('region-a')).toBe(true);
    expect(model.isMasked('region-a')).toBe(true);
    // Descendants of the fog frontier are pruned entirely.
    expect(model.parentOf.has('loc-a1')).toBe(false);
    expect(model.parentOf.has('loc-a2')).toBe(false);
    expect(model.childrenOf.get('region-a')).toEqual([]);
  });

  it('defaults to expanding only the path to the current node', () => {
    const model = buildMapTreeModel(forest);
    const collapsed = defaultCollapsedIds(model, 'loc-a1');
    // Path planet → region-a → loc-a1 is open; region-b subtree is collapsed.
    expect(collapsed.has('region-a')).toBe(false);
    expect(collapsed.has('planet')).toBe(false);
    expect(collapsed.has('region-b')).toBe(true);
    expect(ancestorsOf(model, 'loc-a1')).toEqual(['region-a', 'planet']);
  });

  it('lays out visible nodes with parent left of children and siblings stacked', () => {
    const layout = layoutMapTree(forest, new Set());
    expect(layout.visible).toHaveLength(7);
    expect(layout.positions.size).toBe(7);
    const px = (id: string) => layout.positions.get(id)!;
    expect(px('planet').x).toBeLessThan(px('region-a').x);
    expect(px('region-a').x).toBeLessThan(px('loc-a1').x);
    expect(px('loc-a1').y).not.toBe(px('loc-a2').y);
    expect(layout.links).toContainEqual({ source: 'planet', target: 'region-b' });
  });

  it('collapse prunes the subtree and reports the hidden descendant count', () => {
    const layout = layoutMapTree(forest, new Set(['region-a']));
    const ids = layout.visible.map((v) => v.node._id);
    expect(ids).toContain('region-a');
    expect(ids).not.toContain('loc-a1');
    expect(layout.hiddenDescendantCount.get('region-a')).toBe(2);
    expect(layout.positions.has('loc-a1')).toBe(false);
  });
});
