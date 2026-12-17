import type { Editor } from 'grapesjs';
import {
  computedStyleFor,
  targetAppliesToSelection,
  toStyleRecord,
} from '../style-utils';

/**
 * Adapter between the right-pane feature scripts and GrapesJS.
 *
 * The feature scripts were written against a small prototype API
 * (`window.CuboltProto`) that kept its own rule map. This module implements the
 * same surface on top of the real Style Manager:
 *
 *   - reads/writes go to the selected CSS rule (or component) through
 *     `StyleManager.addStyleTargets`
 *   - `replaceSectors` / `replaceWidget` swap stock sectors and properties for
 *     feature-owned ones
 *   - each feature UI is rendered into a persistent host element so delegated
 *     listeners on `.design-panel` keep working across re-renders
 */

export const FEATURE_TYPE = 'cubolt-feature';

type StyleRule = Record<string, string>;
type RenderFn = () => string;
type Normalizer = (prop: string, rule: StyleRule, value: string) => void;

export interface FeatureSector {
  id: string;
  label: string;
  render: RenderFn;
}

export interface FeatureApi {
  replaceSectors: (ids: string[], sector: FeatureSector) => void;
  replaceWidget: (name: string, render: RenderFn) => void;
  registerNormalizer: (normalize: Normalizer) => void;
  syncRows: () => void;
  getValue: (prop: string, fallback?: string) => string;
  hasValue: (prop: string) => boolean;
  setStyle: (prop: string, value: string, opts?: Record<string, unknown>) => void;
  currentSelector: () => string;
  computedValue: (prop: string) => string;
  elementSize: () => { w: number; h: number } | undefined;
  refresh: () => void;
  toast: (message: string, isError?: boolean) => void;
}

const NUMERIC = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

const isTranslucent = (value: string) => {
  const color = String(value ?? '').trim().toLowerCase();
  if (!color || color === 'transparent' || color === 'none' || color === 'initial') return true;
  const rgba = color.match(/^rgba?\(([^)]+)\)$/);
  if (rgba) {
    const parts = rgba[1].split(/[,/\s]+/).filter(Boolean);
    return parts.length > 3 && Number.parseFloat(parts[3]) < 1;
  }
  return false;
};

const syncSwatch = (swatch: HTMLElement | null, value: string) => {
  if (!swatch) return;
  swatch.style.setProperty('--swatch', value || 'transparent');
  swatch.classList.toggle('is-translucent', isTranslucent(value));
};

const panelRoot = () => document.querySelector<HTMLElement>('.design-panel');

/**
 * Build the API object and attach the editor listeners that keep the feature
 * UIs in step with selection, history and external style writes.
 */
export function createFeatureApi(editor: Editor): FeatureApi {
  const sm = editor.StyleManager as any;
  const renderers = new Map<string, RenderFn>();
  const hosts = new Map<HTMLElement, RenderFn>();
  const normalizers: Normalizer[] = [];

  let applying = false;
  let refreshQueued = false;
  // Styles written from a feature UI must not trigger an immediate re-render of
  // that same UI: doing so would drop focus (and the caret) while typing or
  // dragging. External changes, like a device switch or undo, still render.
  let lastSelfEdit = 0;

  const currentRule = (): StyleRule => {
    const target = sm.getSelected() as { getStyle?: () => unknown } | undefined;
    return target ? toStyleRecord(target.getStyle?.()) : {};
  };

  const hasValue = (prop: string) => {
    const rule = currentRule();
    return Object.prototype.hasOwnProperty.call(rule, prop) && rule[prop] !== '';
  };

  const getValue = (prop: string, fallback = '') => {
    const rule = currentRule();
    return Object.prototype.hasOwnProperty.call(rule, prop) ? (rule[prop] ?? fallback) : fallback;
  };

  const syncRows = () => {
    const panel = panelRoot();
    if (!panel) return;

    panel.querySelectorAll<HTMLElement>('[data-prop-row]').forEach((row) => {
      const props = (row.dataset.propRow || '').split(',').filter(Boolean);
      row.classList.toggle('has-value', props.some((prop) => hasValue(prop)));
    });

    panel.querySelectorAll<HTMLInputElement>('[data-color-text]').forEach((input) => {
      const swatch = input
        .closest('.cubolt-color')
        ?.querySelector<HTMLElement>('.cubolt-color__swatch');
      // An unset property still has a colour: the field carries the inherited
      // value as its placeholder, so preview that instead of "transparent".
      syncSwatch(swatch || null, input.value.trim() || input.placeholder.trim());
    });
  };

  const renderHost = (host: HTMLElement) => {
    const render = hosts.get(host);
    if (!render) return;
    host.innerHTML = render();
  };

  const refresh = () => {
    const panel = panelRoot();
    const scrollTop = panel?.scrollTop ?? 0;

    hosts.forEach((render, host) => {
      if (!host.isConnected) {
        hosts.delete(host);
        return;
      }
      host.innerHTML = render();
    });

    if (panel) panel.scrollTop = scrollTop;
    syncRows();
  };

  const queueRefresh = () => {
    if (refreshQueued) return;
    refreshQueued = true;
    queueMicrotask(() => {
      refreshQueued = false;
      if (!applying) refresh();
    });
  };

  const isEditing = (host: HTMLElement) =>
    Date.now() - lastSelfEdit < 250 ||
    host.contains(document.activeElement) ||
    document.body.classList.contains('is-scrubbing');

  const setStyle = (prop: string, value: string, opts: Record<string, unknown> = {}) => {
    if (!sm.getSelected()) return;

    lastSelfEdit = Date.now();

    const before = currentRule();
    const next: StyleRule = { ...before };

    normalizers.forEach((normalize) => normalize(prop, next, value));
    if (value === '' || value === null || value === undefined) {
      delete next[prop];
    } else {
      next[prop] = String(value);
    }

    const patch: StyleRule = {};
    new Set([...Object.keys(before), ...Object.keys(next)]).forEach((key) => {
      const from = before[key] ?? '';
      const to = next[key] ?? '';
      if (from !== to) patch[key] = to;
    });

    if (!Object.keys(patch).length) {
      syncRows();
      return;
    }

    applying = true;
    try {
      sm.addStyleTargets(patch, opts);
    } finally {
      applying = false;
    }

    syncRows();
  };

  const currentSelector = () => {
    const target = sm.getSelected() as { getSelectorsString?: () => string } | undefined;
    const selectors = target?.getSelectorsString?.();
    if (selectors) return selectors;

    const component = editor.getSelected() as any;
    const tag = component?.get?.('tagName') || 'div';
    return `#${component?.getId?.() || tag}`;
  };

  const computedValue = (prop: string) => {
    if (!targetAppliesToSelection(editor)) return '';
    return computedStyleFor(editor)?.getPropertyValue(prop).trim() || '';
  };

  const elementSize = () => {
    const el = (editor.getSelected() as any)?.getEl?.() as HTMLElement | undefined;
    if (!el) return undefined;
    const rect = el.getBoundingClientRect();
    return { w: rect.width, h: rect.height };
  };

  const renderManager = () => {
    hosts.forEach((_, host) => {
      if (!host.isConnected) hosts.delete(host);
    });
    sm.render();
    queueMicrotask(syncRows);
  };

  const replaceSectors = (ids: string[], sector: FeatureSector) => {
    const all = sm.getSectors({ array: true }) as any[];
    const normalized = (id: string) => id.replace(/_/g, '-');
    const matches = (item: any) =>
      ids.includes(item.getId()) || ids.includes(normalized(item.getId()));

    const first = all.findIndex(matches);
    if (first < 0) return;

    const wasOpen = all.some((item) => matches(item) && item.isOpen());
    const key = `cubolt-feature-${sector.id}`;
    renderers.set(key, sector.render);

    const existing = sm.getSector(`cubolt-${sector.id}`);
    if (existing) sm.sectors.remove(existing);

    all.filter(matches).forEach((item) => sm.sectors.remove(item));

    sm.addSector(
      `cubolt-${sector.id}`,
      {
        name: sector.label,
        open: wasOpen,
        properties: [
          {
            type: FEATURE_TYPE,
            property: key,
            name: sector.label,
            className: 'cubolt-feature-property cubolt-feature-property--sector',
            full: true,
          },
        ],
      },
      { at: Math.min(first, sm.sectors.length) },
    );

    renderManager();
  };

  const replaceWidget = (name: string, render: RenderFn) => {
    const all = sm.getSectors({ array: true }) as any[];
    const sectorIds = name === 'spacing' ? ['dimension'] : ['decorations'];
    const sectorName = name === 'spacing' ? 'Dimension' : 'Decorations';
    const sector = all.find(
      (item) => sectorIds.includes(item.getId()) || item.getName() === sectorName,
    );
    if (!sector) return;

    const key = `cubolt-feature-${name}`;
    renderers.set(key, render);

    const properties = sector.getProperties() as any[];
    const remove = name === 'spacing' ? ['margin', 'padding', key] : ['background-image', key];

    // Spacing takes the place of the removed margin row. Gradient goes after the
    // border row so the order is Background color, Border & radius, Gradient,
    // Box shadow, Background.
    const spacingIndex = properties.findIndex((prop) => prop.get('property') === 'margin');

    properties.forEach((prop) => {
      if (remove.includes(prop.get('property'))) sector.properties.remove(prop);
    });

    let index: number;
    if (name === 'spacing') {
      index = spacingIndex;
    } else {
      const border = (sector.getProperties() as any[]).findIndex(
        (prop) => prop.get('property') === 'border',
      );
      index = border >= 0 ? border + 1 : sector.properties.length;
    }

    if (index < 0) index = sector.properties.length;

    sector.addProperty(
      {
        type: FEATURE_TYPE,
        property: key,
        name: name === 'spacing' ? 'Spacing' : 'Gradient',
        className: `cubolt-feature-property cubolt-feature-property--${name}`,
        full: true,
      },
      { at: Math.max(0, Math.min(index, sector.properties.length)) },
    );

    renderManager();
  };

  const toast = (message: string, isError = false) => {
    window.dispatchEvent(
      new CustomEvent('cubolt:toast', { detail: { message, isError } }),
    );
  };

  const api: FeatureApi = {
    replaceSectors,
    replaceWidget,
    registerNormalizer: (normalize) => {
      if (!normalizers.includes(normalize)) normalizers.push(normalize);
    },
    syncRows,
    getValue,
    hasValue,
    setStyle,
    currentSelector,
    computedValue,
    elementSize,
    refresh,
    toast,
  };

  // One custom property type serves every feature. The property key picks the
  // render function registered by `replaceSectors` / `replaceWidget`.
  sm.addType(FEATURE_TYPE, {
    create({ property }: any) {
      const key = property?.get?.('property') as string;
      const host = document.createElement('div');
      host.className = 'cubolt-feature-host';
      host.dataset.feature = key || '';

      const render = renderers.get(key);
      if (render) {
        hosts.set(host, render);
        host.innerHTML = render();
      }
      return host;
    },
    emit() {},
    update({ createdEl }: { createdEl?: HTMLElement }) {
      if (!createdEl || applying) return;
      // Skip the repaint the property model schedules right after our own
      // edits, so the input keeps focus and the caret stays put.
      if (isEditing(createdEl)) return;
      renderHost(createdEl);
    },
    destroy({ createdEl }: { createdEl?: HTMLElement }) {
      if (createdEl) hosts.delete(createdEl);
    },
  });

  // The property views already repaint on value changes, so only selection and
  // history need a full rebuild (they can change which rows/values are shown).
  const onTarget = () => queueRefresh();
  const onHistory = () => refresh();

  (editor as any).on('style:target', onTarget);
  (editor as any).on('undo', onHistory);
  (editor as any).on('redo', onHistory);

  return api;
}

export { NUMERIC };
