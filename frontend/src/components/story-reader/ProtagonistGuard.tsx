/**
 * ProtagonistGuard — blocks the reader until a protagonist exists.
 *
 * The CTA must always lead to a *real* creation route: both `worldId` and
 * `playthroughId` come from `useParams` in the reader, and when either is
 * missing the button is replaced by a notice instead of a link to
 * `/worlds//playthroughs//characters/create` (would 404).
 *
 * The route never falls back to a store value — an unverified id must not
 * unlock playthrough-scoped tools (RISK_REGISTER §A).
 */

import { UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../i18n';
import { Badge, Button, Card } from '../../design-system';

export interface ProtagonistGuardProps {
  worldId: string;
  playthroughId: string;
  onNavigate: (path: string) => void;
}

export function ProtagonistGuard({ worldId, playthroughId, onNavigate }: ProtagonistGuardProps) {
  const t = useTranslation();

  const hasContext = Boolean(worldId && playthroughId);
  const createPath = `/worlds/${worldId}/playthroughs/${playthroughId}/characters/create?role=protagonist`;

  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-4rem)] bg-bg px-4">
      <Card variant="panel" className="max-w-md w-full p-8 text-center">
        <div className="w-20 h-20 rounded-full bg-accent/10 border border-accent/20 grid place-items-center mx-auto mb-6">
          <UserRound size={36} className="text-accent shrink-0" aria-hidden="true" />
        </div>
        <Badge variant="rarity" rarity="rare" size="sm" shape="square" className="mb-3">
          {t.characterCreate.eyebrow}
        </Badge>
        <h2 className="font-display text-2xl text-ink mb-3">{t.playthrough.createProtagonist}</h2>
        <p className="text-ink-2 text-sm mb-8">{t.playthrough.createProtagonistRequired}</p>

        {hasContext ? (
          <Button
            variant="primary"
            size="lg"
            onClick={() => onNavigate(createPath)}
            leftIcon={<UserRound className="w-4 h-4 shrink-0" aria-hidden="true" />}
          >
            {t.playthrough.createProtagonist}
          </Button>
        ) : (
          <div role="status" className="space-y-4">
            <p className="text-sm text-ink-2">
              {t.characterCreate.missingContext}
            </p>
            <Link to="/worlds">
              <Button variant="secondary" size="lg">
                {t.context?.backToWorld ?? 'Back to world'}
              </Button>
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}