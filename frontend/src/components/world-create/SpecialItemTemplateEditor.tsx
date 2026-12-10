{/* SpecialItemTemplateEditor — xem body bên dưới giữ nguyên phần xử lý dữ liệu; W3-S04 chỉ đổi lớp token + nút bằng Button/Lucide. */}
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Input, Button } from '../../design-system';
import type { SpecialItemTemplate, SpecialItemFieldDefinition } from '../../types/entities';

interface SpecialItemTemplateEditorProps {
  templates: SpecialItemTemplate[];
  onChange: (templates: SpecialItemTemplate[]) => void;
}

export function SpecialItemTemplateEditor({ templates, onChange }: SpecialItemTemplateEditorProps) {
  const t = useTranslation();

  const handleAdd = () => {
    onChange([...templates, { category: '', description: '', fields: [] }]);
  };

  const handleRemove = (index: number) => {
    onChange(templates.filter((_, i) => i !== index));
  };

  const handleChange = (index: number, field: 'category' | 'description', value: string) => {
    const updated = [...templates];
    const item = updated[index];
    if (!item) return;
    updated[index] = { ...item, [field]: value };
    onChange(updated);
  };

  const handleAddField = (templateIndex: number) => {
    const updated = [...templates];
    const item = updated[templateIndex];
    if (!item) return;
    updated[templateIndex] = {
      ...item,
      fields: [...item.fields, { name: '', type: 'text' }],
    };
    onChange(updated);
  };

  const handleRemoveField = (templateIndex: number, fieldIndex: number) => {
    const updated = [...templates];
    const item = updated[templateIndex];
    if (!item) return;
    updated[templateIndex] = {
      ...item,
      fields: item.fields.filter((_, i) => i !== fieldIndex),
    };
    onChange(updated);
  };

  const handleFieldChange = (
    templateIndex: number,
    fieldIndex: number,
    key: keyof SpecialItemFieldDefinition,
    value: unknown,
  ) => {
    const updated = [...templates];
    const item = updated[templateIndex];
    if (!item) return;
    const fields = [...item.fields];
    const field = fields[fieldIndex];
    if (!field) return;

    fields[fieldIndex] = {
      ...field,
      [key]:
        key === 'type'
          ? (value as SpecialItemFieldDefinition['type'])
          : key === 'options'
            ? (Array.isArray(value) ? value : (value as string).split(',').map((s) => s.trim()).filter(Boolean))
            : value,
    } as SpecialItemFieldDefinition;

    updated[templateIndex] = { ...item, fields };
    onChange(updated);
  };

  return (
    <div className="bg-surface border border-line rounded-2xl p-6">
      <div className="flex justify-between items-start gap-4 mb-5">
        <div>
          <h2 className="text-lg font-display text-ink flex items-center gap-2">
            <span className="w-1.5 h-5 bg-accent rounded-full" aria-hidden="true" />
            {t.worldCreate.specialItemTemplates}
          </h2>
          <p className="text-xs text-ink-2 mt-1 ml-4">{t.worldCreate.specialItemHint}</p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={handleAdd}
          leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
        >
          {t.worldCreate.add}
        </Button>
      </div>

      <div className="space-y-4">
        {templates.map((template, index) => {
          const categoryError = !template.category.trim()
            ? t.worldCreate.categoryRequired
            : undefined;
          return (
            <div
              key={index}
              className="bg-surface-2 p-4 border border-line rounded-xl border-l-2 border-l-accent"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-sm font-medium text-ink">
                  {template.category || t.worldCreate.unnamedCategory}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemove(index)}
                  aria-label={`${t.worldCreate.remove} ${template.category || index + 1}`}
                  className="text-ink-2 hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>

              <div className="space-y-4">
                <Input
                  label={t.worldCreate.categoryName}
                  placeholder={t.worldCreate.categoryNamePlaceholder}
                  required
                  value={template.category}
                  onChange={(e) => handleChange(index, 'category', e.target.value)}
                  error={categoryError}
                />
                <Input
                  label={t.worldCreate.categoryDescription}
                  placeholder={t.worldCreate.categoryDescriptionPlaceholder}
                  value={template.description}
                  onChange={(e) => handleChange(index, 'description', e.target.value)}
                />

                <fieldset>
                  <legend className="text-sm font-medium text-ink mb-1.5">{t.worldCreate.fields}</legend>
                  <div className="space-y-2">
                    {template.fields.map((field, fieldIdx) => (
                      <div key={fieldIdx} className="flex gap-2 items-end">
                        <Input
                          label={`${t.worldCreate.fieldName} ${fieldIdx + 1}`}
                          placeholder={t.worldCreate.fieldName}
                          value={field.name || (field as { key?: string }).key || ''}
                          onChange={(e) => handleFieldChange(index, fieldIdx, 'name', e.target.value)}
                          wrapperClassName="flex-1"
                        />
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor={`field-type-${index}-${fieldIdx}`} className="text-sm font-medium text-ink">
                            {t.worldCreate.fieldType}
                          </label>
                          <select
                            id={`field-type-${index}-${fieldIdx}`}
                            className="min-h-[44px] px-3 py-2 rounded-lg bg-bg border border-line text-ink transition-colors duration-fast ease-standard focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                            value={field.type}
                            onChange={(e) => handleFieldChange(index, fieldIdx, 'type', e.target.value)}
                          >
                            <option value="text">{t.worldCreate.typeText}</option>
                            <option value="number">{t.worldCreate.typeNumber}</option>
                            <option value="enum">{t.worldCreate.typeEnum}</option>
                          </select>
                        </div>
                        {field.type === 'enum' && (
                          <Input
                            label={`${t.worldCreate.options} ${fieldIdx + 1}`}
                            placeholder={t.worldCreate.enumOptionsPlaceholder}
                            value={field.options?.join(', ') ?? ''}
                            onChange={(e) => handleFieldChange(index, fieldIdx, 'options', e.target.value)}
                            wrapperClassName="flex-1"
                          />
                        )}
                        <label htmlFor={`field-required-${index}-${fieldIdx}`} className="flex min-h-[44px] items-center gap-2 text-sm text-ink">
                          <input
                            id={`field-required-${index}-${fieldIdx}`}
                            type="checkbox"
                            checked={field.required ?? false}
                            onChange={(e) => handleFieldChange(index, fieldIdx, 'required', e.target.checked)}
                          />
                          {t.worldCreate.fieldRequired}
                        </label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveField(index, fieldIdx)}
                          aria-label={`${t.worldCreate.remove} ${field.name || fieldIdx + 1}`}
                          className="text-ink-2 hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleAddField(index)}
                      leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
                    >
                      {t.worldCreate.addField}
                    </Button>
                  </div>
                </fieldset>
              </div>
            </div>
          );
        })}

        {templates.length === 0 && (
          <p className="text-sm text-ink-2">{t.worldCreate.noSpecialItems}</p>
        )}
      </div>
    </div>
  );
}