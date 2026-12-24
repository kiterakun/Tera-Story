import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import { useWorldStore } from '../stores/worldStore';
import { useTranslation } from '../i18n';
import { showError } from '../lib/toast';
import * as worldApi from '../services/worldApi';
import type { WorldTemplateDetail } from '../services/worldApi';
import type { ResourceTemplate } from '../types';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Button, Input, Spinner } from '../design-system';
import { BookplateFallback } from '../components/journal/BookplateFallback';
import '../components/worlds/worlds-hero.css';

function resourceSummary(res: ResourceTemplate): string {
  const parts: string[] = [res.type];
  if (res.type === 'enum' && res.options?.length) parts.push(res.options.join(' / '));
  else if (res.defaultValue !== undefined) parts.push(`= ${res.defaultValue}`);
  else if (res.min !== undefined || res.max !== undefined) parts.push(`${res.min ?? 0}–${res.max ?? '?'}`);
  return parts.join(' · ');
}

function ResourceChips({ items }: { items: ResourceTemplate[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((r) => (
        <li
          key={r.key}
          className="rounded-[var(--radius,var(--radius-sm))] border border-line bg-surface px-3 py-1.5 text-xs text-ink-2"
        >
          <span className="font-medium text-ink">{r.key}</span>
          <span className="text-ink-2"> — {resourceSummary(r)}</span>
        </li>
      ))}
    </ul>
  );
}

export default function WorldTemplateDetailPage() {
  const t = useTranslation();
  const navigate = useNavigate();
  const { templateId } = useParams<{ templateId: string }>();
  const createFromTemplate = useWorldStore((s) => s.createFromTemplate);

  const [template, setTemplate] = useState<WorldTemplateDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notLoaded, setNotLoaded] = useState(false);
  const [name, setName] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    let active = true;
    /* eslint-disable react-hooks/set-state-in-effect -- reset load state when
       the route param changes; the synchronous set is intentional (guards the
       not-loaded branch) and the async work is in the .then/.finally below. */
    setIsLoading(true);
    setNotLoaded(false);
    if (!templateId) {
      setNotLoaded(true);
      setIsLoading(false);
      return;
    }
    worldApi
      .getTemplate(templateId)
      .then((tpl) => {
        if (!active) return;
        setTemplate(tpl);
        setName(tpl.name);
      })
      .catch(() => {
        if (active) setNotLoaded(true);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [templateId]);

  const handleCreate = async () => {
    if (!template || isCreating) return;
    setIsCreating(true);
    try {
      const newWorld = await createFromTemplate(template.id, name.trim() || template.name);
      navigate(`/worlds/${newWorld._id}`);
    } catch {
      showError(t.worldTemplates.createFailed);
      setIsCreating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-12">
        <LoadingSkeleton variant="story" />
      </div>
    );
  }

  if (notLoaded || !template) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-16 text-center">
        <p className="text-ink-2 mb-6">{t.worldTemplates.loadFailedDesc}</p>
        <Link
          to="/worlds/templates"
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-[var(--radius,var(--radius-md))] border border-line bg-surface text-sm font-medium text-ink hover:bg-surface-2 transition-colors"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          {t.worldTemplates.backToWorlds}
        </Link>
      </div>
    );
  }

  const genreLabel = t.worldTemplates.genres[template.genre] ?? template.genre;
  const metaSummary = t.worldTemplates.meta
    .replace('{resources}', String(template.resourceTemplates.length))
    .replace('{specialItems}', String(template.specialItemTemplates?.length ?? 0))
    .replace('{organizations}', String(template.organizationTemplates?.length ?? 0));

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-12">
      <Link
        to="/worlds/templates"
        className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-ink-2 hover:text-accent transition-colors duration-fast ease-standard mb-4"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        {t.worldTemplates.backToWorlds}
      </Link>

      <header className="mb-10">
        <div className="rb-cover-frame mb-6 max-h-64">
          <BookplateFallback title={template.name} kicker={genreLabel} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl sm:text-4xl font-display font-medium tracking-tight text-ink">
            {template.name}
          </h1>
          <span className="inline-flex items-center rounded-[var(--radius,var(--radius-sm))] border border-line bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-ink-2">
            {genreLabel}
          </span>
        </div>
        <p className="text-xs text-ink-2 mt-2 tabular-nums">{metaSummary}</p>
        <p className="text-ink-2 text-base mt-3 max-w-2xl leading-relaxed">
          {template.description}
        </p>
      </header>

      <div className="space-y-8">
        <section className="border-t border-line pt-6">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-2 mb-3">
            {t.worldTemplates.sections.resources}
          </h2>
          <ResourceChips items={template.resourceTemplates} />
        </section>

        {template.locationResourceTemplates && template.locationResourceTemplates.length > 0 && (
          <section className="border-t border-line pt-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-2 mb-3">
              {t.worldTemplates.sections.locationResources}
            </h2>
            <ResourceChips items={template.locationResourceTemplates} />
          </section>
        )}

        {template.specialItemTemplates && template.specialItemTemplates.length > 0 && (
          <section className="border-t border-line pt-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-2 mb-3">
              {t.worldTemplates.sections.specialItems}
            </h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {template.specialItemTemplates.map((si) => (
                <li
                  key={si.category}
                  className="rounded-[var(--radius-card,var(--radius-md))] border border-line bg-surface p-4"
                >
                  <div className="font-display text-base font-medium text-ink mb-1">
                    {si.category}
                  </div>
                  <p className="text-xs text-ink-2 mb-2.5 leading-relaxed">{si.description}</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {si.fields.map((f) => (
                      <li
                        key={f.name}
                        className="rounded-md bg-surface-2 border border-line px-2 py-0.5 text-[0.72rem] text-ink-2"
                      >
                        <span className="text-ink font-medium">{f.name}</span>
                        <span>
                          {' '}
                          ({f.type}
                          {f.type === 'enum' && f.options?.length ? `: ${f.options.join('/')}` : ''}
                          {f.required ? ' *' : ''})
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        )}

        {template.organizationTemplates && template.organizationTemplates.length > 0 && (
          <section className="border-t border-line pt-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-2 mb-3">
              {t.worldTemplates.sections.organizations}
            </h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {template.organizationTemplates.map((org) => (
                <li
                  key={org.type}
                  className="rounded-[var(--radius-card,var(--radius-md))] border border-line bg-surface p-4"
                >
                  <div className="font-display text-base font-medium text-ink mb-1">
                    {org.type}
                  </div>
                  <p className="text-xs text-ink-2 leading-relaxed">{org.description}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Create action */}
      <div className="mt-10 rounded-[var(--radius-card,var(--radius-lg))] border border-line bg-surface p-6">
        <div className="flex flex-col sm:flex-row sm:items-end gap-4">
          <Input
            id="world-name"
            label={t.worldTemplates.nameLabel}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={template.name}
            wrapperClassName="flex-1"
          />
          <Button
            variant="primary"
            size="lg"
            leftIcon={
              isCreating ? (
                <Spinner size="sm" className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" aria-hidden="true" />
              )
            }
            disabled={isCreating}
            onClick={() => void handleCreate()}
          >
            {isCreating ? t.worldTemplates.creating : t.worldTemplates.createWorld}
          </Button>
        </div>
      </div>
    </div>
  );
}
