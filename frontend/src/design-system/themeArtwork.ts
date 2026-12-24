import voyage from '../assets/landing/valley.webp';
import voyageBackdrop from '../assets/landing/valley-backdrop.webp';
import ink from '../assets/themes/ink.webp';
import inkBackdrop from '../assets/themes/ink-backdrop.webp';
import sky from '../assets/themes/sky.webp';
import skyBackdrop from '../assets/themes/sky-backdrop.webp';
import ember from '../assets/themes/ember.webp';
import emberBackdrop from '../assets/themes/ember-backdrop.webp';
import astra from '../assets/themes/astra.webp';
import astraBackdrop from '../assets/themes/astra-backdrop.webp';
import type { AppTheme } from '../types/theme';

export const THEME_ART: Record<AppTheme, string> = { voyage, ink, sky, ember, astra };

export const THEME_BACKDROP: Record<AppTheme, string> = {
  voyage: voyageBackdrop,
  ink: inkBackdrop,
  sky: skyBackdrop,
  ember: emberBackdrop,
  astra: astraBackdrop,
};
