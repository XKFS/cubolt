import { useEffect, useRef, useState } from 'react';
import type { Editor } from 'grapesjs';
import { createEditor } from './create-editor';

/**
 * Owns the GrapesJS instance and the DOM nodes its managers render into.
 *
 * The mount nodes are created once and never conditionally unmounted: GrapesJS
 * appends its own DOM into them, so React must not re-create them when the user
 * switches tabs. Panels are shown and hidden with CSS instead.
 */
export function useEditor() {
  const canvasHost = useRef<HTMLDivElement>(null);
  const blocksHost = useRef<HTMLDivElement>(null);
  const layersHost = useRef<HTMLDivElement>(null);
  const stylesHost = useRef<HTMLDivElement>(null);
  const traitsHost = useRef<HTMLDivElement>(null);
  const selectorsHost = useRef<HTMLDivElement>(null);

  const [editor, setEditor] = useState<Editor | null>(null);

  useEffect(() => {
    if (
      !canvasHost.current ||
      !blocksHost.current ||
      !layersHost.current ||
      !stylesHost.current ||
      !traitsHost.current ||
      !selectorsHost.current
    ) {
      return;
    }

    const instance = createEditor(canvasHost.current, {
      blocks: blocksHost.current,
      layers: layersHost.current,
      styles: stylesHost.current,
      traits: traitsHost.current,
      selectors: selectorsHost.current,
    });

    setEditor(instance);

    return () => {
      instance.destroy();
      setEditor(null);
    };
  }, []);

  return {
    editor,
    canvasHost,
    blocksHost,
    layersHost,
    stylesHost,
    traitsHost,
    selectorsHost,
  };
}
