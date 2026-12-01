{/* OrganizationTemplateEditor — giữ nguyên logic dữ liệu; W3-S04 đổi lớp token + nút bằng Button/Lucide + aria tự động. */}
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { ResourceTemplateEditor } from './ResourceTemplateEditor';
import { Input, Button } from '../../design-system';
import type { OrganizationTemplate, ResourceTemplate } from '../../types/entities';

interface OrganizationTemplateEditorProps {
  templates: OrganizationTemplate[];
  onChange: (templates: OrganizationTemplate[]) => void;
}

export function OrganizationTemplateEditor({ templates, onChange }: OrganizationTemplateEditorProps) {
  const t = useTranslation();

  const handleAdd = () => {
    onChange([...templates, { type: '', description: '', defaultStats: [] }]);
  };

  const handleRemove = (index: number) => {
    onChange(templates.filter((_, i) => i !== index));
  };

  const handleTypeChange = (index: number, value: string) => {
    const updated = [...templates];
    const item = updated[index];
    if (!item) return;
    updated[index] = { ...item, type: value };
    onChange(updated);
  };

  const handleDescriptionChange = (index: number, value: string) => {
    const updated = [...templates];
    const item = updated[index];
    if (!item) return;
    updated[index] = { ...item, description: value };
    onChange(updated);
  };

  const handleStatsChange = (index: number, stats: ResourceTemplate[]) => {
    const updated = [...templates];
    const item = updated[index];
    if (!item) return;
    updated[index] = { ...item, defaultStats: stats };
    onChange(updated);
  };

  return (
    <div className="bg-surface border border-line rounded-2xl p-6">
      <div className="flex justify-between items-start gap-4 mb-5">
        <div>
          <h2 className="text-lg font-display text-ink flex items-center gap-2">
            <span className="w-1.5 h-5 bg-accent rounded-full" aria-hidden="true" />
            {t.worldCreate.organizationTemplates}
          </h2>
          <p className="text-xs text-ink-2 mt-1 ml-4">{t.worldCreate.organizationTemplatesHint}</p>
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
          const typeError = !template.type.trim() ? t.worldCreate.orgTypeRequired : undefined;
          return (
            <div key={index} className="bg-surface-2 p-4 border border-line rounded-xl border-l-2 border-l-accent">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-sm font-medium text-ink">
                  {template.type || t.worldCreate.unnamedType}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemove(index)}
                  aria-label={`${t.worldCreate.remove} ${template.type || index + 1}`}
                  className="text-ink-2 hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>

              <div className="space-y-4">
                <Input
                  label={t.worldCreate.orgType}
                  placeholder={t.worldCreate.orgTypePlaceholder}
                  required
                  value={template.type}
                  onChange={(e) => handleTypeChange(index, e.target.value)}
                  error={typeError}
                />
                <Input
                  label={t.worldCreate.description}
                  placeholder={t.worldCreate.orgDescPlaceholder}
                  value={template.description}
                  onChange={(e) => handleDescriptionChange(index, e.target.value)}
                />

                <div>
                  <p className="text-sm font-medium text-ink mb-1.5">{t.worldCreate.defaultStats}</p>
                  <div className="ml-3 border-l-2 border-line pl-3">
                    <ResourceTemplateEditor
                      resources={template.defaultStats ?? []}
                      onChange={(stats) => handleStatsChange(index, stats)}
                      title=""
                      addLabel={t.worldCreate.addStat}
                      nameLabel={t.worldCreate.statKey}
                      namePlaceholder={t.worldCreate.statKeyPlaceholder}
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {templates.length === 0 && (
          <p className="text-sm text-ink-2">{t.worldCreate.noOrganizationTemplates}</p>
        )}
      </div>
    </div>
  );
}