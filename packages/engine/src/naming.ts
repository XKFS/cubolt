/**
 * Tag sets, escaping, and class-name generation shared by the exporters.
 */

export const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/** Elements that may sit inside a line of text without forcing a line break. */
export const INLINE_TAGS = new Set([
  'a',
  'abbr',
  'b',
  'bdi',
  'bdo',
  'br',
  'button',
  'cite',
  'code',
  'data',
  'del',
  'dfn',
  'em',
  'i',
  'img',
  'input',
  'ins',
  'kbd',
  'label',
  'mark',
  'q',
  's',
  'samp',
  'select',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'textarea',
  'time',
  'u',
  'var',
  'wbr',
]);

/** Elements whose whitespace is meaningful and must never be reformatted. */
export const PRESERVE_WHITESPACE_TAGS = new Set(['pre', 'textarea']);

const ARTIFACT_CLASS = /^(gjs-|gs-)/;
const ARTIFACT_ATTR = /^(data-gjs-|data-cubolt-page$|data-highlightable$|draggable$)/;

export function isArtifactClass(name: string): boolean {
  return ARTIFACT_CLASS.test(name.trim());
}

export function isArtifactAttribute(name: string): boolean {
  return ARTIFACT_ATTR.test(name.trim());
}

export function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Collapse runs of whitespace, matching normal HTML text rendering. */
export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const TAG_ROLES: Record<string, string> = {
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  h5: 'heading',
  h6: 'heading',
  p: 'text',
  a: 'link',
  img: 'image',
  ul: 'list',
  ol: 'list',
  li: 'item',
  section: 'section',
  header: 'header',
  footer: 'footer',
  nav: 'nav',
  aside: 'aside',
  main: 'main',
  button: 'button',
  input: 'field',
  textarea: 'field',
  select: 'field',
  form: 'form',
  table: 'table',
  video: 'video',
  figure: 'figure',
  blockquote: 'quote',
  div: 'block',
  span: 'span',
};

/**
 * Produce a readable class name for a component that is about to receive its
 * first style. Never returns a random or editor-prefixed name.
 */
export function suggestClassName(
  hints: { name?: string; tagName?: string; type?: string },
  taken: Set<string>,
): string {
  const base =
    (hints.name && slugify(hints.name)) ||
    (hints.tagName && TAG_ROLES[hints.tagName.toLowerCase()]) ||
    (hints.type && TAG_ROLES[hints.type.toLowerCase()]) ||
    'element';

  if (!taken.has(base)) return base;

  let i = 2;
  while (taken.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}
