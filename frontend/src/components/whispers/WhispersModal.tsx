import type { FC } from 'react';
import type { WhisperItem } from '../../hooks/useWhispers';
import { Users, Mail, BookOpen, Newspaper } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Modal, ModalBody, ModalFooter } from '../../design-system';

interface WhispersModalProps {
  isOpen: boolean;
  whispers: WhisperItem[];
  daysAway: number;
  onClose: () => void;
  onContinue: () => void;
  isLoading?: boolean;
  error?: string | null;
}

const whisperIcons: Record<string, typeof Users> = {
  rumor: Users,
  letter: Mail,
  diary: BookOpen,
  news: Newspaper,
};

export const WhispersModal: FC<WhispersModalProps> = ({
  isOpen,
  whispers,
  daysAway,
  onClose,
  onContinue,
  isLoading = false,
  error = null,
}) => {
  const t = useTranslation();

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="md"
      title={t.whispers.title}
      className="rounded-2xl max-h-[80vh]"
    >
      <ModalBody className="p-4 space-y-3">
        <p className="text-sm text-ink-2">
          {(daysAway === 1
            ? t.whispers.daysPassed
            : (t.whispers.daysPassed_plural || t.whispers.daysPassed)
          ).replace('{count}', String(daysAway))}
        </p>
        {isLoading ? (
          [...Array(3)].map((_, i) => (
            <div key={i} className="animate-pulse bg-surface-2 rounded-lg p-4">
              <div className="h-3 bg-surface rounded w-1/4 mb-2" />
              <div className="h-4 bg-surface rounded w-full" />
            </div>
          ))
        ) : error ? (
          <p className="text-center text-danger py-8">{error}</p>
        ) : whispers.length === 0 ? (
          <p className="text-center text-ink-2 py-8">{t.whispers.empty}</p>
        ) : (
          whispers.map((w, i) => {
            const Icon = whisperIcons[w.type] ?? BookOpen;
            return (
              <div
                key={i}
                className="bg-surface-2 border border-line rounded-lg p-4 animate-[fadeIn_0.5s_ease-out]"
                style={{ animationDelay: `${i * 150}ms`, animationFillMode: 'backwards' }}
              >
                <div className="flex items-center gap-2 mb-2">
                  <Icon className="w-4 h-4 text-rar-legendary shrink-0" />
                  <span className="text-xs font-medium text-rar-legendary uppercase tracking-wide">
                    {t.whispers.types[w.type as keyof typeof t.whispers.types]}
                  </span>
                </div>
                <p className="text-sm text-ink leading-relaxed">{w.content}</p>
                {w.attribution && (
                  <p className="text-xs text-ink-2 mt-1">— {w.attribution}</p>
                )}
              </div>
            );
          })
        )}
      </ModalBody>

      <ModalFooter className="sticky bottom-0 bg-surface-2 border-t border-line p-4">
        <button
          onClick={onClose}
          className="flex-1 px-4 py-2 text-sm text-ink-2 hover:text-ink-2 border border-line rounded-lg transition-colors"
        >
          {t.whispers.skip}
        </button>
        <button
          onClick={onContinue}
          className="flex-1 px-4 py-2 text-sm bg-rar-legendary text-accent-ink rounded-lg font-semibold hover:bg-warning-soft transition-colors"
        >
          {t.whispers.continue}
        </button>
      </ModalFooter>
    </Modal>
  );
};
