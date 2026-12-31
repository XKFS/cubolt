// @ts-nocheck
/*
 * Feature: Breakpoints section.
 *
 * Compares the selected rule's declarations across the editor devices
 * (Desktop, Tablet 820, Mobile 390) and marks each cell as:
 *   v-set  declared at the base size
 *   v-ovr  overridden on this breakpoint
 *   v-inh  inherited from a larger breakpoint
 *
 * Overrides can be reset per breakpoint without touching the base styles.
 */
(() => {
  const api = window.CuboltProto;
  const shared = window.CuboltShared;
  if (!api || !api.addSector || !api.getEditor || !shared) return;

  const panel = document.querySelector('.design-panel');
  const { esc } = shared;

  const icon = (body, cls = 'dec-icon') =>
    `<svg class="${cls}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  const CHEVRON = icon('<path d="M6 4l4 4-4 4"/>');
  const REFRESH = icon('<path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3"/>');

  let open = true;

  const getDevices = (editor) => {
    let models = [];
    try {
      models = editor.Devices?.getDevices?.() || [];
      if (models.models) models = models.models;
    } catch {
      models = [];
    }
    const devices = models.map((device) => ({
      model: device,
      id: device.id || device.get?.('id') || device.get?.('name') || '',
      name: device.getName?.() || device.get?.('name') || device.get?.('id') || 'Device',
      widthMedia: device.getWidthMedia?.() || '',
    }));
    if (!devices.length) {
      devices.push({ model: null, id: 'desktop', name: 'Desktop', widthMedia: '' });
    }
    return devices;
  };

  const selectorKey = (rule) => {
    if (!rule?.getSelectors) return '';
    const selectors = rule.getSelectors();
    const models = selectors?.models || (Array.isArray(selectors) ? selectors : []);
    return models
      .map((selector) => selector.getFullName?.() || selector.get?.('name') || '')
      .filter(Boolean)
      .sort()
      .join(',');
  };

  const deviceForRule = (rule, devices) => {
    const atRuleType = rule.get?.('atRuleType') || '';
    const mediaText = rule.get?.('mediaText') || '';
    if (atRuleType !== 'media' || !mediaText) {
      return devices.find((device) => !device.widthMedia) || devices[0] || null;
    }
    const found = devices.find(
      (device) => device.widthMedia && mediaText.replace(/\s+/g, '').includes(device.widthMedia.replace(/\s+/g, '')),
    );
    if (found) return found;
    try {
      const viaEditor = rule.getDevice?.();
      if (viaEditor) {
        const id = viaEditor.id || viaEditor.get?.('id') || viaEditor.get?.('name');
        const match = devices.find((device) => device.id === id);
        if (match) return match;
      }
    } catch {
      // ignore
    }
    return null;
  };

  const getState = (editor) => {
    const devices = getDevices(editor);
    const sm = editor.StyleManager;
    const target = sm?.getSelected?.();
    if (!target || !target.getStyle) {
      return { devices, target: null, baseStyles: {}, perDevice: new Map(), properties: [], state: '' };
    }

    const state = target.get?.('state') || '';
    const key = selectorKey(target);
    const css = editor.Css;
    const rules = css?.getAll?.() || [];
    const perDevice = new Map();
    const baseStyles = {};

    if (!key) {
      // Component-level inline styles behave as base styles for every device.
      Object.assign(baseStyles, target.getStyle?.() || {});
      return {
        devices,
        target,
        baseStyles,
        perDevice,
        properties: Object.keys(baseStyles),
        state,
        inline: true,
      };
    }

    rules.forEach((rule) => {
      if (rule.get?.('atRuleType') && rule.get('atRuleType') !== 'media') return;
      if ((rule.get?.('state') || '') !== state) return;
      if (selectorKey(rule) !== key) return;
      const device = deviceForRule(rule, devices);
      if (!device) return;
      const style = rule.getStyle?.() || {};
      const keys = Object.keys(style).filter((prop) => style[prop] !== '' && style[prop] != null);
      if (!keys.length) return;
      const bucket = perDevice.get(device.id) || { style: {}, rules: [] };
      keys.forEach((prop) => {
        bucket.style[prop] = style[prop];
      });
      bucket.rules.push(rule);
      perDevice.set(device.id, bucket);
    });

    const baseDevice = devices.find((device) => !device.widthMedia) || devices[0];
    if (baseDevice && perDevice.has(baseDevice.id)) {
      Object.assign(baseStyles, perDevice.get(baseDevice.id).style);
    }

    const properties = [];
    const seen = new Set();
    const addKeys = (source) => {
      Object.keys(source).forEach((prop) => {
        if (seen.has(prop)) return;
        seen.add(prop);
        properties.push(prop);
      });
    };
    addKeys(baseStyles);
    devices.forEach((device) => {
      const bucket = perDevice.get(device.id);
      if (bucket) addKeys(bucket.style);
    });

    return { devices, target, baseStyles, perDevice, properties, state, inline: false };
  };

  const cellFor = (state, device, index, prop) => {
    const baseDevice = state.devices.find((item) => !item.widthMedia) || state.devices[0];
    if (device.id === baseDevice?.id || !device.widthMedia) {
      const value = state.baseStyles[prop];
      if (value !== undefined && value !== '') {
        return { value, cls: 'v-set' };
      }
      return { value: '', cls: 'is-empty' };
    }
    const bucket = state.perDevice.get(device.id);
    const own = bucket?.style?.[prop];
    if (own !== undefined && own !== '') {
      return { value: own, cls: 'v-ovr' };
    }
    for (let i = index - 1; i >= 0; i -= 1) {
      const previous = state.devices[i];
      const inherited =
        previous.id === baseDevice?.id
          ? state.baseStyles[prop]
          : state.perDevice.get(previous.id)?.style?.[prop];
      if (inherited !== undefined && inherited !== '') {
        return { value: inherited, cls: 'v-inh' };
      }
    }
    return { value: '', cls: 'is-empty' };
  };

  const renderContent = (state) => {
    if (!state.target) {
      return '<p class="cb-hint">Select an element to compare styles across breakpoints.</p>';
    }

    const headers = state.devices
      .map((device) => `<th>${esc(device.name)}</th>`)
      .join('');
    const rows = state.properties
      .map(
        (prop) =>
          `<tr><td class="bp-prop">${esc(prop)}</td>${state.devices
            .map((device, index) => {
              const cell = cellFor(state, device, index, prop);
              return `<td class="${cell.cls}" title="${esc(cell.value)}">${
                cell.value ? esc(cell.value) : '—'
              }</td>`;
            })
            .join('')}</tr>`,
      )
      .join('');

    const baseDevice = state.devices.find((device) => !device.widthMedia) || state.devices[0];
    const resets = state.devices
      .filter((device) => device !== baseDevice)
      .map((device) => {
        const bucket = state.perDevice.get(device.id);
        const count = bucket ? Object.keys(bucket.style).length : 0;
        return `<button type="button" class="cb-btn cb-btn--sm" data-bp-reset="${esc(device.id)}"${
          count ? '' : ' disabled'
        } title="Reset ${esc(device.name)} overrides">Reset ${esc(device.name)}${
          count ? ` (${count})` : ''
        }</button>`;
      })
      .join('');

    const table = rows
      ? `<table class="cb-table cb-cmp">
          <thead><tr><th>Property</th>${headers}</tr></thead>
          <tbody>${rows}</tbody>
        </table>`
      : `<p class="cb-hint">No declarations on this breakpoint set yet. Edit a property above to compare responsive values.</p>`;

    return `${table}
      <div class="dec-cmp-foot">
        <span class="cb-hint"><b>Bold</b> = declared · <i>italic</i> = inherited from a larger size</span>
        <span class="cb-push"></span>
        ${resets}
      </div>`;
  };

  const renderBreakpoints = () => {
    const state = getState(api.getEditor());
    return `<div class="cubolt-breakpoints dec">
      <section class="cb-group dec-group--root${open ? ' is-open' : ''}">
        <div class="cb-group__head">
          <button type="button" class="cb-group__toggle" data-bp-group aria-expanded="${open}">${CHEVRON}Breakpoints</button>
          <div class="cb-group__tools">
            <button type="button" class="cb-iconbtn" data-bp-refresh title="Refresh breakpoints" aria-label="Refresh breakpoints">${REFRESH}</button>
          </div>
        </div>
        <div class="cb-group__body">${open ? renderContent(state) : ''}</div>
      </section>
    </div>`;
  };

  api.addSector({ id: 'breakpoints', label: 'Breakpoints', render: renderBreakpoints }, { after: 'animation', open: true });

  const handleClick = (event) => {
    if (!event.target?.closest) return;

    const groupToggle = event.target.closest('[data-bp-group]');
    if (groupToggle) {
      open = !open;
      api.refresh();
      return;
    }

    const refreshBtn = event.target.closest('[data-bp-refresh]');
    if (refreshBtn) {
      api.refresh();
      return;
    }

    const reset = event.target.closest('[data-bp-reset]');
    if (reset) {
      const deviceId = reset.dataset.bpReset;
      const editor = api.getEditor();
      const state = getState(editor);
      if (state.inline || !state.target) return;
      const bucket = state.perDevice.get(deviceId);
      if (bucket?.rules?.length) {
        editor.Css.remove(bucket.rules);
      }
      api.refresh();
    }
  };

  panel?.addEventListener('click', handleClick);
})();

export {};
