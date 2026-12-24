import { useEffect, type FC } from 'react';
import { LevelBadge } from './LevelBadge';
import { Sparkles } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Modal, ModalBody, Button } from '../../design-system';

interface LevelUpModalProps {
  isOpen: boolean;
  newLevel: number;
  levelTitle?: string;
  xpRequiredForNext: number;
  onClose: () => void;
}

export const LevelUpModal: FC<LevelUpModalProps> = ({
  isOpen,
  newLevel,
  levelTitle,
  xpRequiredForNext,
  onClose,
}) => {
  const t = useTranslation();
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(onClose, 8000);
    return () => clearTimeout(timer);
  }, [isOpen, onClose]);

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="sm"
      title={t.progression.levelUp}
      className="max-w-sm"
    >
      <ModalBody className="px-6 py-8 text-center animate-scale-in">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Sparkles className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="mb-3 flex justify-center">
          <LevelBadge level={newLevel} size="lg" />
        </div>
        {levelTitle && (
          <p className="mb-1.5 font-display text-xl font-medium text-ink">{levelTitle}</p>
        )}
        <p className="mb-6 text-sm text-ink-2 tabular-nums">
          {t.progression.xpToNext.replace('{count}', xpRequiredForNext.toLocaleString())}
        </p>
        <Button variant="primary" onClick={onClose} className="w-full sm:w-auto">
          {t.progression.awesome}
        </Button>
      </ModalBody>
    </Modal>
  );
};
