/**
 * Semantic color maps — single source of truth for rarity + status + role
 * styles. Components import from here instead of redefining inline.
 *
 * v2 (Design/DESIGN.md §1.2): every style points at a per-theme semantic
 * token (`--rar-*`, `--success`, `--warning`, `--danger`, `--highlight`,
 * `--muted`, …) so all four themes resolve automatically. Rarity uses
 * **border + soft fill, no glow**. Canvas palettes use CSS `var()`
 * references (modern canvas accepts them) so themes swap without a
 * runtime lookup.
 */

import type { ItemRarity, CharacterStatus } from '../services/playthroughApi';

// ============================================================
// Rarity — soft fill + border, NEVER a glow (DESIGN.md §1.2)
// ============================================================

export interface RarityStyle {
  /** Text color class */
  text: string;
  /** Background fill class */
  bg: string;
  /** Border color class */
  border: string;
  /** Kept for backwards compatibility — always empty now (no glow). */
  glow: string;
  /** Glyph icon for compact chips */
  icon: string;
}

export const RARITY_STYLES: Record<ItemRarity, RarityStyle> = {
  common: {
    text: 'text-rar-common',
    bg: 'bg-rar-common/10',
    border: 'border-rar-common/40',
    glow: '',
    icon: '○',
  },
  uncommon: {
    text: 'text-rar-uncommon',
    bg: 'bg-rar-uncommon/10',
    border: 'border-rar-uncommon/40',
    glow: '',
    icon: '◇',
  },
  rare: {
    text: 'text-rar-rare',
    bg: 'bg-rar-rare/10',
    border: 'border-rar-rare/40',
    glow: '',
    icon: '◆',
  },
  epic: {
    text: 'text-rar-epic',
    bg: 'bg-rar-epic/10',
    border: 'border-rar-epic/40',
    glow: '',
    icon: '★',
  },
  legendary: {
    text: 'text-rar-legendary',
    bg: 'bg-rar-legendary/10',
    border: 'border-rar-legendary/40',
    glow: '',
    icon: '✦',
  },
};

/** Get the full style record for a rarity (with safe fallback to common). */
export function getRarityStyle(rarity: string | undefined | null): RarityStyle {
  if (!rarity) return RARITY_STYLES.common;
  return RARITY_STYLES[rarity as ItemRarity] ?? RARITY_STYLES.common;
}

/** Combined "text + border" class — used by compact chips (GamePanel, RPGPanel). */
export function rarityTextBorder(rarity: string): string {
  const r = getRarityStyle(rarity);
  return `${r.text} ${r.border}`;
}

/** Combined "border + bg" class — used by cards (AchievementsPage, GalleryPage). */
export function rarityBorderBg(rarity: string): string {
  const r = getRarityStyle(rarity);
  return `${r.border} ${r.bg}`;
}

/** Just the text color class — used by inline labels. */
export function rarityText(rarity: string): string {
  return getRarityStyle(rarity).text;
}

/** Just the border color class. */
export function rarityBorder(rarity: string): string {
  return getRarityStyle(rarity).border;
}

/** Just the glow/shadow class — empty string if rarity has no glow. */
export function rarityGlow(rarity: string): string {
  return getRarityStyle(rarity).glow;
}

// ============================================================
// Character status
// ============================================================

export interface StatusStyle {
  text: string;
  bg: string;
}

export const CHARACTER_STATUS_STYLES: Record<CharacterStatus, StatusStyle> = {
  active:   { text: 'text-success', bg: 'bg-success/10' },
  injured:  { text: 'text-warning', bg: 'bg-warning/10' },
  missing:  { text: 'text-ink-2',   bg: 'bg-ink-2/10' },
  dead:     { text: 'text-danger',  bg: 'bg-danger/10' },
};

export function getCharacterStatusStyle(status: string | undefined | null): StatusStyle {
  if (!status) return CHARACTER_STATUS_STYLES.missing;
  return CHARACTER_STATUS_STYLES[status as CharacterStatus] ?? CHARACTER_STATUS_STYLES.missing;
}

// ============================================================
// Item / SpecialItem status (variant with overlapping names)
// ============================================================

export type ItemStatusKind = 'active' | 'destroyed' | 'lost' | 'consumed';
export type SpecialItemStatusKind = 'active' | 'sealed' | 'lost' | 'consumed';

export const ITEM_STATUS_STYLES: Record<ItemStatusKind, StatusStyle> = {
  active:    { text: 'text-success', bg: 'bg-success/10' },
  destroyed: { text: 'text-danger',  bg: 'bg-danger/10' },
  lost:      { text: 'text-ink-2',   bg: 'bg-ink-2/10' },
  consumed:  { text: 'text-warning', bg: 'bg-warning/10' },
};

export const SPECIAL_STATUS_STYLES: Record<SpecialItemStatusKind, StatusStyle> = {
  active:   { text: 'text-success', bg: 'bg-success/10' },
  sealed:   { text: 'text-danger',  bg: 'bg-danger/10' },
  lost:     { text: 'text-ink-2',   bg: 'bg-ink-2/10' },
  consumed: { text: 'text-warning', bg: 'bg-warning/10' },
};

// ============================================================
// Organization status (active / disbanded / hidden)
// ============================================================

export type OrganizationStatusKind = 'active' | 'disbanded' | 'hidden';

export const ORGANIZATION_STATUS_STYLES: Record<OrganizationStatusKind, StatusStyle> = {
  active:    { text: 'text-success', bg: 'bg-success/10' },
  disbanded: { text: 'text-danger',  bg: 'bg-danger/10' },
  hidden:    { text: 'text-warning', bg: 'bg-warning/10' },
};

export function getOrganizationStatusStyle(status: string | undefined | null): StatusStyle {
  if (!status) return ORGANIZATION_STATUS_STYLES.hidden;
  return ORGANIZATION_STATUS_STYLES[status as OrganizationStatusKind] ?? ORGANIZATION_STATUS_STYLES.hidden;
}

// ============================================================
// Relationship type colors
//
// Single source of truth for the colors used by the relationship
// graph canvas and legend. The `color` field is a CSS var()
// reference so all four themes resolve automatically (modern
// canvas accepts var() strings); the `swatchClass` is the
// Tailwind class for the HTML legend swatch.
// ============================================================

export interface RelationshipTypeColor {
  /** CSS var() reference (canvas + legend) */
  color: string;
  /** Tailwind class for the legend swatch */
  swatchClass: string;
}

export const RELATIONSHIP_TYPE_COLORS = {
  ally:     { color: 'var(--success)', swatchClass: 'bg-success' },
  enemy:    { color: 'var(--danger)', swatchClass: 'bg-danger' },
  rival:    { color: 'var(--warning)', swatchClass: 'bg-warning' },
  romantic: { color: 'var(--highlight)', swatchClass: 'bg-highlight' },
  mentor:   { color: 'var(--highlight)', swatchClass: 'bg-highlight' },
  family:   { color: 'var(--info)', swatchClass: 'bg-info' },
  neutral:  { color: 'var(--muted)', swatchClass: 'bg-muted' },
} as const;

export function getRelationshipTypeColor(type: string | undefined | null): RelationshipTypeColor {
  if (!type) return RELATIONSHIP_TYPE_COLORS.neutral;
  return RELATIONSHIP_TYPE_COLORS[type as keyof typeof RELATIONSHIP_TYPE_COLORS] ?? RELATIONSHIP_TYPE_COLORS.neutral;
}

// ============================================================
// Fate thread palette
//
// CSS var() references used by the FateThreads SVG canvas.
// SVG fill/stroke attributes accept var() strings, so all four
// themes resolve automatically without a runtime lookup.
// ============================================================

export const FATE_THREAD_COLORS = {
  chosen:     { color: 'var(--accent)', swatchClass: 'text-accent' },
  inactive:   { color: 'var(--ink-2)', swatchClass: 'text-ink-2' },
  current:    { color: 'var(--accent)', swatchClass: 'text-accent' },
  currentSub: { color: 'var(--accent)', swatchClass: 'text-accent' },
  other:      { color: 'var(--line)', swatchClass: 'text-line' },
  otherText:  { color: 'var(--ink-2)', swatchClass: 'text-ink-2' },
  node:       { color: 'var(--surface-2)', swatchClass: 'bg-surface-2' },
  textCurrent: { color: 'var(--ink)', swatchClass: 'text-ink' },
} as const;

// ============================================================
// Node graph palette
//
// CSS var() references used by canvas-rendered node graphs
// (RelationshipWebModal). The canvas accepts var() strings in
// modern browsers, so themes resolve automatically.
// ============================================================

export const NODE_GRAPH_COLORS = {
  protagonist: 'var(--warning)',
  npc: 'var(--info)',
  label: 'var(--ink)',
} as const;

// ============================================================
// Role palette (danger / success / info / warning)
// These mirror the --danger/--success/--info/--warning CSS tokens
// but are exposed as Tailwind class strings for use in className={}.
// ============================================================

export const ROLE = {
  danger:  { text: 'text-danger',  bg: 'bg-danger/10',  border: 'border-danger/30' },
  // Destructive actions (delete/close-confirm) — same hue, action-oriented name.
  destructive: { text: 'text-destructive', bg: 'bg-destructive-soft', border: 'border-destructive/40' },
  success: { text: 'text-success', bg: 'bg-success/10', border: 'border-success/30' },
  info:    { text: 'text-info',    bg: 'bg-info/10',    border: 'border-info/30' },
  warning: { text: 'text-warning', bg: 'bg-warning/10', border: 'border-warning/30' },
} as const;