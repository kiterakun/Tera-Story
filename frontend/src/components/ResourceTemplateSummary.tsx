import { useTranslation } from '../i18n';
import type { ResourceTemplate } from '@/types';

interface ResourceTemplateSummaryProps {
  template: ResourceTemplate;
  /** Nesting depth (object children). */
  depth?: number;
}

/**
 * Read-only renderer for a single resource template, including the full
 * nested structure of `object` templates (sub-properties → their own
 * defaults / ranges / options, recursively).
 *
 * Used by the world detail page so object-typed character stats are shown
 * completely instead of collapsing to just the key + "object" badge.
 */
export function ResourceTemplateSummary({ template, depth = 0 }: ResourceTemplateSummaryProps) {
  const t = useTranslation();
  const res = template;

  return (
    <div className={depth > 0 ? 'space-y-1.5' : 'space-y-2'}>
      <div className="flex justify-between items-center gap-2">
        <span className="font-semibold text-ink break-words">{res.key || '-'}</span>
        <span className="text-xs font-normal text-ink-2 bg-surface px-2 py-0.5 rounded-lg shrink-0">
          {res.type}
        </span>
      </div>

      {(res.type === 'number' || res.type === 'progress' || res.type === 'pool') && (
        <div className="text-xs text-ink-2 mt-1 flex flex-wrap gap-x-4 gap-y-1">
          <span>
            {t.worldDetail.defaultLabel}{' '}
            <span className="font-medium text-ink">{res.defaultValue ?? '-'}</span>
          </span>
          {res.type === 'pool' ? (
            <span>[ 0 ... {res.max ?? '∞'} ]</span>
          ) : (
            <span>
              [ {res.min ?? '-∞'} ... {res.max ?? '∞'} ]
            </span>
          )}
        </div>
      )}

      {res.type === 'text' && (
        <div className="text-xs text-ink-2 mt-1 break-words">
          {t.worldDetail.defaultLabel}{' '}
          <span className="font-medium text-ink">"{String(res.defaultValue ?? '')}"</span>
        </div>
      )}

      {res.type === 'enum' && (
        <div className="text-xs text-ink-2 mt-1">
          <span className="block mb-1">
            {t.worldDetail.defaultLabel}{' '}
            <span className="font-medium text-ink">{String(res.defaultValue ?? '-')}</span>
          </span>
          {res.options && res.options.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {res.options.map((opt, oi) => (
                <span key={oi} className="bg-surface px-1.5 py-0.5 rounded border border-line">
                  {opt}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {res.type === 'object' && (
        <div className={depth > 0 ? 'space-y-2' : 'space-y-2 mt-1 border-l-2 border-line pl-3'}>
          {res.children && res.children.length > 0 ? (
            res.children.map((child, ci) => (
              <div key={ci} className="bg-surface-2/50 rounded-lg p-2.5 border border-line">
                <ResourceTemplateSummary template={child} depth={depth + 1} />
              </div>
            ))
          ) : (
            <p className="text-xs text-ink-2 italic">{t.worldDetail.noResourcesDefined}</p>
          )}
        </div>
      )}
    </div>
  );
}