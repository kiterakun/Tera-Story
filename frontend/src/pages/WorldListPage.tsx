import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useWorldStore } from '../stores/worldStore';
import { useTranslation } from '../i18n';
import { showSuccess, showError } from '../lib/toast';
import { Castle, Rocket, Swords, Building2, Wand2, Globe, Plus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { getImageUrl } from '../utils/url';
import { Badge, Button } from '../design-system';
import { HubDailyStrip } from '../components/daily/HubDailyStrip';

const genreIcons: Record<string, LucideIcon> = {
  fantasy: Castle,
  'sci-fi': Rocket,
  wuxia: Swords,
  modern: Building2,
  custom: Wand2,
};

export default function WorldListPage() {
  const t = useTranslation();
  const navigate = useNavigate();
  const { worlds, isLoading, fetchWorlds, createFromTemplate } = useWorldStore();
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    fetchWorlds().catch(() => {
      if (active) setLoadError(true);
    });
    return () => {
      active = false;
    };
  }, [fetchWorlds]);

  const handleTemplateCreate = async (templateId: string, name: string) => {
    try {
      const newWorld = await createFromTemplate(templateId, name);
      showSuccess(t.toast.worldCreated);
      navigate(`/worlds/${newWorld._id}`);
    } catch (error) {
      console.error('Failed to create world from template:', error);
      showError(t.toast.worldCreateFailed);
    }
  };

  const GenreIcon = ({ genre }: { genre: string }) => {
    const Icon = genreIcons[genre] || Wand2;
    return <Icon size={22} className="text-accent" aria-hidden="true" />;
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-ink-2">
            {t.worldList.eyebrow}
          </p>
          <h1 className="text-3xl sm:text-4xl font-display text-ink mt-1">{t.worldList.title}</h1>
          <p className="text-ink-2 text-sm mt-1">{t.worldList.subtitle}</p>
        </div>
        <Button href="/worlds/create" variant="primary" leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}>
          {t.worldList.createWorld}
        </Button>
      </header>

      {/* User-level daily / progression band (W3-S01). Mounts the daily and
          progression components that had code but no caller. */}
      <HubDailyStrip className="mb-12" />

      <p className="text-sm text-ink-2 tabular-nums mb-5">
        {t.worldList.count.replace('{count}', String(worlds.length))}
      </p>

      {isLoading && worlds.length === 0 ? (
        <LoadingSkeleton variant="card-grid" />
      ) : loadError && worlds.length === 0 ? (
        <div className="rounded-3xl border border-line bg-surface p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-danger-soft flex items-center justify-center mx-auto mb-5">
            <Globe size={28} className="text-danger" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-display text-ink mb-3">{t.worldList.loadFailedTitle}</h2>
          <p className="text-ink-2 mb-8 max-w-md mx-auto text-sm leading-relaxed">{t.worldList.loadFailedDesc}</p>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => {
              setLoadError(false);
              fetchWorlds().catch(() => setLoadError(true));
            }}
          >
            {t.worldList.retry}
          </Button>
        </div>
      ) : worlds.length === 0 ? (
        <div className="rounded-3xl border border-line bg-surface p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-surface-2 flex items-center justify-center mx-auto mb-5">
            <Globe size={28} className="text-ink-2" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-display text-ink mb-3">{t.worldList.noWorldsTitle}</h2>
          <p className="text-ink-2 mb-8 max-w-md mx-auto text-sm leading-relaxed">{t.worldList.noWorldsDesc}</p>
          <Button href="/worlds/create" size="lg">
            {t.worldList.startFromScratch}
          </Button>
        </div>
      ) : (
        <ul role="list" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {worlds.map((world) => (
            <li key={world._id}>
              <Link
                to={`/worlds/${world._id}`}
                className="group block h-full rounded-2xl border border-line bg-surface overflow-hidden hover:border-accent/40 transition-colors duration-fast ease-standard"
              >
                <div className="w-full h-32 bg-surface-2">
                  {world.imageUrl ? (
                    <img src={getImageUrl(world.imageUrl)} alt={world.name} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <GenreIcon genre={world.genre} />
                    </div>
                  )}
                </div>
                <div className="p-5">
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <h2 className="text-lg font-display text-ink group-hover:text-accent transition-colors">
                      {world.name}
                    </h2>
                    <span className="shrink-0">
                      <Badge size="sm" shape="square">
                        {world.genre}
                      </Badge>
                    </span>
                  </div>
                  <p className="text-ink-2 mb-4 line-clamp-3 text-sm leading-relaxed">
                    {world.description || t.worldDetail.noDescription}
                  </p>
                  <div className="flex justify-between items-center text-xs text-ink-2 pt-3 border-t border-line">
                    <span>{world.resourceTemplates?.length || 0} {t.worldList.resources}</span>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* Quick Start Templates */}
      <div className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-2">
          <div>
            <h3 className="text-xl font-display text-ink">{t.worldList.quickStartTitle}</h3>
            <p className="text-ink-2 text-sm mt-1">{t.worldList.quickStartDesc}</p>
          </div>
          <Button href="/worlds/templates" variant="ghost" size="sm">
            {t.worldList.viewAllTemplates}
          </Button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
          {([
            { id: 'high-fantasy', name: t.worldList.templateFantasy, Icon: Castle, desc: t.worldList.templateFantasyDesc },
            { id: 'xianxia', name: t.worldList.templateWuxia, Icon: Swords, desc: t.worldList.templateWuxiaDesc },
            { id: 'space-opera', name: t.worldList.templateSciFi, Icon: Rocket, desc: t.worldList.templateSciFiDesc },
          ] as const).map(tpl => (
            <button
              key={tpl.id}
              onClick={() => handleTemplateCreate(tpl.id, `${t.worldList.new} ${tpl.name}`)}
              className="group p-5 text-left rounded-2xl border border-line bg-surface hover:border-accent/40 transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
            >
              <div className="flex items-center gap-3 mb-3">
                <span className="w-9 h-9 rounded-lg bg-accent-soft flex items-center justify-center shrink-0">
                  <tpl.Icon size={20} className="text-accent" aria-hidden="true" />
                </span>
                <h4 className="text-base font-display text-ink group-hover:text-accent transition-colors">{tpl.name}</h4>
              </div>
              <p className="text-sm text-ink-2 leading-relaxed">{tpl.desc}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}