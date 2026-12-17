import grapesjs from 'grapesjs';
import type { Editor } from 'grapesjs';
import { normalizeInlineStyles } from '@cubolt/engine';
import { SITE_BLOCKS, STARTER_CSS, STARTER_HTML } from './blocks';
import { borderBoxControls } from './border-box';
import { createComponentClassName } from './class-first';
import { ColorPickerPopup } from './color-picker';
import { installRightPaneFeatures } from './features';
import { ensurePageMeta } from '../pages/page-model';

export interface ManagerMounts {
  blocks: HTMLElement;
  layers: HTMLElement;
  styles: HTMLElement;
  traits: HTMLElement;
  selectors: HTMLElement;
}

/**
 * Imported pages routinely switch text interaction off (`pointer-events: none`,
 * `user-select: none`) and cover their copy with absolutely positioned links or
 * images. GrapesJS places the caret with `caretRangeFromPoint`, so with those
 * declarations in place a double-click lands in an invisible overlay instead of
 * the word under the pointer, and the caret jumps to the start of it.
 *
 * Canvas-only CSS re-enables hit-testing and native selection for text, while
 * empty links (full-tile overlays) stop stealing the double-click. GrapesJS
 * drag/resize suppression keeps working because it re-disables selection and
 * pointer events on its own helper classes.
 */
const CANVAS_TEXT_INTERACTION_CSS = `
h1, h2, h3, h4, h5, h6, p, span, li, blockquote, figcaption,
td, th, dt, dd, pre, label, a:not(:empty),
[data-gjs-type="text"] {
  pointer-events: auto !important;
  user-select: text !important;
  -webkit-user-select: text !important;
}
a:empty {
  pointer-events: none !important;
}
.gjs-no-select, .gjs-no-select * {
  user-select: none !important;
  -webkit-user-select: none !important;
}
.gjs-freezed, .gjs-freezed *,
.gjs-no-pointer, .gjs-no-pointer * {
  pointer-events: none !important;
}
`;

export function createEditor(container: HTMLElement, mounts: ManagerMounts): Editor {
  const source = normalizeInlineStyles(STARTER_HTML, STARTER_CSS);

  const editor = grapesjs.init({
    container,
    height: '100%',
    width: 'auto',
    fromElement: false,
    storageManager: false,
    noticeOnUnload: false,
    telemetry: false,
    showOffsets: true,
    showOffsetsSelected: true,
    plugins: [borderBoxControls],
    canvasCss: CANVAS_TEXT_INTERACTION_CSS,
    // Clean output is class-based. See editor/class-first.ts for the naming
    // policy that makes this safe when a component has no class yet.
    avoidInlineStyle: true,
    componentClassName: createComponentClassName(),
    panels: { defaults: [] },
    blockManager: {
      appendTo: mounts.blocks,
      blocks: SITE_BLOCKS,
    },
    layerManager: { appendTo: mounts.layers },
    // Cubolt replaces the built-in Spectrum popup with the studio colour picker.
    colorPicker: { external: ColorPickerPopup },
    styleManager: { appendTo: mounts.styles },
    selectorManager: { appendTo: mounts.selectors },
    traitManager: { appendTo: mounts.traits },
    deviceManager: {
      devices: [
        { id: 'desktop', name: 'Desktop', width: '' },
        { id: 'tablet', name: 'Tablet', width: '820px' },
        { id: 'mobile', name: 'Mobile', width: '390px' },
      ],
    },
    components: source.html,
    style: source.css,
  });

  // Give the starter page its site path before the project snapshot is taken,
  // so the first save already carries page metadata.
  ensurePageMeta(editor as any);

  // The prototype's Layout / Typography / Spacing / Gradient panels are loaded
  // after init so they can bind to the real `.design-panel` host.
  void installRightPaneFeatures(editor);

  // Dev-only handle for automated tests and manual console inspection. This is
  // stripped from production builds by Vite's constant folding.
  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__cubolt = { editor };
  }

  return editor;
}
