import { useEffect, useRef, useState } from 'react';
import { Swords, Shield, Heart, Skull } from 'lucide-react';
import { Spinner } from '../design-system/Spinner';
import type { CombatEncounter, CombatActionResponse } from '../services/playthroughApi';
import { performCombatAction } from '../services/playthroughApi';
import { useTranslation } from '../i18n';
import { useStoryStore } from '../stores/storyStore';

interface CombatPanelProps {
  combat: CombatEncounter;
  onCombatUpdate: (combat: CombatEncounter) => void;
  onCombatEnd: () => void;
}

export function CombatPanel({ combat, onCombatUpdate, onCombatEnd }: CombatPanelProps) {
  const t = useTranslation();
  const invalidateCharacters = useStoryStore((s) => s.invalidateCharacters);
  const [isResolving, setIsResolving] = useState(false);
  const [roundNarrative, setRoundNarrative] = useState('');
  const [error, setError] = useState('');
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clear the delayed onCombatEnd on unmount — otherwise it fires a reload
  // into whatever playthrough/view is now open.
  useEffect(() => {
    return () => {
      if (endTimerRef.current) clearTimeout(endTimerRef.current);
    };
  }, []);

  const playerCombatants = combat.combatants.filter((c) => c.side === 'player');
  const enemyCombatants = combat.combatants.filter((c) => c.side === 'enemy');

  const handleAction = async (action: string) => {
    setIsResolving(true);
    setError('');

    try {
      const result: CombatActionResponse = await performCombatAction(combat._id, action);
      setRoundNarrative(result.narrative);
      onCombatUpdate(result.combat);
      // Sheet HP/stats changed this round — refresh immediately instead of
      // waiting for the end-of-combat reload.
      void invalidateCharacters();

      if (result.combat.status !== 'active') {
        if (endTimerRef.current) clearTimeout(endTimerRef.current);
        endTimerRef.current = setTimeout(() => onCombatEnd(), 3000);
      }
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { error?: string } } }).response?.data?.error || t.combat.actionFailed
        : err instanceof Error ? err.message : t.combat.actionFailed;
      setError(message);
      // Stale encounter (ended / modified elsewhere): refetch truth now
      // instead of leaving buttons acting on a dead encounter.
      if (/not active|modified by another action|already ended/i.test(message)) {
        onCombatEnd();
      }
    } finally {
      setIsResolving(false);
    }
  };

  const getHpColor = (current: number, max: number) => {
    const pct = (current / max) * 100;
    if (pct > 60) return 'bg-success-soft';
    if (pct > 30) return 'bg-warning-soft';
    return 'bg-danger-soft';
  };

  const getStatusIcon = () => {
    if (combat.status === 'victory') return <span className="text-success font-bold text-lg">⚔️ {t.combat.victory}</span>;
    if (combat.status === 'defeat') return <span className="text-danger font-bold text-lg">💀 {t.combat.defeat}</span>;
    if (combat.status === 'fled') return <span className="text-warning font-bold text-lg">🏃 {t.combat.fled}</span>;
    return null;
  };

  return (
    <section className="bg-surface border border-line rounded-[var(--radius-card)] p-5 sm:p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Swords size={20} aria-hidden="true" />
        </span>
        <h3 className="font-display text-xl text-ink">{t.combat.title}</h3>
        {combat.rounds.length > 0 && (
          <span className="ml-auto rounded-full bg-bg border border-line px-3 py-1 text-xs font-sans font-medium text-ink-2 tabular-nums">{t.combat.round} {combat.rounds.length}</span>
        )}
      </div>

      {/* Scene context */}
      <p className="border-l-2 border-line pl-4 text-sm font-sans text-ink-2 italic leading-relaxed">{combat.context}</p>

      {/* Combatant display */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Player side */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-sans font-semibold uppercase tracking-[0.14em] text-ink-2">
            <Shield size={13} aria-hidden="true" /> {t.combat.player}
          </div>
          {playerCombatants.map((c, idx) => (
            <div key={`${c.characterId ?? c.name}-${idx}`} className={`rounded-[var(--radius)] border border-line bg-bg p-3.5 ${c.defeated ? 'opacity-50' : ''}`}>
              <div className="flex items-center gap-2">
                {c.defeated ? <Skull size={14} className="shrink-0 text-danger" aria-hidden="true" /> : <Heart size={14} className="shrink-0 text-accent" aria-hidden="true" />}
                <span className="font-display text-base text-ink">{c.name}</span>
              </div>
              <div className="mt-2.5 flex items-center gap-2.5">
                <div className="flex-1 h-2 bg-surface-2 rounded-full overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={c.maxHp} aria-valuenow={c.currentHp}>
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${getHpColor(c.currentHp, c.maxHp)}`}
                    style={{ width: `${Math.max(0, (c.currentHp / c.maxHp) * 100)}%` }}
                  />
                </div>
                <span className="text-xs text-ink-2 tabular-nums shrink-0">{c.currentHp}/{c.maxHp}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Enemy side */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-sans font-semibold uppercase tracking-[0.14em] text-ink-2">
            <Skull size={13} aria-hidden="true" /> {t.combat.enemy}
          </div>
          {enemyCombatants.map((c, idx) => (
            <div key={`${c.characterId ?? c.name}-${idx}`} className={`rounded-[var(--radius)] border border-line bg-bg p-3.5 ${c.defeated ? 'opacity-50' : ''}`}>
              <div className="flex items-center gap-2">
                {c.defeated ? <Skull size={14} className="shrink-0 text-ink-2" aria-hidden="true" /> : <Swords size={14} className="shrink-0 text-accent" aria-hidden="true" />}
                <span className="font-display text-base text-ink">{c.name}</span>
              </div>
              <div className="mt-2.5 flex items-center gap-2.5">
                <div className="flex-1 h-2 bg-surface-2 rounded-full overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={c.maxHp} aria-valuenow={c.currentHp}>
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${getHpColor(c.currentHp, c.maxHp)}`}
                    style={{ width: `${Math.max(0, (c.currentHp / c.maxHp) * 100)}%` }}
                  />
                </div>
                <span className="text-xs text-ink-2 tabular-nums shrink-0">{c.currentHp}/{c.maxHp}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Round narrative */}
      {roundNarrative && (
        <div className="rounded-[var(--radius)] border border-line bg-bg p-4">
          <p className="text-sm font-sans text-ink-2 leading-relaxed whitespace-pre-wrap">{roundNarrative}</p>
        </div>
      )}

      {/* Combat ended status */}
      {combat.status !== 'active' && (
        <div className="rounded-[var(--radius)] border border-line bg-bg px-4 py-4 text-center font-display">
          {getStatusIcon()}
        </div>
      )}

      {/* Action buttons */}
      {combat.status === 'active' && (
        <div className="space-y-3 border-t border-line pt-5">
          <p className="font-display text-base text-ink">{t.combat.chooseAction}</p>
          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
            {combat.availableActions.map((action) => (
              <button
                key={action}
                type="button"
                onClick={() => handleAction(action)}
                disabled={isResolving}
                className="min-h-11 px-4 py-2.5 rounded-[var(--radius)] bg-surface border border-line text-sm font-sans font-medium text-ink shadow-sm transition-colors hover:bg-accent-soft hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isResolving ? (
                  <span className="flex items-center justify-center gap-1.5">
                    <Spinner size="sm" className="w-3 h-3" />
                    {t.combat.resolving}
                  </span>
                ) : (
                  action
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <p role="alert" className="rounded-[var(--radius)] bg-danger-soft border border-line px-3.5 py-2.5 text-xs font-sans text-danger break-words">{error}</p>
      )}
    </section>
  );
}
