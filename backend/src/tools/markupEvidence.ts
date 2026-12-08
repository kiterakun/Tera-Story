/**
 * Markup evidence for entity-creation gates.
 *
 * Pass 1 marks story-significant entities in prose with [[char:Name]],
 * [[item:Name:rarity]], [[special:Name:rarity]] and [[org:Name]] tokens.
 * Creator tools REQUIRE a matching token in the chapter text before they
 * register a new entity — prose mentions alone (generic guards, common
 * loot, one-scene figures the writer rightly left unmarked) never create
 * database entities, images, or snapshot bloat.
 */

export type MarkupKind = 'char' | 'item' | 'special' | 'org';

export interface MarkupToken {
  kind: MarkupKind;
  name: string;
  rarity?: string;
}

/** Diacritic/case/punctuation-insensitive name key ("Nguyễn An" ≡ "nguyen an"). */
export function normalizeEntityName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function extractMarkupTokens(chapterText: string): MarkupToken[] {
  const tokens: MarkupToken[] = [];
  const re = /\[\[(char|item|special|org):([^\]:]+)(?::([^\]]+))?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(chapterText)) !== null) {
    tokens.push({
      kind: m[1] as MarkupKind,
      name: m[2]!.trim(),
      ...(m[3] ? { rarity: m[3].trim() } : {}),
    });
  }
  return tokens;
}

/**
 * True when the prose carries a markup token for this entity. For
 * item/special the token's rarity must also match the requested rarity.
 */
export function hasMarkupEvidence(
  chapterText: string,
  kind: MarkupKind,
  name: string,
  rarity?: string,
): boolean {
  const key = normalizeEntityName(name);
  return extractMarkupTokens(chapterText).some(
    (tok) =>
      tok.kind === kind &&
      normalizeEntityName(tok.name) === key &&
      (!rarity || (tok.rarity ?? '').toLowerCase() === rarity.toLowerCase()),
  );
}

/**
 * Find an existing entity whose name normalizes to the same key (catches
 * diacritic/case variants like "Nguyen An" vs "Nguyễn An"). Returns the
 * candidate record or null. `docs` are plain lean rows with name/status.
 */
export function findNormalizedDuplicate<T extends { name: string }>(
  docs: T[],
  name: string,
): T | null {
  const key = normalizeEntityName(name);
  return docs.find((d) => normalizeEntityName(d.name) === key) ?? null;
}
