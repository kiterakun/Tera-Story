import { useMemo, type ReactNode } from 'react';
import type { ItemRarity } from '../services/playthroughApi';
import { useTranslation } from '../i18n';
import { RARITY_STYLES } from '../design-system/colors';
import { cn } from '../design-system';

interface EntityRef {
  type: 'char' | 'item' | 'special' | 'org';
  name: string;
  rarity?: ItemRarity;
}

interface StoryContentProps {
  text: string;
  onEntityClick?: (entity: EntityRef) => void;
  className?: string;
}

// Character buttons always use the accent color (they're not rarity-graded).
const CHAR_STYLE = { text: 'text-accent', bg: 'bg-accent/10', glow: '' };
// Organizations get a neutral emphasis — they are world actors, not loot.
const ORG_STYLE = { text: 'text-ink', bg: 'bg-surface-2', glow: '' };

// Parses [[char:Name]], [[org:Name]], [[item:Name:rarity]], [[special:Name:rarity]]
const ENTITY_REGEX = /\[\[(char|org|item|special):([^\]]+?)\]\]/g;
// Pull-quote line (Markdown-style > quote text on its own paragraph)
const QUOTE_LINE_REGEX = /^>\s+(.*)$/;

function parseEntityTag(type: string, content: string): EntityRef {
  if (type === 'char' || type === 'org') {
    return { type: type as 'char' | 'org', name: content };
  }
  // item and special have format Name:rarity
  const lastColon = content.lastIndexOf(':');
  if (lastColon > 0) {
    const name = content.slice(0, lastColon);
    const rarity = content.slice(lastColon + 1) as ItemRarity;
    return { type: type as 'item' | 'special', name, rarity };
  }
  return { type: type as 'item' | 'special', name: content, rarity: 'common' };
}

type TextSegment = { kind: 'text'; content: string };
type EntitySegment = { kind: 'entity'; entity: EntityRef };
type Segment = TextSegment | EntitySegment;

interface ParsedParagraph {
  key: string;
  /** "p" for paragraph, "quote" for pull-quote */
  kind: 'p' | 'quote';
  segments: Segment[];
}

function parseContent(text: string): ParsedParagraph[] {
  return text
    .split(/\n{2,}/)
    .map((para, i) => {
      const quoteMatch = para.match(QUOTE_LINE_REGEX);
      if (quoteMatch) {
        return {
          key: `q-${i}`,
          kind: 'quote' as const,
          segments: [{ kind: 'text' as const, content: quoteMatch[1] ?? para }],
        };
      }
      return {
        key: `p-${i}`,
        kind: 'p' as const,
        segments: parseParagraphSegments(para),
      };
    });
}

function parseParagraphSegments(text: string): Segment[] {
  const segments: Segment[] = [];
  let lastIndex = 0;
  // Reset regex state (regex is global, must reset before use)
  ENTITY_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ENTITY_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', content: text.slice(lastIndex, match.index) });
    }
    segments.push({ kind: 'entity', entity: parseEntityTag(match[1] || '', match[2] || '') });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    segments.push({ kind: 'text', content: text.slice(lastIndex) });
  }
  return segments;
}

function renderSegments(
  segments: Segment[],
  onEntityClick: StoryContentProps['onEntityClick'],
  t: ReturnType<typeof useTranslation>,
): ReactNode {
  return segments.map((seg, i) => {
    if (seg.kind === 'text') {
      return <span key={i}>{seg.content}</span>;
    }
    const { entity } = seg;
    const isChar = entity.type === 'char';
    const style = isChar
      ? CHAR_STYLE
      : entity.type === 'org'
        ? ORG_STYLE
        : RARITY_STYLES[entity.rarity || 'common'];
    const label =
      entity.type === 'char'
        ? t.entityTypes.character
        : entity.type === 'org'
          ? t.entityTypes.organization
          : entity.type === 'item'
            ? t.entityTypes.item
            : t.entityTypes.specialItem;
    return (
      <button
        key={i}
        type="button"
        onClick={() => onEntityClick?.(entity)}
        className={cn(
          'inline cursor-pointer font-medium px-0.5 rounded',
          'transition-colors duration-fast ease-standard',
          'hover:brightness-125 focus:outline-none',
          'focus-visible:ring-2 focus-visible:ring-accent',
          'focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
          style.text,
          style.bg,
          style.glow,
        )}
        title={`${label}: ${entity.name}`}
        aria-label={`${label}: ${entity.name}`}
      >
        {entity.name}
      </button>
    );
  });
}

export function StoryContent({ text, onEntityClick, className }: StoryContentProps) {
  const t = useTranslation();
  const paragraphs = useMemo(() => parseContent(text), [text]);

  return (
    <div
      className={cn(
        // Reading surface — `.prose-read` maps the read tokens
        // (font-read + fs-lg + leading 1.75) from index.css.
        'prose-read text-ink',
        // Contrast contract: prose ink ≥ 7:1 against bg (DESIGN.md §8).
        // Measure is capped by the parent reading column; keep it explicit
        // so the prose never runs wide when used standalone (tests, modals).
        'max-w-[68ch]',
        'select-text',
        // Heading hierarchy
        '[&_h1]:font-display [&_h1]:text-2xl [&_h1]:text-ink [&_h1]:mt-8 [&_h1]:mb-4',
        '[&_h2]:font-display [&_h2]:text-xl [&_h2]:text-ink [&_h2]:mt-6 [&_h2]:mb-3',
        '[&_h3]:font-display [&_h3]:text-lg [&_h3]:text-ink-2 [&_h3]:mt-4 [&_h3]:mb-2',
        className,
      )}
    >
      {paragraphs.map(({ key, kind, segments }, idx) => {
        const rendered = renderSegments(segments, onEntityClick, t);
        if (kind === 'quote') {
          return (
            <blockquote
              key={key}
              className="my-6 pl-4 border-l-4 border-accent font-display italic text-ink-2"
            >
              {rendered}
            </blockquote>
          );
        }
        // First paragraph gets the drop-cap (only on chapters with multiple paragraphs)
        const isFirst = idx === 0 && paragraphs.length > 1;
        return (
          <p
            key={key}
            className={cn(
              'mb-5',
              isFirst && 'first-paragraph',
            )}
          >
            {rendered}
          </p>
        );
      })}
    </div>
  );
}

export type { EntityRef, ItemRarity };
