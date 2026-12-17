import type { CssDeclaration, CssRule, Diagnostic, GjsEditor, GjsCssRule, HtmlNode } from './types';

export interface CssUsage {
  classes: Set<string>;
  ids: Set<string>;
  tags: Set<string>;
}

export interface CssFormatOptions {
  indent: string;
  keepUnused: boolean;
}

const FOUR_SIDE_GROUPS: Record<string, [string, string, string, string]> = {
  margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'],
  padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'],
  'border-width': ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'],
  'border-style': ['border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style'],
  'border-color': ['border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color'],
};

const RADIUS_SIDES = [
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
];

const NO_ZERO_UNIT = /^(flex|flex-basis|flex-grow|flex-shrink|grid|grid-template|grid-template-columns|grid-template-rows|--)/;

/** Read every non-nested rule from the editor's CSS composer, in cascade order. */
export function collectCssRules(editor: GjsEditor, diagnostics: Diagnostic[]): CssRule[] {
  const out: CssRule[] = [];
  let order = 0;

  editor.Css.getAll().forEach((rule: GjsCssRule) => {
    if (rule.isNested?.()) return;

    const selectors = readSelectors(rule);
    const rawStyle = rule.getStyle() || {};
    const { declarations, diagnostics: declDiagnostics } = normalizeDeclarations(rawStyle);
    diagnostics.push(...declDiagnostics);

    const atRule = rule.getAtRule?.() || undefined;
    const singleAtRule = rule.get('singleAtRule') || false;

    if (!declarations.length && !singleAtRule) {
      if (selectors.length) {
        diagnostics.push({
          severity: 'info',
          code: 'empty-rule',
          message: `Dropped empty rule ${selectors.join(', ')}.`,
          selector: selectors.join(', '),
        });
      }
      return;
    }

    out.push({ selectors, declarations, atRule, singleAtRule, order: order++ });
  });

  return out;
}

function readSelectors(rule: GjsCssRule): string[] {
  const parts: string[] = [];

  try {
    const base = rule.selectorsToString({ skipAdd: 1 });
    if (base) parts.push(...base.split(','));
  } catch {
    /* selector list unavailable */
  }

  const add = rule.get('selectorsAdd');
  if (add) parts.push(...String(add).split(','));

  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of parts) {
    const selector = part.trim().replace(/\s+/g, ' ');
    if (!selector || seen.has(selector)) continue;
    seen.add(selector);
    result.push(selector);
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Declarations                                                        */
/* ------------------------------------------------------------------ */

export function normalizeDeclarations(input: Record<string, string | number | undefined>): {
  declarations: CssDeclaration[];
  diagnostics: Diagnostic[];
} {
  const diagnostics: Diagnostic[] = [];
  const work = new Map<string, string>();

  for (const [rawProperty, rawValue] of Object.entries(input)) {
    if (rawValue == null) continue;
    const property = rawProperty.trim().toLowerCase();
    const value = String(rawValue).trim();
    if (!property || !value) continue;
    if (property in work && work.get(property) !== value) {
      diagnostics.push({
        severity: 'info',
        code: 'duplicate-declaration',
        message: `Duplicate "${property}" in one rule; later value wins.`,
      });
    }
    work.set(property, value);
  }

  collapseFourSides(work, 'margin', 'margin');
  collapseFourSides(work, 'padding', 'padding');
  collapseFourSides(work, 'border-width', 'border-width');
  collapseFourSides(work, 'border-style', 'border-style');
  collapseFourSides(work, 'border-color', 'border-color');
  collapseRadius(work);
  collapseGap(work);

  const declarations: CssDeclaration[] = [];
  for (const [property, value] of work) {
    declarations.push({ property, value: normalizeValue(property, value) });
  }

  declarations.sort((a, b) => {
    const aCustom = a.property.startsWith('--');
    const bCustom = b.property.startsWith('--');
    if (aCustom !== bCustom) return aCustom ? -1 : 1;
    return a.property.localeCompare(b.property);
  });

  return { declarations, diagnostics };
}

function collapseFourSides(work: Map<string, string>, shorthand: string, _group: string): void {
  const sides = FOUR_SIDE_GROUPS[shorthand];
  if (!sides) return;
  const values = sides.map((side) => work.get(side));
  if (values.some((value) => value == null)) return;

  const [top, right, bottom, left] = values as string[];
  let collapsed: string;
  if (top === right && top === bottom && top === left) {
    collapsed = top;
  } else if (top === bottom && right === left) {
    collapsed = `${top} ${right}`;
  } else if (right === left) {
    collapsed = `${top} ${right} ${bottom}`;
  } else {
    collapsed = `${top} ${right} ${bottom} ${left}`;
  }

  for (const side of sides) work.delete(side);
  work.set(shorthand, collapsed);
}

function collapseRadius(work: Map<string, string>): void {  const values = RADIUS_SIDES.map((side) => work.get(side));
  if (values.some((value) => value == null)) return;

  const [tl, tr, br, bl] = values as string[];
  let collapsed: string;
  if (tl === tr && tl === br && tl === bl) collapsed = tl;
  else if (tl === br && tr === bl) collapsed = `${tl} ${tr}`;
  else if (tr === bl) collapsed = `${tl} ${tr} ${br}`;
  else collapsed = `${tl} ${tr} ${br} ${bl}`;

  for (const side of RADIUS_SIDES) work.delete(side);
  work.set('border-radius', collapsed);
}

/** GrapesJS splits `gap` into row/column; join them again. */
function collapseGap(work: Map<string, string>): void {
  const row = work.get('row-gap');
  const column = work.get('column-gap');
  if (row == null || column == null) return;

  work.delete('row-gap');
  work.delete('column-gap');
  work.set('gap', row === column ? row : `${row} ${column}`);
}

function normalizeValue(property: string, value: string): string {
  if (value.includes('var(') || value.includes('calc(') || value.includes('url(')) {
    return value.replace(/\s+/g, ' ').trim();
  }

  let result = value.replace(/\s+/g, ' ').trim();

  if (!NO_ZERO_UNIT.test(property)) {
    result = result.replace(/(^|\s)(-?0)(px|em|rem|%|vh|vw|vmin|vmax|pt|pc|in|cm|mm|ex|ch)(?=$|\s)/g, '$1$2');
  }

  result = result.replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g, (_, hex: string) => {
    const lower = hex.toLowerCase();
    if (lower.length === 6 && lower[0] === lower[1] && lower[2] === lower[3] && lower[4] === lower[5]) {
      return `#${lower[0]}${lower[2]}${lower[4]}`;
    }
    return `#${lower}`;
  });

  result = result.replace(
    /rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0?(?:\.\d+)?|1(?:\.0+)?)\s*)?\)/g,
    (match, r: string, g: string, b: string, a?: string) => {
      if (a != null && Number(a) < 1) return match;
      const toHex = (n: string) => clamp01(Number(n)).toString(16).padStart(2, '0');
      const hex = `${toHex(r)}${toHex(g)}${toHex(b)}`;
      if (hex[0] === hex[1] && hex[2] === hex[3] && hex[4] === hex[5]) {
        return `#${hex[0]}${hex[2]}${hex[4]}`;
      }
      return `#${hex}`;
    },
  );

  return result;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/* ------------------------------------------------------------------ */
/* Usage analysis                                                      */
/* ------------------------------------------------------------------ */

export function collectUsage(nodes: HtmlNode[]): CssUsage {
  const usage: CssUsage = { classes: new Set(), ids: new Set(), tags: new Set() };

  const walk = (list: HtmlNode[]) => {
    for (const node of list) {
      if (node.kind !== 'element') continue;
      usage.tags.add(node.tag);
      const classes = node.attrs.class;
      if (typeof classes === 'string') {
        for (const cls of classes.split(/\s+/)) if (cls) usage.classes.add(cls);
      }
      const id = node.attrs.id;
      if (typeof id === 'string') usage.ids.add(id);
      walk(node.children);
    }
  };

  walk(nodes);
  return usage;
}

function selectorIsUsed(selector: string, usage: CssUsage): boolean {
  const classes = selector.match(/\.([a-zA-Z_][\w-]*)/g) || [];
  const ids = selector.match(/#([a-zA-Z_][\w-]*)/g) || [];

  if (classes.length || ids.length) {
    return (
      classes.some((cls) => usage.classes.has(cls.slice(1))) || ids.some((id) => usage.ids.has(id.slice(1)))
    );
  }

  const tag = selector.match(/^([a-zA-Z][\w-]*)/);
  if (tag) return usage.tags.has(tag[1].toLowerCase());
  return true;
}

/* ------------------------------------------------------------------ */
/* Serialisation                                                       */
/* ------------------------------------------------------------------ */

export function serializeCss(
  rules: CssRule[],
  opts: CssFormatOptions,
  usage?: CssUsage,
): { css: string; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const base: string[] = [];
  const atRuleGroups = new Map<string, string[]>();
  const atRuleOrder: string[] = [];

  for (const rule of rules) {
    if (rule.singleAtRule && rule.atRule) {
      base.push(formatSingleAtRule(rule, opts));
      continue;
    }

    const used = !usage || opts.keepUnused || rule.selectors.some((selector) => selectorIsUsed(selector, usage));
    if (!used) {
      diagnostics.push({
        severity: 'info',
        code: 'unused-class',
        message: `Rule ${rule.selectors.join(', ')} matches nothing in the document.`,
        selector: rule.selectors.join(', '),
      });
      continue;
    }

    if (!rule.declarations.length) continue;

    if (rule.selectors.some((selector) => selector.trim().startsWith('#'))) {
      diagnostics.push({
        severity: 'info',
        code: 'id-selector',
        message: 'ID selectors are harder to reuse; prefer classes.',
        selector: rule.selectors.join(', '),
      });
    }

    if (rule.atRule) {
      if (!atRuleGroups.has(rule.atRule)) {
        atRuleGroups.set(rule.atRule, []);
        atRuleOrder.push(rule.atRule);
      }
      atRuleGroups.get(rule.atRule)!.push(formatRule(rule, opts, 1));
    } else {
      base.push(formatRule(rule, opts, 0));
    }
  }

  const blocks = [...base];
  for (const atRule of atRuleOrder) {
    const inner = atRuleGroups.get(atRule)!;
    if (!inner.length) continue;
    blocks.push(`${atRule} {\n${inner.join('\n\n')}\n}`);
  }

  return { css: blocks.join('\n\n') + (blocks.length ? '\n' : ''), diagnostics };
}

function formatRule(rule: CssRule, opts: CssFormatOptions, depth: number): string {
  const pad = opts.indent.repeat(depth);
  const innerPad = opts.indent.repeat(depth + 1);
  const selector =
    rule.selectors.length === 1
      ? `${pad}${rule.selectors[0]} {`
      : `${rule.selectors.map((sel) => `${pad}${sel},`).join('\n').replace(/,$/, ' {')}`;

  const body = rule.declarations.map((decl) => `${innerPad}${decl.property}: ${decl.value};`).join('\n');
  return `${selector}\n${body}\n${pad}}`;
}

function formatSingleAtRule(rule: CssRule, opts: CssFormatOptions): string {
  const innerPad = opts.indent;
  const body = rule.declarations.map((decl) => `${innerPad}${decl.property}: ${decl.value};`).join('\n');
  return `${rule.atRule} {\n${body}\n}`;
}
