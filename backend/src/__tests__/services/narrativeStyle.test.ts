import { describe, it, expect } from 'vitest';
import {
  isNarrativeStyle,
  buildNarrativeStyleWriterInstruction,
  buildNarrativeStyleContextInstruction,
  type NarrativeStyle,
} from '../../services/story/narrativeStyle';

const ALL: NarrativeStyle[] = ['storytelling', 'deep', 'balanced'];

describe('narrativeStyle', () => {
  it('guards the enum', () => {
    expect(isNarrativeStyle('storytelling')).toBe(true);
    expect(isNarrativeStyle('deep')).toBe(true);
    expect(isNarrativeStyle('balanced')).toBe(true);
    expect(isNarrativeStyle('danger')).toBe(false);
    expect(isNarrativeStyle(undefined)).toBe(false);
  });

  it('every style produces a non-empty writer directive with the shared clarity guardrail', () => {
    for (const style of ALL) {
      const text = buildNarrativeStyleWriterInstruction(style);
      expect(text).toContain(`NARRATIVE STYLE — ${style.toUpperCase()}`);
      expect(text).toContain('Clarity guardrail');
      expect(text.length).toBeGreaterThan(100);
    }
  });

  it('every style produces a non-empty context directive with the shared clarity guardrail', () => {
    for (const style of ALL) {
      const text = buildNarrativeStyleContextInstruction(style);
      expect(text).toContain(`NARRATIVE STYLE — ${style.toUpperCase()}`);
      expect(text).toContain('Clarity guardrail');
    }
  });

  it('the three writer directives are distinct from one another', () => {
    const rendered = ALL.map((s) => buildNarrativeStyleWriterInstruction(s));
    expect(new Set(rendered).size).toBe(3);
  });

  it('writer directive defers to the opening chapter directive', () => {
    for (const style of ALL) {
      expect(buildNarrativeStyleWriterInstruction(style)).toContain('OPENING CHAPTER');
    }
  });
});