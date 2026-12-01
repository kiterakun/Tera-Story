import { useState, type FC } from 'react';
import { useEchoes, type EchoItem } from '../../hooks/useEchoes';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Badge, Drawer, DrawerBody, DrawerHeader } from '../../design-system';

interface EchoListProps {
  /** Modal visibility — the dock chip controls it. */
  isOpen?: boolean;
  onClose?: () => void;
  playthroughId: string;
  currentChapterIndex: number;
}


export const EchoList: FC<EchoListProps> = ({ isOpen = true, onClose, playthroughId }) => {
  const { echoes, pendingEchoes, isLoading } = useEchoes(playthroughId);
  const t = useTranslation();
  const [expanded, setExpanded] = useState(false);

  const displayEchoes = expanded ? echoes : pendingEchoes;

  const body = isLoading ? (
    <div className="space-y-2 animate-pulse">
      {[...Array(2)].map((_, i) => (
        <div key={i} className="h-10 bg-surface-2 rounded" />
      ))}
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
            <Badge variant="status" status="active" size="sm">
              {t.echoes.status[echo.status as keyof typeof t.echoes.status] ?? echo.status}
            </Badge>
          </div>
          <p className="text-sm text-ink">{echo.description}</p>
          {echo.status === 'resolved' && (
            <p className="text-xs text-ink-2 mt-1">✓ {t.echoes.resolved}</p>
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
