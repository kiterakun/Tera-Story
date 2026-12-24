import { useState } from 'react';
import { RefreshCw, Check } from 'lucide-react';
import { Spinner } from '../design-system/Spinner';
import { api } from '../services/api';
import { useTranslation } from '../i18n';

interface RetryImageButtonProps {
  entityType: 'character' | 'item' | 'special-item' | 'world' | 'organization';
  entityId: string;
  showLabel?: boolean;
  className?: string;
}

export function RetryImageButton({ entityType, entityId, showLabel = false, className = '' }: RetryImageButtonProps) {
  const t = useTranslation();
  const [status, setStatus] = useState<'idle' | 'loading' | 'queued'>('idle');

  const handleRetry = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (status !== 'idle') return;
    setStatus('loading');
    try {
      await api.post('/images/regenerate', { entityType, entityId });
      setStatus('queued');
      setTimeout(() => setStatus('idle'), 4000);
    } catch {
      setStatus('idle');
    }
  };

  if (status === 'queued') {
    return (
      <span role="status" className={`inline-flex items-center gap-1 text-success ${showLabel ? 'text-xs' : 'text-[10px]'} ${className}`}>
        <Check size={showLabel ? 18 : 16} />
        {showLabel && t.common.imageQueued}
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-label={t.common.regenerateImage}
      aria-busy={status === 'loading'}
      onClick={handleRetry}
      disabled={status === 'loading'}
      className={`inline-flex items-center min-h-11 min-w-11 justify-center gap-2 text-accent hover:underline transition-colors disabled:opacity-50 ${className}`}
      title={t.common.regenerateImage}
    >
      {status === 'loading' ? <Spinner size="sm" /> : <RefreshCw size={showLabel ? 18 : 16} />}
      {showLabel && <span className="text-xs">{status === 'loading' ? t.common.generating : t.common.regenerateImage}</span>}
    </button>
  );
}
