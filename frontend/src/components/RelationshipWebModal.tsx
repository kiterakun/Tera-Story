import { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize } from 'lucide-react';
import ForceGraph2D from 'react-force-graph-2d';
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

interface ForceGraphRef {
  zoomToFit: (duration?: number, padding?: number) => void;
  centerAt: (x?: number, y?: number, duration?: number) => void;
  /** No-arg call returns the current scale; with args it sets the scale. */
  zoom: {
    (): number;
    (scale: number, duration?: number): void;
  };
  /** Get the live d3 force so its parameters (distance/strength) can be tuned. */
  d3Force(name: string): { distance?: (d: number) => unknown; strength?: (s: number) => unknown } | undefined;
  d3ReheatSimulation(): unknown;
}

interface GraphNode {
  id: string;
  name: string;
  val: number;
  color: string;
  imageUrl?: string;
  role: string;
  x?: number;
  y?: number;
}

interface GraphLink {
  source: string;
  target: string;
  type: string;
  intensity: number;
  color: string;
}

const NODE_SIZE = 14;

/**
 * Canvas 2D `fillStyle`/`strokeStyle` do NOT resolve CSS `var()` references
 * (unlike SVG attributes) — assigning `"var(--success)"` is ignored and the
 * context keeps its previous value, which is why links rendered black. Resolve
 * each token to its concrete computed color before handing it to the canvas.
 */
function resolveCssVar(value: string): string {
  const match = /^var\((--[\w-]+)\)$/.exec(value.trim());
  if (!match) return value;
  const resolved = getComputedStyle(document.documentElement).getPropertyValue(match[1]!).trim();
  return resolved || value;
}

export function RelationshipWebModal({ isOpen, onClose, relationships, characters }: RelationshipWebModalProps) {
  const t = useTranslation();
  const fgRef = useRef<ForceGraphRef | null>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [focusedIndex, setFocusedIndex] = useState(0);

  const { nodes, links } = useMemo(() => {
    if (!isOpen) return { nodes: [] as GraphNode[], links: [] as GraphLink[] };
    const charIdsInRels = new Set<string>();
    relationships.forEach((r) => {
      charIdsInRels.add(r.characterA._id);
      charIdsInRels.add(r.characterB._id);
    });

    const graphNodes: GraphNode[] = characters
      .filter((c) => charIdsInRels.has(c._id) || c.role === 'protagonist')
      .map((c) => {
        const relColor = c.role === 'protagonist'
          ? 'var(--accent)'
          : 'var(--info)';
        return {
          id: c._id,
          name: c.name,
          val: c.role === 'protagonist' ? NODE_SIZE + 4 : NODE_SIZE,
          color: resolveCssVar(relColor),
          imageUrl: getImageUrl(c.imageUrl),
          role: c.role,
        };
      });
    const graphLinks: GraphLink[] = relationships.map((r) => ({
      source: r.characterA._id,
      target: r.characterB._id,
      type: r.type,
      intensity: r.intensity,
      color: resolveCssVar(getRelationshipTypeColor(r.type).color),
    }));
    return { nodes: graphNodes, links: graphLinks };
  }, [isOpen, relationships, characters]);

  // Stable graphData reference — a new object literal each render would make
  // force-graph re-create the simulation and reset the forces we configure.
  const graphData = useMemo(() => ({ nodes, links }), [nodes, links]);

  // Configure the live d3 forces via the ref (d3Force is a ref method, not a
  // prop). Without this the default link distance is smaller than a node
  // diameter, so unconnected/dragged nodes snap back on top of each other.
  useEffect(() => {
    if (!isOpen) return;
    const fg = fgRef.current;
    if (!fg) return;
    fg.d3Force('link')?.distance?.(140);
    fg.d3Force('charge')?.strength?.(-700);
    fg.d3ReheatSimulation();
  }, [isOpen, graphData]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      fgRef.current?.zoomToFit(400, 60);
    }, 500);
    return () => clearTimeout(timer);
  }, [isOpen, nodes, links]);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setFocusedIndex(0);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [isOpen]);

  const focusNode = (index: number) => {
    const length = Math.max(nodes.length, 1);
    const bounded = ((index % length) + length) % length;
    setFocusedIndex(bounded);
    const node = nodes[bounded];
    if (node && typeof node.x === 'number' && typeof node.y === 'number') {
      fgRef.current?.centerAt(node.x, node.y, 600);
      fgRef.current?.zoom(3, 600);
    }
  };

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      focusNode(focusedIndex + 1);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      focusNode(focusedIndex - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusNode(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusNode(nodes.length - 1);
    }
  };

  // Preload character images into a cache (avoids allocating new Image() per frame)
  const imageCache = useRef<Map<string, HTMLImageElement>>(new Map());
  useEffect(() => {
    if (!isOpen) return;
    const cache = imageCache.current;
    nodes.forEach((node) => {
      if (node.imageUrl && !cache.has(node.id)) {
        const img = new Image();
        img.onload = () => { cache.set(node.id, img); };
        img.src = node.imageUrl;
      }
    });
    return () => { cache.clear(); };
  }, [isOpen, nodes]);

  // Resolve label/fallback colors once per render (canvas can't use var()).
  const surfaceColor = resolveCssVar('var(--surface)');
  const inkColor = resolveCssVar('var(--ink)');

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
          <ForceGraph2D
            ref={fgRef}
            graphData={graphData}
            nodeLabel="name"
            nodeColor="color"
            nodeRelSize={NODE_SIZE}
            linkColor="color"
            linkWidth={(link: GraphLink) => 1.5 + (link.intensity / 3)}
            linkDirectionalParticles={(link: GraphLink) => link.intensity / 3}
            linkDirectionalParticleSpeed={(link: GraphLink) => link.intensity * 0.0015}
            d3AlphaDecay={0.02}
            d3VelocityDecay={0.15}
            warmupTicks={120}
            onNodeClick={(node: GraphNode) => {
              fgRef.current?.centerAt(node.x, node.y, 1000);
              fgRef.current?.zoom(3, 2000);
            }}
            nodeCanvasObject={(node: GraphNode, ctx, globalScale) => {
              const r = node.val;
              const x = node.x ?? 0;
              const y = node.y ?? 0;

              // Outer ring — accent for protagonist, info for NPC
              ctx.beginPath();
              ctx.arc(x, y, r + 2, 0, 2 * Math.PI, false);
              ctx.fillStyle = node.color;
              ctx.fill();

              // Inner circle — image or fallback
              const cachedImg = imageCache.current.get(node.id);
              if (cachedImg && cachedImg.complete) {
                ctx.save();
                ctx.beginPath();
                ctx.arc(x, y, r, 0, 2 * Math.PI, false);
                ctx.clip();
                ctx.drawImage(cachedImg, x - r, y - r, r * 2, r * 2);
                ctx.restore();
              } else {
                // Fallback: colored circle with initial
                ctx.beginPath();
                ctx.arc(x, y, r, 0, 2 * Math.PI, false);
                ctx.fillStyle = surfaceColor;
                ctx.fill();
                ctx.fillStyle = node.color;
                ctx.font = `bold ${r}px Sans-Serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(node.name.charAt(0).toUpperCase(), x, y);
              }

              // Label below node
              const fontSize = 11 / globalScale;
              ctx.font = `${fontSize}px Sans-Serif`;
              const textWidth = ctx.measureText(node.name).width;
              const padX = fontSize * 0.3;
              const labelY = y + r + fontSize + 2;

              ctx.fillStyle = surfaceColor;
              ctx.beginPath();
              ctx.roundRect(
                x - textWidth / 2 - padX,
                labelY - fontSize / 2 - 1,
                textWidth + padX * 2,
                fontSize + 2,
                4,
              );
              ctx.fill();

              ctx.fillStyle = inkColor;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(node.name, x, labelY);
            }}
          />

          {/* Controls Overlay */}
          <div className="absolute bottom-4 right-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => fgRef.current?.zoom((fgRef.current?.zoom() ?? 1) * 1.2, 400)}
              aria-label={t.relationship.zoomIn}
              className="p-2 bg-surface/80 border border-line text-ink-2 hover:text-ink rounded-lg backdrop-blur shadow hover:bg-surface-2/80 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ZoomIn size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => fgRef.current?.zoom((fgRef.current?.zoom() ?? 1) / 1.2, 400)}
              aria-label={t.relationship.zoomOut}
              className="p-2 bg-surface/80 border border-line text-ink-2 hover:text-ink rounded-lg backdrop-blur shadow hover:bg-surface-2/80 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ZoomOut size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => fgRef.current?.zoomToFit(400, 60)}
              aria-label={t.relationship.fitToScreen}
              className="p-2 bg-surface/80 border border-line text-ink-2 hover:text-ink rounded-lg backdrop-blur shadow hover:bg-surface-2/80 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Maximize size={18} aria-hidden="true" />
            </button>
          </div>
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
            onKeyDown={handleListKeyDown}
            className="flex flex-col gap-1 max-h-60 md:max-h-full overflow-y-auto"
          >
            {nodes.length === 0 && (
              <p className="text-xs text-ink-2/60 italic">
                {t.relationship.noCharacters}
              </p>
            )}
            {nodes.map((node, idx) => (
              <button
                key={node.id}
                ref={(el) => { buttonRefs.current[idx] = el; }}
                type="button"
                role="option"
                aria-selected={idx === focusedIndex}
                aria-label={node.name}
                tabIndex={idx === focusedIndex ? 0 : -1}
                onClick={() => focusNode(idx)}
                onFocus={() => setFocusedIndex(idx)}
                className={cn(
                  'flex items-center gap-2 text-left text-sm rounded-md px-2 py-1.5 transition-colors',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  idx === focusedIndex
                    ? 'bg-accent/10 text-accent'
                    : 'text-ink hover:bg-surface-2',
                )}
              >
                {node.imageUrl ? (
                  <img
                    src={node.imageUrl}
                    alt=""
                    className="h-6 w-6 rounded-full object-cover border border-line shrink-0"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-2 border border-line text-xs font-bold text-ink-2 shrink-0">
                    {node.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="truncate">{node.name}</span>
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