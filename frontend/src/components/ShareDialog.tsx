import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Check, Link2, ExternalLink, EyeOff } from 'lucide-react';
import { Button, Modal, ModalBody, ModalFooter } from '../design-system';
import { showSuccess, showError } from '../lib/toast';
import { createShareToken, type ShareInfo } from '../services/shareApi';
import { isShareToken, shareUrlFor } from './share/share.contract';
import { useTranslation } from '../i18n';
import '../components/journal/journal.css';

interface ShareDialogProps {
  playthroughId: string;
  open: boolean;
  onClose: () => void;
}

/** Mints a v1 token for a playthrough and presents its public, expiring URL. */
export function ShareDialog({ playthroughId, open, onClose }: ShareDialogProps) {
  const t = useTranslation();
  const [info, setInfo] = useState<ShareInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const loadTimer = setTimeout(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setFailed(false);
      createShareToken(playthroughId, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          setInfo(result);
          setLoading(false);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setLoading(false);
          setFailed(true);
          showError(t.share.createFailed);
        });
    }, 0);
    return () => {
      clearTimeout(loadTimer);
      controller.abort();
    };
  }, [open, playthroughId, t.share.createFailed]);

  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);

  const shareUrl = info && isShareToken(info.token) ? shareUrlFor(info.token, window.location.origin) : '';

  const handleCopy = useCallback(async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showSuccess(t.share.dialogCopied);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      showError(t.share.copyFailed);
    }
  }, [shareUrl, t.share.dialogCopied, t.share.copyFailed]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.share.dialogTitle}
      description={t.share.privacyNote}
      size="md"
    >
      <ModalBody className="space-y-5">
        <p className="text-sm leading-relaxed text-ink-2">{t.share.privacyNote}</p>
        {loading && <p role="status" className="text-sm text-ink-2">{t.share.creating}</p>}
        {failed && !loading && (
          <div role="alert" className="space-y-3 rd-control border border-danger/30 bg-danger-soft p-3.5">
            <p className="text-sm text-danger">{t.share.createFailed}</p>
            <Button variant="secondary" size="sm" onClick={onClose}>{t.share.close}</Button>
          </div>
        )}
        {info && !loading && (
          <div className="space-y-4">
            <div>
              <label htmlFor="share-url" className="mb-1.5 block text-xs font-medium text-ink-2">
                {t.share.previewLabel}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="share-url"
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label={t.share.urlLabel}
                  onFocus={(event) => event.target.select()}
                  className="min-h-[44px] min-w-0 flex-1 rd-control border border-line bg-surface-2 px-3.5 py-2 text-xs text-ink"
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleCopy}
                  disabled={!shareUrl}
                  className="rd-control"
                  leftIcon={copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                >
                  {copied ? t.share.dialogCopied : t.share.dialogCopy}
                </Button>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rd-control border border-line bg-surface-2/70 p-3.5 text-xs leading-relaxed text-ink-2">
              <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <p>{t.share.visibilityNote}</p>
            </div>
            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-accent underline-offset-4 hover:underline"
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              {t.share.openNew}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" size="sm" onClick={onClose}>{t.share.close}</Button>
      </ModalFooter>
    </Modal>
  );
}
