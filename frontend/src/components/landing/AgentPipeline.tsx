import { useTranslation } from '../../i18n';
import { ScrollReveal } from './ScrollReveal';

/** The chapter phases live inside the expandable "How does AI write?" answer. */
export function AgentPipeline({ language }: { language?: string }) {
  const t = useTranslation(language);
  return (
    <div className="ts-pipeline">
      <p>{t.pipeline.subtitle}</p>
      <ScrollReveal>
        <ol>
          {t.pipeline.phases.map(phase => (
            <li key={phase.title}>
              <h3>{phase.title}</h3>
              <p>{phase.description}</p>
            </li>
          ))}
        </ol>
      </ScrollReveal>
    </div>
  );
}
