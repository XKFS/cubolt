import { suggestClassName } from '@cubolt/engine';

/**
 * Naming policy for class-first styling.
 *
 * GrapesJS with `avoidInlineStyle: true` writes style changes into a rule that
 * targets the component's generated id (`#id-123 { ... }`). That is valid CSS
 * but it is not reusable, and our output policy forbids generated id styling.
 *
 * The engine patch in `vendor/grapesjs` asks the host for a class name the
 * first time a component is styled, then writes the declarations to that class
 * rule. Both the component API and the Style Manager (including the rule that
 * is created just by selecting a component) go through this resolver.
 */
export function createComponentClassName(): (component: any) => string {
  return (component) => {
    const em = component.em;
    const taken = new Set<string>();

    em?.Selectors?.getAll().forEach((selector: any) => {
      selector?.isClass?.() && taken.add(selector.getName());
    });

    return suggestClassName(
      {
        name: component.get('name'),
        tagName: component.get('tagName'),
        type: component.get('type'),
      },
      taken,
    );
  };
}
