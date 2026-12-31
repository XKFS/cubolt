import type { Editor } from 'grapesjs';
import { createFeatureApi } from './api';
import { bindFeatureInteractions } from './interactions';

const installed = new WeakSet<Editor>();

/**
 * Install the right-pane features on a created editor.
 *
 * The feature scripts are plain IIFEs written against `window.CuboltProto`.
 * They query `.design-panel` and bind delegated listeners at evaluation time,
 * so they can only be imported after the editor (and its panel) exists. The
 * dynamic imports also preserve the prototype load order: shared helpers first,
 * then the gradient model, then the panels.
 */
export async function installRightPaneFeatures(editor: Editor) {
  if (installed.has(editor)) return;
  installed.add(editor);

  const api = createFeatureApi(editor);
  (window as unknown as Record<string, unknown>).CuboltProto = api;

  bindFeatureInteractions(api);

  // Shared helpers must exist before the panels run; the panels themselves are
  // independent, so one failing import should not hide the rest of the editor.
  const loaders = [
    () => import('./shared'),
    () => import('./selector'),
    () => import('./gradient-model'),
    () => import('./layout'),
    () => import('./typography'),
    () => import('./spacing'),
    () => import('./size'),
    () => import('./decoration'),
    () => import('./animation'),
    () => import('./breakpoints'),
  ];

  for (const load of loaders) {
    try {
      await load();
    } catch (error) {
      console.error('[cubolt] could not load a right-pane feature', error);
    }
  }

  api.refresh();
}
