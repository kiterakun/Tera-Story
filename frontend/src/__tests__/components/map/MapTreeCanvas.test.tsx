import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

const capture = vi.hoisted(() => ({
  props: null as null | {
    fitView?: unknown;
    fitViewOptions?: unknown;
    nodesDraggable?: boolean;
    zoomOnPinch?: boolean;
    panOnDrag?: boolean;
    nodes: Array<{ id: string; data: { node: { name: string } } }>;
    onInit?: (instance: { fitView: () => Promise<boolean> }) => void;
  },
  fitView: vi.fn(() => Promise.resolve(true)),
  setViewport: vi.fn(() => Promise.resolve(true)),
  getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 0.5 })),
  screenToFlowPosition: vi.fn(() => ({ x: 0, y: 0 })),
  setCenter: vi.fn(() => Promise.resolve(true)),
  getZoom: vi.fn(() => 0.5),
  zoomIn: vi.fn(() => Promise.resolve(true)),
  zoomOut: vi.fn(() => Promise.resolve(true)),
}));

vi.mock('@xyflow/react', async () => {
  const React = await import('react');
  interface MockReactFlowProps {
    nodes: Array<{ id: string; data: { node: { name: string } } }>;
    onInit?: (instance: { fitView: () => Promise<boolean> }) => void;
    children?: React.ReactNode;
    [key: string]: unknown;
  }
  return {
    ReactFlow: (props: MockReactFlowProps) => {
      capture.props = props as typeof capture.props;
      React.useEffect(() => {
        props.onInit?.({ fitView: capture.fitView });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return React.createElement(
        'div',
        { 'data-testid': 'flow' },
        props.nodes.map((n) => React.createElement('span', { key: n.id }, n.data.node.name)),
        props.children,
      );
    },
    ReactFlowProvider: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
    useReactFlow: () => ({
      fitView: capture.fitView,
      setViewport: capture.setViewport,
      getViewport: capture.getViewport,
      screenToFlowPosition: capture.screenToFlowPosition,
      setCenter: capture.setCenter,
      getZoom: capture.getZoom,
      zoomIn: capture.zoomIn,
      zoomOut: capture.zoomOut,
    }),
    Background: () => null,
    Handle: () => null,
    Position: { Left: 'left', Right: 'right', Top: 'top', Bottom: 'bottom' },
  };
});

vi.mock('../../../i18n', () => ({
  useTranslation: () => ({
    map: {
      currentBadge: 'Current',
      status: { undiscovered: 'Unknown', known: 'Known', visited: 'Visited', cleared: 'Cleared' },
      tree: {
        fitView: 'Fit whole map',
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        locateCurrent: 'Go to my current location',
        expandAll: 'Expand all',
        collapseAll: 'Collapse all',
        searchPlaceholder: 'Search places…',
        searchNoResults: 'No places match.',
        expandNode: 'Expand subtree',
        collapseNode: 'Collapse subtree',
        noDescription: 'No description.',
        undiscoveredHint: 'Not discovered yet.',
        area: 'Area',
      },
    },
    playthrough: {
      tiers: { planet: 'Planet', region: 'Region', location: 'Location' },
      traveling: 'Traveling',
    },
  }),
}));

import { MapTreeCanvas } from '../../../components/map/MapTreeCanvas';
import type { MapNode } from '../../../services/mapApi';

const nodes: MapNode[] = [
  {
    _id: 'planet', worldId: 'w1', parentId: null, level: 2, tierType: 'planet',
    name: 'Planet', description: 'A planet.', pos: { x: 0.5, y: 0.5 }, status: 'known',
  },
  {
    _id: 'region', worldId: 'w1', parentId: 'planet', level: 3, tierType: 'region',
    name: 'Region', description: 'A region.', pos: { x: 0.5, y: 0.5 }, status: 'known',
  },
] as MapNode[];

describe('MapTreeCanvas viewport behavior', () => {
  it('fits exactly once at init and never via the fitView prop (no view snap-back on interaction)', () => {
    const { rerender } = render(
      <MapTreeCanvas
        nodes={nodes}
        currentNodeId="region"
        travelToId={null}
        selectedNodeId={null}
        locateRequest={null}
        onSelectNode={vi.fn()}
      />,
    );

    expect(capture.props?.fitView).toBeUndefined();
    expect(capture.props?.nodesDraggable).toBe(false);
    expect(capture.props?.zoomOnPinch).toBe(true);
    expect(capture.props?.panOnDrag).not.toBe(false);
    expect(capture.props?.nodes.map((n) => n.id)).toEqual(['planet', 'region']);
    expect(capture.fitView).toHaveBeenCalledTimes(1);

    // A later selection change (new nodes identity) must not refit.
    rerender(
      <MapTreeCanvas
        nodes={nodes}
        currentNodeId="region"
        travelToId={null}
        selectedNodeId="region"
        locateRequest={null}
        onSelectNode={vi.fn()}
      />,
    );
    // Even if ReactFlow re-invokes onInit, the guard keeps it to one fit.
    capture.props?.onInit?.({ fitView: capture.fitView });
    expect(capture.fitView).toHaveBeenCalledTimes(1);
  });
});
