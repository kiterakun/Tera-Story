import { useEffect, useState } from 'react';
import { useSettingsStore } from '../stores/settingsStore';
import { useUIStore } from '../stores/uiStore';
import type { AppTheme } from '../stores/uiStore';
import { APP_THEMES } from '../types/theme';
import {
  READING_FONTS,
  DEFAULT_READING_FONT,
} from '../design-system/tokens/typography';
import { toWireTheme } from '../utils/themeBridge';
import { useTranslation, persistLanguage } from '../i18n';
import { showSuccess, showError } from '../lib/toast';
import type { AgentConfig, AISettings, ImageAgentConfig, LLMProvider, ReasoningEffort, UserSettings } from '../stores/settingsStore';
import { checkModel, type ModelCheckResult } from '../services/settingsApi';
import { PrivacySettings, type PrivacySettingsData } from '../components/social/PrivacySettings';
import { usePrivacySettings } from '../hooks/usePrivacySettings';
import { Button, Card, Input, Spinner } from '../design-system';
import { cn } from '../design-system';
import { Brain, PenTool, Sparkles, Image, Palette, Languages, ShieldCheck, Cpu, Type } from 'lucide-react';

const agentIcons: Record<keyof AISettings, React.FC<{ size?: number; className?: string }>> = {
  contextAgent: Brain,
  writerAgent: PenTool,
  supportAgent: Sparkles,
  imageAgent: Image,
};

const LLM_PROVIDERS: LLMProvider[] = ['openai', 'anthropic', 'google', 'custom'];
const IMAGE_PROVIDERS: ImageAgentConfig['provider'][] = ['openai', 'google', 'nvidia', 'custom'];

const PROVIDER_LABELS: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic (Claude)',
  google: 'Google',
  custom: 'Custom',
  nvidia: 'NVIDIA',
};

const REASONING_OPTIONS = [
  { value: '', labelKey: 'reasoningDefault' },
  { value: 'none', labelKey: 'reasoningNone' },
  { value: 'minimal', labelKey: 'reasoningMinimal' },
  { value: 'low', labelKey: 'reasoningLow' },
  { value: 'medium', labelKey: 'reasoningMedium' },
  { value: 'high', labelKey: 'reasoningHigh' },
  { value: 'xhigh', labelKey: 'reasoningXhigh' },
  { value: 'max', labelKey: 'reasoningMax' },
] as const;

/** Editable local form state for one agent card (superset of both config kinds). */
interface LocalAgentConfig {
  provider: string;
  model: string;
  baseUrl: string;
  apiKey: string;
  contextWindow?: number;
  reasoningEffort: ReasoningEffort | '';
  thinkingBudget: string;
}

const LANGUAGE_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'vi', label: 'Tiếng Việt' },
];

/** Visual swatch per theme — static preview tokens so all four themes can
 *  be shown at once. Values live in `index.css` (`--swatch-*`) and are
 *  exposed as `bg-swatch-*` utilities; no hex literals in TSX. */
const THEME_SWATCH: Record<AppTheme, { bg: string; a: string; b: string }> = {
  mist: { bg: 'bg-swatch-mist-bg', a: 'bg-swatch-mist-ink', b: 'bg-swatch-mist-secondary' },
  dusk: { bg: 'bg-swatch-dusk-bg', a: 'bg-swatch-dusk-ink', b: 'bg-swatch-dusk-secondary' },
  library: { bg: 'bg-swatch-library-bg', a: 'bg-swatch-library-ink', b: 'bg-swatch-library-secondary' },
  moon: { bg: 'bg-swatch-moon-bg', a: 'bg-swatch-moon-ink', b: 'bg-swatch-moon-secondary' },
};

function SectionHeading({ icon: Icon, children }: { icon: React.FC<{ size?: number; className?: string }>; children: React.ReactNode }) {
  return (
    <h2 className="font-display text-2xl text-ink flex items-center gap-2 mb-4">
      <Icon size={18} className="text-accent" aria-hidden="true" />
      {children}
    </h2>
  );
}

function AgentConfigCard({ agentKey }: { agentKey: keyof AISettings }) {
  const { settings, updateAIConfig } = useSettingsStore();
  const config = settings?.aiSettings?.[agentKey] || { provider: 'openai', model: '' };
  const t = useTranslation();
  const isImage = agentKey === 'imageAgent';
  const llmConfig = isImage ? undefined : (config as AgentConfig);

  const [localConfig, setLocalConfig] = useState<LocalAgentConfig>({
    provider: config.provider,
    model: config.model,
    baseUrl: config.baseUrl || '',
    apiKey: config.apiKey || '',
    ...(!isImage && llmConfig?.contextWindow ? { contextWindow: llmConfig.contextWindow } : {}),
    reasoningEffort: llmConfig?.reasoning?.effort ?? '',
    thinkingBudget: llmConfig?.reasoning?.thinkingBudget?.toString() ?? '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<ModelCheckResult | null>(null);

  useEffect(() => {
    setLocalConfig({
      provider: config.provider,
      model: config.model,
      baseUrl: config.baseUrl || '',
      apiKey: config.apiKey || '',
      ...(!isImage && llmConfig?.contextWindow ? { contextWindow: llmConfig.contextWindow } : {}),
      reasoningEffort: llmConfig?.reasoning?.effort ?? '',
      thinkingBudget: llmConfig?.reasoning?.thinkingBudget?.toString() ?? '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.provider, config.model, config.baseUrl, config.apiKey, llmConfig?.contextWindow, llmConfig?.reasoning?.effort, llmConfig?.reasoning?.thinkingBudget]);

  const idBase = `agent-${agentKey}`;

  const handleCheck = async () => {
    setIsChecking(true);
    setCheckResult(null);
    try {
      // Use the inline config when the user typed a fresh key; otherwise fall
      // back to the stored (saved) config so the server can decrypt the key.
      const hasFreshKey = localConfig.apiKey && !localConfig.apiKey.startsWith('sk-****');
      const payload = hasFreshKey
        ? {
            provider: localConfig.provider as AgentConfig['provider'],
            model: localConfig.model,
            baseUrl: localConfig.baseUrl || undefined,
            apiKey: localConfig.apiKey,
          }
        : { agentKey };
      const result = await checkModel(payload);
      setCheckResult(result);
      if (result.contextWindow) {
        setLocalConfig((p) => ({ ...p, contextWindow: result.contextWindow! }));
      }
    } catch {
      showError(t.toast.aiConfigSaveFailed);
    } finally {
      setIsChecking(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      const payload: Partial<AgentConfig> & Partial<ImageAgentConfig> = {
        provider: localConfig.provider as AgentConfig['provider'] & ImageAgentConfig['provider'],
        model: localConfig.model,
        baseUrl: localConfig.baseUrl || '',
      };
      if (!isImage) {
        if (localConfig.contextWindow && localConfig.contextWindow > 0) {
          (payload as Partial<AgentConfig>).contextWindow = localConfig.contextWindow;
        }
        const budgetRaw = localConfig.thinkingBudget.trim();
        const budget = budgetRaw === '' ? undefined : Number(budgetRaw);
        if (localConfig.reasoningEffort || budget !== undefined) {
          (payload as Partial<AgentConfig>).reasoning = {
            ...(localConfig.reasoningEffort ? { effort: localConfig.reasoningEffort } : {}),
            ...(budget !== undefined && Number.isFinite(budget) ? { thinkingBudget: budget } : {}),
          };
        }
      }
      // The server returns a masked key (sk-****1234). Never send the mask back
      // as if it were a real key — only send a freshly typed value.
      if (localConfig.apiKey && !localConfig.apiKey.startsWith('sk-****')) {
        payload.apiKey = localConfig.apiKey;
      }
      await updateAIConfig(agentKey, payload as Partial<AISettings[typeof agentKey]>);
      setSaveSuccess(true);
      showSuccess(t.toast.aiConfigSaved);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch {
      showError(t.toast.aiConfigSaveFailed);
    } finally {
      setIsSaving(false);
    }
  };

  const IconComponent = agentIcons[agentKey];
  const title = t.settings[agentKey] || agentKey;
  const descRaw = t.settings[`${agentKey}Desc` as keyof typeof t.settings];
  const desc = typeof descRaw === 'string' ? descRaw : '';

  return (
    <Card variant="panel" className="p-5">
      <div className="flex items-center gap-3 mb-4">
        <span className="w-10 h-10 flex items-center justify-center bg-accent-soft text-accent rounded-xl shrink-0">
          <IconComponent size={20} />
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-lg text-ink truncate">{title}</h3>
          <p className="text-ink-2 text-xs">{desc}</p>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <label htmlFor={`${idBase}-provider`} className="block text-xs font-medium text-ink-2 mb-1.5">{t.settings.provider}</label>
          <select
            id={`${idBase}-provider`}
            name="provider"
            value={localConfig.provider}
            onChange={(e) => setLocalConfig((p) => ({ ...p, provider: e.target.value }))}
            className="w-full min-h-[44px] bg-surface border border-line text-ink p-2.5 rounded-xl text-sm focus:border-accent focus:ring-1 focus:ring-accent/30 outline-none transition-all"
          >
            {(isImage ? IMAGE_PROVIDERS : LLM_PROVIDERS).map((p) => (
              <option key={p} value={p}>{PROVIDER_LABELS[p] ?? p}</option>
            ))}
          </select>
        </div>

        {/* The Input primitive supplies the label association, focus ring,
            44px target and aria-describedby for helper text. No i18n key
            exists for an example model name, so there is no placeholder. */}
        <Input
          id={`${idBase}-model`}
          label={t.settings.modelName}
          type="text"
          name="model"
          value={localConfig.model}
          onChange={(e) => setLocalConfig((p) => ({ ...p, model: e.target.value }))}
        />

        <Input
          id={`${idBase}-baseurl`}
          label={t.settings.apiUrl}
          type="text"
          name="baseUrl"
          value={localConfig.baseUrl}
          onChange={(e) => setLocalConfig((p) => ({ ...p, baseUrl: e.target.value }))}
          helperText={
            isImage && localConfig.provider === 'custom'
              ? t.settings.customImageProviderHint
              : t.settings.apiUrlHint
          }
        />

        <Input
          id={`${idBase}-apikey`}
          label={t.settings.apiKey}
          type="password"
          name="apiKey"
          value={localConfig.apiKey}
          onChange={(e) => setLocalConfig((p) => ({ ...p, apiKey: e.target.value }))}
          autoComplete="off"
          helperText={t.settings.apiKeyHint}
        />

        {!isImage && (
          <>
            <Input
              id={`${idBase}-contextwindow`}
              label={t.settings.contextWindow}
              type="number"
              name="contextWindow"
              value={localConfig.contextWindow ? String(localConfig.contextWindow) : ''}
              onChange={(e) => {
                const v = e.target.value ? Number(e.target.value) : undefined;
                setLocalConfig((p) => ({ ...p, contextWindow: v && v > 0 ? v : undefined }));
              }}
              helperText={t.settings.contextWindowHint}
            />

            <div>
              <label htmlFor={`${idBase}-reasoning`} className="block text-xs font-medium text-ink-2 mb-1.5">{t.settings.reasoningEffort}</label>
              <select
                id={`${idBase}-reasoning`}
                name="reasoningEffort"
                value={localConfig.reasoningEffort}
                onChange={(e) => setLocalConfig((p) => ({ ...p, reasoningEffort: e.target.value as ReasoningEffort | '' }))}
                className="w-full min-h-[44px] bg-surface border border-line text-ink p-2.5 rounded-xl text-sm focus:border-accent focus:ring-1 focus:ring-accent/30 outline-none transition-all"
              >
                {REASONING_OPTIONS.map((o) => (
                  <option key={o.value || 'default'} value={o.value}>{t.settings[o.labelKey]}</option>
                ))}
              </select>
              <p id={`${idBase}-reasoning-hint`} className="text-xs text-ink-2 mt-1">{t.settings.reasoningEffortHint}</p>
            </div>

            <Input
              id={`${idBase}-thinkingbudget`}
              label={t.settings.thinkingBudget}
              type="number"
              name="thinkingBudget"
              value={localConfig.thinkingBudget}
              onChange={(e) => setLocalConfig((p) => ({ ...p, thinkingBudget: e.target.value }))}
              helperText={t.settings.thinkingBudgetHint}
            />
          </>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleCheck}
            disabled={isChecking || !localConfig.model}
            leftIcon={isChecking ? <Spinner size="sm" className="w-4 h-4" /> : undefined}
          >
            {isChecking ? t.settings.checkingModel : t.settings.checkModel}
          </Button>
          <div className="flex items-center gap-3">
            {saveSuccess && (
              <span role="status" aria-live="polite" className="text-success text-xs font-medium animate-fade-in">
                {t.settings.saved}
              </span>
            )}
            <Button variant="primary" size="sm" onClick={handleSave} disabled={isSaving}>
              {isSaving ? t.settings.saving : t.settings.applyDetails}
            </Button>
          </div>
        </div>

        {checkResult && (
          <p
            role="status"
            aria-live="polite"
            className={cn(
              'text-xs',
              !checkResult.ok
                ? 'text-danger'
                : checkResult.contextWindow
                  ? 'text-success'
                  : 'text-warning',
            )}
          >
            {!checkResult.ok
              ? `${t.settings.modelCheckFail}${checkResult.error ? `: ${checkResult.error}` : ''}`
              : checkResult.contextWindow
                ? `${t.settings.modelCheckOk} · ${checkResult.contextWindow.toLocaleString()} tokens${checkResult.source === 'provider' || checkResult.source === 'builtin' ? ` (${t.settings.autoDetected})` : ''}`
                : t.settings.modelCheckUnknown}
          </p>
        )}
      </div>
    </Card>
  );
}

export default function SettingsPage() {
  const t = useTranslation();
  const themeLabels = t.settings.themeLabels as Record<AppTheme, string>;
  const { settings, isLoading, fetchSettings, updateSettings } = useSettingsStore();
  const { theme, setTheme, readingFont, setReadingFont } = useUIStore();
  const privacy = usePrivacySettings();

  const [language, setLanguage] = useState('en');
  const [isSaving, setIsSaving] = useState(false);
  const [fetchAttempt, setFetchAttempt] = useState(0);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings, fetchAttempt]);

  useEffect(() => {
    if (settings) {
      setLanguage(settings.language || 'en');
      // Local theme is the source of truth (theme.ts). The server theme is
      // only a seed for fresh installs — applied once by App.tsx on boot.
      // Re-applying it here would revert the user's theme click whenever
      // `settings` is re-fetched, so we deliberately do NOT call setTheme.
    }
    // Only re-sync the language when the server document changes.
  }, [settings]);

  const handleThemeSelect = (next: AppTheme) => {
    // Apply immediately so the whole app re-skins; persist happens in uiStore.
    setTheme(next);
  };

  const handleLanguageChange = (next: string) => {
    setLanguage(next);
    persistLanguage(next);
  };

  const saveGeneral = async () => {
    setIsSaving(true);
    try {
      // Never send the new theme id up — the backend enum is frozen. Convert
      // the local theme to its legacy wire value first. The store types the
      // payload as Partial<UserSettings> (whose `theme` is the local AppTheme),
      // so Object.assign carries the legacy wire value without a type escape.
      const payload: Partial<UserSettings> = { language };
      Object.assign(payload, { theme: toWireTheme(theme) });
      await updateSettings(payload);
      showSuccess(t.toast.settingsSaved);
    } catch {
      showError(t.toast.settingsSaveFailed);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading && !settings) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <h1 className="font-display text-3xl sm:text-4xl text-ink mb-8">{t.settings.title}</h1>
        <div className="flex items-center gap-3 text-ink-2">
          <Spinner size="md" />
          <span className="text-sm">{t.settings.loading}</span>
        </div>
      </div>
    );
  }

  // The store swallows fetch errors, so a null settings document after loading
  // is the load-failed state (distinct from the initial loading spinner).
  if (!settings) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <h1 className="font-display text-3xl sm:text-4xl text-ink mb-8">{t.settings.title}</h1>
        <Card variant="panel" className="p-6 text-center">
          <p role="alert" className="text-sm text-danger mb-3">{t.toast.loadFailed}</p>
          <Button variant="secondary" onClick={() => setFetchAttempt((n) => n + 1)}>
            {t.errors.reloadPage}
          </Button>
        </Card>
      </div>
    );
  }

  const agentKeys: (keyof AISettings)[] = ['contextAgent', 'writerAgent', 'supportAgent', 'imageAgent'];
  const languageIsDirty = language !== (settings.language || 'en');

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 animate-fade-in">
      <header className="mb-8">
        <h1 className="font-display text-3xl sm:text-4xl text-ink">{t.settings.title}</h1>
        <p className="text-ink-2 text-sm mt-2">{t.settings.pageDesc}</p>
      </header>

      {/* Appearance */}
      <section className="mb-10">
        <SectionHeading icon={Palette}>{t.settings.theme}</SectionHeading>
        <Card variant="panel" className="p-6">
          <fieldset>
            <legend className="sr-only">{t.settings.theme}</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {APP_THEMES.map((id) => {
                const swatch = THEME_SWATCH[id];
                const selected = theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleThemeSelect(id)}
                    className={cn(
                      'group flex flex-col items-stretch gap-2 rounded-xl border p-2 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
                      selected ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-accent/50',
                    )}
                  >
                    <span className={cn('block h-16 rounded-lg overflow-hidden relative', swatch.bg)}>
                      <span aria-hidden="true" className={cn('absolute left-2 top-2 h-5 w-5 rounded-full', swatch.a)} />
                      <span aria-hidden="true" className={cn('absolute left-9 top-2 h-5 w-5 rounded-full', swatch.b)} />
                    </span>
                    <span className={cn('text-sm font-medium px-1 pb-1', selected ? 'text-accent' : 'text-ink')}>
                      {themeLabels[id] ?? id}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <p className="text-xs text-ink-2 mt-4">{t.settings.themeHint}</p>
        </Card>
      </section>

      {/* Language */}
      <section className="mb-10">
        <SectionHeading icon={Languages}>{t.settings.language}</SectionHeading>
        <Card variant="panel" className="p-6">
          <fieldset>
            <legend className="sr-only">{t.settings.language}</legend>
            <div className="flex flex-wrap gap-2">
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={language === opt.value}
                  onClick={() => handleLanguageChange(opt.value)}
                  className={cn(
                    'inline-flex items-center justify-center min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
                    language === opt.value
                      ? 'bg-accent text-accent-ink'
                      : 'bg-surface text-ink-2 border border-line hover:bg-surface-2 hover:text-ink',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-ink-2 mt-4">{t.settings.languageHint}</p>
          <div className="pt-4 flex flex-wrap items-center justify-end gap-3">
            {/* Theme applies instantly; language waits for Save. No dedicated
                "unsaved" key exists, so reuse the settings-scoped save label
                as a polite status chip. */}
            {languageIsDirty && (
              <span role="status" aria-live="polite" className="text-xs text-warning">
                {t.privacySettings.saveChanges}
              </span>
            )}
            <Button variant="primary" size="sm" onClick={saveGeneral} disabled={isSaving}>
              {isSaving ? t.settings.saving : t.settings.saveGeneral}
            </Button>
          </div>
        </Card>
      </section>

      {/* Typography */}
      <section className="mb-10">
        <SectionHeading icon={Type}>{t.settings.typography}</SectionHeading>
        <Card variant="panel" className="p-6">
          <fieldset>
            <legend className="sr-only">{t.settings.readingFont}</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {READING_FONTS.map((font) => {
                const selected = readingFont === font.id;
                const labelRaw = t.settings[`readingFont${font.id.charAt(0).toUpperCase()}${font.id.slice(1)}` as keyof typeof t.settings];
                const label = typeof labelRaw === 'string' && labelRaw ? labelRaw : font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={label}
                    onClick={() => setReadingFont(font.id)}
                    className={cn(
                      'group flex flex-col items-stretch gap-2 rounded-xl border p-4 text-left transition-[color,background-color,border-color,box-shadow,transform] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
                      selected ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-accent/50',
                    )}
                  >
                    <span aria-hidden="true" className={cn('text-2xl text-ink leading-tight', `preview-font-${font.id}`)}>
                      {t.settings.readingFontSample}
                    </span>
                    <span className={cn('text-sm font-medium', selected ? 'text-accent' : 'text-ink-2')}>
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <p className="text-xs text-ink-2 mt-4">{t.settings.typographyHint}</p>
          <div className="pt-4 flex items-center justify-end gap-3">
            {readingFont !== DEFAULT_READING_FONT && (
              <span role="status" aria-live="polite" className="text-xs text-warning">
                {t.privacySettings.saveChanges}
              </span>
            )}
            <Button variant="secondary" size="sm" onClick={() => setReadingFont(DEFAULT_READING_FONT)} disabled={readingFont === DEFAULT_READING_FONT}>
              {t.settings.readingFontReset}
            </Button>
          </div>
        </Card>
      </section>

      {/* AI configuration */}
      <section className="mb-10">
        <SectionHeading icon={Cpu}>{t.settings.aiConfig}</SectionHeading>
        <p className="text-ink-2 text-sm mb-4">{t.settings.aiConfigDesc}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {agentKeys.map((agent) => (
            <AgentConfigCard key={agent} agentKey={agent} />
          ))}
        </div>
      </section>

      {/* Privacy */}
      <section>
        <SectionHeading icon={ShieldCheck}>{t.settings.privacy}</SectionHeading>
        <p className="text-ink-2 text-sm mb-4">{t.settings.privacyHint}</p>
        {privacy.isLoading ? (
          <div className="flex items-center gap-3 text-ink-2 py-8">
            <Spinner size="md" />
            <span className="text-sm">{t.settings.loading}</span>
          </div>
        ) : privacy.error ? (
          <Card variant="panel" className="p-6 text-center">
            <p role="alert" className="text-sm text-danger mb-3">{t.privacySettings.loadFailed}</p>
            <Button variant="secondary" size="sm" onClick={privacy.refetch}>
              {t.errors.reloadPage}
            </Button>
          </Card>
        ) : privacy.settings ? (
          <PrivacySettings settings={privacy.settings as PrivacySettingsData} onUpdate={privacy.setSettings} />
        ) : null}
      </section>
    </div>
  );
}