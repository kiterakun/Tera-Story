import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Castle, Rocket, Swords, Building2, Wand2, ArrowLeft, Plus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useWorldStore } from '../stores/worldStore';
import { useTranslation } from '../i18n';
import { showError } from '../lib/toast';
import * as worldApi from '../services/worldApi';
import type { WorldTemplateSummary } from '../services/worldApi';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Badge, Button, Spinner } from '../design-system';

const GENRE_ICONS: Record<string, LucideIcon> = {
  fantasy: Castle,
  'sci-fi': Rocket,
  wuxia: Swords,
  modern: Building2,
  custom: Wand2,
};

type GenreFilter = 'all' | 'fantasy' | 'sci-fi' | 'wuxia' | 'modern' | 'custom';
const FILTERS: GenreFilter[] = ['all', 'fantasy', 'sci-fi', 'wuxia', 'modern', 'custom'];

export default function WorldTemplatesPage() {
  const t = useTranslation();
  const navigate = useNavigate();
  const createFromTemplate = useWorldStore((s) => s.createFromTemplate);

  const [templates, setTemplates] = useState<WorldTemplateSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<GenreFilter>('all');
  const [creatingId, setCreatingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    worldApi
      .listTemplates()
      .then((list) => {
        if (!active) return;
        setTemplates(list);
        setLoadError(false);
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visible = useMemo(
    () => (filter === 'all' ? templates : templates.filter((tpl) => tpl.genre === filter)),
    [templates, filter],
  );

  const handleUse = async (tpl: WorldTemplateSummary) => {
    if (creatingId) return;
    setCreatingId(tpl.id);
    try {
      const newWorld = await createFromTemplate(tpl.id, tpl.name);
      navigate(`/worlds/${newWorld._id}`);
    } catch {
      showError(t.worldTemplates.createFailed);
      setCreatingId(null);
    }
  };

  const metaLine = (tpl: WorldTemplateSummary) =>
    t.worldTemplates.meta
      .replace('{resources}', String(tpl.resourceCount))
      .replace('{specialItems}', String(tpl.specialItemCount))
      .replace('{organizations}', String(tpl.organizationCount));

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12">
      <header className="mb-8">
        <Link
          to="/worlds"
          className="inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink transition-colors duration-fast ease-standard mb-4"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          {t.worldTemplates.backToWorlds}
        </Link>
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-ink-2">
          {t.worldTemplates.eyebrow}
        </p>
        <h1 className="text-3xl sm:text-4xl font-display text-ink mt-1">{t.worldTemplates.title}</h1>
        <p className="text-ink-2 text-sm mt-2 max-w-2xl leading-relaxed">{t.worldTemplates.subtitle}</p>
      </header>

      {/* Genre filter tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1 mb-5 w-fit">
        {FILTERS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={
              'min-h-[36px] px-3 rounded-lg text-sm font-medium transition-colors duration-fast ease-standard ' +
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ' +
              (filter === key
                ? 'bg-accent text-accent-ink'
                : 'text-ink-2 hover:text-ink hover:bg-surface-2')
            }
          >
            {t.worldTemplates.genres[key]}
          </button>
        ))}
      </div>

      <p className="text-sm text-ink-2 tabular-nums mb-5">
        {t.worldTemplates.count.replace('{count}', String(visible.length))}
      </p>

      {isLoading ? (
        <LoadingSkeleton variant="card-grid" />
      ) : loadError ? (
        <div className="rounded-3xl border border-line bg-surface p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-danger-soft flex items-center justify-center mx-auto mb-5">
            <Wand2 size={28} className="text-danger" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-display text-ink mb-3">{t.worldTemplates.loadFailedTitle}</h2>
          <p className="text-ink-2 mb-8 max-w-md mx-auto text-sm leading-relaxed">{t.worldTemplates.loadFailedDesc}</p>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => {
              setIsLoading(true);
              setLoadError(false);
              worldApi
                .listTemplates()
                .then(setTemplates)
                .catch(() => setLoadError(true))
                .finally(() => setIsLoading(false));
            }}
          >
            {t.worldTemplates.retry}
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-line bg-surface p-12 text-center">
          <p className="text-ink-2">{t.worldTemplates.empty}</p>
        </div>
      ) : (
        <ul role="list" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visible.map((tpl) => {
            const Icon = GENRE_ICONS[tpl.genre] || Wand2;
            const isCreating = creatingId === tpl.id;
            return (
              <li key={tpl.id}>
                <div className="flex flex-col h-full rounded-2xl border border-line bg-surface p-5 hover:border-accent/40 transition-colors duration-fast ease-standard">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <span className="w-10 h-10 rounded-xl bg-accent-soft flex items-center justify-center shrink-0">
                      <Icon size={20} className="text-accent" aria-hidden="true" />
                    </span>
                    <Badge size="sm" shape="square">
                      {t.worldTemplates.genres[tpl.genre]}
                    </Badge>
                  </div>
                  <h2 className="text-lg font-display text-ink mb-1">{tpl.name}</h2>
                  <p className="text-sm text-ink-2 leading-relaxed line-clamp-3 mb-3">{tpl.description}</p>
                  <p className="text-xs text-ink-2/60 mt-auto mb-4">{metaLine(tpl)}</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={isCreating ? <Spinner size="sm" className="w-4 h-4" /> : <Plus className="w-4 h-4" aria-hidden="true" />}
                    disabled={isCreating}
                    onClick={() => void handleUse(tpl)}
                  >
                    {isCreating ? t.worldTemplates.creating : t.worldTemplates.useTemplate}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}