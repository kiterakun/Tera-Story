import type { ThreadNode } from '../../services/fateThreadsApi';

import { useTranslation } from '../../i18n';
import { Drawer, DrawerHeader, DrawerBody, DrawerFooter } from '../../design-system';
import { Button } from '../../design-system';
import { arcLabel } from './fateThreads.contract';
import { FATE_THREAD_CHIP_CLASS } from './fateThreadTokens';

interface ChapterDetailPanelProps {
  isOpen: boolean;
  node: ThreadNode | null;
  onClose: () => void;
}

/**
 * ChapterDetailPanel — the detail drawer for one thread node.
 *
 * W4-S02: focus trap / ESC / focus restore come from the shared `Drawer`
 * primitive. Chips and prose move onto the soft-material tokens; the old
 * `text-rar-legendary` / `bg-surface` pair rendered identically in all four
 * themes.
 */
export function ChapterDetailPanel({
  isOpen,
  node,
  onClose,
}: ChapterDetailPanelProps) {
  const t = useTranslation();
  return (
    <Drawer open={isOpen} onClose={onClose} title={node?.title ?? ''} side="right" width="md">
      {node && (
        <>
          <DrawerHeader>
            <div>
              <h2 className="text-lg font-display text-ink">{node.title}</h2>
              <p className="text-xs text-ink-2 mt-1 flex flex-wrap items-center gap-2">
                <span>
                  {t.fateThreads.arcLabel.replace('{index}', arcLabel(node.arcIndex))} ·{' '}
                  {t.fateThreads.chapterLabel.replace('{index}', String(node.chapterIndex + 1))}
                </span>
                {node.isCurrentPath ? (
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 text-xs ${FATE_THREAD_CHIP_CLASS.currentChip}`}
                  >
                    {t.fateThreads.currentPath}
                  </span>
                ) : (
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 text-xs ${FATE_THREAD_CHIP_CLASS.ghostChip}`}
                  >
                    {t.fateThreads.unselectedBranch}
                  </span>
                )}
              </p>
            </div>
          </DrawerHeader>

          <DrawerBody className="p-5">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-ink-2 uppercase tracking-wider mb-2">
                {t.fateThreads.summary}
              </h3>
              <p className="font-read text-base leading-relaxed text-ink whitespace-pre-line">
                {node.summary || t.fateThreads.noContent}
              </p>
            </div>

            {node.isCompleted && (
              <div
                className={`rounded-lg border px-3 py-2 ${FATE_THREAD_CHIP_CLASS.completedChip}`}
              >
                <p className="text-xs">{t.fateThreads.completedChapter}</p>
              </div>
            )}

            {!node.isCompleted && node.isCurrentPath && (
              <div
                className={`rounded-lg border px-3 py-2 ${FATE_THREAD_CHIP_CLASS.currentChip}`}
              >
                <p className="text-xs">{t.fateThreads.currentArc}</p>
              </div>
            )}
          </DrawerBody>

          <DrawerFooter>
            <Button variant="secondary" onClick={onClose} className="w-full">
              {t.fateThreads.close}
            </Button>
          </DrawerFooter>
        </>
      )}
    </Drawer>
  );
}