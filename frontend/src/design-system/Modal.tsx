/**
 * Modal — fully accessible dialog primitive.
 *
 * Implements the WAI-ARIA dialog pattern with:
 * - role="dialog" + aria-modal="true"
 * - aria-labelledby references ModalTitle id
 * - aria-describedby references optional description
 * - Focus trap (custom, in ./focusTrap)
 * - ESC dismiss
 * - Scrim click dismiss
 * - Focus restore to trigger on close
 * - Body scroll lock while open
 * - Portal to document.body (avoids z-index issues)
 * - prefers-reduced-motion: entry/exit animation stripped
 *
 * Slot components:
 * - ModalHeader — sticky top with optional title + close button
 * - ModalBody — scrollable content
 * - ModalFooter — sticky bottom for actions
 * - ModalTitle — renders <h2 id="modal-title"> for aria-labelledby
 *
 * Spec: .kite-docs/spec/modal-primitive-spec.md (section 3)
 */

import { forwardRef, useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from './cn';
import { createFocusTrap, type FocusTrap } from './focusTrap';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

const SIZE_CLASS: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-1.5rem)]',
};

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  size?: ModalSize;
  closeOnEsc?: boolean;
  closeOnScrimClick?: boolean;
  className?: string;
  children?: ReactNode;
}

export const Modal = forwardRef<HTMLDivElement, ModalProps>(function Modal(
  {
    open,
    onClose,
    title,
    description,
    size = 'md',
    closeOnEsc = true,
    closeOnScrimClick = true,
    className,
    children,
  },
  ref,
) {
  const titleId = useId();
  const descriptionId = useId();
  const modalRef = useRef<HTMLDivElement | null>(null);
  const trapRef = useRef<FocusTrap | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  // Call sites pass inline arrow functions. Keeping onClose in a ref prevents
  // the focus-trap effect from tearing down and re-activating on every parent
  // re-render, which otherwise steals focus from inputs while typing.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Focus trap + body scroll lock + ESC handler
  useEffect(() => {
    if (!open || !modalRef.current) return;

    // Capture trigger element
    triggerRef.current = document.activeElement as HTMLElement;

    // Activate focus trap
    const trap = createFocusTrap(modalRef.current);
    trapRef.current = trap;
    trap.activate();

    // Body scroll lock (capture previous value to restore)
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // ESC handler
    const handleKey = (e: KeyboardEvent) => {
      if (closeOnEsc && e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    if (closeOnEsc) {
      document.addEventListener('keydown', handleKey);
    }

    return () => {
      trap.deactivate();
      trapRef.current = null;
      document.body.style.overflow = prevOverflow;
      if (closeOnEsc) {
        document.removeEventListener('keydown', handleKey);
      }
    };
  }, [open, closeOnEsc]);

  if (!open) return null;

  const setRefs = (node: HTMLDivElement | null) => {
    modalRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
  };

  const content = (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-4 animate-fade-in"
      role="presentation"
    >
      {/* Scrim */}
      <div
        className="absolute inset-0 bg-scrim"
        onClick={closeOnScrimClick ? onClose : undefined}
        aria-hidden="true"
      />
      {/* Modal panel */}
      <div
        ref={setRefs}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          'relative z-10 w-full rounded-[var(--radius-card,1rem)] bg-surface border border-line shadow-xl',
          'flex flex-col min-h-0 max-h-[calc(100dvh-1.5rem)]',
          'animate-scale-in',
          SIZE_CLASS[size],
          className,
        )}
      >
        {title && (
          <ModalHeader>
            <ModalTitle id={titleId}>{title}</ModalTitle>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="min-h-[44px] min-w-[44px] shrink-0 rounded-[var(--radius)] p-2 text-ink-2 hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent inline-flex items-center justify-center"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </ModalHeader>
        )}
        {!title && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="absolute top-3 right-3 z-10 min-h-[44px] min-w-[44px] rounded-[var(--radius)] border border-line bg-surface p-2 text-ink-2 shadow-sm hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent inline-flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
        {description && (
          <p id={descriptionId} className="sr-only">
            {description}
          </p>
        )}
        {children}
      </div>
    </div>
  );

  return createPortal(content, document.body);
});

// ============================================================
// Slot components
// ============================================================

export function ModalHeader({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-start justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5 border-b border-line bg-surface-2/40 rounded-t-[var(--radius-card,1rem)]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ModalTitle({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <h2
      id={id}
      className={cn('min-w-0 flex-1 font-display text-[1.35rem] font-semibold leading-snug text-balance text-ink', className)}
    >
      {children}
    </h2>
  );
}

export function ModalBody({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn('flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5', className)}>
      {children}
    </div>
  );
}

export function ModalFooter({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-end gap-2.5 px-5 py-4 sm:px-6 sm:py-5 border-t border-line bg-surface-2/40 pb-[max(1rem,env(safe-area-inset-bottom))]',
        className,
      )}
    >
      {children}
    </div>
  );
}
