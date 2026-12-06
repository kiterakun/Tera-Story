import { useTranslation } from '../../i18n';
import { Input } from '../../design-system/Input';
import type { DynamicStat, ResourceTemplate } from '../../types/entities';

interface CharacterStatsEditorProps {
  templates: ResourceTemplate[];
  stats: DynamicStat[];
  onChange: (stats: DynamicStat[]) => void;
}

/** Editor for a character's starting stats, validated server-side on create. */
export function CharacterStatsEditor({ templates, stats, onChange }: CharacterStatsEditorProps) {
  const t = useTranslation();

  const updateValue = (path: number[], value: string) => {
    const next = structuredClone(stats);
    let list = next;
    for (let i = 0; i < path.length - 1; i++) {
      list = list[path[i]!]!.children!;
    }
    const stat = list[path[path.length - 1]!]!;
    stat.v = stat.t === 'number' || stat.t === 'progress' || stat.t === 'pool'
      ? (value === '' ? 0 : Number(value))
      : value;
    onChange(next);
  };

  const updateMaxV = (path: number[], value: string) => {
    const next = structuredClone(stats);
    let list = next;
    for (let i = 0; i < path.length - 1; i++) {
      list = list[path[i]!]!.children!;
    }
    const stat = list[path[path.length - 1]!]!;
    stat.maxV = value === '' ? undefined : Number(value);
    onChange(next);
  };

  const renderStat = (stat: DynamicStat, tpl: ResourceTemplate | undefined, path: number[], depth: number) => {
    const label = stat.k;

    if (stat.t === 'object') {
      const children = stat.children ?? [];
      return (
        <div key={path.join('.')} className="rounded-lg border border-line bg-surface-2/50 p-3 space-y-2">
          <p className="text-xs font-medium text-ink">{label}</p>
          <div className={depth > 0 ? 'ml-2 space-y-2 border-l border-line pl-3' : 'space-y-2'}>
            {children.length === 0 ? (
              <p className="text-xs text-ink-2 italic">{t.characterCreate.noSubStats}</p>
            ) : (
              children.map((child, i) =>
                renderStat(child, tpl?.children?.find((c) => c.key === child.k), [...path, i], depth + 1),
              )
            )}
          </div>
        </div>
      );
    }

    const isNum = stat.t === 'number' || stat.t === 'progress' || stat.t === 'pool';

    return (
      <div key={path.join('.')} className="space-y-1.5">
        <Input
          label={label}
          type={isNum ? 'number' : 'text'}
          value={stat.v === undefined ? '' : String(stat.v)}
          onChange={(e) => updateValue(path, e.target.value)}
        />
        {stat.t === 'enum' && tpl?.options && tpl.options.length > 0 && (
          <select
            aria-label={label}
            className="w-full min-h-[40px] bg-surface border border-line rounded-md px-3 py-2 text-sm text-ink focus:border-accent focus-visible:ring-2 focus-visible:ring-accent transition-colors"
            value={String(stat.v ?? '')}
            onChange={(e) => updateValue(path, e.target.value)}
          >
            {tpl.options.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        )}
        {stat.t === 'pool' && (
          <Input
            label={t.characterCreate.statMax}
            type="number"
            value={stat.maxV === undefined ? '' : String(stat.maxV)}
            onChange={(e) => updateMaxV(path, e.target.value)}
          />
        )}
      </div>
    );
  };

  if (templates.length === 0) {
    return (
      <p className="text-xs text-ink-2 italic">{t.characterCreate.noTemplates}</p>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {stats.map((stat, i) => renderStat(stat, templates.find((t) => t.key === stat.k), [i], 0))}
    </div>
  );
}