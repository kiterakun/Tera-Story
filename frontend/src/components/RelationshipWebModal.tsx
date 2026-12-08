import { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize } from 'lucide-react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './map/map-canvas.css';
import type { Relationship, Character } from '../services/playthroughApi';
import { useTranslation } from '../i18n';
import { Modal, ModalBody } from '../design-system';
import { RELATIONSHIP_TYPE_COLORS, getRelationshipTypeColor } from '../design-system/colors';
import { getImageUrl } from '../utils/url';
import { cn } from '../design-system/cn';

interface RelationshipWebModalProps {
  isOpen: boolean;
  onClose: () => void;
  relationships: Relationship[];
  characters: Character[];
}

/**
 * Relationship web — React Flow canvas, same engine and visual language as
 * the map surfaces (cards + handles + pan/zoom/fit). Replaces the old
 * react-force-graph-2d canvas (that dependency is gone).
 */

const CARD_W = 140;
const CARD_H = 64;

/** Deterministic layout: connected NPCs circle the protagonist. */
function buildLayout(
  characters: Character[],
  relationships: Relationship[],
): { nodes: Node<Record<string, unknown>>[]; edges: Edge[] } {
  const charIdsInRels = new Set<string>();
  relationships.forEach((r) => {
    charIdsInRels.add(r.characterA._id);
    charIdsInRels.add(r.characterB._id);
  });

  const cast = characters.filter((c) => charIdsInRels.has(c._id) || c.role === 'protagonist');
  const protagonist = cast.find((c) => c.role === 'protagonist');
  const others = cast.filter((c) => c._id !== protagonist?._id);

  const positions = new Map<string, { x: number; y: number }>();
  if (protagonist) positions.set(protagonist._id, { x: 0, y: 0 });
  others.forEach((c, i) => {
    const angle = (i / Math.max(others.length, 1)) * 2 * Math.PI - Math.PI / 2;
    positions.set(c._id, {
      x: Math.cos(angle) * 280,
      y: Math.sin(angle) * 200,
    });
  });

  const nodes: Node<Record<string, unknown>>[] = cast.map((c) => ({
    id: c._id,
    type: 'relationshipNode',
    position: positions.get(c._id) ?? { x: 0, y: 0 },
    data: { character: c },
  }));

  const edges: Edge[] = relationships.map((r, i) => ({
    id: r._id ?? `rel-${i}`,
    source: r.characterA._id,
    target: r.characterB._id,
    label: r.type,
    style: { stroke: getRelationshipTypeColor(r.type).color, strokeWidth: 1.5 + r.intensity / 3 },
    labelStyle: { fill: 'var(--ink-2)', fontSize: 9 },
    labelBgStyle: { fill: 'var(--surface)', fillOpacity: 0.85 },
    labelBgPadding: [4, 2] as [number, number],
    labelBgBorderRadius: 4,
  }));

  return { nodes, edges };
}

/** One relationship card: portrait/initial, name, role. */
function RelationshipCard({ data, selected }: NodeProps) {
  const character = data.character as Character;
  const isProtagonist = character.role === 'protagonist';
  const ringColor = isProtagonist ? 'var(--accent)' : 'var(--info)';

  return (
    <div
      className={cn(
        'relative flex items-center gap-2 rounded-xl border bg-surface p-2 shadow-sm transition-shadow',
        isProtagonist ? 'border-accent/50' : 'border-line',
        selected ? 'ring-2 ring-accent/70' : '',
      )}
      style={{ width: CARD_W, height: CARD_H }}
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-xs font-bold"
        style={{ borderColor: ringColor, color: ringColor, background: 'var(--surface-2)' }}
      >
        {character.imageUrl ? (
          <img src={getImageUrl(character.imageUrl)} alt="" className="h-full w-full rounded-full object-cover" />
        ) : (
          character.name.charAt(0).toUpperCase()
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">{character.name}</span>
        <span className="block text-[10px] uppercase tracking-wide text-ink-2">
          {isProtagonist ? 'Protagonist' : 'NPC'}
        </span>
      </span>
      <span
        className="absolute -top-1 -right-1 h-3 w-3 rounded-full border-2 border-surface"
        style={{ background: ringColor }}
        aria-hidden="true"
      />
    </div>
  );
}

const nodeTypes = { relationshipNode: RelationshipCard };

function RelationshipFlow({
  relationships,
  characters,
  centerRequestId,
}: {
  relationships: Relationship[];
  characters: Character[];
  /** Bumped by the side listbox to center that character on the canvas. */
  centerRequestId: { id: string; seq: number } | null;
}) {
  const t = useTranslation();
  const rf = useReactFlow();
  const { nodes, edges } = useMemo(
    () => buildLayout(characters, relationships),
    [characters, relationships],
  );

  // First paint fits the whole web; later center requests come from the
  // listbox (centerRequestId), never re-fit on every data change.
  const didFit = useRef(false);
  useEffect(() => {
    if (didFit.current) return;
    didFit.current = true;
    const timer = setTimeout(() => {
      rf.fitView({ padding: 0.1, maxZoom: 1.2, duration: 300 });
    }, 60);
    return () => clearTimeout(timer);
  }, [rf]);

  useEffect(() => {
    if (!centerRequestId) return;
    const node = nodes.find((n) => n.id === centerRequestId.id);
    if (!node) return;
    void rf.setCenter(node.position.x + CARD_W / 2, node.position.y + CARD_H / 2, {
      zoom: Math.max(rf.getZoom(), 0.9),
      duration: 400,
    });
  }, [centerRequestId, nodes, rf]);

  const zoomBy = (factor: number) => {
    const vp = rf.getViewport();
    void rf.setViewport(
      { ...vp, zoom: Math.min(2, Math.max(0.2, vp.zoom * factor)) },
      { duration: 200 },
    );
  };

  return (
    <div className="relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        panOnDrag
        zoomOnScroll
        zoomOnPinch
        zoomOnDoubleClick={false}
        minZoom={0.2}
        maxZoom={2}
        onlyRenderVisibleElements
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="var(--line)" />
      </ReactFlow>

      <div className="absolute bottom-4 right-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => zoomBy(1.25)}
          aria-label={t.relationship.zoomIn}
          title={t.relationship.zoomIn}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface/90 text-ink-2 shadow-sm backdrop-blur transition-colors hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ZoomIn size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(0.8)}
          aria-label={t.relationship.zoomOut}
          title={t.relationship.zoomOut}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface/90 text-ink-2 shadow-sm backdrop-blur transition-colors hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ZoomOut size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => rf.fitView({ padding: 0.1, maxZoom: 1.2, duration: 300 })}
          aria-label={t.relationship.fitToScreen}
          title={t.relationship.fitToScreen}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface/90 text-ink-2 shadow-sm backdrop-blur transition-colors hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Maximize size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function RelationshipWebModal({ isOpen, onClose, relationships, characters }: RelationshipWebModalProps) {
  const t = useTranslation();
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [centerRequestId, setCenterRequestId] = useState<{ id: string; seq: number } | null>(null);
  const centerSeq = useRef(0);

  // Flat node list for the side navigation listbox (kept from the old
  // canvas version: keyboard users can walk the cast without touching the
  // canvas; focusing a card centers it on the flow).
  const cast = useMemo(() => {
    if (!isOpen) return [] as Character[];
    const charIdsInRels = new Set<string>();
    relationships.forEach((r) => {
      charIdsInRels.add(r.characterA._id);
      charIdsInRels.add(r.characterB._id);
    });
    return characters.filter((c) => charIdsInRels.has(c._id) || c.role === 'protagonist');
  }, [isOpen, relationships, characters]);

  useEffect(() => {
    if (!isOpen) return;
    /* eslint-disable react-hooks/set-state-in-effect */
    setFocusedIndex(0);
    setCenterRequestId(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [isOpen]);

  const focusCharacter = (index: number) => {
    const bounded = ((index % cast.length) + cast.length) % Math.max(cast.length, 1);
    setFocusedIndex(bounded);
    centerSeq.current += 1;
    setCenterRequestId({ id: cast[bounded]?._id ?? '', seq: centerSeq.current });
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={`${t.storyReader.rpgPanel} — ${t.relationship.webTitle}`}
      size="xl"
      className="max-w-5xl h-[85vh] overflow-hidden rounded-2xl"
    >
      <ModalBody className="flex-1 relative bg-bg p-0 flex flex-col md:flex-row">
        <div className="flex-1 relative">
          <ReactFlowProvider>
            <RelationshipFlow
              relationships={relationships}
              characters={characters}
              centerRequestId={centerRequestId}
            />
          </ReactFlowProvider>
        </div>

        {/* Character navigation list */}
        <div className="md:w-56 border-t md:border-t-0 md:border-l border-line p-3 bg-surface flex flex-col gap-2">
          <h4 className="text-xs font-semibold text-ink-2 uppercase tracking-wider">
            {t.characterPanel.characters}
          </h4>
          <div
            role="listbox"
            aria-label={t.characterPanel.characters}
            aria-orientation="vertical"
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
                event.preventDefault();
                focusCharacter(focusedIndex + 1);
              } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
                event.preventDefault();
                focusCharacter(focusedIndex - 1);
              } else if (event.key === 'Home') {
                event.preventDefault();
                focusCharacter(0);
              } else if (event.key === 'End') {
                event.preventDefault();
                focusCharacter(cast.length - 1);
              }
            }}
            className="flex flex-col gap-1 max-h-60 md:max-h-full overflow-y-auto"
          >
            {cast.length === 0 && (
              <p className="text-xs text-ink-2/60 italic">
                {t.relationship.noCharacters}
              </p>
            )}
            {cast.map((c, idx) => (
              <button
                key={c._id}
                ref={(el) => { buttonRefs.current[idx] = el; }}
                type="button"
                role="option"
                aria-selected={idx === focusedIndex}
                aria-label={c.name}
                tabIndex={idx === focusedIndex ? 0 : -1}
                onClick={() => focusCharacter(idx)}
                onFocus={() => focusCharacter(idx)}
                className={cn(
                  'flex items-center gap-2 text-left text-sm rounded-md px-2 py-1.5 transition-colors',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  idx === focusedIndex
                    ? 'bg-accent/10 text-accent'
                    : 'text-ink hover:bg-surface-2',
                )}
              >
                {c.imageUrl ? (
                  <img
                    src={getImageUrl(c.imageUrl)}
                    alt=""
                    className="h-6 w-6 rounded-full object-cover border border-line shrink-0"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-2 border border-line text-xs font-bold text-ink-2 shrink-0">
                    {c.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="truncate">{c.name}</span>
              </button>
            ))}
          </div>
          <div className="mt-2 text-[10px] text-ink-2/60">
            {t.relationship.navigationHint}
          </div>
        </div>

        {/* Legend */}
        <div className="absolute top-4 left-4 bg-surface/80 backdrop-blur-md border border-line p-3 rounded-xl shadow-lg">
          <h4 className="text-xs font-semibold text-ink-2 mb-2 uppercase tracking-wider">
            {t.relationship.legend}
          </h4>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            {(Object.keys(RELATIONSHIP_TYPE_COLORS) as Array<keyof typeof RELATIONSHIP_TYPE_COLORS>).map((key) => (
              <div key={key} data-testid="relationship-legend-item" className="flex items-center gap-1.5">
                <span className={cn('w-2 h-2 rounded-full', RELATIONSHIP_TYPE_COLORS[key].swatchClass)} aria-hidden="true" />
                <span className="text-[10px] text-ink capitalize">{(t.relationship as Record<string, string>)[key] || key}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 text-[9px] text-ink-2/60 italic">
            {t.relationship.intensityHint}
          </div>
        </div>
      </ModalBody>
    </Modal>
  );
}
