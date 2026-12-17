import type { Editor } from 'grapesjs';

export type StyleRecord = Record<string, string>;

/** Styles can arrive as arrays or numbers depending on the target; flatten them. */
export function toStyleRecord(style: unknown): StyleRecord {
  const result: StyleRecord = {};

  if (!style || typeof style !== 'object') return result;

  Object.entries(style as Record<string, unknown>).forEach(([key, value]) => {
    if (typeof value === 'string') {
      result[key] = value;
    } else if (Array.isArray(value)) {
      result[key] = value.join(' ');
    } else if (value != null) {
      result[key] = String(value);
    }
  });

  return result;
}

export function selectedStyle(editor: Editor): StyleRecord {
  const target = editor.StyleManager.getSelected();
  return target ? toStyleRecord(target.getStyle()) : {};
}

export function computedStyleFor(editor: Editor): CSSStyleDeclaration | null {
  const component = editor.getSelected();
  const el = component?.getEl?.();
  if (!el) return null;

  const view = el.ownerDocument?.defaultView;
  return view ? view.getComputedStyle(el) : null;
}

/**
 * True when the Style Manager target is the rule that actually styles the
 * selected component. When a rule is edited from the selector manager directly,
 * the component's computed style would describe a different element, so it
 * must not be used as a fallback.
 */
export function targetAppliesToSelection(editor: Editor): boolean {
  const target = editor.StyleManager.getSelected() as
    | { getSelectorsString?: () => string }
    | undefined;
  const el = editor.getSelected()?.getEl?.();
  if (!target || !el) return false;

  const selectors = target.getSelectorsString?.();
  if (!selectors) return true;

  try {
    return el.matches(selectors);
  } catch {
    return false;
  }
}

export function splitUnit(value: string): { number: string; unit: string } {
  const match = /^(-?(?:\d+\.?\d*|\.\d+))([a-z%]*)$/i.exec(value.trim());

  if (!match) return { number: value.trim(), unit: '' };
  return { number: match[1], unit: match[2] };
}

/**
 * Resolve a colour that references a CSS custom property (or `currentColor`)
 * to the value the canvas actually renders.
 *
 * Preview swatches live in the editor document, where page tokens are not
 * defined, so `var(--brand)` paints nothing. Only the preview is resolved; the
 * stored declaration stays as authored, which keeps design tokens editable.
 */
export function displayColor(editor: Editor, property: string, value: string): string {
  if (!value || !/(?:var\(|currentcolor)/i.test(value)) return value;
  if (!targetAppliesToSelection(editor)) return value;

  const computed = computedStyleFor(editor)?.getPropertyValue(property).trim();
  return computed || value;
}
