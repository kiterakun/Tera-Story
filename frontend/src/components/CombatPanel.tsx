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
    <div className="bg-gradient-to-b from-danger-soft to-surface-2/90 border border-danger rounded-xl p-4 space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* Header */}
      <div className="flex items-center gap-2 text-danger">
        <Swords size={20} className="text-danger" />
        <h3 className="font-bold text-lg">{t.combat.title}</h3>
        {combat.rounds.length > 0 && (
          <span className="text-xs text-danger/60 ml-auto">{t.combat.round} {combat.rounds.length}</span>
        )}
      </div>

      {/* Scene context */}
      <p className="text-sm text-ink-2 italic">{combat.context}</p>

      {/* Combatant display */}
      <div className="grid grid-cols-2 gap-3">
        {/* Player side */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-success uppercase flex items-center gap-1">
            <Shield size={12} /> {t.combat.player}
          </div>
          {playerCombatants.map((c, idx) => (
            <div key={`${c.characterId ?? c.name}-${idx}`} className={`p-2 rounded-lg bg-success-soft border border-success ${c.defeated ? 'opacity-40' : ''}`}>
              <div className="flex items-center gap-1.5">
                {c.defeated ? <Skull size={12} className="text-danger" /> : <Heart size={12} className="text-success" />}
                <span className="text-sm font-medium text-ink">{c.name}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-surface rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${getHpColor(c.currentHp, c.maxHp)}`}
                    style={{ width: `${Math.max(0, (c.currentHp / c.maxHp) * 100)}%` }}
                  />
                </div>
                <span className="text-[10px] text-ink-2 tabular-nums">{c.currentHp}/{c.maxHp}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Enemy side */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-danger uppercase flex items-center gap-1">
            <Skull size={12} /> {t.combat.enemy}
          </div>
          {enemyCombatants.map((c, idx) => (
            <div key={`${c.characterId ?? c.name}-${idx}`} className={`p-2 rounded-lg bg-danger-soft border border-danger ${c.defeated ? 'opacity-40' : ''}`}>
              <div className="flex items-center gap-1.5">
                {c.defeated ? <Skull size={12} className="text-muted" /> : <Swords size={12} className="text-danger" />}
                <span className="text-sm font-medium text-ink">{c.name}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-surface rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${getHpColor(c.currentHp, c.maxHp)}`}
                    style={{ width: `${Math.max(0, (c.currentHp / c.maxHp) * 100)}%` }}
                  />
                </div>
                <span className="text-[10px] text-ink-2 tabular-nums">{c.currentHp}/{c.maxHp}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Round narrative */}
      {roundNarrative && (
        <div className="p-3 bg-surface/50 rounded-lg border border-line/50">
          <p className="text-sm text-ink-2 leading-relaxed whitespace-pre-wrap">{roundNarrative}</p>
        </div>
      )}

      {/* Combat ended status */}
      {combat.status !== 'active' && (
        <div className="text-center py-3">
          {getStatusIcon()}
        </div>
      )}

      {/* Action buttons */}
      {combat.status === 'active' && (
        <div className="space-y-2">
          <p className="text-xs text-ink-2 font-medium">{t.combat.chooseAction}</p>
          <div className="grid grid-cols-2 gap-2">
            {combat.availableActions.map((action) => (
              <button
                key={action}
                onClick={() => handleAction(action)}
                disabled={isResolving}
                className="px-3 py-2 bg-danger-soft hover:bg-danger-soft border border-danger rounded-lg text-sm text-danger font-medium transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98]"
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
        <p className="text-xs text-danger">{error}</p>
      )}
    </div>
  );
}
