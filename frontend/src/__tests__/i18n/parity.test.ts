/**
 * i18n parity — proves EN and VI expose the same keys.
 *
 * The project stores translations as TypeScript modules per namespace
 * (not JSON), so this test imports both trees and compares their shapes.
 * Any key added to one language must be added to the other.
 *
 * W1-S05 acceptance: "diff key EN vs VI = 0" for the shell namespaces
 * (`ui.layout`, `ui.context`, `settings`) — extended to every namespace
 * so future steps can't drift either.
 */

import { describe, expect, it } from 'vitest';
import en from '../../i18n/en';
import vi from '../../i18n/vi';

type Dict = Record<string, unknown>;

function flatten(value: unknown, prefix = ''): string[] {
  if (!value || typeof value !== 'object') return [prefix];
  const entries = Object.entries(value as Dict).flatMap(([key, child]) =>
    flatten(child, prefix ? `${prefix}.${key}` : key),
  );
  return entries;
}

/** Namespaces created by the UI rebuild shell (reviewed in PR, so gaps fail). */
const SHELL_NAMESPACES = ['layout', 'context'] as const;

describe('i18n parity EN/VI', () => {
  it('exposes the same top-level namespaces', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
  });

  it('has identical key sets across every namespace', () => {
    const enKeys = flatten(en).sort();
    const viKeys = flatten(vi).sort();
    expect(enKeys).toEqual(viKeys);
  });

  it('has no missing keys for the shell namespaces', () => {
    for (const namespace of SHELL_NAMESPACES) {
      const enKeys = flatten((en as Dict)[namespace]).sort();
      const viKeys = flatten((vi as Dict)[namespace]).sort();
      expect(enKeys, namespace).toEqual(viKeys);
    }
  });

  it('shell copy is non-empty in both languages', () => {
    for (const namespace of SHELL_NAMESPACES) {
      for (const lang of ['en', 'vi'] as const) {
        const dict = (lang === 'en' ? en : vi) as Dict;
        const ns = dict[namespace] as Dict | undefined;
        expect(ns, `${lang} ${namespace}`).toBeDefined();
        for (const [key, value] of Object.entries(ns ?? {})) {
          if (typeof value === 'string') {
            expect(value.trim(), `${lang} ${namespace}.${key}`).not.toBe('');
          }
        }
      }
    }
  });

  it('context labels cover every shell tool key', () => {
    const context = (vi as Dict).context as Dict;
    const required = [
      'overview',
      'characters',
      'organizations',
      'worldMap',
      'playthroughs',
      'playthroughMap',
      'reader',
      'game',
      'tools',
      'eventLog',
      'exit',
      'backToWorld',
    ];
    for (const key of required) {
      expect(context[key], `context.${key}`).toBeTruthy();
    }
  });
});