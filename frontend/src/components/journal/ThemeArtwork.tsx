import { THEME_ART } from '../../design-system/themeArtwork';
import { useUIStore } from '../../stores/uiStore';
import { cn } from '../../design-system';
import './journal.css';

export type ThemeArtworkVariant = 'margin' | 'strip' | 'banner';

export interface ThemeArtworkProps {
  variant?: ThemeArtworkVariant;
  className?: string;
}

export function ThemeArtwork({ variant = 'margin', className }: ThemeArtworkProps) {
  const theme = useUIStore(state => state.theme);
  return (
    <div
      aria-hidden="true"
      className={cn(
        'rd-art-frame rd-art-reveal',
        variant === 'margin' && 'rd-art-margin',
        variant === 'strip' && 'rd-art-strip',
        className,
      )}
    >
      <img src={THEME_ART[theme]} alt="" data-art={theme} decoding="async" className="rd-art-img" />
    </div>
  );
}
