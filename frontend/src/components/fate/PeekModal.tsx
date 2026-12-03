import { Spinner } from '../../design-system/Spinner';
import { Modal, ModalBody, ModalFooter } from '../../design-system';
import { Button } from '../../design-system';
import type { PeekResponse } from '../../services/fateThreadsApi';
import { useTranslation } from '../../i18n';

interface PeekModalProps {
  isOpen: boolean;
  onClose: () => void;
  onContinue: () => void;
  peekResult: PeekResponse | null;
  isLoading: boolean;
  /** Empty string = the branch simply has nothing to show (not a crash). */
  error: string | null;
}

/**
 * PeekModal — "if you had chosen differently…".
 *
 * W4-S02: focus trap / ESC / scrim / focus restore come from the shared
 * `Modal` primitive rather than a bespoke dialog. Buttons use the `Button`
 * primitive so the theme tokens apply (the old hand-rolled `bg-rar-legendary`
 * pair ignored the four themes).
 */
export function PeekModal({
  isOpen,
  onClose,
  onContinue,
  peekResult,
  isLoading,
  error,
}: PeekModalProps) {
  const t = useTranslation();

  return (
    <Modal open={isOpen} onClose={onClose} title={t.fateThreads.peekTitle} size="md">
      <ModalBody>
        {isLoading && (
          <div className="flex flex-col items-center gap-3 py-8">
            <Spinner size="lg" className="w-8 h-8 text-accent" />
            <p className="text-sm text-ink-2">{t.fateThreads.peekLoading}</p>
          </div>
        )}

        {error && !isLoading && (
          <div className="py-4 text-center">
            <p className="text-ink-2 text-sm">{t.fateThreads.peekEmpty}</p>
          </div>
        )}

        {peekResult && !isLoading && (
          <div className="transition-opacity duration-300">
            <p className="font-read text-base leading-relaxed text-ink whitespace-pre-line">
              {peekResult.alternateDescription}
            </p>
            {peekResult.choiceText && (
              <p className="mt-3 text-xs text-ink-2 italic">
                {t.fateThreads.peekChoicePrefix.replace('{text}', peekResult.choiceText)}
              </p>
            )}
          </div>
        )}
      </ModalBody>

      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          {t.fateThreads.close}
        </Button>
        <Button variant="primary" onClick={onContinue}>
          {t.fateThreads.continueReading}
        </Button>
      </ModalFooter>
    </Modal>
  );
}