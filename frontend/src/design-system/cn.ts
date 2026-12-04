/**
 * `cn()` — class name composer.
 *
 * Joins truthy class strings into a single className. This is a
 * dependency-free implementation (no `clsx` / `tailwind-merge`) so the
 * design-system primitives work in the browser without Node built-ins.
 *
 * It accepts the same `ClassValue` shapes as `clsx` (strings, numbers,
 * arrays, and `{ class: boolean }` maps) and flattens them in order.
 */

export type ClassValue =
  | string
  | number
  | null
  | false
  | undefined
  | ClassValue[]
  | { [key: string]: boolean | null | undefined };

function flatten(value: ClassValue, out: string[]): void {
  if (!value && value !== 0) return;
  if (Array.isArray(value)) {
    for (const item of value) flatten(item, out);
    return;
  }
  if (typeof value === 'object') {
    for (const [key, enabled] of Object.entries(value)) {
      if (enabled) out.push(key);
    }
    return;
  }
  out.push(String(value));
}

export function cn(...inputs: ClassValue[]): string {
  const out: string[] = [];
  for (const input of inputs) flatten(input, out);
  return out.join(' ').trim();
}