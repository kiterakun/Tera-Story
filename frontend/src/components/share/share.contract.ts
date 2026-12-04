/** A v1 ShareToken value — never a legacy card UUID or chronicle shareId. */
export function isShareToken(value: string | undefined): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{20,128}$/.test(value)
    && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function shareUrlFor(token: string, origin: string): string {
  return `${origin}/share/${encodeURIComponent(token)}`;
}
