import {
  INLINE_TAGS,
  PRESERVE_WHITESPACE_TAGS,
  VOID_TAGS,
  collapseWhitespace,
  escapeAttr,
  escapeText,
  isArtifactAttribute,
  isArtifactClass,
} from './naming';
import type { AttrMap, Diagnostic, GjsComponent, HtmlNode, TextNode } from './types';

export interface HtmlBuildContext {
  idsUsedByRules: Set<string>;
  diagnostics: Diagnostic[];
  linkMapper?: (link: { href: string; pageId?: string }) => string | undefined;
}

export interface FormatOptions {
  indent: string;
  maxWidth: number;
}

const TYPE_TAGS: Record<string, string> = {
  image: 'img',
  link: 'a',
  video: 'video',
  text: 'div',
};

/**
 * Walk the GrapesJS component tree and produce the engine IR.
 * This is where editor artifacts are removed and output policy is applied.
 */
export function buildHtmlTree(components: GjsComponent[], ctx: HtmlBuildContext): HtmlNode[] {
  const nodes: HtmlNode[] = [];
  for (const component of components) {
    const node = componentToNode(component, ctx);
    if (node) nodes.push(node);
  }
  return nodes;
}

function componentToNode(component: GjsComponent, ctx: HtmlBuildContext): HtmlNode | null {
  const type = String(component.get('type') || '');

  if (type === 'textnode' || type === 'text-node') {
    const content = component.get('content');
    return { kind: 'text', value: content == null ? '' : String(content) };
  }

  if (type === 'comment') {
    const content = component.get('content');
    return { kind: 'comment', value: content == null ? '' : String(content) };
  }

  const tag = String(component.get('tagName') || TYPE_TAGS[type] || 'div').toLowerCase();

  const rawAttrs: Record<string, unknown> = { ...(component.get('attributes') || {}) };
  const attrs: AttrMap = {};

  const authoredId = rawAttrs.id;
  if (authoredId != null && String(authoredId).trim() !== '') {
    attrs.id = String(authoredId);
  } else if (ctx.idsUsedByRules.has(component.getId())) {
    attrs.id = component.getId();
    ctx.diagnostics.push({
      severity: 'info',
      code: 'auto-id',
      message: `Kept generated id "${component.getId()}" because a #id rule targets it.`,
      selector: `#${component.getId()}`,
    });
  }

  const classes = safeClasses(component).filter((name) => name && !isArtifactClass(name));
  if (classes.length) attrs.class = classes.join(' ');

  const pageMarker = rawAttrs['data-cubolt-page'];
  const mappedHref =
    tag === 'a' && ctx.linkMapper && typeof rawAttrs.href === 'string'
      ? ctx.linkMapper({
          href: rawAttrs.href,
          pageId: typeof pageMarker === 'string' ? pageMarker : undefined,
        })
      : undefined;

  for (const [key, value] of Object.entries(rawAttrs)) {
    if (key === 'id' || key === 'class' || key === 'style') continue;
    if (isArtifactAttribute(key)) continue;
    if (key === 'href' && mappedHref !== undefined) {
      attrs.href = mappedHref;
      continue;
    }
    if (value == null || value === false) continue;
    if (value === true) {
      attrs[key] = true;
      continue;
    }
    const str = String(value);
    if (str === '' && key !== 'alt' && key !== 'value' && key !== 'content') {
      // Empty attribute values are noise unless they are semantically meaningful.
      continue;
    }
    attrs[key] = str;
  }

  const inlineStyle = safeInlineStyle(component);
  if (inlineStyle) {
    attrs.style = inlineStyle;
    ctx.diagnostics.push({
      severity: 'warning',
      code: 'inline-style',
      message: `Inline style on <${tag}> bypasses class-based styling.`,
    });
  }

  const childComponents = safeChildren(component);
  const children: HtmlNode[] = [];
  if (childComponents.length) {
    children.push(...buildHtmlTree(childComponents, ctx));
  } else {
    const content = component.get('content');
    if (content != null && String(content) !== '') {
      children.push({ kind: 'text', value: String(content) });
    }
  }

  const isVoid = VOID_TAGS.has(tag) || component.get('void') === true;

  return {
    kind: 'element',
    tag,
    attrs,
    children: isVoid ? [] : children,
    void: isVoid,
    preserveWhitespace: PRESERVE_WHITESPACE_TAGS.has(tag),
  };
}

function safeClasses(component: GjsComponent): string[] {
  try {
    return component.getClasses() || [];
  } catch {
    return [];
  }
}

function safeChildren(component: GjsComponent): GjsComponent[] {
  try {
    const collection = component.components();
    if (!collection || !collection.length) return [];
    const out: GjsComponent[] = [];
    collection.forEach((child) => out.push(child));
    return out;
  } catch {
    return [];
  }
}

function safeInlineStyle(component: GjsComponent): string | undefined {
  try {
    const style = component.getStyle({ inline: true });
    if (!style || typeof style !== 'object') return undefined;
    const declarations = Object.entries(style)
      .filter(([, value]) => value != null && String(value).trim() !== '')
      .map(([property, value]) => `${property}: ${String(value).trim()}`);
    return declarations.length ? declarations.join('; ') : undefined;
  } catch {
    return undefined;
  }
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

export function formatHtml(nodes: HtmlNode[], opts: FormatOptions): string {
  const lines: string[] = [];
  for (const node of nodes) {
    const rendered = renderNode(node, 0, opts);
    if (rendered.trim()) lines.push(rendered);
  }
  return lines.join('\n') + (lines.length ? '\n' : '');
}

function renderNode(node: HtmlNode, depth: number, opts: FormatOptions): string {
  const pad = opts.indent.repeat(depth);

  if (node.kind === 'text') {
    const text = collapseWhitespace(node.value);
    return text ? pad + escapeText(text) : '';
  }

  if (node.kind === 'comment') {
    return `${pad}<!-- ${node.value.trim()} -->`;
  }

  return renderElement(node, depth, opts);
}

function renderElement(node: Extract<HtmlNode, { kind: 'element' }>, depth: number, opts: FormatOptions): string {
  const pad = opts.indent.repeat(depth);
  const attrs = formatAttributes(node.attrs, pad, node.tag, opts);
  const open = `<${node.tag}${attrs ? ` ${attrs}` : ''}>`;

  if (node.void) return pad + open;

  if (node.preserveWhitespace) {
    const raw = node.children.map((child) => rawText(child)).join('');
    return `${pad}${open}${raw}</${node.tag}>`;
  }

  const children = node.children;

  if (!children.length) {
    return `${pad}${open}</${node.tag}>`;
  }

  const hasBlockChild = children.some(
    (child) => child.kind === 'comment' || (child.kind === 'element' && isBlockElement(child.tag)),
  );

  if (!hasBlockChild) {
    const inline = children.map((child) => renderInline(child, opts)).join('');
    if (!inline.includes('\n') && pad.length + open.length + inline.length + node.tag.length + 3 <= opts.maxWidth) {
      return `${pad}${open}${inline}</${node.tag}>`;
    }
    return `${pad}${open}\n${inline}\n${pad}</${node.tag}>`;
  }

  const inner: string[] = [];
  for (const child of children) {
    if (child.kind === 'text' && !child.value.trim()) continue;
    const rendered = renderNode(child, depth + 1, opts);
    if (rendered.trim()) inner.push(rendered);
  }

  return `${pad}${open}\n${inner.join('\n')}\n${pad}</${node.tag}>`;
}

function renderInline(node: HtmlNode, opts: FormatOptions): string {
  if (node.kind === 'text') return inlineText(node);
  if (node.kind === 'comment') return `<!-- ${node.value.trim()} -->`;

  const attrs = formatAttributes(node.attrs, '', node.tag, opts);
  const open = `<${node.tag}${attrs ? ` ${attrs}` : ''}>`;
  if (node.void) return open;
  const inner = node.children.map((child) => renderInline(child, opts)).join('');
  return `${open}${inner}</${node.tag}>`;
}

function inlineText(node: TextNode): string {
  const collapsed = node.value.replace(/\s+/g, ' ');
  if (!collapsed.trim()) return collapsed ? ' ' : '';
  const lead = /^\s/.test(collapsed) ? ' ' : '';
  const trail = /\s$/.test(collapsed) ? ' ' : '';
  return `${lead}${escapeText(collapsed.trim())}${trail}`;
}

function rawText(node: HtmlNode): string {
  if (node.kind === 'text') return escapeText(node.value);
  if (node.kind === 'comment') return `<!--${node.value}-->`;
  const attrs = formatAttributes(node.attrs, '', node.tag, { indent: '  ', maxWidth: Infinity });
  const open = `<${node.tag}${attrs ? ` ${attrs}` : ''}>`;
  if (node.void) return open;
  return `${open}${node.children.map(rawText).join('')}</${node.tag}>`;
}

function isBlockElement(tag: string): boolean {
  return !INLINE_TAGS.has(tag);
}

function formatAttributes(attrs: AttrMap, pad: string, tag: string, opts: FormatOptions): string {
  const entries = Object.entries(attrs);
  if (!entries.length) return '';

  entries.sort((a, b) => {
    const rank = (key: string) => (key === 'id' ? 0 : key === 'class' ? 1 : 2);
    const diff = rank(a[0]) - rank(b[0]);
    return diff !== 0 ? diff : a[0].localeCompare(b[0]);
  });

  const parts = entries.map(([key, value]) => (value === true ? key : `${key}="${escapeAttr(String(value))}"`));
  const single = parts.join(' ');
  const lineLength = pad.length + 1 + tag.length + 1 + single.length + 2;

  if (entries.length <= 2 && lineLength <= opts.maxWidth) return single;

  const innerPad = pad + opts.indent;
  return `\n${parts.map((part) => innerPad + part).join('\n')}\n${pad}`;
}
