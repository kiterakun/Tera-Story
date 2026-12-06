import type { Dispatch, SetStateAction } from 'react';
import type { ResourceTemplate } from '../../services/worldApi';
import { useTranslation } from '../../i18n';
import { ResourceTemplateEditor } from './ResourceTemplateEditor';

interface ResourceTemplatesStepProps {
  resources: ResourceTemplate[];
  setResources: Dispatch<SetStateAction<ResourceTemplate[]>>;
}

export function ResourceTemplatesStep({ resources, setResources }: ResourceTemplatesStepProps) {
  const t = useTranslation();
  return (
    <section aria-label={t.worldCreate.resourceTemplatesStep} className="space-y-6">
      <ResourceTemplateEditor
        resources={resources}
        onChange={setResources}
        title={t.worldCreate.resourceTemplates}
        hint={t.worldCreate.resourceHint}
        addLabel={t.worldCreate.add}
        nameLabel={t.worldCreate.nameKey}
        namePlaceholder={t.worldCreate.nameKeyPlaceholder}
      />
    </section>
  );
}