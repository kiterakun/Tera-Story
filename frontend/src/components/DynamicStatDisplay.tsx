import { useState } from 'react';
import { ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react';
import type { DynamicStat, ResourceTemplate } from '@/types';

interface DynamicStatDisplayProps {
  stat: DynamicStat;
  template?: ResourceTemplate;
  compact?: boolean;
}

/**
 * Pool values are already `current/max`. `displayFormat` only supports `{v}`;
 * a format like `{v}/{m} HP` would render `45/100/{m} HP` (a literal, unreplaced
 * `{m}` plus a duplicated max). In that case ignore the format and show the
 * bare `45/100`, which is what the reader needs.
 */
function formatPoolValue(current: number, max: number, displayFormat?: string): string {
  const value = `${current}/${max}`;
  if (!displayFormat || displayFormat.includes('{m}')) return value;
  return displayFormat.replace('{v}', value);
}

/**
 * Shared component for rendering a single dynamic stat.
 * Handles all stat types: number, text, progress, enum, pool, object.
 * Object type renders as a collapsible group with indented children.
 */
export function DynamicStatDisplay({ stat, template, compact = false }: DynamicStatDisplayProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  // Object type: collapsible group with children (always rendered, even when empty)
  if (stat.t === 'object') {
    const children = stat.children ?? [];
    const count = children.length;

    return (
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink transition-colors w-full"
          aria-expanded={isExpanded}
        >
          {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <span className="break-words">{stat.k}</span>
          <span className="text-xs text-ink-2">({count})</span>
        </button>
        {isExpanded && (
          <div className="ml-4 space-y-1.5 border-l border-line pl-3">
            {count > 0 ? (
              children.map((child, idx) => {
                const childTemplate = template?.children?.find((t) => t.key === child.k);
                return (
                  <DynamicStatDisplay
                    key={idx}
                    stat={child}
                    template={childTemplate}
                    compact={compact}
                  />
                );
              })
            ) : (
              <p className="text-xs text-ink-2 italic">—</p>
            )}
          </div>
        )}
      </div>
    );
  }

  // Pool type: current / max with progress bar
  if (stat.t === 'pool') {
    const current = typeof stat.v === 'number' ? stat.v : 0;
    const max = stat.maxV ?? current;
    const pct = max > 0 ? Math.max(0, Math.min((current / max) * 100, 100)) : 0;

    return (
      <div className={compact ? 'space-y-0.5' : 'space-y-1'}>
        <div className="flex items-center gap-3 justify-between [overflow-wrap:anywhere] tabular-nums">
          <span className={`${compact ? 'text-xs' : 'text-sm'} text-ink-2`}>{stat.k}</span>
          <span className={`${compact ? 'text-xs' : 'text-sm'} font-medium text-ink`}>
            {formatPoolValue(current, max, template?.displayFormat)}
          </span>
        </div>
        <div role="progressbar" aria-label={stat.k} aria-valuenow={pct} className="w-full bg-surface-2 rounded-full h-1.5">
          <div
            className="h-1.5 rounded-full bg-combat-hp transition-[width]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  // Progress type: progress bar (0-100)
  if (stat.t === 'progress') {
    const val = typeof stat.v === 'number' ? stat.v : 0;
    const max = template?.max ?? 100;
    const pct = max > 0 ? Math.max(0, Math.min((val / max) * 100, 100)) : 0;

    return (
      <div className={compact ? 'space-y-0.5' : 'space-y-1'}>
        <div className="flex items-center gap-3 justify-between [overflow-wrap:anywhere] tabular-nums">
          <span className={`${compact ? 'text-xs' : 'text-sm'} text-ink-2`}>{stat.k}</span>
          <span className={`${compact ? 'text-xs' : 'text-sm'} font-medium text-ink`}>
            {template?.displayFormat
              ? template.displayFormat.replace('{v}', String(val))
              : String(val)}
          </span>
        </div>
        <div role="progressbar" aria-label={stat.k} aria-valuenow={pct} className="w-full bg-surface-2 rounded-full h-1.5">
          <div
            className="h-1.5 rounded-full bg-accent transition-[width]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  // Enum type: value with validation warning
  if (stat.t === 'enum') {
    const isValid = !template?.options || template.options.length === 0 || template.options.includes(String(stat.v));

    return (
      <div className="flex items-center gap-3 justify-between [overflow-wrap:anywhere] tabular-nums">
        <span className={`${compact ? 'text-xs' : 'text-sm'} text-ink-2`}>{stat.k}</span>
        <div className="flex items-center gap-1.5">
          <span className={`${compact ? 'text-xs' : 'text-sm'} font-medium ${isValid ? 'text-ink' : 'text-danger'}`}>
            {template?.displayFormat
              ? template.displayFormat.replace('{v}', String(stat.v))
              : String(stat.v)}
          </span>
          {!isValid && (
            <AlertTriangle size={12} className="text-danger" />
          )}
        </div>
      </div>
    );
  }

  // Default: number, text, or unknown types
  const formattedValue = template?.displayFormat
    ? template.displayFormat.replace('{v}', String(stat.v))
    : String(stat.v);

  return (
    <div className="flex items-center gap-3 justify-between [overflow-wrap:anywhere] tabular-nums">
      <span className={`${compact ? 'text-xs' : 'text-sm'} text-ink-2`}>{stat.k}</span>
      <span className={`${compact ? 'text-xs' : 'text-sm'} font-medium text-ink`}>{formattedValue}</span>
    </div>
  );
}

interface DynamicStatListProps {
  stats: DynamicStat[];
  templates?: ResourceTemplate[];
  compact?: boolean;
}

/**
 * Renders a list of dynamic stats with proper templates.
 */
export function DynamicStatList({ stats, templates, compact = false }: DynamicStatListProps) {
  if (stats.length === 0) return null;

  return (
    <div className={compact ? 'space-y-1' : 'space-y-2'}>
      {stats.map((stat, idx) => {
        const template = templates?.find((t) => t.key === stat.k);
        return (
          <DynamicStatDisplay
            key={idx}
            stat={stat}
            template={template}
            compact={compact}
          />
        );
      })}
    </div>
  );
}
