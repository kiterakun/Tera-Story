import { useState, type ReactNode } from 'react';
import { getImageUrl } from '../../utils/url';
import { RetryImageButton } from '../RetryImageButton';

interface HeroImageProps {
  imageUrl?: string;
  alt: string;
  entityType: 'character' | 'item' | 'special-item' | 'organization';
  entityId: string;
  fallbackIcon: ReactNode;
  borderClass?: string;
}

export function HeroImage({
  imageUrl,
  alt,
  entityType,
  entityId,
  fallbackIcon,
  borderClass = 'border-line',
}: HeroImageProps) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const isCharacter = entityType === 'character';
  const size = isCharacter ? 'w-64 h-64' : 'w-48 h-48';
  const placeholderSize = isCharacter ? 'w-48 h-48' : 'w-36 h-36';
  if (imageUrl && failedUrl !== imageUrl) {
    return (
      <div className="flex justify-center mb-5">
        <img
          src={getImageUrl(imageUrl)}
          alt={alt}
          onError={() => setFailedUrl(imageUrl)}
          className={`${size} max-w-full rounded-[var(--radius-card)] object-cover border ${borderClass}`}
        />
      </div>
    );
  }
  return (
    <div className="flex justify-center mb-5">
      <div className={`${placeholderSize} max-w-full rounded-[var(--radius-card)] bg-surface-2 border ${borderClass} flex flex-col items-center justify-center gap-2`}>
        {fallbackIcon}
        <RetryImageButton entityType={entityType} entityId={entityId} showLabel />
      </div>
    </div>
  );
}
