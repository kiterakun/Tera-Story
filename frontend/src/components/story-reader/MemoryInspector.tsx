import { useEffect, useState } from 'react';
import { useTranslation } from '../../i18n';
import { Card, CardBody } from '../../design-system';
import {
  Users,
  Package,
  Sparkles,
  Building2,
  MapPin,
  Globe2,
  BookOpen,
  ScrollText,
  Link2,
  GitBranch,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { api } from '../../services/api';

/**
 * MemoryInspector — fetches everything the context agent loads into memory for
 * a playthrough from /api/v1/playthroughs/:id/memory and renders it as
 * expandable groups: world & resource templates, arcs & chapters, characters
 * (with resources), items, special items, organizations, relationships,
 * consequences, and the current location. Read-only; refreshes on
 * playthroughId change.
 */

export interface MemoryResourceTemplate {
  key: string;
  type: string;
  displayFormat?: string;
  min?: number;
  max?: number;
  defaultValue?: string | number;
  options?: string[];
}
export interface MemoryDynamicStat {
  k: string;
  v: string | number | boolean;
  t?: string;
}
export interface MemoryCharacter {
  _id: string;
  name: string;
  role: string;
  status: string;
  dynamicStats?: MemoryDynamicStat[];
}
export interface MemoryItem {
  _id: string;
  name: string;
  rarity: string;
  status?: string;
}
export interface MemorySpecialItem {
  _id: string;
  name: string;
  category: string;
  rarity?: string;
}
export interface MemoryOrganization {
  _id: string;
  name: string;
  type?: string;
  status: string;
}
export interface MemoryLocation {
  _id: string;
  name: string;
  description: string;
  type?: string;
  status?: string;
}
export interface MemoryWorld {
  name: string;
  genre: string;
  description: string;
  resourceTemplates: MemoryResourceTemplate[];
  locationResourceTemplates: MemoryResourceTemplate[];
}
export interface MemoryArc {
  arcIndex: number;
  title: string;
  summary: string;
  status: string;
  chapterCount: number;
}
export interface MemoryChapter {
  chapterIndex: number;
  status: string;
  contextTokens: number | null;
}
export interface MemoryRelationship {
  characterA: string;
  characterB: string;
  type: string;
  intensity: number;
}
export interface MemoryConsequence {
  description: string;
  impact: string;
  tags: string[];
  triggerChapterIndex: number;
}
export interface MemorySnapshot {
  world: MemoryWorld | null;
  premise: string | null;
  directorSettings: unknown;
  arcs: MemoryArc[];
  currentArc: { arcIndex: number; title: string; status: string } | null;
  chapters: MemoryChapter[];
  characters: MemoryCharacter[];
  items: MemoryItem[];
  specialItems: MemorySpecialItem[];
  organizations: MemoryOrganization[];
  relationships: MemoryRelationship[];
  consequences: MemoryConsequence[];
  currentLocation: MemoryLocation | null;
}

// Path relative to the axios `api` baseURL (…/api). Using the shared client
// (not raw `fetch`) so a 401 transparently refreshes the access token and
// retries instead of surfacing "Không tải được bộ nhớ".
const API = '/v1/playthroughs';

async function fetchMemory(playthroughId: string): Promise<MemorySnapshot | null> {
  const { data } = await api.get<{ status?: string; data?: MemorySnapshot }>(
    `${API}/${playthroughId}/memory`,
  );
  // Envelope drift is an ERROR, not "empty memory" — returning null here used
  // to render the empty state and hide outages from the user.
  if (data?.status === 'success' && data.data) return data.data;
  throw new Error('Malformed memory response');
}

interface GroupProps {
  title: string;
  icon: typeof Users;
  count: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}
function Group({ title, icon: Icon, count, defaultOpen = false, children }: GroupProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-2xl border border-line/60 bg-bg/40">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 px-4 py-3 text-left"
        aria-expanded={open}
      >
        <Icon className="h-4 w-4 text-rar-legendary" aria-hidden="true" />
        <span className="text-sm font-semibold text-ink">{title}</span>
        <span className="ml-1 text-xs text-ink-2/50">({count})</span>
        <span className="ml-auto text-ink-2/50">
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </span>
      </button>
      {open && <div className="px-4 pb-3">{children}</div>}
    </section>
  );
}

export interface MemoryInspectorProps {
  playthroughId: string;
  /** Bump to refetch (e.g. after a chapter generation completes while open). */
  refreshKey?: number;
}

export function MemoryInspector({ playthroughId, refreshKey = 0 }: MemoryInspectorProps) {
  // Director/memory strings now live under the typed `director` namespace.
  const t = useTranslation();

  const [data, setData] = useState<MemorySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Use a microtask defer to avoid synchronous setState-in-effect lint.
    Promise.resolve()
      .then(() => {
        if (cancelled) return;
        setLoading(true);
        setError(false);
        return fetchMemory(playthroughId);
      })
      .then((d) => {
        if (cancelled || !d) return;
        setData(d);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [playthroughId, refreshKey]);

  if (loading) {
    return <p className="text-sm text-ink-2">{t.director.memoryLoading}</p>;
  }
  if (error) {
    return <p className="text-sm text-danger">{t.director.memoryLoadFailed}</p>;
  }
  if (!data) {
    return (
      <p className="text-sm text-ink-2">
        {t.director.memoryEmpty}
      </p>
    );
  }

  const empty = t.director.memoryEmpty;
  const tmplLabel = (tpl: MemoryResourceTemplate) =>
    tpl.displayFormat || tpl.type;
  const statusLabel = (s: string) =>
    t.entityStatus[s as keyof typeof t.entityStatus] ?? s;
  const rarityLabel = (r?: string) =>
    r ? (t.rarity[r as keyof typeof t.rarity] ?? r) : '';
  const roleLabel = (r: string) =>
    r === 'protagonist' ? t.characterCard.protagonist : r === 'npc' ? t.characterCard.npc : r;
  const relationLabel = (r: string) =>
    t.director.relationTypes[r as keyof typeof t.director.relationTypes] ?? r;

  return (
    <Card variant="panel" className="border-rar-legendary/20 bg-surface-2/60">
      <CardBody>
        <header className="mb-4">
          <h3 className="font-display text-lg text-ink">
            {t.director.memoryTitle}
          </h3>
          <p className="text-xs text-ink-2/60 mt-1">
            {t.director.memorySubtitle}
          </p>
        </header>

        <div className="space-y-2">
          {/* World + resource templates */}
          <Group title={t.director.memoryWorld} icon={Globe2} count={data.world ? 1 : 0}>
            {data.world ? (
              <div className="text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-ink font-medium">{data.world.name}</span>
                  <span className="text-ink-2/50">{data.world.genre}</span>
                </div>
                {data.world.description && (
                  <p className="text-ink-2/60 line-clamp-3">{data.world.description}</p>
                )}
                {data.world.resourceTemplates.length > 0 && (
                  <div>
                    <p className="text-ink-2/70 mb-1">{t.director.memoryResourceTemplates}</p>
                    <ul className="space-y-1" role="list">
                      {data.world.resourceTemplates.map((tpl) => (
                        <li key={tpl.key} className="flex items-center justify-between">
                          <span className="text-ink">{tpl.key}</span>
                          <span className="text-ink-2/50">{tmplLabel(tpl)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {data.world.locationResourceTemplates.length > 0 && (
                  <div>
                    <p className="text-ink-2/70 mb-1">{t.director.memoryLocationResourceTemplates}</p>
                    <ul className="space-y-1" role="list">
                      {data.world.locationResourceTemplates.map((tpl) => (
                        <li key={tpl.key} className="flex items-center justify-between">
                          <span className="text-ink">{tpl.key}</span>
                          <span className="text-ink-2/50">{tmplLabel(tpl)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {data.premise && (
                  <p className="text-ink-2/60">
                    <span className="text-ink-2/70">{t.director.memoryPremise}: </span>
                    {data.premise}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-ink-2/50">{empty}</p>
            )}
          </Group>

          {/* Arcs */}
          <Group title={t.director.memoryArcs} icon={BookOpen} count={data.arcs.length}>
            {data.arcs.length === 0 ? (
              <p className="text-xs text-ink-2/50">{empty}</p>
            ) : (
              <ul className="space-y-2" role="list">
                {data.arcs.map((a) => (
                  <li key={a.arcIndex} className="text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-ink">
                        {t.director.memoryArcLabel.replace('{n}', String(a.arcIndex))}: {a.title}
                        {data.currentArc?.arcIndex === a.arcIndex ? (
                          <span className="ml-1 text-rar-legendary">·</span>
                        ) : null}
                      </span>
                      <span className="text-ink-2/50">
                        {t.director.memoryChapterCount.replace('{n}', String(a.chapterCount))}
                      </span>
                    </div>
                    {a.summary && <p className="text-ink-2/60 mt-0.5 line-clamp-2">{a.summary}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Group>

          {/* Chapters of the current arc */}
          <Group title={t.director.memoryChapters} icon={ScrollText} count={data.chapters.length}>
            {data.chapters.length === 0 ? (
              <p className="text-xs text-ink-2/50">{empty}</p>
            ) : (
              <ul className="space-y-1" role="list">
                {data.chapters.map((ch) => (
                  <li key={ch.chapterIndex} className="flex items-center justify-between text-xs">
                    <span className="text-ink">
                      {t.director.memoryChapterLabel.replace('{n}', String(ch.chapterIndex + 1))}
                    </span>
                    <span className="text-ink-2/50">
                      {ch.status}
                      {ch.contextTokens != null
                        ? ` · ${t.director.memoryTokens.replace('{n}', String(ch.contextTokens))}`
                        : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Group>

          {/* Characters (with resources) */}
          <Group title={t.characterPanel.characters} icon={Users} count={data.characters.length} defaultOpen>
            {data.characters.length === 0 ? (
              <p className="text-xs text-ink-2/50">{empty}</p>
            ) : (
              <ul className="space-y-2" role="list">
                {data.characters.map((c) => (
                  <li key={c._id} className="text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-ink">{c.name}</span>
                      <span className="text-ink-2/50">{roleLabel(c.role)} · {statusLabel(c.status)}</span>
                    </div>
                    {c.dynamicStats && c.dynamicStats.length > 0 && (
                      <p className="text-ink-2/60 mt-0.5">
                        {c.dynamicStats.map((s) => `${s.k}: ${s.v}`).join(' · ')}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Group>

          {/* Items */}
          <Group title={t.characterPanel.items} icon={Package} count={data.items.length}>
            {data.items.length === 0 ? (
              <p className="text-xs text-ink-2/50">{empty}</p>
            ) : (
              <ul className="space-y-1" role="list">
                {data.items.map((it) => (
                  <li key={it._id} className="flex items-center justify-between text-xs">
                    <span className="text-ink">{it.name}</span>
                    <span className="text-ink-2/50">{rarityLabel(it.rarity)}{it.status ? ` · ${statusLabel(it.status)}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </Group>

          {/* Special items */}
          <Group title={t.characterPanel.specialItems} icon={Sparkles} count={data.specialItems.length}>
            {data.specialItems.length === 0 ? (
              <p className="text-xs text-ink-2/50">{empty}</p>
            ) : (
              <ul className="space-y-1" role="list">
                {data.specialItems.map((s) => (
                  <li key={s._id} className="flex items-center justify-between text-xs">
                    <span className="text-ink">{s.name}</span>
                    <span className="text-ink-2/50">{s.category}{s.rarity ? ` · ${rarityLabel(s.rarity)}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </Group>

          {/* Organizations */}
          <Group title={t.characterPanel.organizations} icon={Building2} count={data.organizations.length}>
            {data.organizations.length === 0 ? (
              <p className="text-xs text-ink-2/50">{empty}</p>
            ) : (
              <ul className="space-y-1" role="list">
                {data.organizations.map((o) => (
                  <li key={o._id} className="flex items-center justify-between text-xs">
                    <span className="text-ink">{o.name}</span>
                    <span className="text-ink-2/50">{o.type ? `${o.type} · ` : ''}{statusLabel(o.status)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Group>

          {/* Relationships */}
          <Group title={t.director.memoryRelationships} icon={Link2} count={data.relationships.length}>
            {data.relationships.length === 0 ? (
              <p className="text-xs text-ink-2/50">{empty}</p>
            ) : (
              <ul className="space-y-1" role="list">
                {data.relationships.map((r, idx) => (
                  <li key={`${r.characterA}-${r.characterB}-${idx}`} className="flex items-center justify-between text-xs">
                    <span className="text-ink">{r.characterA} ↔ {r.characterB}</span>
                    <span className="text-ink-2/50">{relationLabel(r.type)} ({r.intensity})</span>
                  </li>
                ))}
              </ul>
            )}
          </Group>

          {/* Mature consequences */}
          <Group title={t.director.memoryConsequences} icon={GitBranch} count={data.consequences.length}>
            {data.consequences.length === 0 ? (
              <p className="text-xs text-ink-2/50">{empty}</p>
            ) : (
              <ul className="space-y-1" role="list">
                {data.consequences.map((c, idx) => (
                  <li key={`${c.triggerChapterIndex}-${idx}`} className="text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-ink line-clamp-2">{c.description}</span>
                      <span className="text-ink-2/50 ml-2 shrink-0">[{c.impact}]</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Group>

          {/* Current location */}
          <Group title={t.map.currentLocation} icon={MapPin} count={data.currentLocation ? 1 : 0}>
            {data.currentLocation ? (
              <div className="text-xs">
                {data.currentLocation.status === 'undiscovered' ? (
                  <p className="text-ink">{t.map.status.undiscovered}</p>
                ) : (
                  <>
                    <p className="text-ink">{data.currentLocation.name}</p>
                    {data.currentLocation.description && (
                      <p className="text-ink-2/60 mt-0.5 line-clamp-3">
                        {data.currentLocation.description}
                      </p>
                    )}
                  </>
                )}
              </div>
            ) : (
              <p className="text-xs text-ink-2/50">{empty}</p>
            )}
          </Group>
        </div>
      </CardBody>
    </Card>
  );
}