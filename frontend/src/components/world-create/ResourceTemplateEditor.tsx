import { useTranslation } from '../../i18n';
import { Input } from '../../design-system/Input';
import { cn } from '../../design-system/cn';
import type { ResourceTemplate } from '../../types/entities';
import { typeIcons, typeLabelColors } from '../../utils/statStyles';

interface ResourceTemplateEditorProps {
  resources: ResourceTemplate[];
  onChange: (resources: ResourceTemplate[]) => void;
  title: string;
  hint?: string;
  addLabel: string;
  nameLabel: string;
  namePlaceholder: string;
  accentColor?: string;
}

export function ResourceTemplateEditor({
  resources,
  onChange,
  title,
  hint,
  addLabel,
  nameLabel,
  namePlaceholder,
  accentColor = 'bg-accent',
}: ResourceTemplateEditorProps) {
  const t = useTranslation();

  const handleAdd = () => {
    onChange([...resources, { key: `Res${resources.length + 1}`, type: 'number', defaultValue: 0 }]);
  };

  const handleRemove = (index: number) => {
    onChange(resources.filter((_, i) => i !== index));
  };

  const handleChange = (
    index: number,
    field: keyof ResourceTemplate,
    value: string | string[] | ResourceTemplate[],
  ) => {
    const updated = [...resources];
    const item = updated[index];
    if (!item) return;

    if (field === 'type') {
      const newType = value as ResourceTemplate['type'];
      item.type = newType;
      if (newType === 'object') {
        item.children = item.children ?? [];
      } else {
        delete item.children;
      }
    } else if (field === 'key') {
      item.key = value as string;
    } else if (field === 'displayFormat') {
      item.displayFormat = value as string;
    } else if (field === 'options') {
      item.options = value as string[];
    } else if (field === 'children') {
      item.children = value as ResourceTemplate[];
    } else if (field === 'min' || field === 'max' || field === 'defaultValue') {
      if (field === 'defaultValue') {
        item.defaultValue =
          item.type !== 'text' && item.type !== 'enum' && value !== '' ? Number(value) : (value as string);
      } else {
        item[field] = value !== '' ? Number(value) : undefined;
      }
    }

    onChange(updated);
  };

  const validateKey = (key: string) => key.trim().length > 0;

  return (
    <div className="bg-surface-2 border border-line rounded-2xl p-6">
      <div className="flex justify-between items-center mb-5">
        <div>
          <h2 className="text-lg font-display text-ink flex items-center gap-2">
            <span className={`w-1.5 h-5 ${accentColor} rounded-full`} aria-hidden="true" />
            {title}
          </h2>
          {hint && (
            <p className="text-xs text-ink-2 mt-1 ml-4">{hint}</p>
          )}
        </div>
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1.5 text-accent hover:text-accent/80 font-medium px-3 py-2 bg-bg border border-line rounded-xl transition-all duration-200 text-sm hover:border-accent/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 4v16m8-8H4" />
          </svg>
          {addLabel}
        </button>
      </div>

      <div className="space-y-3">
        {resources.map((res, index) => {
          const Icon = typeIcons[res.type];
          const labelColor = typeLabelColors[res.type];
          const keyError = !validateKey(res.key) ? t.worldCreate.keyRequired : undefined;

          return (
            <div key={index} className="bg-bg border border-line rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {Icon && <span aria-hidden="true">{Icon(14)}</span>}
                  <span className={cn('text-xs uppercase tracking-wider', labelColor)}>
                    {res.type}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(index)}
                  aria-label={`${t.worldCreate.remove} ${res.key || index + 1}`}
                  className="text-ink-2 hover:text-danger p-1.5 rounded-lg hover:bg-danger/10 transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="space-y-4">
                <Input
                  label={nameLabel}
                  placeholder={namePlaceholder}
                  value={res.key}
                  onChange={(e) => handleChange(index, 'key', e.target.value)}
                  required
                  error={keyError}
                  className="bg-surface-2"
                />

                <div>
                  <label
                    htmlFor={`res-type-${index}`}
                    className="block text-xs font-medium text-ink mb-1.5"
                  >
                    {t.worldCreate.type}
                  </label>
                  <select
                    id={`res-type-${index}`}
                    className="w-full min-h-[44px] bg-surface-2 border border-line rounded-md px-3 py-2 text-sm text-ink focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg transition-colors"
                    value={res.type}
                    onChange={(e) => handleChange(index, 'type', e.target.value)}
                  >
                    <option value="number">{t.worldCreate.typeNumber}</option>
                    <option value="progress">{t.worldCreate.typeProgress}</option>
                    <option value="text">{t.worldCreate.typeText}</option>
                    <option value="enum">{t.worldCreate.typeEnum}</option>
                    <option value="pool">{t.worldCreate.typePool}</option>
                    <option value="object">{t.worldCreate.typeObject}</option>
                  </select>
                </div>

                {res.type === 'number' || res.type === 'progress' || res.type === 'pool' ? (
                  <div className="space-y-4">
                    <Input
                      type="number"
                      label={t.worldCreate.defaultVal}
                      value={res.defaultValue ?? ''}
                      onChange={(e) => handleChange(index, 'defaultValue', e.target.value)}
                      className="bg-surface-2"
                    />
                    {res.type === 'pool' ? (
                      <div className="space-y-1.5">
                        <Input
                          type="number"
                          label={t.worldCreate.max}
                          value={res.max ?? ''}
                          onChange={(e) => handleChange(index, 'max', e.target.value)}
                          className="bg-surface-2"
                        />
                        <p className="text-xs text-ink-2">{t.worldCreate.poolHint}</p>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <Input
                            type="number"
                            label={t.worldCreate.min}
                            value={res.min ?? ''}
                            onChange={(e) => handleChange(index, 'min', e.target.value)}
                            className="bg-surface-2"
                          />
                          <Input
                            type="number"
                            label={t.worldCreate.max}
                            value={res.max ?? ''}
                            onChange={(e) => handleChange(index, 'max', e.target.value)}
                            className="bg-surface-2"
                          />
                        </div>
                        <p className="text-xs text-ink-2">{t.worldCreate.rangeHint}</p>
                      </div>
                    )}
                  </div>
                ) : res.type === 'enum' ? (
                  <div className="space-y-4">
                    <Input
                      label={t.worldCreate.defaultVal}
                      value={(res.defaultValue as string) ?? ''}
                      onChange={(e) => handleChange(index, 'defaultValue', e.target.value)}
                      className="bg-surface-2"
                    />
                    <fieldset>
                      <legend className="text-xs font-medium text-ink mb-1.5">
                        {t.worldCreate.options}
                      </legend>
                      <div className="space-y-2">
                        {(res.options ?? []).map((opt, optIdx) => (
                          <div key={optIdx} className="flex gap-2 items-center">
                            <Input
                              label={`${t.worldCreate.options} ${optIdx + 1}`}
                              placeholder={t.worldCreate.optionsPlaceholder}
                              value={opt}
                              onChange={(e) => {
                                const newOptions = [...(res.options ?? [])];
                                newOptions[optIdx] = e.target.value;
                                handleChange(index, 'options', newOptions);
                              }}
                              wrapperClassName="flex-1"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const newOptions = (res.options ?? []).filter((_, i) => i !== optIdx);
                                handleChange(index, 'options', newOptions);
                              }}
                              aria-label={`${t.worldCreate.remove} option ${optIdx + 1}`}
                              className="text-ink-2 hover:text-danger p-1.5 rounded-lg hover:bg-danger/10 transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const newOptions = [...(res.options ?? []), ''];
                            handleChange(index, 'options', newOptions);
                          }}
                          className="text-sm text-accent hover:text-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md px-2 py-1"
                        >
                          + {t.worldCreate.addOption}
                        </button>
                      </div>
                    </fieldset>
                  </div>
                ) : res.type === 'object' ? (
                  <ObjectChildrenEditor
                    children={res.children ?? []}
                    onChange={(children) => handleChange(index, 'children', children)}
                    depth={0}
                  />
                ) : (
                  <Input
                    label={t.worldCreate.defaultVal}
                    value={(res.defaultValue as string) ?? ''}
                    onChange={(e) => handleChange(index, 'defaultValue', e.target.value)}
                    className="bg-surface-2"
                  />
                )}

                <DisplayFormatField
                  value={res.displayFormat ?? ''}
                  sample={res.defaultValue}
                  onChange={(v) => handleChange(index, 'displayFormat', v)}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface ObjectChildrenEditorProps {
  children: ResourceTemplate[];
  onChange: (children: ResourceTemplate[]) => void;
  depth: number;
}

function ObjectChildrenEditor({ children, onChange, depth }: ObjectChildrenEditorProps) {
  const t = useTranslation();
  const maxDepth = 2;

  const handleAdd = () => {
    onChange([...children, { key: '', type: 'number' }]);
  };

  const handleRemove = (index: number) => {
    onChange(children.filter((_, i) => i !== index));
  };

  const handleChange = (
    index: number,
    field: keyof ResourceTemplate,
    value: string | string[] | ResourceTemplate[],
  ) => {
    const updated = [...children];
    const item = updated[index];
    if (!item) return;

    if (field === 'key') {
      item.key = value as string;
    } else if (field === 'type') {
      const newType = value as ResourceTemplate['type'];
      item.type = newType;
      if (newType === 'object') {
        item.children = item.children ?? [];
      } else {
        delete item.children;
      }
    } else if (field === 'displayFormat') {
      item.displayFormat = value as string;
    } else if (field === 'children') {
      item.children = value as ResourceTemplate[];
    } else if (field === 'options') {
      item.options = value as string[];
    } else if (field === 'defaultValue') {
      item.defaultValue =
        item.type !== 'text' && item.type !== 'enum' && value !== '' ? Number(value) : (value as string);
    } else if (field === 'min' || field === 'max') {
      item[field] = value !== '' ? Number(value) : undefined;
    }

    onChange(updated);
  };

  const setOption = (childIdx: number, optIdx: number, next: string) => {
    const child = children[childIdx];
    if (!child) return;
    const newOptions = [...(child.options ?? [])];
    newOptions[optIdx] = next;
    handleChange(childIdx, 'options', newOptions);
  };

  const addOption = (childIdx: number) => {
    const child = children[childIdx];
    if (!child) return;
    handleChange(childIdx, 'options', [...(child.options ?? []), '']);
  };

  const removeOption = (childIdx: number, optIdx: number) => {
    const child = children[childIdx];
    if (!child) return;
    handleChange(
      childIdx,
      'options',
      (child.options ?? []).filter((_, i) => i !== optIdx),
    );
  };

  return (
    <div>
      <label className="block text-xs font-medium text-ink mb-1.5">
        {t.worldCreate.subProperties}
      </label>
      <div className={`space-y-2 ${depth > 0 ? 'ml-2' : 'ml-3'} border-l-2 border-line pl-3`}>
        {children.map((child, childIdx) => (
          <div key={childIdx} className="bg-surface-2/50 rounded-lg p-3 space-y-2">
            <div className="flex gap-2">
              <div className="flex-1 space-y-2">
                <Input
                  label={`${t.worldCreate.statKey} ${childIdx + 1}`}
                  placeholder={t.worldCreate.statKey}
                  value={child.key}
                  onChange={(e) => handleChange(childIdx, 'key', e.target.value)}
                />
                <select
                  aria-label={t.worldCreate.type}
                  className="w-full min-h-[44px] bg-surface-2 border border-line rounded-md px-3 py-2 text-sm text-ink focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg transition-colors"
                  value={child.type}
                  onChange={(e) => handleChange(childIdx, 'type', e.target.value)}
                  disabled={depth >= maxDepth && child.type !== 'object'}
                >
                  <option value="number">{t.worldCreate.typeNumber}</option>
                  <option value="progress">{t.worldCreate.typeProgress}</option>
                  <option value="text">{t.worldCreate.typeText}</option>
                  <option value="enum">{t.worldCreate.typeEnum}</option>
                  <option value="pool">{t.worldCreate.typePool}</option>
                  {depth < maxDepth && <option value="object">{t.worldCreate.typeObject}</option>}
                </select>

                {(child.type === 'number' || child.type === 'progress' || child.type === 'pool') && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input
                      type="number"
                      label={t.worldCreate.defaultVal}
                      value={child.defaultValue ?? ''}
                      onChange={(e) => handleChange(childIdx, 'defaultValue', e.target.value)}
                    />
                    {child.type === 'pool' ? (
                      <Input
                        type="number"
                        label={t.worldCreate.max}
                        value={child.max ?? ''}
                        onChange={(e) => handleChange(childIdx, 'max', e.target.value)}
                      />
                    ) : (
                      <>
                        <Input
                          type="number"
                          label={t.worldCreate.min}
                          value={child.min ?? ''}
                          onChange={(e) => handleChange(childIdx, 'min', e.target.value)}
                        />
                        <Input
                          type="number"
                          label={t.worldCreate.max}
                          value={child.max ?? ''}
                          onChange={(e) => handleChange(childIdx, 'max', e.target.value)}
                        />
                      </>
                    )}
                  </div>
                )}

                {child.type === 'text' && (
                  <Input
                    label={t.worldCreate.defaultVal}
                    value={(child.defaultValue as string) ?? ''}
                    onChange={(e) => handleChange(childIdx, 'defaultValue', e.target.value)}
                  />
                )}

                {child.type === 'enum' && (
                  <div className="space-y-2">
                    <Input
                      label={t.worldCreate.defaultVal}
                      value={(child.defaultValue as string) ?? ''}
                      onChange={(e) => handleChange(childIdx, 'defaultValue', e.target.value)}
                    />
                    <fieldset>
                      <legend className="text-xs font-medium text-ink mb-1.5">
                        {t.worldCreate.options}
                      </legend>
                      <div className="space-y-2">
                        {(child.options ?? []).map((opt, optIdx) => (
                          <div key={optIdx} className="flex gap-2 items-center">
                            <Input
                              label={`${t.worldCreate.options} ${optIdx + 1}`}
                              placeholder={t.worldCreate.optionsPlaceholder}
                              value={opt}
                              onChange={(e) => setOption(childIdx, optIdx, e.target.value)}
                              wrapperClassName="flex-1"
                            />
                            <button
                              type="button"
                              onClick={() => removeOption(childIdx, optIdx)}
                              aria-label={`${t.worldCreate.remove} option ${optIdx + 1}`}
                              className="text-ink-2 hover:text-danger p-1.5 rounded-lg hover:bg-danger/10 transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => addOption(childIdx)}
                          className="text-sm text-accent hover:text-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md px-2 py-1"
                        >
                          + {t.worldCreate.addOption}
                        </button>
                      </div>
                    </fieldset>
                  </div>
                )}

                <DisplayFormatField
                  value={child.displayFormat ?? ''}
                  sample={child.defaultValue}
                  onChange={(v) => handleChange(childIdx, 'displayFormat', v)}
                />

                {child.type === 'object' && depth < maxDepth && (
                  <ObjectChildrenEditor
                    children={child.children ?? []}
                    onChange={(newChildren) => handleChange(childIdx, 'children', newChildren)}
                    depth={depth + 1}
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => handleRemove(childIdx)}
                aria-label={`${t.worldCreate.remove} ${child.key || childIdx + 1}`}
                className="text-ink-2 hover:text-danger p-1.5 rounded-lg hover:bg-danger/10 transition-all shrink-0 self-start focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={handleAdd}
          className="text-sm text-accent hover:text-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md px-2 py-1"
        >
          + {t.worldCreate.addSubProperty}
        </button>
      </div>
    </div>
  );
}

interface DisplayFormatFieldProps {
  value: string;
  sample?: string | number;
  onChange: (value: string) => void;
}

/**
 * Display-format input with a live preview so users do not have to understand
 * the raw `{v}` placeholder. The preview substitutes `{v}` with the stat's
 * default value (or a sample) exactly as the game will render it.
 */
function DisplayFormatField({ value, sample, onChange }: DisplayFormatFieldProps) {
  const t = useTranslation();
  const sampleText = sample !== undefined && sample !== '' ? String(sample) : '0';
  const preview = value.includes('{v}') ? value.replace(/\{v\}/g, sampleText) : value;
  return (
    <div className="space-y-1.5">
      <Input
        label={t.worldCreate.displayFormat}
        placeholder={t.worldCreate.displayFormatPlaceholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-surface-2"
      />
      <p className="text-xs text-ink-2">{t.worldCreate.displayFormatHint}</p>
      {preview && (
        <p className="text-xs text-ink-2">
          {t.worldCreate.previewLabel}: <span className="font-medium text-ink">{preview}</span>
        </p>
      )}
    </div>
  );
}
