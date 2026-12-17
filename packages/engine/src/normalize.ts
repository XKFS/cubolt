import { suggestClassName } from './naming';

export interface NormalizedSource {
  html: string;
  css: string;
  migrated: number;
}

/**
 * Move authored inline styles onto generated classes before the document is
 * handed to GrapesJS.
 *
 * With `avoidInlineStyle: true` (required for clean output) GrapesJS rewrites
 * `style="color:red"` into a rule targeting the component's generated id
 * (`#igi1 { color: red }`). That keeps the page rendering, but it produces
 * exactly the kind of id-based, non-reusable CSS the exporter promises not to
 * emit.
 *
 * Converting to a class up front keeps the promise: inline styles typed in the
 * code panel survive, but they survive as normal class rules.
 */
export function normalizeInlineStyles(html: string, css: string): NormalizedSource {
  if (!/style\s*=/i.test(html)) return { html, css, migrated: 0 };

  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const body = doc.body;

  const taken = new Set<string>();
  body.querySelectorAll('[class]').forEach((el) => {
    el.classList.forEach((name) => taken.add(name));
  });

  const extraRules: string[] = [];

  body.querySelectorAll('[style]').forEach((el) => {
    const raw = el.getAttribute('style') || '';
    const declarations = raw
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean);

    el.removeAttribute('style');
    if (!declarations.length) return;

    const tag = el.tagName.toLowerCase();
    const className = suggestClassName(
      { name: el.getAttribute('data-name') || undefined, tagName: tag },
      taken,
    );
    taken.add(className);
    el.classList.add(className);
    extraRules.push(`.${className} { ${declarations.join('; ')}; }`);
  });

  if (!extraRules.length) return { html, css, migrated: 0 };

  const merged = [css.trim(), ...extraRules].filter(Boolean).join('\n');
  return { html: body.innerHTML, css: merged, migrated: extraRules.length };
}
