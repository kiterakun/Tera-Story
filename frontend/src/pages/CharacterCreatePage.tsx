{/* CharacterCreatePage — protagonist-first character form (W3-S05).
 *
 * Contracts kept intact (must-not-do of the brief):
 * - The create payload sends name/description/role + optional
 *   background/personality/goals/appearance and `dynamicStats` (editable
 *   starting stats seeded from the world templates, validated server-side).
 *   When omitted, the backend initialises them from `world.resourceTemplates`
 *   (backend/src/routes/characters.ts → buildDynamicStatsFromInput).
 *   Travel capability (`movement`) is AI-managed by the story — this form
 *   shows the default read-only and never sends it.
 * - The role defaults to 'protagonist' (same behaviour as before).
 * - Context (worldId / playthroughId) comes from useParams. The store is
 *   only a display fallback for the world segment, and the back link
 *   never renders when the playthrough id is unknown.
 */}
import { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useStoryStore } from '../stores/storyStore';
import { useTranslation } from '../i18n';
import { showSuccess, showError } from '../lib/toast';
import {
  ChevronLeft,
  XCircle,
  UserRound,
  Users,
  Info,
} from 'lucide-react';
import * as supportApi from '../services/supportApi';
import { AiCharacterGenerator } from '../components/game/AiCharacterGenerator';
import { Spinner } from '../design-system/Spinner';
import { useCharacterDraft } from '../hooks/useCharacterDraft';
import { DraftResumeBanner } from '../components/DraftResumeBanner';
import {
  CharacterStatsEditor,
} from '../components/character/CharacterStatsEditor';
import { MovementSummary } from '../components/character/MovementSummary';
import {
  buildDefaultStats,
  mergeSuggestedStats,
} from '../components/character/characterStats';
import type { DynamicStat } from '../types/entities';
import { DEFAULT_MOVEMENT } from '../types/entities';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Input,
  Textarea,
} from '../design-system';
import '../components/worlds/worlds-hero.css';

/** Extracts an id from a value that may be an id or a populated object. */
function toId(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && '_id' in value) {
    const id = (value as { _id?: unknown })._id;
    if (typeof id === 'string') return id;
  }
  return null;
}

export default function CharacterCreatePage() {
  const t = useTranslation();
  const { worldId, playthroughId } = useParams<{
    worldId: string;
    playthroughId: string;
  }>();
  const navigate = useNavigate();
  const createCharacter = useStoryStore((state) => state.createCharacter);
  const playthrough = useStoryStore((state) => state.currentPlaythrough);
  const fetchPlaythrough = useStoryStore((state) => state.fetchPlaythrough);
  const world = useStoryStore((state) => state.world);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [role, setRole] = useState<'protagonist' | 'npc'>('protagonist');
  const [background, setBackground] = useState('');
  const [personality, setPersonality] = useState('');
  const [goals, setGoals] = useState('');
  const [appearance, setAppearance] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isEnriching, setIsEnriching] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  // Editable starting stats, seeded from the world's resourceTemplates.
  const [statValues, setStatValues] = useState<DynamicStat[]>([]);
  // Travel capability is AI-managed by the story (see MovementSummary note).
  const movement = DEFAULT_MOVEMENT;
  const resourceTemplates = world?.resourceTemplates ?? [];

  // Draft persistence — useCharacterDraft reads/writes the useDraftStore
  // slot for character forms. The banner appears on mount when a
  // saved draft exists and lets the user resume or discard.
  //
  // The hook's `state` is deliberately NOT fed back from this page's
  // fields: it is written once on resume and once on discard. Syncing
  // every keystroke back into the hook would re-render the page (the
  // hook object identity changes on every render), which loops.
  const characterDraft = useCharacterDraft();

  const handleResume = () => {
    const restored = characterDraft.resumeDraft();
    if (!restored) return;
    setName(restored.name);
    setDescription(restored.description);
    setRole((restored.archetype === 'npc' ? 'npc' : 'protagonist'));
    setBackground(restored.background);
    setPersonality(restored.personality);
    setGoals(restored.goals);
    setAppearance(restored.appearance);
  };

  const handleDiscard = () => {
    characterDraft.discardDraft();
  };

  // Saves the current form together with the playthrough it belongs to,
  // so `/drafts` can route restore back to this reader.
  const handleSaveDraft = () => {
    const saved = characterDraft.saveDraft(
      { name, description, archetype: role, background, personality, goals, appearance },
      { playthroughId, worldId: realWorldId },
    );
    if (saved) showSuccess(t.characterCreate.draftSaved);
    else showError(t.characterCreate.draftSaveFailed);
  };

  useEffect(() => {
    if (playthroughId && (!playthrough || playthrough._id !== playthroughId)) {
      fetchPlaythrough(playthroughId).catch(console.error);
    }
  }, [playthroughId, playthrough, fetchPlaythrough]);

  // Seed / reseed the editable stats whenever the world's resource templates
  // change (world loads async after the page mounts).
  const resourceTemplateKey = JSON.stringify(resourceTemplates);
  useEffect(() => {
    setStatValues(buildDefaultStats(resourceTemplates));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resourceTemplateKey]);

  // The world segment comes from the URL when the route carries it;
  // otherwise it is resolved from the fetched playthrough (display + exit
  // target only — the context bars decide visibility from the URL).
  const realWorldId = (worldId && worldId !== 'undefined')
    ? worldId
    : toId(playthrough?.worldId) ?? '';

  // Only a real playthrough id may be used for the create call and the
  // back link. When the route has none we show a contextual notice
  // instead of a form that would post to `/undefined`.
  const hasPlaythroughContext = Boolean(playthroughId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t.characterCreate.nameRequired);
      return;
    }
    if (!playthroughId) {
      setError(t.characterCreate.missingContext);
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await createCharacter(playthroughId, {
        name,
        description,
        role,
        ...(background ? { background } : {}),
        ...(personality ? { personality } : {}),
        ...(goals ? { goals } : {}),
        ...(appearance ? { appearance } : {}),
        ...(statValues.length > 0 ? { dynamicStats: statValues } : {}),
      });
      showSuccess(t.toast.characterCreated);
      navigate(`/worlds/${realWorldId}/playthroughs/${playthroughId}`);
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || t.characterCreate.failedToCreate
        : err instanceof Error ? err.message : t.characterCreate.failedToCreate;
      setError(message);
      showError(t.toast.characterCreateFailed);
      setIsSubmitting(false);
    }
  };

  const handleAiGenerateCharacter = async () => {
    if (!aiPrompt.trim()) return;

    setIsEnriching(true);
    setError(null);

    try {
      const result = await supportApi.enrichCharacter(
        aiPrompt.trim(),
        realWorldId,
      );
      if (result.characterName) setName(result.characterName);
      if (result.characterDescription) setDescription(result.characterDescription);
      if (result.background) setBackground(result.background);
      if (result.personality) setPersonality(result.personality);
      if (result.goals) setGoals(result.goals);
      if (result.appearance) setAppearance(result.appearance);
      if (result.suggestedStats && result.suggestedStats.length > 0) {
        setStatValues(mergeSuggestedStats(resourceTemplates, result.suggestedStats));
      }
      showSuccess(t.toast.characterEnriched);
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { error?: string } } }).response?.data?.error || t.characterCreate.aiEnrichFailed
        : err instanceof Error ? err.message : t.characterCreate.aiEnrichFailed;
      setError(message);
      showError(t.toast.aiEnrichFailed);
    } finally {
      setIsEnriching(false);
    }
  };

  const previewStats = statValues.map((stat) => {
    const tpl = resourceTemplates.find((r) => r.key === stat.k);
    let display: string;
    if (stat.t === 'object') {
      display = t.characterCreate.objectValue;
    } else if (tpl?.displayFormat && typeof stat.v === 'number' && !tpl.displayFormat.includes('{m}')) {
      display = tpl.displayFormat.replace('{v}', String(stat.v));
    } else {
      display = String(stat.v ?? '');
    }
    return { k: stat.k, display };
  });

  const previewCursor = (
    <Card variant="panel" className="p-0 overflow-hidden">
      <CardHeader className="border-b border-line px-5 py-4">
        <h2 className="text-sm font-display font-semibold text-ink">
          {t.characterCreate.previewTitle}
        </h2>
        <Badge variant="rarity" rarity="common" size="sm" shape="square">
          {t.characterCreate.previewCharacterCard}
        </Badge>
      </CardHeader>
      <CardBody className="p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 shrink-0 rounded-full border border-line bg-surface-2 grid place-items-center"
            aria-hidden="true"
          >
            <UserRound className="w-6 h-6 text-accent" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-lg text-ink truncate">
              {name.trim() || t.characterCreate.namePlaceholder}
            </p>
            <p className="text-xs text-ink-2">
              {role === 'protagonist' ? t.characterCreate.protagonist : t.characterCreate.npc}
            </p>
          </div>
        </div>

        {description.trim() && (
          <p className="text-sm text-ink-2 font-read leading-relaxed line-clamp-4">
            {description}
          </p>
        )}

        <div className="space-y-1.5">
          <p className="text-[10px] uppercase tracking-[0.18em] text-ink-2">
            {t.movement.title}
          </p>
          <p className="text-sm text-ink">
            <MovementSummary movement={movement} />
          </p>
        </div>

        <div className="space-y-2.5">
          <p className="text-[10px] uppercase tracking-[0.18em] text-ink-2">
            {t.characterCreate.previewStats}
          </p>
          {previewStats.length === 0 ? (
            <p className="text-xs text-ink-2 italic">
              {t.characterCreate.noTemplates}
            </p>
          ) : (
            <dl className="space-y-2">
              {previewStats.map((stat) => (
                <div
                  key={stat.k}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2"
                >
                  <dt className="text-xs text-ink-2 truncate">{stat.k}</dt>
                  <dd className="text-xs font-medium text-ink">{stat.display}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {(personality.trim() || background.trim() || goals.trim() || appearance.trim()) && (
          <div className="space-y-2 border-t border-line pt-3">
            {personality.trim() && (
              <p className="text-xs text-ink-2">
                <span className="text-ink-2/70">{t.characterCreate.personality}:</span>{' '}
                {personality}
              </p>
            )}
            {background.trim() && (
              <p className="text-xs text-ink-2">
                <span className="text-ink-2/70">{t.characterCreate.background}:</span>{' '}
                {background}
              </p>
            )}
            {goals.trim() && (
              <p className="text-xs text-ink-2">
                <span className="text-ink-2/70">{t.characterCreate.goals}:</span>{' '}
                {goals}
              </p>
            )}
            {appearance.trim() && (
              <p className="text-xs text-ink-2">
                <span className="text-ink-2/70">{t.characterCreate.appearance}:</span>{' '}
                {appearance}
              </p>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );

  if (!hasPlaythroughContext) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 animate-fade-in">
        <Card variant="panel" className="p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-surface-2 border border-line grid place-items-center mx-auto mb-4">
            <UserRound className="w-8 h-8 text-ink-2" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-display text-ink mb-2">
            {t.characterCreate.title}
          </h1>
          <p className="text-sm text-ink-2 mb-6" role="status">
            {t.characterCreate.missingContext}
          </p>
          <Button href="/worlds" variant="secondary">
            {t.characterCreate.backToPlaythrough}
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="rb-wrap py-8 sm:py-12 animate-fade-in">
      <DraftResumeBanner
        hasPersistedDraft={characterDraft.hasPersistedDraft}
        onResume={handleResume}
        onDiscard={handleDiscard}
      />

      <header className="mb-8 border-b border-line pb-6">
        {realWorldId && (
          <Link
            to={`/worlds/${realWorldId}/playthroughs/${playthroughId}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-ink-2 hover:text-accent transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md mb-2"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            {t.characterCreate.backToPlaythrough}
          </Link>
        )}
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-accent">
          {t.characterCreate.eyebrow}
        </p>
        <h1 className="text-3xl sm:text-4xl font-display font-medium tracking-tight text-ink mt-1">
          {t.characterCreate.title}
        </h1>
        <p className="text-ink-2 font-read mt-2 text-base">
          {t.characterCreate.subtitle}
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6">
        <div className="space-y-6">
          <AiCharacterGenerator
            prompt={aiPrompt}
            onChange={setAiPrompt}
            onGenerate={handleAiGenerateCharacter}
            isGenerating={isEnriching}
            errorMessage={error}
            onClearError={() => setError(null)}
            previewName={name}
            previewRole={role}
            previewDescription={description}
          />

          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            {error && (
              <div
                id="character-form-error"
                data-testid="character-form-error"
                role="alert"
                className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger flex items-start gap-2 animate-fade-in"
              >
                <XCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <Card variant="panel">
              <CardHeader className="border-b border-line px-5 py-4">
                <h2 className="text-sm font-display font-semibold text-ink">
                  {t.characterCreate.basicInfo}
                </h2>
                <Badge variant="rarity" rarity="rare" size="sm" shape="square">
                  {t.characterCreate.requiredChip}
                </Badge>
              </CardHeader>
              <CardBody className="p-5 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label={t.characterCreate.name}
                    placeholder={t.characterCreate.namePlaceholder}
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    error={error === t.characterCreate.nameRequired ? error : undefined}
                  />
                  <div className="flex flex-col gap-1.5">
                    <p className="text-sm font-medium text-ink">{t.characterCreate.role}</p>
                    <div className="flex min-h-[44px] items-center rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">
                      {role === 'protagonist'
                        ? t.characterCreate.protagonist
                        : t.characterCreate.npc}
                    </div>
                  </div>
                </div>

                <fieldset>
                  <legend className="text-sm font-medium text-ink mb-2">
                    {t.characterCreate.role}
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={
                        'cursor-pointer rounded-xl border p-4 flex flex-col items-center gap-2 text-center transition-colors duration-fast ease-standard ' +
                        'focus-within:outline-none focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-2 focus-within:ring-offset-bg ' +
                        (role === 'protagonist'
                          ? 'border-accent bg-accent/10 text-accent'
                          : 'border-line bg-bg text-ink-2 hover:border-accent/50')
                      }
                    >
                      <input
                        type="radio"
                        name="role"
                        value="protagonist"
                        checked={role === 'protagonist'}
                        onChange={() => setRole('protagonist')}
                        className="sr-only"
                      />
                      <UserRound size={24} className="text-accent shrink-0" aria-hidden="true" />
                      <span className="font-display text-base text-ink">
                        {t.characterCreate.protagonist}
                      </span>
                      <span className="text-xs leading-relaxed">
                        {t.characterCreate.protagonistDesc}
                      </span>
                    </label>
                    <label
                      className={
                        'cursor-pointer rounded-xl border p-4 flex flex-col items-center gap-2 text-center transition-colors duration-fast ease-standard ' +
                        'focus-within:outline-none focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-2 focus-within:ring-offset-bg ' +
                        (role === 'npc'
                          ? 'border-accent bg-accent/10 text-accent'
                          : 'border-line bg-bg text-ink-2 hover:border-accent/50')
                      }
                    >
                      <input
                        type="radio"
                        name="role"
                        value="npc"
                        checked={role === 'npc'}
                        onChange={() => setRole('npc')}
                        className="sr-only"
                      />
                      <Users size={24} className="text-ink-2 shrink-0" aria-hidden="true" />
                      <span className="font-display text-base text-ink">
                        {t.characterCreate.npc}
                      </span>
                      <span className="text-xs leading-relaxed">
                        {t.characterCreate.npcDesc}
                      </span>
                    </label>
                  </div>
                </fieldset>

                <Textarea
                  label={t.characterCreate.description}
                  placeholder={t.characterCreate.descriptionPlaceholder}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  wrapperClassName="[&_textarea]:font-read [&_textarea]:min-h-[120px]"
                />
              </CardBody>
            </Card>

            <Card variant="panel">
              <CardHeader className="border-b border-line px-5 py-4">
                <h2 className="text-sm font-display font-semibold text-ink">
                  {t.characterCreate.personalityBackground}
                </h2>
              </CardHeader>
              <CardBody className="p-5 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Textarea
                    label={t.characterCreate.personality}
                    placeholder={t.characterCreate.personalityPlaceholder}
                    value={personality}
                    onChange={(e) => setPersonality(e.target.value)}
                    wrapperClassName="[&_textarea]:font-read [&_textarea]:min-h-[80px]"
                  />
                  <Textarea
                    label={t.characterCreate.background}
                    placeholder={t.characterCreate.backgroundPlaceholder}
                    value={background}
                    onChange={(e) => setBackground(e.target.value)}
                    wrapperClassName="[&_textarea]:font-read [&_textarea]:min-h-[80px]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Textarea
                    label={t.characterCreate.goals}
                    placeholder={t.characterCreate.goalsPlaceholder}
                    value={goals}
                    onChange={(e) => setGoals(e.target.value)}
                    wrapperClassName="[&_textarea]:font-read [&_textarea]:min-h-[80px]"
                  />
                  <Textarea
                    label={t.characterCreate.appearance}
                    placeholder={t.characterCreate.appearancePlaceholder}
                    value={appearance}
                    onChange={(e) => setAppearance(e.target.value)}
                    wrapperClassName="[&_textarea]:font-read [&_textarea]:min-h-[80px]"
                  />
                </div>
              </CardBody>
            </Card>

            <Card variant="panel">
              <CardHeader className="border-b border-line px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-display font-semibold text-ink">
                    {t.characterCreate.initialStats}
                  </h2>
                  <Badge variant="rarity" rarity="uncommon" size="sm" shape="square">
                    {t.characterCreate.fromTemplates}
                  </Badge>
                </div>
              </CardHeader>
              <CardBody className="p-5 space-y-4">
                <div className="rounded-xl border border-line bg-surface-2 p-3">
                  <div className="flex items-start gap-3">
                    <Info size={18} className="text-accent mt-0.5 shrink-0" aria-hidden="true" />
                    <p className="text-xs text-ink-2 leading-relaxed">
                      {t.characterCreate.statsNote}
                    </p>
                  </div>
                </div>
                <CharacterStatsEditor
                  templates={resourceTemplates}
                  stats={statValues}
                  onChange={setStatValues}
                />
              </CardBody>
            </Card>

            <Card variant="panel">
              <CardHeader className="border-b border-line px-5 py-4">
                <h2 className="text-sm font-display font-semibold text-ink">
                  {t.movement.title}
                </h2>
              </CardHeader>
              <CardBody className="p-5 space-y-2">
                <p className="text-sm text-ink">
                  <MovementSummary movement={movement} />
                </p>
                <p className="text-xs text-ink-2 leading-relaxed">{t.movement.aiManagedNote}</p>
              </CardBody>
            </Card>

            <div className="flex flex-col-reverse sm:flex-row gap-3">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="flex-1"
                onClick={() => navigate(`/worlds/${realWorldId}/playthroughs/${playthroughId}`)}
              >
                {t.characterCreate.cancel}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="lg"
                className="flex-1"
                onClick={handleSaveDraft}
              >
                {t.characterCreate.saveDraft}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="flex-1"
                disabled={isSubmitting}
                leftIcon={
                  isSubmitting
                    ? <Spinner size="sm" className="text-current" />
                    : undefined
                }
              >
                {isSubmitting ? t.characterCreate.forging : t.characterCreate.forgeCharacter}
              </Button>
            </div>
          </form>
        </div>

        <aside aria-label={t.characterCreate.previewTitle} className="space-y-6">
          <div className="hidden lg:block sticky top-[calc(var(--shell-offset)+1.5rem)]">{previewCursor}</div>
        </aside>
      </div>
    </div>
  );
}
