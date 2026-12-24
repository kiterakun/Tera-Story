import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../i18n';
import { showSuccess, showError } from '../lib/toast';
import { CreationOverlay, WorldCreateWizard } from '../components/world-create';
import { useWorldDraft } from '../hooks/useWorldDraft';
import { useWorldCreateActions } from '../hooks/useWorldCreateActions';
import { DraftResumeBanner } from '../components/DraftResumeBanner';
import '../components/worlds/worlds-hero.css';

export default function WorldCreatePage() {
  const t = useTranslation();
  const navigate = useNavigate();
  const draft = useWorldDraft();
  const actions = useWorldCreateActions(draft.state);

  return (
    <div className="rb-wrap py-8 sm:py-12 animate-fade-in">
      {actions.isSubmitting && <CreationOverlay label={t.worldCreate.forging} />}
      <header className="mb-8 border-b border-line pb-6">
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-accent">
          {t.worldList.eyebrow}
        </p>
        <h1 className="text-3xl sm:text-4xl font-display font-medium tracking-tight text-ink mt-1">
          {t.worldCreate.title}
        </h1>
        <p className="text-ink-2 mt-2 text-sm max-w-2xl leading-relaxed">
          {t.worldCreate.subtitle}
        </p>
      </header>
      <DraftResumeBanner
        hasPersistedDraft={draft.hasPersistedDraft}
        onResume={draft.resumeDraft}
        onDiscard={draft.discardDraft}
      />
      <WorldCreateWizard
        state={draft.state}
        setState={draft.setState}
        aiGenerate={async () => {
          const result = await actions.handleAiGenerate();
          if (!result) return;
          draft.setState((s) => {
            const next = { ...s };
            if (result.name) next.name = result.name;
            if (result.description) next.description = result.description;
            if (result.genre) next.genre = result.genre as typeof s.genre;
            if (result.mapScale) next.mapScale = result.mapScale as typeof s.mapScale;
            if (typeof result.totalArea === 'number' && result.totalArea > 0) next.totalArea = result.totalArea;
            // Top tier is unbounded for multiverse / world — drop any stale area.
            if (next.mapScale === 'multiverse' || next.mapScale === 'world') next.totalArea = undefined;
            if (result.areaUnit) next.areaUnit = result.areaUnit;
            if (result.resourceTemplates?.length) next.resources = result.resourceTemplates as typeof s.resources;
            if (result.specialItemTemplates?.length) next.specialItemTemplates = result.specialItemTemplates as typeof s.specialItemTemplates;
            if (result.organizationTemplates?.length) next.organizationTemplates = result.organizationTemplates as typeof s.organizationTemplates;
            return next;
          });
        }}
        isGenerating={actions.isEnrichingWorld}
        aiError={actions.aiError}
        onClearAiError={actions.clearAiError}
        isSubmitting={actions.isSubmitting}
        onSubmit={async () => {
          const result = await actions.handleSubmit();
          if (result) {
            navigate(`/worlds/${result.world._id}/map/customize`);
          }
        }}
        onCancel={() => navigate('/worlds')}
        onSaveDraft={() => {
          if (draft.saveDraftToLocal()) {
            showSuccess(t.worldCreate.draftSaved);
          } else {
            showError(t.worldCreate.draftSaveFailed);
          }
        }}
      />
    </div>
  );
}
