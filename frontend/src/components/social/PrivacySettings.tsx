import { useState } from 'react';
import type { FC } from 'react';
import { api } from '../../services/api';
import { showSuccess, showError } from '../../lib/toast';
import { Lock, Globe, Users, Eye, BookOpen, Award, UserPlus, Trophy } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Button, Card, cn } from '../../design-system';
import '../journal/journal.css';

export type Visibility = 'private' | 'friends' | 'public';

export interface PrivacySettingsData {
  profileVisibility: Visibility;
  storyVisibility: Visibility;
  achievementVisibility: Visibility;
  allowFriendRequests: boolean;
  showOnLeaderboard: boolean;
}

interface PrivacySettingsProps {
  settings: PrivacySettingsData;
  onUpdate: (settings: PrivacySettingsData) => void;
  loading?: boolean;
}

function VisibilitySelect({
  value,
  onChange,
  groupLabel,
}: {
  value: Visibility;
  onChange: (v: Visibility) => void;
  groupLabel: string;
}) {
  const t = useTranslation();
  const VISIBILITY_OPTIONS: { value: Visibility; label: string; icon: FC<{ size?: number }> }[] = [
    { value: 'private', label: t.privacySettings.visibilityPrivate, icon: Lock },
    { value: 'friends', label: t.privacySettings.visibilityFriends, icon: Users },
    { value: 'public', label: t.privacySettings.visibilityPublic, icon: Globe },
  ];

  return (
    <div
      role="group"
      aria-label={groupLabel}
      className="inline-flex flex-wrap gap-1 rd-control bg-surface-2 p-1 ring-1 ring-inset ring-line"
    >
      {VISIBILITY_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const isActive = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(opt.value)}
            className={cn(
              'inline-flex min-h-[38px] items-center gap-1.5 rd-control px-3 py-1.5 text-xs font-medium transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
              isActive
                ? 'bg-accent text-accent-ink shadow-sm'
                : 'text-ink-2 hover:bg-surface hover:text-ink',
            )}
          >
            <Icon size={14} />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        checked ? 'bg-accent' : 'bg-line',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
      )}
    >
      <span
        className={cn(
          'inline-block h-5 w-5 rounded-full bg-accent-ink shadow-sm transition-transform duration-fast',
          checked ? 'translate-x-6' : 'translate-x-1',
        )}
      />
    </button>
  );
}

interface SettingRowProps {
  icon: FC<{ size?: number; className?: string }>;
  label: string;
  description: string;
  children: React.ReactNode;
}

function SettingRow({ icon: Icon, label, description, children }: SettingRowProps) {
  return (
    <div className="flex flex-col gap-3.5 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="flex min-w-0 items-start gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rd-control bg-accent-soft text-accent">
          <Icon size={18} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">{label}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-2">{description}</p>
        </div>
      </div>
      <div className="shrink-0 sm:pl-2">{children}</div>
    </div>
  );
}

export const PrivacySettings: FC<PrivacySettingsProps> = ({
  settings,
  onUpdate,
  loading = false,
}) => {
  const t = useTranslation();
  const [local, setLocal] = useState<PrivacySettingsData>(settings);
  const [isSaving, setIsSaving] = useState(false);

  const updateField = <K extends keyof PrivacySettingsData>(
    key: K,
    value: PrivacySettingsData[K]
  ) => {
    setLocal((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await api.put('/user/privacy', local);
      onUpdate(local);
      showSuccess(t.privacySettings.saveSuccess);
    } catch {
      showError(t.privacySettings.saveFailed);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card variant="quiet" className="rd-card p-5 sm:p-6">
      <div className="divide-y divide-line">
        <SettingRow
          icon={Eye}
          label={t.privacySettings.profileVisibility}
          description={t.privacySettings.profileVisibilityDesc}
        >
          <VisibilitySelect
            value={local.profileVisibility}
            onChange={(v) => updateField('profileVisibility', v)}
            groupLabel={t.privacySettings.profileVisibility}
          />
        </SettingRow>

        <SettingRow
          icon={BookOpen}
          label={t.privacySettings.storyVisibility}
          description={t.privacySettings.storyVisibilityDesc}
        >
          <VisibilitySelect
            value={local.storyVisibility}
            onChange={(v) => updateField('storyVisibility', v)}
            groupLabel={t.privacySettings.storyVisibility}
          />
        </SettingRow>

        <SettingRow
          icon={Award}
          label={t.privacySettings.achievementVisibility}
          description={t.privacySettings.achievementVisibilityDesc}
        >
          <VisibilitySelect
            value={local.achievementVisibility}
            onChange={(v) => updateField('achievementVisibility', v)}
            groupLabel={t.privacySettings.achievementVisibility}
          />
        </SettingRow>

        <SettingRow
          icon={UserPlus}
          label={t.privacySettings.allowFriendRequests}
          description={t.privacySettings.allowFriendRequestsDesc}
        >
          <ToggleSwitch
            checked={local.allowFriendRequests}
            onChange={(v) => updateField('allowFriendRequests', v)}
            label={t.privacySettings.allowFriendRequests}
          />
        </SettingRow>

        <SettingRow
          icon={Trophy}
          label={t.privacySettings.showOnLeaderboard}
          description={t.privacySettings.showOnLeaderboardDesc}
        >
          <ToggleSwitch
            checked={local.showOnLeaderboard}
            onChange={(v) => updateField('showOnLeaderboard', v)}
            label={t.privacySettings.showOnLeaderboard}
          />
        </SettingRow>
      </div>

      <div className="mt-2 flex justify-end border-t border-line pt-5">
        <Button
          variant="primary"
          size="sm"
          onClick={handleSave}
          disabled={isSaving || loading}
          className="rd-control"
        >
          {isSaving ? t.privacySettings.saving : t.privacySettings.saveChanges}
        </Button>
      </div>
    </Card>
  );
};
