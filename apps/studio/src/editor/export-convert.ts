import {
  INLINE_TAGS,
  PRESERVE_WHITESPACE_TAGS,
  VOID_TAGS,
  collapseWhitespace,
  escapeAttr,
} from '@cubolt/engine';

export type JsxLinkMode = 'anchor' | 'react-router' | 'next-link';

export interface JsxConversionOptions {
  linkMode?: JsxLinkMode;
  /** Route paths (for example `/` and `/about/`) that should use router links. */
  routePaths?: Iterable<string>;
  indent?: string;
}

export interface AngularConversionOptions {
  linkMode?: 'anchor' | 'angular-router';
  /** Route paths (for example `/` and `/about/`) that should use router links. */
  routePaths?: Iterable<string>;
  indent?: string;
}

export interface ConvertedTemplate {
  code: string;
  usesLink: boolean;
}

type RenderMode = 'jsx' | 'vue' | 'svelte' | 'angular';
type LinkMode = JsxLinkMode | 'angular-router';

interface RenderConfig {
  mode: RenderMode;
  linkMode: LinkMode;
  routePaths: Set<string>;
  indent: string;
  usesLink: boolean;
}

const BOOLEAN_ATTRS = new Set([
  'allowfullscreen',
  'allowpaymentrequest',
  'async',
  'autofocus',
  'autoplay',
  'checked',
  'controls',
  'default',
  'defer',
  'disabled',
  'formnovalidate',
  'hidden',
  'inert',
  'ismap',
  'itemscope',
  'loop',
  'multiple',
  'muted',
  'nomodule',
  'novalidate',
  'open',
  'playsinline',
  'readonly',
  'required',
  'reversed',
  'selected',
]);

const ATTR_ALIASES: Record<string, string> = {
  allowfullscreen: 'allowFullScreen',
  allowpaymentrequest: 'allowPaymentRequest',
  autocapitalize: 'autoCapitalize',
  autocomplete: 'autoComplete',
  autocorrect: 'autoCorrect',
  autofocus: 'autoFocus',
  autoplay: 'autoPlay',
  cellpadding: 'cellPadding',
  cellspacing: 'cellSpacing',
  colspan: 'colSpan',
  contenteditable: 'contentEditable',
  crossorigin: 'crossOrigin',
  datetime: 'dateTime',
  enctype: 'encType',
  enterkeyhint: 'enterKeyHint',
  fetchpriority: 'fetchPriority',
  formaction: 'formAction',
  formenctype: 'formEncType',
  formmethod: 'formMethod',
  formnovalidate: 'formNoValidate',
  formtarget: 'formTarget',
  frameborder: 'frameBorder',
  hreflang: 'hrefLang',
  imagesizes: 'imageSizes',
  imagesrcset: 'imageSrcSet',
  inputmode: 'inputMode',
  itemid: 'itemId',
  itemprop: 'itemProp',
  itemref: 'itemRef',
  itemscope: 'itemScope',
  itemtype: 'itemType',
  maxlength: 'maxLength',
  mediagroup: 'mediaGroup',
  minlength: 'minLength',
  nomodule: 'noModule',
  novalidate: 'noValidate',
  playsinline: 'playsInline',
  popovertarget: 'popoverTarget',
  popovertargetaction: 'popoverTargetAction',
  readonly: 'readOnly',
  referrerpolicy: 'referrerPolicy',
  rowspan: 'rowSpan',
  spellcheck: 'spellCheck',
  srcdoc: 'srcDoc',
  srcset: 'srcSet',
  tabindex: 'tabIndex',
  usemap: 'useMap',
};

/**
 * Convert the engine's clean HTML fragment into JSX. The conversion works on
 * the parsed DOM, so labels and inline text keep their spacing, while block
 * structure stays indented like the rest of the output.
 */
export function htmlToJsx(fragment: string, options: JsxConversionOptions = {}): ConvertedTemplate {
  const config: RenderConfig = {
    mode: 'jsx',
    linkMode: options.linkMode ?? 'anchor',
    routePaths: new Set(options.routePaths ?? []),
    indent: options.indent ?? '  ',
    usesLink: false,
  };
  const body = parseFragment(fragment);
  const code = renderNodes(Array.from(body.childNodes), 0, config).join('\n');
  return { code, usesLink: config.usesLink };
}

/** Convert the clean HTML fragment into a Vue template body. */
export function htmlToVueTemplate(
  fragment: string,
  routePaths: Iterable<string>,
  indent = '  ',
): ConvertedTemplate {
  const config: RenderConfig = {
    mode: 'vue',
    linkMode: 'anchor',
    routePaths: new Set(routePaths),
    indent,
    usesLink: false,
  };
  const body = parseFragment(fragment);
  const code = renderNodes(Array.from(body.childNodes), 0, config).join('\n');
  return { code, usesLink: config.usesLink };
}

/** Convert the clean HTML fragment into a Svelte component body. */
export function htmlToSvelteTemplate(fragment: string, indent = '  '): ConvertedTemplate {
  const config: RenderConfig = {
    mode: 'svelte',
    linkMode: 'anchor',
    routePaths: new Set(),
    indent,
    usesLink: false,
  };
  const body = parseFragment(fragment);
  const code = renderNodes(Array.from(body.childNodes), 0, config).join('\n');
  return { code, usesLink: config.usesLink };
}

/** Convert the clean HTML fragment into an Angular component template. */
export function htmlToAngularTemplate(
  fragment: string,
  options: AngularConversionOptions = {},
): ConvertedTemplate {
  const config: RenderConfig = {
    mode: 'angular',
    linkMode: options.linkMode ?? 'anchor',
    routePaths: new Set(options.routePaths ?? []),
    indent: options.indent ?? '  ',
    usesLink: false,
  };
  const body = parseFragment(fragment);
  const code = renderNodes(Array.from(body.childNodes), 0, config).join('\n');
  return { code, usesLink: config.usesLink };
}

export type FrameworkTemplateFormat = 'jsx' | 'vue' | 'svelte' | 'angular';

/**
 * Turn an edited framework component/template back into a clean HTML fragment
 * for the canvas. Returns `null` when the source uses syntax the canvas cannot
 * represent (dynamic expressions, custom components, template control blocks)
 * so callers can keep the source edit without corrupting the document.
 */
export function frameworkTemplateToHtml(
  format: FrameworkTemplateFormat,
  source: string,
): string | null {
  let markup: string | null;
  if (format === 'jsx') {
    const inner = extractJsxReturn(source);
    if (inner === null) return null;
    markup = jsxMarkupToHtml(inner);
  } else if (format === 'vue') {
    const inner = extractVueTemplate(source);
    if (inner === null) return null;
    markup = vueMarkupToHtml(inner);
  } else if (format === 'svelte') {
    markup = svelteMarkupToHtml(source);
  } else {
    markup = angularMarkupToHtml(source);
  }
  if (markup === null) return null;
  return normalizeFragment(markup);
}

function extractJsxReturn(source: string): string | null {
  const match = /\breturn\s*\(/.exec(source);
  if (!match) return null;
  const start = match.index + match[0].length;
  const tail = /\)\s*;?\s*\}\s*$/.exec(source);
  let inner: string;
  if (tail && source.lastIndexOf(tail[0]) > start) {
    inner = source.slice(start, source.lastIndexOf(tail[0]));
  } else {
    const open = match.index + match[0].lastIndexOf('(');
    const close = findClosingParen(source, open);
    if (close < 0) return null;
    inner = source.slice(open + 1, close);
  }

  inner = inner.trim();
  if (inner.startsWith('<>')) {
    if (!inner.endsWith('</>')) return null;
    inner = inner.slice(2, inner.length - 3).trim();
  } else if (inner.startsWith('(') && inner.endsWith(')')) {
    inner = inner.slice(1, -1).trim();
  }
  return inner;
}

function findClosingParen(source: string, open: number): number {
  let depth = 0;
  let quote = '';
  let escaped = false;
  for (let index = open; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }
    if (char === '(') depth += 1;
    else if (char === ')') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function jsxMarkupToHtml(markup: string): string | null {
  let html = markup.replace(/\{\/\*([\s\S]*?)\*\/\}/g, '<!--$1-->');
  html = html.replace(
    /(?<![=\w])\{\s*("(?:[^"\\]|\\.)*")\s*\}/g,
    (match, raw: string) => {
      try {
        return escapeConvertedText(JSON.parse(raw) as string);
      } catch {
        return match;
      }
    },
  );

  const styles = replaceJsxStyles(html);
  if (styles === null) return null;
  html = styles;

  html = html.replace(/<Link\b/g, '<a').replace(/<\/Link>/g, '</a>');
  html = html.replace(/\sto=/g, ' href=');
  html = html.replace(/\sclassName=/g, ' class=').replace(/\shtmlFor=/g, ' for=');
  for (const [htmlName, jsxName] of Object.entries(ATTR_ALIASES)) {
    html = html.replace(
      new RegExp(`(\\s)${escapeRegExp(jsxName)}(?=[\\s=/>])`, 'g'),
      `$1${htmlName}`,
    );
  }

  html = html.replace(
    /<(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)\b([^<>]*?)\s*\/>/gi,
    '<$1$2>',
  );

  if (/[{}]/.test(html)) return null;
  if (/<\/?[A-Z]/.test(html)) return null;
  return html;
}

function replaceJsxStyles(html: string): string | null {
  let failed = false;
  const result = html.replace(/\sstyle=\{\{([\s\S]*?)\}\}/g, (_match, body: string) => {
    const css = jsxStyleToCss(body);
    if (css === null) {
      failed = true;
      return '';
    }
    return ` style="${escapeAttr(css)}"`;
  });
  return failed ? null : result;
}

function jsxStyleToCss(body: string): string | null {
  const declarations: string[] = [];
  for (const entry of splitTopLevel(body, ',')) {
    if (!entry.trim()) continue;
    const colon = findTopLevel(entry, ':');
    if (colon < 0) return null;
    const rawKey = entry.slice(0, colon).trim();
    const rawValue = entry.slice(colon + 1).trim();
    const key = unquoteKey(rawKey);
    if (!key) return null;
    const value = parseJsxScalar(rawValue);
    if (value === null) return null;

    let property = key.startsWith('--')
      ? key
      : key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    if (property.startsWith('ms-')) property = `-${property}`;
    declarations.push(`${property}: ${value}`);
  }
  return declarations.length ? declarations.join('; ') : null;
}

function unquoteKey(raw: string): string | null {
  if (!raw) return null;
  if (raw.startsWith('"') || raw.startsWith("'")) return unquoteScalar(raw);
  return /^-?[A-Za-z_$][\w$-]*$/.test(raw) ? raw : null;
}

function parseJsxScalar(raw: string): string | null {
  if (!raw) return null;
  if (raw.startsWith('"') || raw.startsWith("'")) return unquoteScalar(raw);
  if (/^-?\d+(?:\.\d+)?$/.test(raw)) return raw;
  if (raw === 'true') return 'true';
  if (raw === 'false') return 'false';
  return null;
}

function unquoteScalar(raw: string): string | null {
  try {
    if (raw.startsWith('"')) {
      const parsed = JSON.parse(raw) as unknown;
      return typeof parsed === 'string' ? parsed : null;
    }
    if (raw.startsWith("'") && raw.endsWith("'")) {
      return raw.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    }
  } catch {
    return null;
  }
  return null;
}

function splitTopLevel(value: string, separator: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote = '';
  let escaped = false;
  let depth = 0;
  for (const char of value) {
    if (quote) {
      current += char;
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth -= 1;
    if (char === separator && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts;
}

function findTopLevel(value: string, target: string): number {
  let quote = '';
  let escaped = false;
  let depth = 0;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth -= 1;
    if (char === target && depth === 0) return index;
  }
  return -1;
}

function extractVueTemplate(source: string): string | null {
  const open = /<template\b[^>]*>/i.exec(source);
  if (!open) return null;
  const start = open.index + open[0].length;
  const close = source.lastIndexOf('</template>');
  if (close < start) return null;
  return source.slice(start, close);
}

function vueMarkupToHtml(markup: string): string | null {
  let html = markup.replace(/<RouterLink\b/g, '<a').replace(/<\/RouterLink>/g, '</a>');
  html = html.replace(/\sto=/g, ' href=');
  if (/[{}]/.test(html)) return null;
  if (/<\/?[A-Z]/.test(html)) return null;
  return html;
}

function svelteMarkupToHtml(source: string): string | null {
  const html = source
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  if (/[{}]/.test(html)) return null;
  if (/<\/?svelte:/i.test(html)) return null;
  if (/<\/?[A-Z]/.test(html)) return null;
  return html;
}

function angularMarkupToHtml(source: string): string | null {
  const html = source.replace(/\srouterLink=/g, ' href=');
  if (/[{}]/.test(html)) return null;
  if (/<\/?[A-Z]/.test(html)) return null;
  return html;
}

function normalizeFragment(html: string): string {
  if (!html.trim()) return '';
  const doc = new DOMParser().parseFromString(
    `<!doctype html><html><body>${html}</body></html>`,
    'text/html',
  );
  return doc.body.innerHTML.trim();
}

function escapeConvertedText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseFragment(fragment: string): HTMLElement {
  const doc = new DOMParser().parseFromString(
    `<!doctype html><html><body>${fragment}</body></html>`,
    'text/html',
  );
  return doc.body;
}

function renderNodes(nodes: ChildNode[], depth: number, config: RenderConfig): string[] {
  const lines: string[] = [];
  for (const node of nodes) {
    const rendered = renderNode(node, depth, config);
    if (rendered !== '') lines.push(rendered);
  }
  return lines;
}

function renderNode(node: ChildNode, depth: number, config: RenderConfig): string {
  const pad = config.indent.repeat(depth);

  if (node.nodeType === 8) {
    const text = (node.textContent ?? '').trim();
    return config.mode === 'jsx' ? `${pad}{/* ${text} */}` : `${pad}<!-- ${text} -->`;
  }

  if (node.nodeType === 3) {
    const text = collapseWhitespace(node.textContent ?? '');
    return text ? `${pad}${escapeText(text, config)}` : '';
  }

  if (node.nodeType !== 1) return '';
  return renderElement(node as Element, depth, config);
}

function renderElement(element: Element, depth: number, config: RenderConfig): string {
  const pad = config.indent.repeat(depth);
  const originalTag = element.tagName.toLowerCase();
  const { tag, hrefProp } = resolveTag(element, config);
  const attrs = formatAttributes(element, hrefProp, config);
  const open = `<${tag}${attrs ? ` ${attrs}` : ''}`;

  if (VOID_TAGS.has(originalTag)) {
    return `${pad}${open}${config.mode === 'jsx' ? ' />' : '>'}`;
  }

  if (PRESERVE_WHITESPACE_TAGS.has(originalTag)) {
    const raw = Array.from(element.childNodes)
      .map((child) => child.textContent ?? '')
      .join('');
    const body = config.mode === 'jsx' ? `{${JSON.stringify(raw)}}` : escapeText(raw, config);
    return `${pad}${open}>${body}</${tag}>`;
  }

  const children = Array.from(element.childNodes);
  if (!children.length) return `${pad}${open}></${tag}>`;

  const hasBlockChild = children.some(
    (child) =>
      child.nodeType === 8 ||
      (child.nodeType === 1 && !INLINE_TAGS.has((child as Element).tagName.toLowerCase())),
  );

  if (!hasBlockChild) {
    const inline = children.map((child) => renderInline(child, config)).join('');
    return `${pad}${open}>${inline}</${tag}>`;
  }

  const inner: string[] = [];
  for (const child of children) {
    if (child.nodeType === 3 && !(child.textContent ?? '').trim()) continue;
    const rendered = renderNode(child, depth + 1, config);
    if (rendered.trim()) inner.push(rendered);
  }

  if (!inner.length) return `${pad}${open}></${tag}>`;
  return `${pad}${open}>\n${inner.join('\n')}\n${pad}</${tag}>`;
}

function renderInline(node: ChildNode, config: RenderConfig): string {
  if (node.nodeType === 8) {
    const text = (node.textContent ?? '').trim();
    return config.mode === 'jsx' ? `{/* ${text} */}` : `<!-- ${text} -->`;
  }

  if (node.nodeType === 3) {
    const collapsed = (node.textContent ?? '').replace(/\s+/g, ' ');
    if (!collapsed.trim()) return collapsed ? ' ' : '';
    const lead = /^\s/.test(collapsed) ? ' ' : '';
    const trail = /\s$/.test(collapsed) ? ' ' : '';
    return `${lead}${escapeText(collapsed.trim(), config)}${trail}`;
  }

  if (node.nodeType !== 1) return '';

  const element = node as Element;
  const originalTag = element.tagName.toLowerCase();
  const { tag, hrefProp } = resolveTag(element, config);
  const attrs = formatAttributes(element, hrefProp, config);
  const open = `<${tag}${attrs ? ` ${attrs}` : ''}`;

  if (VOID_TAGS.has(originalTag)) {
    return `${open}${config.mode === 'jsx' ? ' />' : '>'}`;
  }

  if (PRESERVE_WHITESPACE_TAGS.has(originalTag)) {
    const raw = Array.from(element.childNodes)
      .map((child) => child.textContent ?? '')
      .join('');
    const body = config.mode === 'jsx' ? `{${JSON.stringify(raw)}}` : escapeText(raw, config);
    return `${open}>${body}</${tag}>`;
  }

  const inner = Array.from(element.childNodes)
    .map((child) => renderInline(child, config))
    .join('');
  return `${open}>${inner}</${tag}>`;
}

function resolveTag(element: Element, config: RenderConfig): { tag: string; hrefProp: string } {
  const original = element.tagName.toLowerCase();
  if (original !== 'a') return { tag: original, hrefProp: 'href' };

  const href = element.getAttribute('href');
  if (!href || !config.routePaths.has(routePathOf(href))) {
    return { tag: 'a', hrefProp: 'href' };
  }

  if (config.mode === 'vue') {
    config.usesLink = true;
    return { tag: 'RouterLink', hrefProp: 'to' };
  }
  if (config.mode === 'angular') {
    if (config.linkMode !== 'angular-router') return { tag: 'a', hrefProp: 'href' };
    config.usesLink = true;
    return { tag: 'a', hrefProp: 'routerLink' };
  }
  if (config.linkMode === 'react-router') {
    config.usesLink = true;
    return { tag: 'Link', hrefProp: 'to' };
  }
  if (config.linkMode === 'next-link') {
    config.usesLink = true;
    return { tag: 'Link', hrefProp: 'href' };
  }
  return { tag: 'a', hrefProp: 'href' };
}

function formatAttributes(element: Element, hrefProp: string, config: RenderConfig): string {
  const parts: string[] = [];

  for (const attr of Array.from(element.attributes)) {
    const rawName = attr.name;
    const rawValue = attr.value;

    if (config.mode !== 'jsx') {
      const name = rawName === 'href' && hrefProp !== 'href' ? hrefProp : rawName;
      if (rawValue === '' && BOOLEAN_ATTRS.has(rawName.toLowerCase())) {
        parts.push(name);
      } else {
        parts.push(`${name}="${escapeAttr(rawValue)}"`);
      }
      continue;
    }

    let name: string;
    if (rawName === 'href') name = hrefProp;
    else if (rawName === 'class') name = 'className';
    else if (rawName === 'for') name = 'htmlFor';
    else name = jsxAttrName(rawName);

    if (rawName === 'style') {
      const style = jsxStyle(rawValue);
      if (style) parts.push(`${name}=${style}`);
      continue;
    }

    if (/^on[a-z]+$/.test(rawName)) {
      parts.push(`${jsxAttrName(rawName)}={() => { ${rawValue} }}`);
      continue;
    }

    if (rawValue === '' && BOOLEAN_ATTRS.has(rawName.toLowerCase())) {
      parts.push(name);
      continue;
    }

    parts.push(`${name}="${escapeAttr(rawValue)}"`);
  }

  return parts.join(' ');
}

function jsxAttrName(name: string): string {
  if (name.startsWith('data-') || name.startsWith('aria-')) return name;
  if (ATTR_ALIASES[name]) return ATTR_ALIASES[name];
  if (name.includes(':')) {
    const [prefix, rest = ''] = name.split(':');
    return `${prefix}${rest ? rest[0].toUpperCase() + rest.slice(1) : ''}`;
  }
  if (!name.includes('-')) return name;
  return name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

function jsxStyle(value: string): string {
  const entries: string[] = [];
  for (const declaration of splitDeclarations(value)) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const property = declaration.slice(0, colon).trim();
    const cssValue = declaration.slice(colon + 1).trim();
    if (!property || !cssValue) continue;

    const key = property.startsWith('--') ? JSON.stringify(property) : cssPropertyName(property);
    entries.push(`${key}: ${JSON.stringify(cssValue)}`);
  }

  return entries.length ? `{{ ${entries.join(', ')} }}` : '';
}

function splitDeclarations(style: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote = '';
  let depth = 0;

  for (const char of style) {
    if (quote) {
      current += char;
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') depth += 1;
    else if (char === ')' && depth > 0) depth -= 1;
    if (char === ';' && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }

  if (current.trim()) parts.push(current.trim());
  return parts;
}

function cssPropertyName(property: string): string {
  if (property.startsWith('-ms-')) {
    return `ms${property.slice(4).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()).replace(/^[a-z]/, (c) => c.toUpperCase())}`;
  }
  return property
    .replace(/^-([a-z])/, (_, letter: string) => letter.toUpperCase())
    .replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

function routePathOf(href: string): string {
  return href.split(/[?#]/, 1)[0] ?? '';
}

function escapeText(value: string, _config: RenderConfig): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');
}
