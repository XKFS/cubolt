import { transformAsync } from '@babel/core';
import type { PluginItem, PluginObject } from '@babel/core';
import type { Plugin } from 'vite';

/**
 * GrapesJS is written in TypeScript with native `class` syntax, but its runtime
 * is Backbone 1.4 (ES5). Backbone's `Model.extend()` implements inheritance by
 * calling `Parent.apply(this)`, which throws when the parent is a native ES
 * class: "Class constructor Collection cannot be invoked without 'new'".
 *
 * Upstream solves this by running the source through Babel (`grapesjs-cli`).
 * We do the same, scoped to the vendored source only, so that we can consume
 * GrapesJS from source with HMR instead of a prebuilt dist bundle.
 *
 * Only class syntax is downleveled. Everything else stays modern so the
 * transform stays fast and the bundle stays small.
 */
const GJS_MARKER = 'vendor/grapesjs/packages/core/src';

/**
 * TypeScript with `useDefineForClassFields: false` (the upstream tsconfig,
 * target ES5) emits nothing for a field declaration without an initializer:
 *
 *   class A { module!: Foo; }   // emitted: class A {}
 *
 * Babel always emits `module = void 0`, and because field initializers run
 * after `super()`, that overwrites values assigned by Backbone's
 * `preinitialize()` hook. Dropping uninitialized fields restores the exact
 * upstream semantics:
 *
 *   class ModuleCollection extends Collection {
 *     module!: ModuleExt<TModel>;   // must not reset `this.module`
 *   }
 *
 * Fields *with* initializers are left alone; Babel moves those after `super()`,
 * which is what native class semantics would do anyway.
 */
function dropTypeOnlyClassFields(): PluginObject {
  // Babel 8's traverse no longer exposes class-field nodes as visitor keys, so
  // walk the AST directly. This runs in `Program` before any preset transform.
  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node.type === 'ClassBody' && Array.isArray(node.body)) {
      node.body = node.body.filter((el: any) => !(el.type === 'ClassProperty' && el.value == null));
    }
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end') continue;
      walk(node[key]);
    }
  };

  return {
    name: 'cubolt:drop-type-only-class-fields',
    visitor: {
      Program(path: any) {
        walk(path.node);
      },
    },
  };
}

export function grapesjsBabel(): Plugin {
  return {
    name: 'cubolt:grapesjs-babel',
    enforce: 'pre',
    async transform(code, id) {
      const cleanId = id.split('?')[0].replace(/\\/g, '/');
      if (!cleanId.includes(GJS_MARKER)) return null;
      if (!/\.(ts|tsx|js|mjs)$/.test(cleanId)) return null;

      const result = await transformAsync(code, {
        filename: cleanId,
        babelrc: false,
        configFile: false,
        sourceMaps: true,
        sourceType: 'module',
        plugins: [dropTypeOnlyClassFields() as unknown as PluginItem],
        presets: [
          [
            '@babel/preset-env',
            {
              targets: { ie: '11' },
              modules: false,
              // Class syntax is the only thing Backbone needs downleveled.
              include: ['@babel/plugin-transform-classes', '@babel/plugin-transform-class-properties'],
            },
          ],
          '@babel/preset-typescript',
        ],
      });

      if (!result?.code) return null;
      return { code: result.code, map: (result.map ?? null) as any };
    },
  };
}
