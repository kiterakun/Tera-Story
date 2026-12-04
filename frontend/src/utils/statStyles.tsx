import React from 'react';
import { Hash, Type, Gauge, Tags } from 'lucide-react';
import type { ResourceTemplate } from '../types/entities';

/**
 * Stat-type visual language.
 *
 * Colors map to semantic tokens (Design/DESIGN.md §1.2) so all four themes
 * resolve automatically. `number`/`text` are neutral chrome, `progress`/
 *`enum` are informational, `pool` is a resource (danger-adjacent so it
 * reads as "depletable"), `object` is structural.
 */
export const typeColors: Record<ResourceTemplate['type'], string> = {
  number: 'border-l-info',
  text: 'border-l-ink-2',
  progress: 'border-l-warning',
  enum: 'border-l-secondary',
  pool: 'border-l-danger',
  object: 'border-l-accent',
};

export const typeIcons: Record<ResourceTemplate['type'], (size?: number) => React.ReactNode> = {
  number: (s = 14) => <Hash size={s} className="text-info" />,
  text: (s = 14) => <Type size={s} className="text-ink-2" />,
  progress: (s = 14) => <Gauge size={s} className="text-warning" />,
  enum: (s = 14) => <Tags size={s} className="text-secondary" />,
  pool: (s = 14) => <Gauge size={s} className="text-danger" />,
  object: (s = 14) => <Hash size={s} className="text-accent" />,
};

export const typeLabelColors: Record<ResourceTemplate['type'], string> = {
  number: 'text-info',
  text: 'text-ink-2',
  progress: 'text-warning',
  enum: 'text-secondary',
  pool: 'text-danger',
  object: 'text-accent',
};