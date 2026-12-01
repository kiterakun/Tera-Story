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
      className="max-w-sm"
    >
      <ModalBody className="p-8 text-center animate-scale-in">
        <Sparkles className="mx-auto mb-3 h-10 w-10 text-accent" aria-hidden="true" />
        <p className="mb-2 text-sm font-medium uppercase tracking-wider text-accent">{t.progression.levelUp}</p>
        <div className="mb-3 flex justify-center">
          <LevelBadge level={newLevel} size="lg" />
        </div>
        {levelTitle && (
          <p className="mb-1 text-lg font-semibold text-ink">{levelTitle}</p>
        )}
        <p className="mb-6 text-sm text-ink-2">
          {t.progression.xpToNext.replace('{count}', xpRequiredForNext.toLocaleString())}
        </p>
        <Button variant="primary" onClick={onClose}>
          {t.progression.awesome}
        </Button>
      </ModalBody>
    </Modal>
  );
};
