// @ts-nocheck
/*
 * Feature: UI-kit Size card (replaces Size / Dimension).
 *
 * One "Size" card with the kit's monochrome controls:
 *
 *   Width / Height / Min / Max   paired fields with a unit select and stepper
 *   Preview                      a 16:9 stage using the current aspect-ratio
 *   Ratio                        preset aspect ratios plus a custom input
 *   Box sizing                   content-box / border-box tabs
 *   Overflow                     visible / hidden / scroll / auto / clip diagrams
 *   Object                       nested collapsed group: object-fit + object-position
 *   Spacing                      nested group rendered by CuboltSpacing
 *
 * Every field still goes through the shared data-style-input / data-unit-for /
 * data-step-prop contract, so typing, unit changes, steppers and drag-to-adjust
 * behave exactly like the rest of the inspector.
 */
(() => {
  const api = window.CuboltProto;
  const shared = window.CuboltShared;
  if (!api || !api.replaceSectors || !shared) return;

  const panel = document.querySelector('.design-panel');
  const { esc, createStyleReader, splitTokens, splitValue } = shared;

  /* ------------------------------------------------------------------ *
   * Reading values: own longhand -> shorthand -> computed
   * ------------------------------------------------------------------ */

  const SHORTHANDS = {
    overflow: ['overflow-x', 'overflow-y'],
  };

  const DEFAULTS = {
    width: 'auto',
    height: 'auto',
    'min-width': 'auto',
    'min-height': 'auto',
    'max-width': 'none',
    'max-height': 'none',
    'aspect-ratio': 'auto',
    'box-sizing': 'content-box',
    overflow: 'visible',
    'overflow-x': 'visible',
    'overflow-y': 'visible',
    'object-fit': 'fill',
    'object-position': '50% 50%',
  };

  const expand = (name, value) => {
    if (name !== 'overflow') return null;
    const tokens = splitTokens(value);
    if (!tokens.length) return null;
    return { 'overflow-x': tokens[0], 'overflow-y': tokens[1] ?? tokens[0] };
  };

  const { read, fieldValue, withShorthands } = createStyleReader({
    shorthands: SHORTHANDS,
    expand,
    defaults: DEFAULTS,
  });

  const canon = (prop, raw) =>
    String(raw ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s*\/\s*/g, ' / ')
      .replace(/\s+/g, ' ');
  const alignedCanon = (prop, raw) => {
    const value = canon(prop, raw);
    if (prop === 'overflow') return value || 'visible';
    return value;
  };

  /* ------------------------------------------------------------------ *
   * Icons + viz diagrams
   * ------------------------------------------------------------------ */

  const kitIcon = (body, cls = 'sz-icon') =>
    `<svg class="${cls}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  const CHEVRON = kitIcon('<path d="M6 4l4 4-4 4"/>');
  const REFRESH = kitIcon('<path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3"/>');
  const SPIN_UP = kitIcon('<path d="M4 10l4-4 4 4"/>', 'i');
  const SPIN_DOWN = kitIcon('<path d="M4 6l4 4 4-4"/>', 'i');

  const viz = (body) => `<svg class="cb-viz" viewBox="0 0 24 16" aria-hidden="true">${body}</svg>`;

  const VIZ = {
    overflowVisible:
      '<rect class="fr" x="3" y="3" width="13" height="10" rx="1.5"/><rect class="f d" x="9" y="6" width="13" height="4" rx="0.6"/>',
    overflowHidden:
      '<rect class="fr" x="3" y="3" width="18" height="10" rx="1.5"/><rect class="f" x="9" y="6" width="12" height="4" rx="0.6"/><line x1="21" y1="3" x2="21" y2="13" stroke-width="0.1"/>',
    overflowScroll:
      '<rect class="fr" x="3" y="3" width="18" height="10" rx="1.5"/><rect class="f" x="5" y="6" width="9" height="4" rx="0.6"/><line class="d" x1="18" y1="4.5" x2="18" y2="11.5" stroke-width="2.4"/><rect class="f" x="17.2" y="5" width="1.6" height="4" rx="0.8"/>',
    overflowAuto:
      '<rect class="fr" x="3" y="3" width="18" height="10" rx="1.5"/><rect class="f" x="5" y="6" width="9" height="4" rx="0.6"/><rect class="f" x="17.2" y="5" width="1.6" height="3" rx="0.8"/>',
    overflowClip:
      '<path class="fr" d="M5 3h16v10H3V5z"/><rect class="f" x="9" y="6" width="12" height="4" rx="0.6"/>',
    fitFill:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f d" x="2.6" y="3" width="18.8" height="10" rx="1"/>',
    fitContain:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f d" x="7" y="3.4" width="10" height="9.2" rx="1"/>',
    fitCover:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f d" x="2.6" y="3" width="18.8" height="10" rx="1"/><line class="d" x1="2" y1="8" x2="22" y2="8" stroke-dasharray="1 1.5"/>',
    fitNone:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f d" x="9" y="6" width="6" height="4" rx="1"/>',
  };

  const OVERFLOW_ITEMS = [
    ['visible', 'Visible', VIZ.overflowVisible],
    ['hidden', 'Hidden', VIZ.overflowHidden],
    ['scroll', 'Scroll', VIZ.overflowScroll],
    ['auto', 'Auto', VIZ.overflowAuto],
    ['clip', 'Clip', VIZ.overflowClip],
  ].map(([value, label, body]) => ({ value, label, icon: viz(body) }));

  const FIT_ITEMS = [
    ['fill', 'Fill', VIZ.fitFill],
    ['contain', 'Contain', VIZ.fitContain],
    ['cover', 'Cover', VIZ.fitCover],
    ['none', 'None', VIZ.fitNone],
  ].map(([value, label, body]) => ({ value, label, icon: viz(body) }));

  const POSITION_POINTS = [
    'left top',
    'center top',
    'right top',
    'left center',
    'center center',
    'right center',
    'left bottom',
    'center bottom',
    'right bottom',
  ];

  const BOX_SIZING = [
    { value: 'content-box', label: 'Content' },
    { value: 'border-box', label: 'Border' },
  ];

  const RATIO_PRESETS = ['1 / 1', '4 / 3', '16 / 9', '21 / 9'];
  const RATIO_OPTIONS = [
    { value: 'auto', label: 'auto' },
    ...RATIO_PRESETS.map((value) => ({ value, label: value })),
    { value: 'custom', label: 'custom' },
  ];

  /* ------------------------------------------------------------------ *
   * Property groups (for resets)
   * ------------------------------------------------------------------ */

  const SIZE_PROPS = [
    'width',
    'height',
    'min-width',
    'min-height',
    'max-width',
    'max-height',
    'aspect-ratio',
    'box-sizing',
    'overflow',
    'overflow-x',
    'overflow-y',
  ];
  const OBJECT_PROPS = ['object-fit', 'object-position'];
  const ALL_SIZE_PROPS = [...new Set([...SIZE_PROPS, ...OBJECT_PROPS])];

  /* ------------------------------------------------------------------ *
   * View state
   * ------------------------------------------------------------------ */

  const openGroups = new Set(['size']);
  let customRatio = false;
  let ratioSelector = null;

  /* ------------------------------------------------------------------ *
   * Fields
   * ------------------------------------------------------------------ */

  const UNITS = ['px', '%', 'em', 'rem', 'vw', 'vh', 'auto'];

  const sizeField = (prop, placeholder = '') => {
    const rawShown = String(fieldValue(prop) ?? '').trim();
    const lowerShown = rawShown.toLowerCase();
    const valueOnly =
      rawShown !== '' && UNITS.includes(lowerShown) && !/^-?(?:\d+\.?\d*|\.\d+)/.test(lowerShown);
    const { number, unit } = valueOnly
      ? { number: rawShown, unit: lowerShown }
      : splitValue(rawShown, 'px');
    const items = UNITS.includes(unit) ? UNITS : [unit, ...UNITS];
    const options = items
      .map(
        (item) =>
          `<option value="${esc(item)}"${item === unit ? ' selected' : ''}>${esc(item)}</option>`,
      )
      .join('');
    const step = (amount, title, icon) =>
      `<button type="button" tabindex="-1" data-step-prop="${esc(
        prop,
      )}" data-step="${amount}" data-min="-9999" data-max="9999" title="${title}">${icon}</button>`;

    return `<div class="gjs-field cubolt-field cb-field">
      <input data-style-input="${esc(prop)}" value="${esc(number)}" placeholder="${esc(
        placeholder,
      )}" inputmode="decimal" spellcheck="false" autocomplete="off" aria-label="${esc(prop)}" />
      <select class="cubolt-field__unit cb-unit" data-unit-for="${esc(prop)}" aria-label="${esc(
        prop,
      )} unit">${options}</select>
      <span class="cubolt-field__spin cb-step" aria-hidden="true">${step(1, 'Increase', SPIN_UP)}${step(
        -1,
        'Decrease',
        SPIN_DOWN,
      )}</span>
    </div>`;
  };

  const row = (label, props, control, { stack = false, top = false, active = null, className = '' } = {}) => {
    const covered = withShorthands(props);
    const isSet =
      active === null
        ? covered.some((prop) => api.hasValue(prop))
        : active;
    return `<div class="cb-row${stack ? ' cb-row--stack' : ''}${top ? ' cb-row--top' : ''}${
      className ? ` ${className}` : ''
    }${isSet ? ' is-set' : ''}" data-prop-row="${esc(covered.join(','))}">
      <span class="cb-label">${esc(label)}</span>
      <div class="cb-stack">${control}</div>
    </div>`;
  };

  const group = (id, title, body, resetProps, { root = false } = {}) => {
    const open = openGroups.has(id);
    const reset = resetProps.length
      ? `<button type="button" class="cb-iconbtn" data-sz-reset="${esc(
          resetProps.join(','),
        )}" title="Reset ${esc(title)}" aria-label="Reset ${esc(title)}">${REFRESH}</button>`
      : '';
    return `<section class="cb-group sz-group${root ? ' sz-group--root' : ''}${
      open ? ' is-open' : ''
    }">
      <div class="cb-group__head">
        <button type="button" class="cb-group__toggle" data-sz-group="${id}" aria-expanded="${open}">
          ${CHEVRON}${esc(title)}
        </button>
        <div class="cb-group__tools">${reset}</div>
      </div>
      <div class="cb-group__body">${body}</div>
    </section>`;
  };

  /* ------------------------------------------------------------------ *
   * Sections
   * ------------------------------------------------------------------ */

  const parseRatio = (raw) => {
    const text = String(raw ?? '').trim().toLowerCase();
    if (!text || text === 'auto') return null;
    const bare = text.replace(/^auto\s+/, '');
    const pair = bare.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (pair) {
      const w = Number(pair[1]);
      const h = Number(pair[2]);
      if (w > 0 && h > 0) return { text: `${pair[1]} / ${pair[2]}`, w, h };
      return null;
    }
    const single = bare.match(/^(\d+(?:\.\d+)?)$/);
    if (single) {
      const w = Number(single[1]);
      if (w > 0) return { text: single[1], w, h: 1 };
    }
    return null;
  };

  const ratioText = (raw) => {
    const text = String(raw ?? '').trim();
    const pair = text.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    return pair ? `${pair[1]} / ${pair[2]}` : text;
  };

  const ratioOf = () => {
    const raw = read('aspect-ratio');
    if (raw.source !== 'computed') {
      const parsed = parseRatio(raw.value);
      if (parsed) return parsed;
    } else if (raw.value && raw.value !== 'auto') {
      const parsed = parseRatio(raw.value);
      if (parsed) return parsed;
    }
    // `aspect-ratio: auto` has no preferred ratio: show the selected element's
    // rendered proportions when they are available, otherwise a 16:9 sample.
    const size = api.elementSize?.();
    if (size && size.w > 0 && size.h > 0) return { text: 'auto', w: size.w, h: size.h };
    return { text: '16 / 9', w: 16, h: 9 };
  };

  // Fit the sample box inside the preview stage with a comfortable margin.
  const PREVIEW_MAX_W = 120;
  const PREVIEW_MAX_H = 64;
  const boxSize = (ratio) => {
    const r = ratio.w / ratio.h;
    if (!Number.isFinite(r) || r <= 0) return { w: 114, h: 64 };
    let w = PREVIEW_MAX_W;
    let h = w / r;
    if (h > PREVIEW_MAX_H) {
      h = PREVIEW_MAX_H;
      w = h * r;
    }
    return { w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10 };
  };

  const preview = () => {
    const ratio = ratioOf();
    const size = boxSize(ratio);
    return `<div class="cb-prev sz-prev"><div class="cb-prev__obj sz-ratio-box" data-sz-ratio-box style="aspect-ratio:${esc(
      ratio.text,
    )};width:${size.w}px;height:${size.h}px"></div></div>`;
  };

  const syncPreviewBox = (raw) => {
    const box = panel?.querySelector('[data-sz-ratio-box]');
    if (!box) return;
    const parsed = parseRatio(raw);
    const ratio = parsed || { text: '16 / 9', w: 16, h: 9 };
    const size = boxSize(ratio);
    box.style.aspectRatio = ratio.text;
    box.style.width = `${size.w}px`;
    box.style.height = `${size.h}px`;
  };

  const sizePairs = () =>
    [
      ['width', 'W', 'height', 'H', 'auto'],
      ['min-width', 'Min W', 'min-height', 'Min H', '0'],
      ['max-width', 'Max W', 'max-height', 'Max H', 'none'],
    ]
      .map(
        ([aProp, aLabel, bProp, bLabel, placeholder]) => `<div class="cb-cols-2">
        ${row(aLabel, [aProp], sizeField(aProp, placeholder), { stack: true })}
        ${row(bLabel, [bProp], sizeField(bProp, placeholder), { stack: true })}
      </div>`,
      )
      .join('');

  const ratioRow = () => {
    const rawValue = api.hasValue('aspect-ratio') ? ratioText(api.getValue('aspect-ratio', '')) : '';
    const isAuto = rawValue === '' || rawValue.toLowerCase() === 'auto';
    const isCustomValue = !isAuto && !RATIO_PRESETS.includes(rawValue);
    const showCustom = customRatio || isCustomValue;
    const current = showCustom ? 'custom' : isAuto ? 'auto' : rawValue;
    const options = RATIO_OPTIONS.map(
      (item) =>
        `<option value="${esc(item.value)}"${item.value === current ? ' selected' : ''}>${esc(
          item.label,
        )}</option>`,
    ).join('');
    const customInput = showCustom
      ? `<div class="gjs-field cubolt-field cb-field"><input data-style-input="aspect-ratio" value="${esc(
          isCustomValue ? rawValue : '',
        )}" placeholder="3 / 2" spellcheck="false" autocomplete="off" aria-label="Custom aspect ratio" /></div>`
      : '';
    const control = `<select class="cb-select" data-sz-ratio aria-label="Aspect ratio">${options}</select>${customInput}`;
    return row('Ratio', ['aspect-ratio'], control, {
      active: api.hasValue('aspect-ratio'),
      top: true,
      className: 'sz-ratio-row',
    });
  };

  const boxSizingRow = () => {
    const current = canon('box-sizing', read('box-sizing').value || 'content-box');
    const buttons = BOX_SIZING.map((item) => {
      const active = current === item.value;
      return `<button type="button" role="tab" class="cb-tab cb-tab--sm${
        active ? ' is-active' : ''
      }" data-sz-set="box-sizing" data-value="${item.value}" aria-selected="${active}">${esc(
        item.label,
      )}</button>`;
    }).join('');
    return row(
      'Box sizing',
      ['box-sizing'],
      `<div class="cb-tabs cb-tabs--fill" role="tablist">${buttons}</div>`,
      { active: api.hasValue('box-sizing') },
    );
  };

  const overflowRow = () => {
    const current = alignedCanon('overflow', read('overflow').value);
    const buttons = OVERFLOW_ITEMS.map((item) => {
      const active = current === item.value;
      return `<button type="button" role="tab" class="cb-tab cb-tab--viz${
        active ? ' is-active' : ''
      }" data-sz-set="overflow" data-value="${item.value}" title="${esc(item.label)}" aria-label="${esc(
        item.label,
      )}" aria-selected="${active}">${item.icon}</button>`;
    }).join('');
    return row(
      'Overflow',
      ['overflow', 'overflow-x', 'overflow-y'],
      `<div class="cb-tabs cb-tabs--fill" role="tablist">${buttons}</div>`,
      { stack: true },
    );
  };

  const fitRow = () => {
    const current = canon('object-fit', read('object-fit').value || 'fill');
    const buttons = FIT_ITEMS.map((item) => {
      const active = current === item.value;
      return `<button type="button" role="tab" class="cb-tab cb-tab--viz${
        active ? ' is-active' : ''
      }" data-sz-set="object-fit" data-value="${item.value}" title="${esc(item.label)}" aria-label="${esc(
        item.label,
      )}" aria-selected="${active}">${item.icon}</button>`;
    }).join('');
    return row(
      'Fit',
      ['object-fit'],
      `<div class="cb-tabs cb-tabs--fill" role="tablist">${buttons}</div>`,
      { stack: true },
    );
  };

  const canonicalPosition = (raw) => {
    const tokens = String(raw ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return 'center center';
    if (tokens.length === 1 && tokens[0] === 'center') return 'center center';
    const xMap = { '0%': 'left', '50%': 'center', '100%': 'right', left: 'left', center: 'center', right: 'right' };
    const yMap = { '0%': 'top', '50%': 'center', '100%': 'bottom', top: 'top', center: 'center', bottom: 'bottom' };
    const first = tokens[0];
    const second = tokens[1] ?? 'center';
    let x;
    let y;
    if (first === 'top' || first === 'bottom') {
      y = yMap[first] || first;
      x = xMap[second] || second;
    } else {
      x = xMap[first] || first;
      y = yMap[second] || second;
    }
    return `${x} ${y}`;
  };

  const positionPad = () => {
    const current = canonicalPosition(api.getValue('object-position', '') || '50% 50%');
    const buttons = POSITION_POINTS.map((point) => {
      const active = current === point;
      return `<button type="button" data-sz-pos="${point}" aria-pressed="${active}" title="${point}" aria-label="${point}"></button>`;
    }).join('');
    return `<div class="cb-pad" role="group" aria-label="Object position">${buttons}</div>`;
  };

  const objectBody = () => [fitRow(), row('Position', ['object-position'], positionPad(), { active: api.hasValue('object-position') })].join('');

  const sizeBody = () =>
    [
      sizePairs(),
      preview(),
      ratioRow(),
      boxSizingRow(),
      overflowRow(),
    ].join('');

  const renderSize = () => {
    const selector = api.currentSelector();
    if (selector !== ratioSelector) {
      ratioSelector = selector;
      customRatio = false;
    }
    const rootOpen = openGroups.has('size');
    const spacing = window.CuboltSpacing?.renderGroup?.() || '';
    return `<div class="cubolt-size sz">
      <section class="cb-group sz-group sz-group--root${rootOpen ? ' is-open' : ''}">
        <div class="cb-group__head">
          <button type="button" class="cb-group__toggle" data-sz-group="size" aria-expanded="${rootOpen}">
            ${CHEVRON}Size
          </button>
          <div class="cb-group__tools">
            <button type="button" class="cb-iconbtn" data-sz-reset="${esc(
              ALL_SIZE_PROPS.join(','),
            )}" title="Reset Size" aria-label="Reset Size">${REFRESH}</button>
          </div>
        </div>
        <div class="cb-group__body">
          <div class="sz-main">${sizeBody()}</div>
          <div class="sz-subs">
            ${group('object', 'Object', objectBody(), OBJECT_PROPS)}
            ${spacing}
          </div>
        </div>
      </section>
    </div>`;
  };

  api.replaceSectors(['size', 'dimension'], {
    id: 'size',
    label: 'Size',
    render: renderSize,
  });

  /* ------------------------------------------------------------------ *
   * Events (delegated on the persistent panel)
   * ------------------------------------------------------------------ */

  const clearProps = (props) => props.forEach((prop) => api.setStyle(prop, ''));

  const setOrClear = (prop, value) => {
    const current = read(prop);
    const same = alignedCanon(prop, current.value) === alignedCanon(prop, value);
    if (same) {
      if (api.hasValue(prop)) api.setStyle(prop, '');
      return;
    }
    api.setStyle(prop, value);
  };

  panel?.addEventListener('click', (event) => {
    const target = event.target;

    const groupHead = target.closest?.('[data-sz-group]');
    if (groupHead) {
      const id = groupHead.dataset.szGroup;
      if (openGroups.has(id)) openGroups.delete(id);
      else openGroups.add(id);
      api.refresh();
      return;
    }

    const reset = target.closest?.('[data-sz-reset]');
    if (reset) {
      clearProps((reset.dataset.szReset || '').split(',').filter(Boolean));
      api.refresh();
      return;
    }

    const setBtn = target.closest?.('[data-sz-set]');
    if (setBtn) {
      setOrClear(setBtn.dataset.szSet, setBtn.dataset.value);
      api.refresh();
      return;
    }

    const posBtn = target.closest?.('[data-sz-pos]');
    if (posBtn) {
      const value = posBtn.dataset.szPos;
      const current = canonicalPosition(api.getValue('object-position', '') || '50% 50%');
      const active = api.hasValue('object-position') && current === value && posBtn.getAttribute('aria-pressed') === 'true';
      api.setStyle('object-position', active ? '' : value);
      api.refresh();
    }
  });

  panel?.addEventListener('input', (event) => {
    const target = event.target;
    const ratioInput = target.closest?.('[data-style-input="aspect-ratio"]');
    if (!ratioInput) return;
    const value = ratioInput.value.trim();
    if (!value || parseRatio(value)) syncPreviewBox(value);
  });

  // Capture phase: GrapesJS property views stop propagation of `change`, so a
  // bubble listener would never see selects or committed values. The shared
  // interaction handler is bound earlier on the same node, so plain style
  // fields have already been committed when this runs.
  panel?.addEventListener(
    'change',
    (event) => {
      const target = event.target;

      const ratio = target.closest?.('[data-sz-ratio]');
      if (ratio) {
        const value = ratio.value;
        customRatio = value === 'custom';
        if (value !== 'custom') api.setStyle('aspect-ratio', value === 'auto' ? '' : value);
        api.refresh();
        return;
      }

      const ratioInput = target.closest?.('[data-style-input="aspect-ratio"]');
      if (ratioInput) {
        const value = ratioInput.value.trim();
        if (!value) {
          customRatio = false;
          api.refresh();
          return;
        }
        syncPreviewBox(value);
      }
    },
    true,
  );
})();

export {};
