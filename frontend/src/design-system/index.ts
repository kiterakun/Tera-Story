/**
 * Design System — public barrel export.
 *
 * Import design-system primitives via:
 *   import { Button, Card, Badge, Spinner, cn, motionProps } from '@/design-system';
 *   import { RARITY_STYLES, CHARACTER_STATUS_STYLES } from '@/design-system';
 *   import { DURATION, EASING, prefersReducedMotion } from '@/design-system';
 *
 * This barrel is the canonical entry point. Avoid deep imports into
 * individual files (e.g. '@/design-system/Button') so future moves
 * don't break consumers.
 */

// ============================================================
// cn utility
// ============================================================
export { cn, type ClassValue } from './cn';

// ============================================================
// Colors — rarity, status, role maps
// ============================================================
export {
  RARITY_STYLES,
  CHARACTER_STATUS_STYLES,
  ITEM_STATUS_STYLES,
  SPECIAL_STATUS_STYLES,
  ORGANIZATION_STATUS_STYLES,
  RELATIONSHIP_TYPE_COLORS,
  FATE_THREAD_COLORS,
  NODE_GRAPH_COLORS,
  ROLE,
  getRarityStyle,
  getCharacterStatusStyle,
  getOrganizationStatusStyle,
  getRelationshipTypeColor,
  rarityText,
  rarityBorder,
  rarityTextBorder,
  rarityBorderBg,
  rarityGlow,
  type RarityStyle,
  type StatusStyle,
  type ItemStatusKind,
  type SpecialItemStatusKind,
  type OrganizationStatusKind,
  type RelationshipTypeColor,
} from './colors';

// ============================================================
// Motion — duration/easing constants + helpers
// ============================================================
export {
  DURATION,
  EASING,
  motionClass,
  motionProps,
  transitionStyle,
  prefersReducedMotion,
  type DurationToken,
  type EasingToken,
  type MotionVariant,
} from './motion';

// ============================================================
// Design tokens — themes, typography, radii, motion, contract
// (Design/DESIGN.md §1.2–§1.4). The CSS variables in index.css are
// the runtime source of truth; these mirror them for JS consumers.
// ============================================================
export {
  THEME_IDS,
  THEME_TOKENS,
  THEME_FALLBACK_LABELS,
  THEME_ORDER,
  DARK_THEMES,
  DEFAULT_THEME,
  isThemeId,
  nextTheme,
  type ThemeId,
  type ThemeTokens,
} from './tokens/themes';

export {
  TOKEN_KEYS,
  cssVarName,
  tokenRef,
  parseHex,
  relativeLuminance,
  contrastRatio,
  inkContrast,
  ink2Contrast,
  accentContrast,
  accentInkContrast,
} from './tokens/contract';

export {
  FONT_DISPLAY,
  FONT_READ,
  FONT_UI,
  FONT_SIZE,
  READING_MAX_CH,
  UI_MAX_CH,
  LINE_HEIGHT,
  type FontSizeToken,
} from './tokens/typography';

export { RADIUS, LEGACY_RADIUS_ALIAS, type RadiusToken } from './tokens/radii';

export {
  MOTION_DURATION,
  MOTION_EASING,
  HERO_ENTER_MS,
  INTERACTION_DELTA,
  type MotionDurationToken,
  type MotionEasingToken,
} from './tokens/motion';

// ============================================================
// Terrain colors (used by world map)
// ============================================================
export { TERRAIN_COLORS, TERRAIN_COLOR_CLASSES, terrainColorClass, getTerrainColor, type TerrainType } from './terrain';

// ============================================================
// UI primitives
// ============================================================
export { Button, type ButtonProps, type ButtonVariant, type ButtonSize } from './Button';

export {
  Card,
  CardHeader,
  CardBody,
  CardFooter,
  type CardProps,
  type CardVariant,
} from './Card';

export { Input, Textarea, type InputProps, type TextareaProps } from './Input';

export {
  Spinner,
  type SpinnerProps,
  type SpinnerSize,
  type SpinnerVariant,
} from './Spinner';

export { Badge, type BadgeProps, type BadgeVariant, type BadgeShape } from './Badge';

export { EntityCard, type EntityCardProps, type EntityCardVariant } from './EntityCard';

export { ItemCard, type ItemCardProps } from './ItemCard';
export { AbilityCard, type AbilityCardProps } from './AbilityCard';

export {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalBody,
  ModalFooter,
  type ModalProps,
  type ModalSize,
} from './Modal';

export { createFocusTrap, type FocusTrap } from './focusTrap';

export {
  Drawer,
  DrawerHeader,
  DrawerBody,
  DrawerFooter,
  type DrawerProps,
  type DrawerSide,
  type DrawerWidth,
} from './Drawer';
