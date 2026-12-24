import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { FC } from 'react';
import { Share2, Copy, Download, Facebook, Twitter, X } from 'lucide-react';
import { Button, Modal, ModalBody, ModalFooter } from '../../design-system';
import { showSuccess, showError } from '../../lib/toast';
import { useTranslation } from '../../i18n';
import { isShareToken, shareUrlFor } from '../share/share.contract';
import '../journal/journal.css';

interface ShareMenuProps {
  /** A v1 share token, not a legacy shareId. */
  token: string;
  title?: string;
  imageUrl?: string;
}

/** Public-link actions. Receives a validated v1 token; never mints one. */
export const ShareMenu: FC<ShareMenuProps> = ({ token, title, imageUrl }) => {
  const t = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const shareUrl = isShareToken(token) ? shareUrlFor(token, window.location.origin) : '';

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!triggerRef.current?.parentElement?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen]);

  const closeAndFocus = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeAndFocus();
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showSuccess(t.share.copied);
      closeAndFocus();
    } catch {
      showError(t.share.copyFailed);
    }
  };

  const handleDownload = async () => {
    if (!imageUrl) {
      showError(t.share.noImage);
      return;
    }
    try {
      const res = await fetch(imageUrl);
      if (!res.ok) throw new Error('Image request failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `tera-story-${blob.type.includes('png') ? 'png' : 'jpg'}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showSuccess(t.share.downloaded);
      closeAndFocus();
    } catch {
      showError(t.share.downloadFailed);
    }
  };

  const openSocial = (url: string) => {
    window.open(url, '_blank', 'width=600,height=400,noopener,noreferrer');
    closeAndFocus();
  };

  return (
    <div className="relative" onKeyDown={handleKeyDown}>
      <Button
        ref={triggerRef}
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="rd-control"
        leftIcon={<Share2 className="h-4 w-4" aria-hidden="true" />}
      >
        {t.share.title}
      </Button>

      <Modal open={isOpen} onClose={closeAndFocus} title={t.share.title} description={t.share.privacyNote} size="sm">
        <ModalBody className="space-y-4">
          {title && <p className="font-display text-lg font-medium text-ink">{title}</p>}
          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-2">{t.share.previewLabel}</p>
            {shareUrl ? (
              <input
                type="text"
                readOnly
                value={shareUrl}
                aria-label={t.share.urlPreview}
                onFocus={(event) => event.target.select()}
                className="min-h-[44px] w-full rd-control border border-line bg-surface-2 px-3.5 py-2 text-xs text-ink"
              />
            ) : (
              <p role="alert" className="text-sm text-danger">{t.share.invalidToken}</p>
            )}
          </div>
          <p className="text-xs leading-relaxed text-ink-2">{t.share.privacyNote}</p>
        </ModalBody>
        <ModalFooter className="flex-wrap">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleCopyLink}
            disabled={!shareUrl}
            title={!shareUrl ? t.share.invalidToken : undefined}
            leftIcon={<Copy className="h-4 w-4" aria-hidden="true" />}
          >
            {t.share.copyLink}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDownload}
            disabled={!imageUrl}
            title={!imageUrl ? t.share.imageUnavailable : undefined}
            leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
          >
            {t.share.downloadPNG}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openSocial(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`)}
            disabled={!shareUrl}
            leftIcon={<Facebook className="h-4 w-4" aria-hidden="true" />}
          >
            Facebook
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openSocial(`https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(t.share.twitterText)}`)}
            disabled={!shareUrl}
            leftIcon={<Twitter className="h-4 w-4" aria-hidden="true" />}
          >
            Twitter
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={closeAndFocus}
            aria-label={t.share.closeMenu}
            leftIcon={<X className="h-4 w-4" aria-hidden="true" />}
          >
            {t.share.close}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
};
