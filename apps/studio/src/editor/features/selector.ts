// @ts-nocheck
/*
 * Feature: Selector state / pseudo / breakpoint controls.
 *
 * The stock GrapesJS Selector card only offers three states (hover, active,
 * nth-of-type) in a bare <select>. This feature renders the kit's state tabs,
 * pseudo-element tabs, device breakpoints, element readout and note into the
 * selector card's host. Classes and the active selector chips stay handled by
 * the stock Selector Manager.
 *
 * Pseudo-elements are composed into the rule state because GrapesJS appends
 * the state as `:${state}` when serialising a rule:
 *   hover + none    -> state "hover"      -> ".hero:hover"
 *   none + ::before -> state ":before"    -> ".hero::before"
 *   hover + ::before-> state "hover::before" -> ".hero:hover::before"
 */
(() => {
  const api = window.CuboltProto;
  const shared = window.CuboltShared;
  if (!api || !api.getEditor || !shared) return;

  const panel = document.querySelector('.design-panel');
  const host = panel?.querySelector('[data-selector-state-host]');
  if (!panel || !host) return;

  const { esc } = shared;
  const editor = api.getEditor();

  const STATES = [
    { value: '', label: 'Default' },
    { value: 'hover', label: 'Hover' },
    { value: 'focus', label: 'Focus' },
    { value: 'active', label: 'Active' },
    { value: 'visited', label: 'Visited' },
    { value: 'focus-visible', label: 'Focus-visible' },
    { value: 'disabled', label: 'Disabled' },
    { value: 'checked', label: 'Checked' },
    { value: 'nth-of-type(2n)', label: 'Even/Odd' },
  ];

  const PSEUDOS = ['::before', '::after', '::marker', '::placeholder'];

  const DEVICE_ICONS = {
    desktop: '<rect x="1.5" y="2.5" width="13" height="8.5" rx="1.2"/><path d="M5.5 13.5h5M8 11v2.5"/>',
    tablet: '<rect x="3" y="1.5" width="10" height="13" rx="1.5"/><path d="M7 12.5h2"/>',
    mobile: '<rect x="4.5" y="1.5" width="7" height="13" rx="1.5"/><path d="M7.3 12.5h1.4"/>',
  };

  const icon = (body, cls = 'sel-icon') =>
    `<svg class="${cls}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  const getDevices = () => {
    let models = [];
    try {
      models = editor.Devices?.getDevices?.() || [];
      if (models.models) models = models.models;
    } catch {
      models = [];
    }
    const devices = models
      .map((device) => ({
        id: device.id || device.get?.('id') || device.get?.('name') || '',
        name: device.getName?.() || device.get?.('name') || device.get?.('id') || 'Device',
      }))
      .filter((device) => device.id);
    if (devices.length) return devices;
    return [
      { id: 'desktop', name: 'Desktop' },
      { id: 'tablet', name: 'Tablet' },
      { id: 'mobile', name: 'Mobile' },
    ];
  };

  const currentDeviceId = () => {
    try {
      const selected = editor.Devices?.getSelected?.();
      const id =
        selected?.id ||
        selected?.get?.('id') ||
        selected?.get?.('name') ||
        '';
      if (id) return String(id);
    } catch {
      // fall through to the editor state
    }
    try {
      return String(editor.getDevice?.() || 'desktop');
    } catch {
      return 'desktop';
    }
  };

  const rawState = () => {
    try {
      return String(editor.Selectors?.getState?.() || '');
    } catch {
      return '';
    }
  };

  const parseState = (raw) => {
    let stateName = String(raw || '');
    let pseudo = '';
    for (const token of PSEUDOS) {
      if (stateName.endsWith(token)) {
        pseudo = token;
        stateName = stateName.slice(0, -token.length);
        break;
      }
      // State alone uses a single leading colon in the state value so the
      // serialiser's own `:` produces `::before`.
      const single = token.slice(1);
      if (stateName.endsWith(single)) {
        pseudo = token;
        stateName = stateName.slice(0, -single.length);
        break;
      }
    }
    return { stateName, pseudo };
  };

  const composeState = (stateName, pseudo) => {
    if (!pseudo) return stateName;
    return stateName ? `${stateName}${pseudo}` : pseudo.slice(1);
  };

  const setState = (raw) => {
    try {
      editor.Selectors?.setState?.(raw);
    } catch {
      editor.set?.('state', raw);
    }
    render();
  };

  const elementLabel = () => {
    try {
      const component = editor.getSelected?.();
      if (!component) return '';
      const tag = component.get?.('tagName') || 'div';
      const id = component.getId?.();
      return id ? `${tag}#${id}` : String(tag);
    } catch {
      return '';
    }
  };

  const targetInfo = (stateName, pseudo) => {
    let target;
    try {
      target = editor.StyleManager?.getSelected?.();
    } catch {
      target = undefined;
    }
    const element = elementLabel();
    const label = element || 'element';
    const suffixState = composeState(stateName, pseudo);
    const selector =
      target?.selectorsToString?.() ||
      target?.getSelectorsString?.() ||
      (element ? `${label}${suffixState ? `:${suffixState}` : ''}` : '');
    const style = target?.getStyle?.() || {};
    const count = Object.keys(style).filter(
      (key) => style[key] !== '' && style[key] !== null && style[key] !== undefined,
    ).length;
    const content = style.content == null ? '' : String(style.content);
    return { target, element, selector: selector || '', count, content };
  };

  const tab = (attrs, label, active) =>
    `<button type="button" role="tab" class="cb-tab cb-tab--sm" ${attrs} aria-selected="${active}">${esc(label)}</button>`;

  const markup = () => {
    const devices = getDevices();
    const deviceId = currentDeviceId();
    const device = devices.find((item) => item.id === deviceId) || devices[0];
    const { stateName, pseudo } = parseState(rawState());
    const info = targetInfo(stateName, pseudo);

    const elementRow = `<div class="cb-row cb-row--stack">
      <span class="cb-label">Element</span>
      <div class="cb-stack">
        <div class="cb-field">
          <input class="cb-input cb-input--mono" data-selector-element value="${esc(
            info.element,
          )}" placeholder="Select an element" readonly spellcheck="false" aria-label="Selected element" />
        </div>
      </div>
    </div>`;

    const stateRow = `<div class="cb-row cb-row--stack">
      <span class="cb-label">State</span>
      <div class="cb-stack">
        <div class="cb-tabs cb-tabs--wrap" role="tablist" aria-label="Element state">${STATES.map((item) =>
          tab(
            `data-selector-state="${esc(item.value)}"`,
            item.label,
            item.value === stateName,
          ),
        ).join('')}</div>
      </div>
    </div>`;

    const pseudoRow = `<div class="cb-row cb-row--stack">
      <span class="cb-label">Pseudo</span>
      <div class="cb-stack">
        <div class="cb-tabs cb-tabs--wrap" role="tablist" aria-label="Pseudo-element">${PSEUDOS.map(
          (item) =>
            tab(
              `data-selector-pseudo="${esc(item)}"`,
              item,
              item === pseudo,
            ),
        ).join('')}</div>
      </div>
    </div>`;

    const contentRow = pseudo
      ? `<div class="cb-row cb-row--stack">
      <span class="cb-label">Content</span>
      <div class="cb-stack">
        <div class="cb-field">
          <input class="cb-input cb-input--mono" data-selector-content value="${esc(
            info.content,
          )}" placeholder='""' spellcheck="false" aria-label="Pseudo-element content" />
        </div>
        <p class="cb-hint">Only ::before and ::after render <code>content</code>.</p>
      </div>
    </div>`
      : '';

    const breakpointRow = `<div class="cb-row cb-row--stack">
      <span class="cb-label">Breakpoint</span>
      <div class="cb-stack">
        <div class="cb-tabs cb-tabs--fill" role="tablist" aria-label="Breakpoint">${devices
          .map(
            (item) =>
              `<button type="button" role="tab" class="cb-tab cb-tab--sm sel-device" data-selector-device="${esc(
                item.id,
              )}" aria-selected="${item.id === deviceId}" title="${esc(item.name)}" aria-label="${esc(
                item.name,
              )}">${icon(
                DEVICE_ICONS[item.id] ||
                  DEVICE_ICONS.desktop,
                'sel-device-icon',
              )}<span>${esc(item.name)}</span></button>`,
          )
          .join('')}</div>
      </div>
    </div>`;

    const note = info.selector
      ? `Editing <b>${esc(info.selector)}</b> at <b>${esc(
          device?.name || 'Desktop',
        )}</b>. ${info.count} ${info.count === 1 ? 'property' : 'properties'} set.`
      : 'Select an element to edit its classes and states.';

    return `<div class="sel">
      ${elementRow}
      ${stateRow}
      ${pseudoRow}
      ${contentRow}
      ${breakpointRow}
      <div class="cb-note sel-note"><span>${note}</span></div>
    </div>`;
  };

  const render = () => {
    if (!host.isConnected) return;
    try {
      host.innerHTML = markup();
    } catch {
      // The editor may be mid-destroy while a deferred event runs.
    }
  };

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      render();
    });
  };

  panel.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    if (target.closest('[data-selector-reset]')) {
      setState('');
      return;
    }

    const stateTab = target.closest('[data-selector-state]');
    if (stateTab) {
      const { pseudo } = parseState(rawState());
      setState(composeState(stateTab.dataset.selectorState || '', pseudo));
      return;
    }

    const pseudoTab = target.closest('[data-selector-pseudo]');
    if (pseudoTab) {
      const current = parseState(rawState());
      const next = current.pseudo === pseudoTab.dataset.selectorPseudo ? '' : pseudoTab.dataset.selectorPseudo || '';
      setState(composeState(current.stateName, next));
      return;
    }

    const deviceTab = target.closest('[data-selector-device]');
    if (deviceTab) {
      const id = deviceTab.dataset.selectorDevice || '';
      if (id && id !== currentDeviceId()) {
        editor.setDevice?.(id);
      }
      render();
    }
  });

  panel.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.matches('[data-selector-content]')) return;
    const value = target.value;
    if (value === api.getValue('content', '')) return;
    api.setStyle('content', value);
  });

  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    const target = event.target;
    if (target instanceof HTMLInputElement && target.matches('[data-selector-content]')) {
      event.preventDefault();
      target.blur();
    }
  });

  editor.on(
    'selector:state change:state selector:type style:target styleable:change component:selected component:deselected component:update change:device device:select undo redo',
    schedule,
  );

  render();
})();

export {};
