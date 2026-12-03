import { useState, type FC } from 'react';
import { useEchoes, type EchoItem } from '../../hooks/useEchoes';
import { ChevronDown, ChevronUp, Check } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Badge, Drawer, DrawerBody, DrawerHeader, Button, Textarea } from '../../design-system';

interface EchoListProps {
  /** Modal visibility — the dock chip controls it. */
  isOpen?: boolean;
  onClose?: () => void;
  playthroughId: string;
  currentChapterIndex: number;
}


export const EchoList: FC<EchoListProps> = ({ isOpen = true, onClose, playthroughId }) => {
  const { echoes, pendingEchoes, isLoading, error, refetch, resolveEcho } = useEchoes(playthroughId);
  const t = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [narrative, setNarrative] = useState('');

  const displayEchoes = expanded ? echoes : pendingEchoes;

  const handleResolve = async (echoId: string) => {
    if (!narrative.trim()) return;
    setResolvingId(echoId);
    await resolveEcho(echoId, narrative.trim());
    setResolvingId(null);
    setNarrative('');
  };

  const body = isLoading ? (
    <div className="space-y-2 animate-pulse">
      {[...Array(2)].map((_, i) => (
        <div key={i} className="h-10 bg-surface-2 rounded" />
      ))}
    </div>
  ) : error ? (
    <div className="text-center py-4 space-y-2">
      <p className="text-sm text-danger">{error}</p>
      <Button variant="secondary" size="sm" onClick={() => refetch()}>{t.echoes.retry}</Button>
    </div>
  ) : pendingEchoes.length === 0 && echoes.length === 0 ? (
    <p className="text-sm text-ink-2 text-center py-4">{t.echoes.empty}</p>
  ) : (
    <>
      {displayEchoes.map((echo: EchoItem) => (
        <div
          key={echo._id}
          className="bg-surface-2/30 border border-line rounded-lg p-3"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-ink-2">{t.echoes.types[echo.type as keyof typeof t.echoes.types] ?? echo.type}</span>
            <Badge variant="status" status={echo.status === 'resolved' ? 'active' : 'injured'} size="sm">
              {t.echoes.status[echo.status as keyof typeof t.echoes.status] ?? echo.status}
            </Badge>
          </div>
          <p className="text-sm text-ink">{echo.description}</p>
          {echo.status === 'resolved' && echo.narrative && (
            <p className="text-xs text-ink-2 mt-1 italic">↳ {echo.narrative}</p>
          )}
          {echo.status === 'active' && resolvingId !== echo._id && (
            <Button
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={() => { setResolvingId(echo._id); setNarrative(''); }}
            >
              <Check className="w-3 h-3" aria-hidden="true" />
              {t.echoes.resolve ?? 'Resolve'}
            </Button>
          )}
          {resolvingId === echo._id && (
            <div className="mt-2 space-y-2">
              <Textarea
                label={t.echoes.resolvePlaceholder}
                value={narrative}
                onChange={(e) => setNarrative(e.target.value)}
                placeholder={t.echoes.resolvePlaceholder}
                className="w-full text-sm bg-surface border border-line rounded-lg p-2 text-ink placeholder:text-ink-2/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-[60px] resize-y"
                rows={2}
              />
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!narrative.trim()}
                  onClick={() => handleResolve(echo._id)}
                >
                  {t.echoes.confirmResolve ?? 'Confirm'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => { setResolvingId(null); setNarrative(''); }}
                >
                  {t.echoes.cancel ?? 'Cancel'}
                </Button>
              </div>
            </div>
          )}
        </div>
      ))}

      {echoes.length > pendingEchoes.length && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="w-full flex items-center justify-center gap-1 text-xs text-ink-2 hover:text-ink py-1 min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
        >
          {expanded ? (
            <><ChevronUp className="w-3 h-3" aria-hidden="true" /> {t.echoes.showLess}</>
          ) : (
            <><ChevronDown className="w-3 h-3" aria-hidden="true" /> {t.echoes.showAll.replace('{count}', String(echoes.length))}</>
          )}
        </button>
      )}
    </>
  );

  return (
    <Drawer open={isOpen} onClose={() => onClose?.()} title={t.echoes.indicatorTitle} side="right" width="md">
      <DrawerHeader>{t.echoes.indicatorTitle}</DrawerHeader>
      <DrawerBody>{body}</DrawerBody>
    </Drawer>
  );
};