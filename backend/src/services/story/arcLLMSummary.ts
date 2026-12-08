import { streamText } from 'ai';
import type { LanguageModel } from 'ai';
import type { AgentProviderOptions } from '../../providers/registry';
import { buildArcExcerpt } from './arcSummary';

export interface ArcChapterForSummary {
  content?: string;
  chapterIndex: number;
  choices?: Array<{ text: string; type?: string }>;
}

const SUMMARY_SYSTEM =
  'You are a story analyst. Create concise but comprehensive arc summaries that preserve all important plot information. Respond with the summary text only, no JSON or formatting.';

/** Strip markdown fences a model may disobey the "text only" instruction with. */
function sanitizeSummary(raw: string): string {
  let text = raw.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '').trim();
  }
  return text.slice(0, 8000).trim();
}

/**
 * LLM arc summary shared by the manual "summarize arc" action and the
 * automatic close when the player picks a `new_arc` choice. The excerpt
 * (newest-first allocation, choices appended per chapter) bounds the prompt
 * so a long arc's ending is never the part dropped. Throws on empty output
 * so callers can fall back to the excerpt instead of persisting "".
 */
export async function summarizeArcWithLLM(params: {
  model: LanguageModel;
  providerOptions?: AgentProviderOptions;
  language: string;
  chapters: ArcChapterForSummary[];
  /** The `new_arc` choice text that is closing this arc, when applicable. */
  closingChoiceText?: string;
}): Promise<string> {
  const excerpt = buildArcExcerpt(params.chapters);
  const closingNote = params.closingChoiceText
    ? ` This arc is closing because the player chose to begin a new arc with: "${params.closingChoiceText}". End the summary at that decision point — where it leaves the protagonist — so the next arc continues seamlessly from the chosen action.`
    : ' End at the FINAL chapter\'s decision point — where it leaves the protagonist — since the next arc continues from there.';
  const prompt = `Summarize the following story arc into a concise narrative summary (2-4 paragraphs). Capture the key events, character developments, important decisions, and plot points. Each chapter may list the choices presented at its end — preserve those decision points,${closingNote} This summary will be used as context for future chapters, so include all critically important information.\n\nLanguage: ${params.language}\n\n${excerpt}`;

  const result = streamText({
    model: params.model,
    providerOptions: params.providerOptions,
    system: SUMMARY_SYSTEM,
    prompt,
    temperature: 0.3,
  });

  const summary = sanitizeSummary(await result.text);
  if (!summary) {
    throw new Error('Arc summary generation returned empty output');
  }
  return summary;
}
