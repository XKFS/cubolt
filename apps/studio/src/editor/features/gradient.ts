// @ts-nocheck
/*
 * Feature: gradient editor (Decorations > Gradient).
 *
 * Replaces the core gradient bar with an editor built around a preview box. The
 * box is always the same size; the gradient's line is drawn inside it and so are
 * the colour points on it. The points are the only thing you drag:
 *
 *   - click the line to add a point (and keep dragging to place it)
 *   - drag a point along the line to move it
 *   - drag an end point of a linear gradient anywhere to rotate the line
 *     (the point stays under the pointer); in a conic, the first point spins it
 *   - right-click a point to remove it
 *   - click the selected point again to open its colour picker
 *   - radial and conic have one main point at the position: drag it to move the position
 *   - "Together" (or holding Alt) makes dragging any point move all of them, keeping their spacing
 *   - the lock freezes the rotation (a linear angle, a conic start): the end points then only slide
 *     along the line, and the dial, angle field and direction buttons are disabled until it is unlocked
 *
 * The stop list, angle dial, position pad and fields all follow the preview, and
 * the preview follows them.
 *
 * Covers linear, radial and conic gradients (repeating or not), several layers,
 * px and % stops, double-position bands, colour hints, colour space and hue
 * interpolation, transparency, and raw CSS. It reads `background-image`
 * and, for existing sites, a gradient inside the `background` shorthand (the
 * position, size, repeat and colour tokens around it are kept).
 *
 * The parsing, writing and geometry live in gradient-model.ts (no DOM).
 * Loaded by installRightPaneFeatures() after the editor is created. See
 * features/api.ts.
 */
(() => {
  const api = window.CuboltProto;
  const shared = window.CuboltShared;
  const model = window.CuboltGradientModel;
  if (!api || !api.replaceWidget || !shared || !model) return;

  const { esc, clamp, round, toHex, trackDrag } = shared;
  const panel = document.querySelector('.design-panel');

  /* ------------------------------------------------------------------ *
   * Constants
   * ------------------------------------------------------------------ */

  const STAGE_MAX_HEIGHT = 150; // px; the stage keeps the element's aspect ratio within this
  const HIT_RADIUS_PX = 11; // how close a click must be to the line to add a stop
  const CHORD_INSET = 7; // stage units kept between the drawn line's ends and the box edge
  const DRAG_THRESHOLD_PX = 4; // a press that moves less than this is a click

  const TYPES = [
    ['linear', 'Linear'],
    ['radial', 'Radial'],
    ['conic', 'Conic'],
  ];

  const DIRECTIONS = [
    [0, 'Up', '↑'],
    [45, 'Up right', '↗'],
    [90, 'Right', '→'],
    [135, 'Down right', '↘'],
    [180, 'Down', '↓'],
    [225, 'Down left', '↙'],
    [270, 'Left', '←'],
    [315, 'Up left', '↖'],
  ];

  const RADIAL_SIZES = [
    ['farthest-corner', 'Farthest corner'],
    ['closest-corner', 'Closest corner'],
    ['farthest-side', 'Farthest side'],
    ['closest-side', 'Closest side'],
    ['custom', 'Custom size'],
  ];

  const COLOR_SPACES = ['srgb', 'srgb-linear', 'display-p3', 'lab', 'oklab', 'xyz', 'hsl', 'hwb', 'lch', 'oklch'];
  const POLAR_SPACES = ['hsl', 'hwb', 'lch', 'oklch'];
  const HUE_METHODS = ['shorter', 'longer', 'increasing', 'decreasing'];

  /* ------------------------------------------------------------------ *
   * View state (survives re-renders)
   * ------------------------------------------------------------------ */

  let layerIndex = 0;
  let stopIndex = 0;
  let moreOpen = false;
  let open = false; // the editor is collapsed behind its Gradient button
  let moveTogether = false; // dragging a point moves every point, keeping their spacing
  let rotationLocked = false; // the angle (linear) or start angle (conic) cannot change until unlocked

  /* ------------------------------------------------------------------ *
   * Reading and writing the background
   * ------------------------------------------------------------------ */

  // Which property holds the gradient: `background-image`, or a gradient that an
  // existing site wrote inside the `background` shorthand.
  const readSource = () => {
    if (api.hasValue('background-image')) return { prop: 'background-image', value: api.getValue('background-image', '') };
    const shorthand = api.getValue('background', '');
    if (api.hasValue('background') && /gradient\(|url\(/i.test(shorthand)) return { prop: 'background', value: shorthand };
    return { prop: 'background-image', value: '' };
  };

  const readState = () => {
    const source = readSource();
    return { source: source.prop, raw: source.value, ...model.parseBackground(source.value, source.prop) };
  };

  // The core "Background" text field mirrors `background`, so keep it in step.
  const syncCoreField = (prop, text) => {
    const input = panel.querySelector(`[data-style-input="${prop}"]`);
    if (input && input !== document.activeElement) input.value = text;
  };

  const write = (state) => {
    const text = model.serializeBackground(state, state.source);
    api.setStyle(state.source, text);
    syncCoreField(state.source, text);
    api.syncRows();
  };

  // The element the gradient will paint (its real size matters for px stops and corners).
  const elementSize = () => api.elementSize?.() || { w: 600, h: 300 };

  const stageAspect = () => {
    const size = elementSize();
    return clamp(size.w / size.h, 0.9, 1.2); // close to square, whatever the element's shape
  };

  // Geometry for a layer in the stage's units (see gradient-model.js).
  const axisFor = (layer) => {
    const { h } = elementSize();
    return model.makeAxis(layer, { w: h * stageAspect(), h }, { inset: CHORD_INSET });
  };

  // The element's size as the stage draws it (the aspect ratio is clamped).
  const stageSize = () => {
    const { h } = elementSize();
    return { w: h * stageAspect(), h };
  };

  const selectedLayer = (state) => state.layers[clamp(layerIndex, 0, Math.max(state.layers.length - 1, 0))];

  const typeLabel = (layer) =>
    layer.kind === 'raw' ? 'Image' : `${layer.repeating ? 'Repeating ' : ''}${layer.type[0].toUpperCase()}${layer.type.slice(1)}`;

  const compositeCss = (state) =>
    state.layers
      .map((layer) => model.layerCss(layer))
      .filter(Boolean)
      .join(', ');

  /* ------------------------------------------------------------------ *
   * Small markup helpers
   * ------------------------------------------------------------------ */


  const iconButton = (attrs, title, html, extra = '') =>
    `<button type="button" class="gd-icon-btn${extra}" ${attrs} title="${esc(title)}" aria-label="${esc(title)}">${html}</button>`;

  const ICONS = {
    plus: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 2v8M2 6h8"/></svg>',
    copy: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><rect x="4" y="4" width="6" height="6" rx="1"/><path d="M8 4V3a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h1"/></svg>',
    up: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10V2M3 5l3-3 3 3"/></svg>',
    down: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v8M3 7l3 3 3-3"/></svg>',
    trash: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 3.5h7M5 3.5V2.5h2v1M3.5 3.5l.4 6h4.2l.4-6"/></svg>',
    reverse: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h8M8 2l2 2-2 2M10 8H2M4 6l-2 2 2 2"/></svg>',
    even: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 2v8M6 2v8M10 2v8"/></svg>',
    lock: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5.5" width="7" height="5" rx="1"/><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5"/></svg>',
    unlock: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5.5" width="7" height="5" rx="1"/><path d="M4 5.5V4a2 2 0 0 1 3.8-.9"/></svg>',
  };

  // The rotation lock button. It appears in the angle row and on the preview, and both
  // act on the same setting.
  const lockButton = (extra = '') =>
    iconButton(
      `data-gd-lock aria-pressed="${rotationLocked}"`,
      rotationLocked ? 'Rotation is locked. Click to unlock.' : 'Lock the rotation so it cannot change.',
      rotationLocked ? ICONS.lock : ICONS.unlock,
      `${rotationLocked ? ' is-active' : ''}${extra}`,
    );

  /* ------------------------------------------------------------------ *
   * Layers
   * ------------------------------------------------------------------ */

  const layerBar = (state) => {
    const chips = state.layers
      .map((layer, index) => {
        const css = model.layerCss(layer);
        return `<button type="button" class="gd-layer${index === layerIndex ? ' is-selected' : ''}" data-gd-layer="${index}" title="${esc(
          `Layer ${index + 1}: ${typeLabel(layer)}`,
        )}"><span class="gd-layer__swatch"><span style="background-image:${esc(css || 'none')}"></span></span><span class="gd-layer__label">${esc(
          typeLabel(layer),
        )}</span></button>`;
      })
      .join('');

    const last = state.layers.length - 1;
    const tools = state.layers.length
      ? `<div class="gd-layers__tools">
          ${iconButton('data-gd-dup', 'Duplicate layer', ICONS.copy)}
          ${iconButton(`data-gd-up${layerIndex === 0 ? ' disabled' : ''}`, 'Move layer up (towards the top)', ICONS.up)}
          ${iconButton(`data-gd-down${layerIndex === last ? ' disabled' : ''}`, 'Move layer down', ICONS.down)}
          ${iconButton('data-gd-remove-layer', 'Remove layer', ICONS.trash)}
        </div>`
      : '';

    return `<div class="gd-layers">
      <div class="gd-layers__list">${chips}${iconButton('data-gd-add-layer', 'Add a gradient layer', ICONS.plus, ' gd-icon-btn--add')}</div>
      ${tools}
    </div>`;
  };

  /* ------------------------------------------------------------------ *
   * Presets
   * ------------------------------------------------------------------ */

  // The preset list is yours to edit: delete any preset, drag them into the order you want, and
  // add the gradient you are editing with the + button. It starts as the built-in presets and is
  // kept in this browser. The block beside the preview holds 8 cells (two columns, four rows),
  // so the preview keeps the rest of the width; the + button goes away when it is full.
  const PRESET_KEY = 'cubolt.gradient.presetlist';
  const OLD_PRESET_KEY = 'cubolt.gradient.presets'; // an earlier version kept only your own presets
  const MAX_PRESETS = 8;

  const copyOf = (value) => JSON.parse(JSON.stringify(value));
  const layerCss = (layer) => model.gradientCss(layer);

  const defaultPresets = () => model.PRESETS.map((preset) => ({ name: preset.name, layer: preset.layer() }));

  const readStorage = (key) => {
    try {
      const list = JSON.parse(window.localStorage.getItem(key) || 'null');
      return Array.isArray(list) ? list : null;
    } catch {
      return null;
    }
  };

  const loadPresets = () => {
    const saved = readStorage(PRESET_KEY);
    if (saved) {
      return saved.filter((item) => item && item.layer && item.layer.kind === 'gradient').slice(0, MAX_PRESETS);
    }
    const earlier = (readStorage(OLD_PRESET_KEY) || [])
      .filter((layer) => layer && layer.kind === 'gradient')
      .map((layer) => ({ name: 'Mine', layer }));
    return [...defaultPresets(), ...earlier].slice(0, MAX_PRESETS);
  };

  let presetList = loadPresets();

  const storePresets = () => {
    try {
      window.localStorage.setItem(PRESET_KEY, JSON.stringify(presetList));
    } catch {
      // Private mode or no storage: the list lasts until the page is closed.
    }
  };

  const presetsAreDefault = () => {
    const defaults = defaultPresets();
    return presetList.length === defaults.length && presetList.every((item, index) => layerCss(item.layer) === layerCss(defaults[index].layer));
  };

  const presetSwatch = (layer) => `<span style=\"background-image:${esc(layerCss(layer))}\"></span>`;

  // beside: the compact block to the right of the preview. canSave: there is a gradient to keep.
  const presetRow = (beside = false, canSave = false) => {
    const cells = presetList.map(
      (item, index) =>
        `<span class=\"gd-preset-cell\" data-gd-slot=\"${index}\"><button type=\"button\" class=\"gd-preset\" data-gd-apply=\"${index}\" title=\"${esc(
          item.name || 'Preset',
        )}. Drag to move it, Delete removes it.\">${presetSwatch(item.layer)}</button><button type=\"button\" class=\"gd-preset__remove\" data-gd-remove-preset=\"${index}\" title=\"Remove this preset\" aria-label=\"Remove preset ${index + 1}\">&times;</button></span>`,
    );
    const add =
      beside && canSave && presetList.length < MAX_PRESETS
        ? `<button type=\"button\" class=\"gd-preset gd-preset--add\" data-gd-save-preset title=\"Save the current gradient as a preset\" aria-label=\"Save the current gradient as a preset\">${ICONS.plus}</button>`
        : '';
    const restore = presetsAreDefault()
      ? ''
      : '<button type=\"button\" class=\"gd-presets__restore\" data-gd-restore-presets title=\"Put the built-in presets back\">Restore presets</button>';

    return `<div class=\"gd-presets-wrap${beside ? ' gd-presets-wrap--beside' : ''}\"><div class=\"gd-presets${
      beside ? ' gd-presets--beside' : ''
    }\" role=\"group\" aria-label=\"Presets\">${cells.join('')}${add}</div>${restore}</div>`;
  };

  /* ------------------------------------------------------------------ *
   * Preview stage: the gradient, its line and its colour points
   *
   * The stage is exactly the preview box, whatever the angle. Geometry is in the
   * box's units (aspect * 100 wide, 100 tall); the line is drawn only where it is
   * inside the box (see displayPoint in gradient-model.js).
   * ------------------------------------------------------------------ */

  const placeAt = (width, point) =>
    `left:${round(clamp((point.x / width) * 100, 0, 100), 3)}%;top:${round(clamp(point.y, 0, 100), 3)}%`;

  const stageOverlay = (axis) => {
    const line = (a, b, className) =>
      `<line class="${className}" x1="${round(a.x, 3)}" y1="${round(a.y, 3)}" x2="${round(b.x, 3)}" y2="${round(b.y, 3)}" vector-effect="non-scaling-stroke"/>`;
    const lineBoth = (a, b) => line(a, b, 'gd-axis-under') + line(a, b, 'gd-axis');
    const pivot = (center) =>
      `<circle class="gd-pivot" cx="${round(center.x, 3)}" cy="${round(center.y, 3)}" r="1.6" vector-effect="non-scaling-stroke"/>`;
    let body;

    if (axis.type === 'linear') {
      body = lineBoth(axis.chord.a, axis.chord.b);
    } else if (axis.type === 'radial') {
      const { center } = axis;
      const shape = axis.circle
        ? `<circle class="gd-shape" cx="${round(center.x, 3)}" cy="${round(center.y, 3)}" r="${round(axis.rx, 3)}" vector-effect="non-scaling-stroke"/>`
        : `<ellipse class="gd-shape" cx="${round(center.x, 3)}" cy="${round(center.y, 3)}" rx="${round(axis.rx, 3)}" ry="${round(axis.ry, 3)}" vector-effect="non-scaling-stroke"/>`;
      body = shape + lineBoth(axis.chord.a, axis.chord.b) + pivot(center);
    } else {
      body = `<circle class="gd-shape gd-shape--ring" cx="${round(axis.center.x, 3)}" cy="${round(axis.center.y, 3)}" r="${round(axis.ring, 3)}" vector-effect="non-scaling-stroke"/>${pivot(axis.center)}`;
    }

    return `<svg class="gd-overlay" viewBox="0 0 ${round(axis.width, 3)} 100" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;
  };

  const stageStops = (layer, axis) => {
    const ts = model.effectiveTs(layer, axis);
    return layer.stops
      .map((stop, index) => {
        const selected = index === stopIndex;
        const title = selected
          ? `Stop ${index + 1}: drag to move, click for its colour, right-click to remove`
          : `Stop ${index + 1}: click to select, drag to move, right-click to remove`;
        return `<button type="button" class="gd-stop${selected ? ' is-selected' : ''}" data-gd-stop="${index}" style="${placeAt(
          axis.width,
          axis.displayPoint(ts[index]),
        )};--c:${esc(stop.color)}" title="${title}" aria-label="Stop ${index + 1}"><span></span></button>`;
      })
      .join('');
  };

  // The main point of a radial or conic: the ring around the position. It sits under the
  // colour points, so a point at the same spot (a radial's first) stays grabbable.
  const stageMain = (axis) =>
    axis.type === 'linear'
      ? ''
      : `<button type="button" class="gd-main" data-gd-main style="${placeAt(axis.width, axis.center)}" title="Drag to move the position" aria-label="Move the position"></button>`;

  const stageMarkup = (state, layer) => {
    const editable = layer && layer.kind === 'gradient';
    const axis = editable ? axisFor(layer) : null;
    const aspect = stageAspect();

    return `<div class="gd-stage-wrap">
      <div class="gd-stage${moveTogether ? ' is-together' : ''}${editable && layer.type !== 'radial' && rotationLocked ? ' is-locked' : ''}" data-gd-stage data-gd-w="${round(aspect * 100, 3)}" style="aspect-ratio:${round(aspect, 4)};width:min(100%,${round(aspect * STAGE_MAX_HEIGHT, 1)}px)">
        <div class="gd-stage__box"><div class="gd-stage__checker"></div><div class="gd-stage__paint" style="background-image:${esc(compositeCss(state) || 'none')}"></div></div>
        ${editable ? stageOverlay(axis) + stageMain(axis) + stageStops(layer, axis) : ''}
      </div>
    </div>`;
  };

  // The preview on the left, the presets in a column on its right.
  const topRow = (state, layer, axis) =>
    `<div class="gd-top">${stageMarkup(state, layer)}${presetRow(true, Boolean(layer && layer.kind === 'gradient'))}</div>`;

  /* ------------------------------------------------------------------ *
   * Controls under the stage
   * ------------------------------------------------------------------ */

  const field = (name, value, { index = null, placeholder = '', className = '', inputmode = 'decimal', disabled = false } = {}) =>
    `<input class="gd-input ${className}" data-gd-field="${name}"${index === null ? '' : ` data-gd-index="${index}"`} data-gd-key="${name}${
      index === null ? '' : `:${index}`
    }" value="${esc(value)}" placeholder="${esc(placeholder)}" inputmode="${inputmode}" spellcheck="false"${disabled ? ' disabled' : ''} />`;

  const unitSelect = (name, value, units, index = null) => {
    const options = (units.includes(value) ? units : [value, ...units])
      .map((unit) => `<option value="${esc(unit)}"${unit === value ? ' selected' : ''}>${esc(unit)}</option>`)
      .join('');
    return `<select class="gd-select gd-select--unit" data-gd-field="${name}"${index === null ? '' : ` data-gd-index="${index}"`} data-gd-key="${name}${
      index === null ? '' : `:${index}`
    }" aria-label="${name}">${options}</select>`;
  };

  const posText = (pos) => (!pos ? '' : pos.u === 'raw' ? pos.raw : String(round(pos.v, 2)));

  const dial = (name, angle) =>
    `<div class="gd-dial${rotationLocked ? ' is-locked' : ''}" data-gd-dial="${name}" title="${rotationLocked ? 'Rotation is locked' : 'Drag to turn'}" role="slider" aria-label="${name}" aria-valuenow="${round(angle, 0)}"${rotationLocked ? ' aria-disabled="true"' : ''}><i style="transform:rotate(${round(angle, 1)}deg)"></i></div>`;

  const angleControls = (layer, axis) => {
    const isLinear = layer.type === 'linear';
    const angle = isLinear ? axis.angle : axis.from;
    const name = isLinear ? 'angle' : 'from';
    const row = `<div class="feat-row feat-row--top"><span class="feat-row__label">${isLinear ? 'Angle' : 'From'}</span>
      <div class="gd-row__field gd-angle">
        ${dial(name, angle)}
        <div class="gd-input-wrap">${field(name, String(round(angle, 1)), { className: 'gd-input--num', disabled: rotationLocked })}<span class="gd-suffix">°</span></div>
        ${lockButton()}
        ${
          isLinear
            ? `<div class="gd-dirs" role="group" aria-label="Direction">${DIRECTIONS.map(
                ([degrees, title, arrow]) =>
                  `<button type="button" class="gd-dir${Math.abs(axis.angle - degrees) < 0.01 ? ' is-active' : ''}" data-gd-dir="${degrees}" title="${title}" aria-label="${title}"${rotationLocked ? ' disabled' : ''}>${arrow}</button>`,
              ).join('')}</div>`
            : ''
        }
      </div></div>`;
    return row;
  };

  const positionControls = (layer, axis) => {
    const at = layer.at || { x: { v: 50, u: '%' }, y: { v: 50, u: '%' } };
    const near = (value, target) => Math.abs(value - target) < 0.5;
    const cells = [];
    for (let y = 0; y < 3; y += 1) {
      for (let x = 0; x < 3; x += 1) {
        const active = at.x.u === '%' && at.y.u === '%' && near(at.x.v, x * 50) && near(at.y.v, y * 50);
        cells.push(`<button type="button" class="gd-pad__cell${active ? ' is-active' : ''}" data-gd-pad="${x},${y}" aria-label="Position at ${x * 50}% ${y * 50}%"></button>`);
      }
    }
    return `<div class="feat-row"><span class="feat-row__label">Position</span>
      <div class="gd-row__field gd-position">
        <div class="gd-pad" role="group" aria-label="Position">${cells.join('')}</div>
        <div class="gd-xy">
          <label><span>X</span>${field('at-x', posText(at.x), { placeholder: '50', className: 'gd-input--num' })}${unitSelect('at-x-unit', at.x.u === 'raw' ? '%' : at.x.u, ['%', 'px'])}</label>
          <label><span>Y</span>${field('at-y', posText(at.y), { placeholder: '50', className: 'gd-input--num' })}${unitSelect('at-y-unit', at.y.u === 'raw' ? '%' : at.y.u, ['%', 'px'])}</label>
        </div>
      </div></div>`;
  };

  const radialControls = (layer, axis) => {
    const sizeValue = layer.size?.lengths ? 'custom' : layer.size?.keyword || 'farthest-corner';
    const shape = axis.circle ? 'circle' : 'ellipse';
    const options = RADIAL_SIZES.map(([value, label]) => `<option value="${value}"${value === sizeValue ? ' selected' : ''}>${label}</option>`).join('');

    let custom = '';
    if (layer.size?.lengths) {
      const lengths = layer.size.lengths;
      custom = `<div class="feat-row"><span class="feat-row__label">${axis.circle ? 'Radius' : 'Radii'}</span><div class="gd-row__field gd-xy gd-xy--inline">
        ${lengths
          .slice(0, axis.circle ? 1 : 2)
          .map((length, index) => `<label>${field(`size-${index}`, posText(length), { className: 'gd-input--num' })}${unitSelect(`size-unit-${index}`, length.u === 'raw' ? 'px' : length.u, ['px', '%'])}</label>`)
          .join('')}
      </div></div>`;
    }

    return `<div class="feat-row"><span class="feat-row__label">Shape</span><div class="gd-row__field">
        <div class="gd-seg" role="group" aria-label="Shape">${['circle', 'ellipse']
          .map((value) => `<button type="button" class="gd-seg__btn${shape === value ? ' is-active' : ''}" data-gd-shape="${value}">${value[0].toUpperCase()}${value.slice(1)}</button>`)
          .join('')}</div>
      </div></div>
      <div class="feat-row"><span class="feat-row__label">Size</span><div class="gd-row__field"><select class="gd-select" data-gd-field="size-keyword" data-gd-key="size-keyword" aria-label="Size">${options}</select></div></div>
      ${custom}${positionControls(layer, axis)}`;
  };

  const typeBar = (layer) =>
    `<div class="gd-typebar">
      <div class="gd-seg" role="group" aria-label="Gradient type">${TYPES.map(
        ([value, label]) => `<button type="button" class="gd-seg__btn${layer.type === value ? ' is-active' : ''}" data-gd-type="${value}">${label}</button>`,
      ).join('')}</div>
      <button type="button" class="gd-chip${layer.repeating ? ' is-active' : ''}" data-gd-repeat aria-pressed="${layer.repeating}" title="Repeat the gradient (repeating-*-gradient)">Repeat</button>
      <button type="button" class="gd-chip${moveTogether ? ' is-active' : ''}" data-gd-together aria-pressed="${moveTogether}" title="Dragging a point moves all of them, keeping their spacing (or hold Alt while dragging)">Together</button>
    </div>`;

  /* ------------------------------------------------------------------ *
   * Stops
   * ------------------------------------------------------------------ */

  const stopUnits = (axis) => (axis.type === 'conic' ? ['%', 'deg'] : ['%', 'px']);

  const stopRow = (layer, axis, ts, index) => {
    const stop = layer.stops[index];
    const resolved = model.parseColor(stop.color);
    const swatch = resolved ? model.formatColor(resolved) : '#000000';
    const raw = stop.pos && stop.pos.u === 'raw';
    const placeholder = String(round(ts[index] * (axis.type === 'conic' ? 360 : 100), 1));
    const unit = stop.pos ? (raw ? '%' : stop.pos.u) : stopUnits(axis)[0];

    return `<div class="gd-stop-row${index === stopIndex ? ' is-selected' : ''}" data-gd-row="${index}">
      <label class="gd-swatch" title="Pick a colour"><span class="gd-swatch__chip" style="--c:${esc(stop.color)}"></span><input type="color" data-gd-picker="${index}" value="${toHex(swatch)}" aria-label="Colour of stop ${index + 1}"/></label>
      ${field('color', stop.color, { index, className: 'gd-input--color', inputmode: 'text' })}
      <div class="gd-input-wrap gd-input-wrap--pos">${field('pos', posText(stop.pos), { index, placeholder, className: 'gd-input--num' })}${raw ? '' : unitSelect('unit', unit, stopUnits(axis), index)}</div>
      ${iconButton(`data-gd-remove-stop="${index}"${layer.stops.length <= 2 ? ' disabled' : ''}`, 'Remove stop', '&times;', ' gd-remove')}
    </div>`;
  };

  const stopExtras = (layer, axis) => {
    const index = clamp(stopIndex, 0, layer.stops.length - 1);
    const stop = layer.stops[index];
    const color = model.parseColor(stop.color);
    const alpha = color ? Math.round(color.a * 100) : 100;
    const unit = stopUnits(axis)[0];

    const band = stop.pos2
      ? `<div class="gd-input-wrap gd-input-wrap--small" title="Where the solid band ends">${field('pos2', posText(stop.pos2), { index, className: 'gd-input--num' })}${unitSelect('unit2', stop.pos2.u === 'raw' ? unit : stop.pos2.u, stopUnits(axis), index)}</div>`
      : '';
    const hint = stop.hint
      ? `<div class="gd-input-wrap gd-input-wrap--small" title="Where the colours are halfway between the previous stop and this one">${field('hint', posText(stop.hint), { index, className: 'gd-input--num' })}${unitSelect('unit-hint', stop.hint.u === 'raw' ? unit : stop.hint.u, stopUnits(axis), index)}</div>`
      : '';

    return `<div class="gd-extras">
      <div class="gd-extras__title">Stop ${index + 1}</div>
      <div class="gd-extras__row">
        <span class="gd-label">Opacity</span>
        <input type="range" class="gd-range" min="0" max="100" value="${alpha}" data-gd-field="alpha" data-gd-index="${index}" data-gd-key="alpha:${index}" ${color ? '' : 'disabled title="This colour cannot be read, so its opacity cannot be changed here"'} aria-label="Opacity" />
        <span class="gd-range__value">${alpha}%</span>
      </div>
      <div class="gd-extras__row gd-extras__row--chips">
        <button type="button" class="gd-chip${stop.pos2 ? ' is-active' : ''}" data-gd-band="${index}" aria-pressed="${Boolean(stop.pos2)}" title="Hold this colour over a range (a second position)">Band</button>${band}
        <button type="button" class="gd-chip${stop.hint ? ' is-active' : ''}" data-gd-hint-toggle="${index}" ${index === 0 ? 'disabled' : ''} aria-pressed="${Boolean(stop.hint)}" title="Move the midpoint between the previous stop and this one">Midpoint</button>${hint}
      </div>
    </div>`;
  };

  const stopsSection = (layer, axis) => {
    const ts = model.effectiveTs(layer, axis);
    return `<div class="gd-section">
      <div class="gd-section__head"><span>Stops</span><div class="gd-section__tools">
        ${iconButton('data-gd-reverse', 'Reverse the stops', ICONS.reverse)}
        ${iconButton('data-gd-even', 'Space the stops evenly', ICONS.even)}
        ${iconButton('data-gd-copy', 'Copy the CSS', ICONS.copy)}
        ${iconButton('data-gd-add-stop', 'Add a stop', ICONS.plus, ' gd-icon-btn--add')}
      </div></div>
      <div class="gd-stops">${layer.stops.map((_, index) => stopRow(layer, axis, ts, index)).join('')}</div>
      ${stopExtras(layer, axis)}
    </div>`;
  };

  /* ------------------------------------------------------------------ *
   * More: colour space and raw CSS
   * ------------------------------------------------------------------ */

  const splitInterp = (interp) => {
    const [space = '', ...rest] = String(interp || '').split(/\s+/);
    return { space, hue: rest.length ? rest[0] : '' };
  };

  const moreSection = (state, layer) => {
    const { space, hue } = splitInterp(layer.interp);
    const polar = POLAR_SPACES.includes(space);
    const spaceOptions = ['', ...COLOR_SPACES]
      .map((value) => `<option value="${value}"${value === space ? ' selected' : ''}>${value || 'Default (sRGB)'}</option>`)
      .join('');
    const hueOptions = ['', ...HUE_METHODS]
      .map((value) => `<option value="${value}"${value === hue ? ' selected' : ''}>${value ? `${value} hue` : 'Shorter hue'}</option>`)
      .join('');

    const body = moreOpen
      ? `<div class="gd-more__body">
          <div class="feat-row"><span class="feat-row__label">Blend in</span><div class="gd-row__field gd-blend">
            <select class="gd-select" data-gd-field="space" data-gd-key="space" aria-label="Colour space">${spaceOptions}</select>
            ${polar ? `<select class="gd-select" data-gd-field="hue" data-gd-key="hue" aria-label="Hue method">${hueOptions}</select>` : ''}
          </div></div>
          <label class="gd-css"><span class="gd-label">CSS</span><textarea class="gd-textarea" data-gd-css data-gd-key="css" rows="3" spellcheck="false" aria-label="${esc(state.source)}">${esc(state.raw)}</textarea></label>
        </div>`
      : '';

    return `<div class="gd-more${moreOpen ? ' is-open' : ''}">
      <button type="button" class="gd-more__toggle" data-gd-more aria-expanded="${moreOpen}"><span class="gd-caret" aria-hidden="true"></span>More</button>
      ${body}
    </div>`;
  };

  /* ------------------------------------------------------------------ *
   * The widget
   * ------------------------------------------------------------------ */

  const emptyState = () =>
    `<div class="gd-empty">
      ${presetRow()}
      <button type="button" class="gd-add-gradient" data-gd-add-layer>Add gradient</button>
    </div>`;

  const innerMarkup = () => {
    const state = readState();
    if (!state.layers.length) return emptyState();

    layerIndex = clamp(layerIndex, 0, state.layers.length - 1);
    const layer = state.layers[layerIndex];

    if (layer.kind !== 'gradient') {
      return `${layerBar(state)}${topRow(state, layer, null)}
        <p class="gd-note">This layer is an image or a gradient the editor cannot read. Edit it as CSS under More.</p>
        ${moreSection(state, { interp: '' })}`;
    }

    stopIndex = clamp(stopIndex, 0, layer.stops.length - 1);
    const axis = axisFor(layer);

    return `${layerBar(state)}
      ${topRow(state, layer, axis)}
      ${typeBar(layer)}
      <div class="gd-params">
        ${layer.type === 'linear' ? angleControls(layer, axis) : ''}
        ${layer.type === 'radial' ? radialControls(layer, axis) : ''}
        ${layer.type === 'conic' ? angleControls(layer, axis) + positionControls(layer, axis) : ''}
      </div>
      ${stopsSection(layer, axis)}
      ${moreSection(state, layer)}`;
  };

  // The property row is a button: the editor is only built once it is opened.
  const toggleMarkup = (expanded) => {
    const state = readState();
    const preview = compositeCss(state);
    return `<button type="button" class="gd-toggle${expanded ? ' is-open' : ''}" data-gd-toggle aria-expanded="${expanded}">
      <span class="gd-toggle__label">Gradient</span>
      <span class="gd-toggle__preview"><span class="gd-toggle__paint" style="background-image:${esc(preview || 'none')}"></span></span>
      <span class="gd-caret" aria-hidden="true"></span>
    </button>`;
  };

  const renderWidget = () =>
    `<div class="gd" data-gd-root>${
      open ? `${toggleMarkup(true)}<div class="gd-body">${innerMarkup()}</div>` : toggleMarkup(false)
    }</div>`;

  api.replaceWidget('gradient', renderWidget);

  /* ------------------------------------------------------------------ *
   * Updating the widget
   * ------------------------------------------------------------------ */

  // Rebuilds the widget. keepFocus puts the cursor back in the field being typed in.
  const renderRoot = ({ keepFocus = false } = {}) => {
    const root = panel.querySelector('[data-gd-root]');
    if (!root) return;

    const active = keepFocus ? document.activeElement : null;
    const key = active && root.contains(active) ? active.dataset.gdKey : null;
    const selection = key && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;

    root.innerHTML = open
      ? `${toggleMarkup(true)}<div class="gd-body">${innerMarkup()}</div>`
      : toggleMarkup(false);

    const next = key && root.querySelector(`[data-gd-key="${key}"]`);
    if (next) {
      next.focus();
      if (selection) next.setSelectionRange(...selection);
    }
  };

  let renderFrame = 0;
  const scheduleRender = () => {
    if (renderFrame) return;
    renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      renderRoot();
    });
  };

  // Colour changes (a picker or the opacity slider being dragged) update the swatches
  // and the preview in place, because rebuilding would close the colour picker.
  const syncColors = () => {
    const state = readState();
    const layer = selectedLayer(state);
    if (!layer || layer.kind !== 'gradient') return;

    const paint = panel.querySelector('.gd-stage__paint');
    if (paint) paint.style.backgroundImage = compositeCss(state) || 'none';
    panel.querySelector(`[data-gd-layer="${layerIndex}"] .gd-layer__swatch span`)?.style.setProperty('background-image', model.layerCss(layer));

    layer.stops.forEach((stop, index) => {
      panel.querySelector(`[data-gd-stop="${index}"]`)?.style.setProperty('--c', stop.color);
      const row = panel.querySelector(`[data-gd-row="${index}"]`);
      row?.querySelector('.gd-swatch__chip')?.style.setProperty('--c', stop.color);
      const text = row?.querySelector('[data-gd-field="color"]');
      if (text && text !== document.activeElement) text.value = stop.color;
    });
  };

  // Edits the selected gradient layer. mode says how to refresh afterwards:
  // 'full', 'focus' (keep the cursor), 'defer' (once per frame, for drags) or 'colors'.
  const mutate = (change, mode = 'full') => {
    const state = readState();
    const layer = state.layers[layerIndex];
    if (!layer || layer.kind !== 'gradient') return;

    change(layer, state, axisFor(layer));
    write(state);

    if (mode === 'defer') scheduleRender();
    else if (mode === 'colors') syncColors();
    else renderRoot({ keepFocus: mode === 'focus' });
  };

  // Edits the list of layers.
  const editLayers = (change) => {
    const state = readState();
    change(state);
    write(state);
    renderRoot();
  };

  const lastStopIndex = (layer) => layer.stops.length - 1;

  /* ------------------------------------------------------------------ *
   * Dragging on the stage
   * ------------------------------------------------------------------ */

  const snap = (value, step) => Math.round(value / step) * step;

  // The angle of the pointer around a centre, 0 at the top, clockwise; Shift snaps to 15 degrees.
  const rotation = (center, point, flipped, shift) => {
    const sign = flipped ? -1 : 1;
    const degrees = (Math.atan2(sign * (point.x - center.x), -sign * (point.y - center.y)) * 180) / Math.PI;
    return model.normalizeAngle(shift ? snap(degrees, 15) : Math.round(degrees));
  };

  // Wraps trackDrag for the stage. The stage is rebuilt as the drag goes on, so its
  // position is read once up front. begin runs first (add a stop, select one); a press
  // that never moves calls onClick instead of update.
  const dragOnStage = (event, stage, { begin, update, onClick }) => {
    event.preventDefault();
    const rect = stage.getBoundingClientRect();
    const width = Number(stage.dataset.gdW);
    const toPoint = (pointerEvent) => ({
      x: ((pointerEvent.clientX - rect.left) / rect.width) * width,
      y: ((pointerEvent.clientY - rect.top) / rect.height) * 100,
      width,
    });

    let moved = false;
    begin?.(toPoint(event));
    trackDrag(event, {
      cursor: 'grabbing',
      onMove: ({ dx, dy, event: moveEvent, shiftKey }) => {
        if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        moved = true;
        mutate((layer, state, axis) => update(layer, axis, toPoint(moveEvent), shiftKey, moveEvent.altKey), 'defer');
      },
      onEnd: () => {
        renderRoot();
        api.syncRows();
        if (!moved) onClick?.();
      },
    });
  };

  // What dragging a point does. The end points of a linear gradient rotate the line
  // as they move, the first point of a conic spins it, every other point slides.
  // While the rotation is locked every point just slides.
  const stopRole = (layer, index) => {
    if (rotationLocked) return 'slide';
    if (layer.type === 'linear' && index === 0) return 'first';
    if (layer.type === 'linear' && index === layer.stops.length - 1) return 'last';
    if (layer.type === 'conic' && index === 0) return 'spin';
    return 'slide';
  };

  const openColorPicker = (index) => {
    const input = panel.querySelector(`[data-gd-picker="${index}"]`);
    if (!input) return;
    try {
      input.showPicker();
    } catch {
      input.click();
    }
  };

  const headingOf = (center, point) => (Math.atan2(point.x - center.x, -(point.y - center.y)) * 180) / Math.PI;

  const dragStop = (event, stage, index) => {
    const wasSelected = stopIndex === index;
    const first = selectedLayer(readState());
    const role = first ? stopRole(first, index) : 'slide';
    let current = index;
    let lastT = null;
    let start = null; // what "together" moves from: the points and the pointer as the drag began

    // Every point moves by the same amount: along the line for linear and radial, round
    // the ring (by turning the start) for conic. The spacing between points never changes.
    const moveAll = (layer, axis, point, shift) => {
      if (axis.type === 'conic') {
        if (rotationLocked) return; // moving every point round the ring would turn the start
        let delta = headingOf(axis.center, point) - start.heading;
        delta = ((((delta + 180) % 360) + 360) % 360) - 180;
        const next = start.from + delta;
        layer.from = model.normalizeAngle(shift ? snap(next, 15) : Math.round(next));
        return;
      }
      const delta = axis.tFromPoint(point, false) - start.t;
      model.shiftStops(layer, start.snapshot, shift ? snap(delta, 0.05) : delta, axis);
    };

    dragOnStage(event, stage, {
      begin: (point) => {
        stopIndex = index;
        const layer = selectedLayer(readState());
        const axis = axisFor(layer);
        start = {
          snapshot: model.snapshotStops(layer, axis),
          t: axis.type === 'conic' ? null : axis.tFromPoint(point, false),
          from: axis.from,
          heading: axis.type === 'conic' ? headingOf(axis.center, point) : null,
        };
      },
      onClick: () => {
        if (wasSelected) openColorPicker(index);
      },
      update: (layer, axis, point, shift, alt) => {
        if (moveTogether || alt) {
          moveAll(layer, axis, point, shift);
          return;
        }

        let useAxis = axis;
        let t;

        if (role === 'first' || role === 'last') {
          // The point stays under the pointer: the pointer sets the angle and the position together.
          const angle = model.angleThrough(point, role, stageSize());
          if (angle !== null) {
            layer.angle = shift ? model.normalizeAngle(snap(angle, 15)) : Math.round(angle);
            layer.to = '';
            useAxis = axisFor(layer);
          }
          t = useAxis.tFromPoint(point);
        } else if (role === 'spin') {
          const heading = rotation(axis.center, point, false, false);
          const firstT = model.effectiveTs(layer, axis)[0];
          layer.from = model.normalizeAngle(shift ? snap(heading - 360 * firstT, 15) : Math.round(heading - 360 * firstT));
          return;
        } else {
          t = axis.tFromPoint(point);
          if (axis.type === 'conic') {
            // Crossing the seam at the top should not jump from 0% to 100%.
            const from = lastT ?? model.effectiveTs(layer, axis)[current];
            if (from > 0.75 && t < 0.25) t = 1;
            else if (from < 0.25 && t > 0.75) t = 0;
            lastT = t;
          }
        }

        current = model.moveStop(layer, current, shift && role === 'slide' ? snap(t, 0.05) : t, useAxis);
        stopIndex = current;
      },
    });
  };

  // The main point moves the position; every colour point moves with it, shape unchanged.
  const dragMain = (event, stage) => {
    let offset = { x: 0, y: 0 }; // where the pointer grabbed the ring, relative to the position
    dragOnStage(event, stage, {
      begin: (point) => {
        const axis = axisFor(selectedLayer(readState()));
        offset = { x: axis.center.x - point.x, y: axis.center.y - point.y };
      },
      update: (layer, axis, point, shift) => {
        const x = clamp(((point.x + offset.x) / point.width) * 100, 0, 100);
        const y = clamp(point.y + offset.y, 0, 100);
        layer.at = { x: { v: round(shift ? snap(x, 5) : x, 1), u: '%' }, y: { v: round(shift ? snap(y, 5) : y, 1), u: '%' } };
      },
    });
  };

  // Clicking the line adds a stop there and carries on as a drag, so it can be placed in one go.
  const addStopAt = (event, stage) => {
    const state = readState();
    const layer = selectedLayer(state);
    if (!layer || layer.kind !== 'gradient') return false;

    const rect = stage.getBoundingClientRect();
    const width = Number(stage.dataset.gdW);
    const point = { x: ((event.clientX - rect.left) / rect.width) * width, y: ((event.clientY - rect.top) / rect.height) * 100 };
    const axis = axisFor(layer);
    const along = axis.along(point);
    if (axis.distance(point) > HIT_RADIUS_PX / (rect.height / 100) || along < -0.03 || along > 1.03) return false;

    const t = clamp(axis.tFromPoint(point), 0, 1);
    let index = -1;
    dragOnStage(event, stage, {
      begin: () => {
        const fresh = readState();
        const target = selectedLayer(fresh);
        index = model.addStop(target, t, axisFor(target));
        stopIndex = index;
        write(fresh);
        renderRoot();
      },
      update: (target, targetAxis, pointer, shift) => {
        const next = clamp(targetAxis.tFromPoint(pointer), 0, 1);
        index = model.moveStop(target, index, shift ? snap(next, 0.05) : next, targetAxis);
        stopIndex = index;
      },
    });
    return true;
  };

  // The dial turns only when dragged, relative to where it was grabbed: a plain click
  // changes nothing, and pressing on it does not make the angle jump.
  const dragDial = (event, dialElement) => {
    event.preventDefault();
    if (rotationLocked) return;
    const rect = dialElement.getBoundingClientRect();
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const name = dialElement.dataset.gdDial;
    const headingAt = (pointerEvent) => headingOf(center, { x: pointerEvent.clientX, y: pointerEvent.clientY });

    const layer = selectedLayer(readState());
    if (!layer || layer.kind !== 'gradient') return;
    const axis = axisFor(layer);
    const startAngle = name === 'from' ? axis.from : axis.angle;
    const startHeading = headingAt(event);
    let moved = false;

    trackDrag(event, {
      cursor: 'grabbing',
      onMove: ({ dx, dy, event: moveEvent, shiftKey }) => {
        if (!moved && Math.hypot(dx, dy) < 3) return;
        moved = true;

        const turned = ((((headingAt(moveEvent) - startHeading + 180) % 360) + 360) % 360) - 180;
        const next = model.normalizeAngle(shiftKey ? snap(startAngle + turned, 15) : Math.round(startAngle + turned));
        mutate((target) => {
          if (name === 'from') {
            target.from = next;
          } else {
            target.angle = next;
            target.to = '';
          }
        }, 'defer');
      },
      onEnd: () => {
        if (moved) renderRoot();
      },
    });
  };

  /* ------------------------------------------------------------------ *
   * Fields
   * ------------------------------------------------------------------ */

  const numberOf = (text) => {
    const value = Number.parseFloat(text);
    return Number.isFinite(value) ? value : null;
  };

  // "30", "30%" or "calc(...)" typed into a position field. A bare number takes the unit given.
  const positionFrom = (text, unit) => {
    const pos = model.parsePos(text);
    if (!pos) return undefined;
    return pos.u === '' && pos.v !== 0 ? { v: pos.v, u: unit } : pos;
  };

  const changeUnit = (pos, unit, axis) => {
    if (!pos || pos.u === 'raw') return { v: 0, u: unit };
    const t = model.posToT(pos, axis);
    return t === null ? { v: pos.v, u: unit } : model.posFromT(t, unit, axis);
  };

  const interpFrom = (space, hue) => (space ? `${space}${POLAR_SPACES.includes(space) && hue ? ` ${hue} hue` : ''}` : '');

  const handleField = (target) => {
    const name = target.dataset.gdField;
    const index = Number(target.dataset.gdIndex);
    const value = target.value;
    const mode = target.tagName === 'SELECT' ? 'full' : 'focus';

    mutate((layer, state, axis) => {
      const stop = layer.stops[index];
      const unit = stopUnits(axis)[0];

      switch (name) {
        case 'color':
          if (value.trim()) stop.color = value.trim();
          break;
        case 'pos': {
          const pos = value.trim() === '' ? null : positionFrom(value, stop.pos && stop.pos.u !== 'raw' ? stop.pos.u : unit);
          if (pos === undefined) return;
          stop.pos = pos;
          stopIndex = model.sortStops(layer, axis, index);
          break;
        }
        case 'unit':
          stop.pos = changeUnit(stop.pos || model.posFromT(model.effectiveTs(layer, axis)[index], unit, axis), value, axis);
          break;
        case 'pos2':
        case 'hint': {
          const pos = positionFrom(value, (stop[name] && stop[name].u !== 'raw' ? stop[name].u : unit));
          if (pos !== undefined) stop[name] = pos;
          break;
        }
        case 'unit2':
          stop.pos2 = changeUnit(stop.pos2, value, axis);
          break;
        case 'unit-hint':
          stop.hint = changeUnit(stop.hint, value, axis);
          break;
        case 'alpha': {
          const color = model.parseColor(stop.color);
          if (color) stop.color = model.formatColor({ ...color, a: Number(value) / 100 });
          break;
        }
        case 'angle': {
          const angle = numberOf(value);
          if (angle !== null) {
            layer.angle = model.normalizeAngle(angle);
            layer.to = '';
          }
          break;
        }
        case 'from': {
          const angle = numberOf(value);
          if (angle !== null) layer.from = model.normalizeAngle(angle);
          break;
        }
        case 'at-x':
        case 'at-y': {
          const axisName = name === 'at-x' ? 'x' : 'y';
          const current = layer.at || { x: { v: 50, u: '%' }, y: { v: 50, u: '%' } };
          const pos = positionFrom(value, current[axisName].u === 'raw' ? '%' : current[axisName].u);
          if (pos) layer.at = { ...current, [axisName]: pos };
          break;
        }
        case 'at-x-unit':
        case 'at-y-unit': {
          const axisName = name === 'at-x-unit' ? 'x' : 'y';
          const current = layer.at || { x: { v: 50, u: '%' }, y: { v: 50, u: '%' } };
          const total = axisName === 'x' ? axis.width : axis.height;
          const units = current[axisName].u === '%' ? (current[axisName].v / 100) * total : current[axisName].v / axis.k;
          layer.at = { ...current, [axisName]: value === '%' ? { v: round((units / total) * 100, 1), u: '%' } : { v: Math.round(units * axis.k), u: 'px' } };
          break;
        }
        case 'size-keyword':
          if (value === 'custom') {
            layer.size = {
              lengths: axis.circle
                ? [{ v: Math.round(axis.rx * axis.k), u: 'px' }]
                : [{ v: Math.round(axis.rx * axis.k), u: 'px' }, { v: Math.round(axis.ry * axis.k), u: 'px' }],
            };
            layer.shape = axis.circle ? 'circle' : 'ellipse';
          } else {
            layer.size = { keyword: value };
          }
          break;
        case 'space':
          layer.interp = interpFrom(value, '');
          break;
        case 'hue':
          layer.interp = interpFrom(splitInterp(layer.interp).space, value);
          break;
        default: {
          const sizeIndex = name.match(/^size-(\d)$/);
          const unitIndex = name.match(/^size-unit-(\d)$/);
          if (sizeIndex && layer.size?.lengths) {
            const at = Number(sizeIndex[1]);
            const pos = positionFrom(value, layer.size.lengths[at].u === 'raw' ? 'px' : layer.size.lengths[at].u);
            if (pos) layer.size.lengths[at] = pos;
          }
          if (unitIndex && layer.size?.lengths) {
            const at = Number(unitIndex[1]);
            const length = layer.size.lengths[at];
            const total = at === 0 ? axis.width : axis.height;
            const units = length.u === '%' ? (length.v / 100) * total : length.v / axis.k;
            layer.size.lengths[at] = value === '%' ? { v: round((units / total) * 100, 1), u: '%' } : { v: Math.round(units * axis.k), u: 'px' };
          }
        }
      }
    }, name === 'alpha' ? 'colors' : mode);

    if (name === 'alpha') {
      const label = target.parentElement.querySelector('.gd-range__value');
      if (label) label.textContent = `${value}%`;
    }
  };

  /* ------------------------------------------------------------------ *
   * Events (delegated on the persistent panel)
   * ------------------------------------------------------------------ */

  panel?.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;

    const presetCell = event.target.closest('[data-gd-slot]');
    if (presetCell && !event.target.closest('[data-gd-remove-preset]')) {
      dragPreset(event, presetCell);
      return;
    }

    const dialElement = event.target.closest('[data-gd-dial]');
    if (dialElement) {
      dragDial(event, dialElement);
      return;
    }

    const stage = event.target.closest('[data-gd-stage]');
    if (!stage) return;

    const stop = event.target.closest('[data-gd-stop]');
    if (stop) dragStop(event, stage, Number(stop.dataset.gdStop));
    else if (event.target.closest('[data-gd-main]')) dragMain(event, stage);
    else addStopAt(event, stage);
  });

  // Right-clicking a point removes it (a gradient keeps at least two).
  panel?.addEventListener('contextmenu', (event) => {
    const stop = event.target.closest('[data-gd-stop]');
    if (!stop) return;

    event.preventDefault();
    const index = Number(stop.dataset.gdStop);
    mutate((layer) => {
      if (model.removeStop(layer, index)) stopIndex = clamp(index - 1, 0, lastStopIndex(layer));
    });
  });

  const clone = (value) => JSON.parse(JSON.stringify(value));

  const presetLayer = (index, extra = '') => ({ ...model.PRESETS[index].layer(), extra });

  // Swaps the selected layer for a preset (or adds it when the rule has no gradient yet).
  const applyPreset = (layer) =>
    editLayers((state) => {
      const previous = state.layers[layerIndex];
      const next = keepRotation({ ...layer, extra: previous?.extra || '' }, previous);
      if (state.layers.length) state.layers[layerIndex] = next;
      else state.layers.push(next);
      layerIndex = clamp(layerIndex, 0, state.layers.length - 1);
      stopIndex = 0;
    });

  // The + button: add the gradient being edited to the list.
  const saveCurrentAsPreset = () => {
    const layer = readState().layers[layerIndex];
    if (!layer || layer.kind !== 'gradient') return;

    const { extra, ...snapshot } = copyOf(layer); // extra is other CSS on that layer, not part of the look
    if (presetList.some((item) => layerCss(item.layer) === layerCss(snapshot))) {
      api.toast('That gradient is already a preset');
      return;
    }

    presetList.push({ name: 'Mine', layer: snapshot });
    storePresets();
    renderRoot();
    api.toast('Saved as a preset');
  };

  const removePreset = (index) => {
    presetList.splice(index, 1);
    storePresets();
    renderRoot();
  };

  const movePreset = (from, to) => {
    if (from === to || to < 0 || to >= presetList.length) return;
    const [item] = presetList.splice(from, 1);
    presetList.splice(to, 0, item);
    storePresets();
    renderRoot();
  };

  // Dragging a preset works like dragging a tab: the preset follows the pointer and the others
  // slide aside as it passes them, so the gap is always where it will land. A press that barely
  // moves is a click and applies the preset.
  let suppressPresetClick = false;

  const nearestSlot = (slots, x, y) => {
    let best = 0;
    let bestDistance = Infinity;
    slots.forEach((box, index) => {
      const distance = Math.hypot(x - (box.left + box.width / 2), y - (box.top + box.height / 2));
      if (distance < bestDistance) {
        best = index;
        bestDistance = distance;
      }
    });
    return best;
  };

  const dragPreset = (event, cell) => {
    const grid = cell.parentElement;
    const cells = [...grid.querySelectorAll('[data-gd-slot]')];
    const slots = cells.map((item) => item.getBoundingClientRect()); // where each place in the grid is
    const home = cells.indexOf(cell);
    let order = [...cells]; // the presets in the order they are showing right now
    let moved = false;

    // Moves a preset to a place in the grid with a transform, so nothing has to be re-laid out.
    const place = (item, slotIndex) => {
      const from = slots[cells.indexOf(item)];
      const to = slots[slotIndex];
      item.style.transform = `translate(${to.left - from.left}px, ${to.top - from.top}px)`;
    };

    trackDrag(event, {
      cursor: 'grabbing',
      onMove: ({ dx, dy }) => {
        if (!moved && Math.hypot(dx, dy) < 4) return;

        if (!moved) {
          moved = true;
          grid.classList.add('is-sorting');
          cell.classList.add('is-dragging');
        }

        cell.style.transform = `translate(${dx}px, ${dy}px)`;

        // The place nearest the middle of the dragged preset is where it would land.
        const centre = slots[home];
        const target = nearestSlot(slots, centre.left + centre.width / 2 + dx, centre.top + centre.height / 2 + dy);
        if (order.indexOf(cell) === target) return;

        order = order.filter((item) => item !== cell);
        order.splice(target, 0, cell);
        order.forEach((item, slotIndex) => {
          if (item !== cell) place(item, slotIndex);
        });
      },
      onEnd: () => {
        if (!moved) return;

        // The click that follows the drag must not apply the preset.
        suppressPresetClick = true;
        window.setTimeout(() => {
          suppressPresetClick = false;
        }, 0);

        // Settle into the gap, then keep the new order.
        const landed = order.indexOf(cell);
        cell.classList.remove('is-dragging');
        cell.classList.add('is-dropping');
        place(cell, landed);

        window.setTimeout(() => {
          if (landed === home) {
            grid.classList.remove('is-sorting');
            cells.forEach((item) => {
              item.style.transform = '';
              item.classList.remove('is-dropping');
            });
          } else {
            movePreset(home, landed);
          }
        }, 140);
      },
    });
  };

  const keepRotation = (next, previous) => {
    if (!rotationLocked || !previous) return next;
    if (next.type === 'linear' && previous.type === 'linear') return { ...next, angle: previous.angle, to: previous.to };
    if (next.type === 'conic' && previous.type === 'conic') return { ...next, from: previous.from };
    return next;
  };

  panel?.addEventListener('click', (event) => {
    const target = event.target;
    const get = (selector) => target.closest(selector);

    const layerChip = get('[data-gd-layer]');
    if (layerChip) {
      layerIndex = Number(layerChip.dataset.gdLayer);
      stopIndex = 0;
      renderRoot();
      return;
    }

    if (get('[data-gd-add-layer]')) {
      editLayers((state) => {
        state.layers = state.layers.filter((layer) => !(layer.kind === 'raw' && /^none$/i.test(layer.css)));
        state.layers.unshift(presetLayer(0));
        layerIndex = 0;
        stopIndex = 0;
      });
      return;
    }

    if (get('[data-gd-dup]')) {
      editLayers((state) => state.layers.splice(layerIndex, 0, clone(state.layers[layerIndex])));
      return;
    }

    if (get('[data-gd-up]') || get('[data-gd-down]')) {
      const step = get('[data-gd-up]') ? -1 : 1;
      editLayers((state) => {
        const other = layerIndex + step;
        if (other < 0 || other >= state.layers.length) return;
        [state.layers[layerIndex], state.layers[other]] = [state.layers[other], state.layers[layerIndex]];
        layerIndex = other;
      });
      return;
    }

    if (get('[data-gd-remove-layer]')) {
      editLayers((state) => {
        state.layers.splice(layerIndex, 1);
        layerIndex = clamp(layerIndex, 0, Math.max(state.layers.length - 1, 0));
      });
      return;
    }

    // The collapsed Gradient row: build the editor only when it is opened.
    if (get('[data-gd-toggle]')) {
      open = !open;
      renderRoot();
      return;
    }

    const preset = get('[data-gd-apply]');
    if (preset) {
      if (suppressPresetClick) return;
      return applyPreset(copyOf(presetList[Number(preset.dataset.gdApply)].layer));
    }

    if (get('[data-gd-save-preset]')) return saveCurrentAsPreset();

    const remove = get('[data-gd-remove-preset]');
    if (remove) return removePreset(Number(remove.dataset.gdRemovePreset));

    if (get('[data-gd-restore-presets]')) {
      presetList = defaultPresets();
      storePresets();
      return renderRoot();
    }

    const type = get('[data-gd-type]');
    if (type) return mutate((layer, state, axis) => model.setType(layer, type.dataset.gdType, axis));

    if (get('[data-gd-repeat]')) return mutate((layer) => (layer.repeating = !layer.repeating));

    if (get('[data-gd-lock]')) {
      rotationLocked = !rotationLocked;
      renderRoot();
      return;
    }

    if (get('[data-gd-together]')) {
      moveTogether = !moveTogether;
      renderRoot();
      return;
    }

    const direction = get('[data-gd-dir]');
    if (direction) {
      return mutate((layer) => {
        layer.angle = Number(direction.dataset.gdDir);
        layer.to = '';
      });
    }

    const shape = get('[data-gd-shape]');
    if (shape) {
      return mutate((layer) => {
        layer.shape = shape.dataset.gdShape;
        const lengths = layer.size?.lengths;
        if (lengths) layer.size = { lengths: layer.shape === 'circle' ? [lengths[0]] : [lengths[0], { ...lengths[0] }] };
      });
    }

    const pad = get('[data-gd-pad]');
    if (pad) {
      const [x, y] = pad.dataset.gdPad.split(',').map(Number);
      return mutate((layer) => {
        layer.at = { x: { v: x * 50, u: '%' }, y: { v: y * 50, u: '%' } };
      });
    }

    if (get('[data-gd-reverse]')) {
      return mutate((layer, state, axis) => {
        model.reverseStops(layer, axis);
        stopIndex = lastStopIndex(layer) - stopIndex;
      });
    }

    if (get('[data-gd-even]')) return mutate((layer) => model.distributeStops(layer));

    if (get('[data-gd-copy]')) {
      const layer = selectedLayer(readState());
      const css = `background-image: ${model.layerCss(layer)};`;
      navigator.clipboard?.writeText(css).then(
        () => api.toast('Gradient CSS copied'),
        () => api.toast('Could not copy', true),
      );
      return;
    }

    if (get('[data-gd-add-stop]')) {
      return mutate((layer, state, axis) => {
        const ts = model.effectiveTs(layer, axis);
        let widest = 1;
        for (let index = 2; index < ts.length; index += 1) if (ts[index] - ts[index - 1] > ts[widest] - ts[widest - 1]) widest = index;
        stopIndex = model.addStop(layer, (ts[widest] + ts[widest - 1]) / 2, axis);
      });
    }

    const removeStop = get('[data-gd-remove-stop]');
    if (removeStop) {
      return mutate((layer) => {
        const index = Number(removeStop.dataset.gdRemoveStop);
        if (model.removeStop(layer, index)) stopIndex = clamp(index - 1, 0, lastStopIndex(layer));
      });
    }

    const band = get('[data-gd-band]');
    if (band) return mutate((layer, state, axis) => model.toggleBand(layer, Number(band.dataset.gdBand), axis));

    const hintToggle = get('[data-gd-hint-toggle]');
    if (hintToggle) return mutate((layer, state, axis) => model.toggleHint(layer, Number(hintToggle.dataset.gdHintToggle), axis));

    if (get('[data-gd-more]')) {
      moreOpen = !moreOpen;
      renderRoot();
    }
  });

  panel?.addEventListener('input', (event) => {
    const target = event.target;

    const picker = target.closest('[data-gd-picker]');
    if (picker) {
      const index = Number(picker.dataset.gdPicker);
      mutate((layer) => {
        const previous = model.parseColor(layer.stops[index].color);
        const next = model.parseColor(picker.value);
        layer.stops[index].color = model.formatColor({ ...next, a: previous ? previous.a : 1 });
      }, 'colors');
      return;
    }

    const fieldElement = target.closest('[data-gd-field]');
    if (!fieldElement) return;
    // Selects and the slider's final value are handled on `change`; text and the slider live.
    if (fieldElement.tagName === 'SELECT') return;
    handleField(fieldElement);
  });

  panel?.addEventListener(
    'change',
    (event) => {
      const target = event.target;

      if (target.closest('[data-gd-picker]')) {
        renderRoot();
        return;
      }

      const css = target.closest('[data-gd-css]');
      if (css) {
        const state = readState();
        api.setStyle(state.source, css.value.trim());
        syncCoreField(state.source, css.value.trim());
        api.syncRows();
        renderRoot();
        return;
      }

      const fieldElement = target.closest('[data-gd-field]');
      if (!fieldElement) return;
      if (fieldElement.tagName === 'SELECT') handleField(fieldElement);
      else if (fieldElement.type === 'range') renderRoot();
    },
    true,
  );

  // Selects a stop without rebuilding the widget (rebuilding while a field is being
  // clicked into would lose the caret): only the highlights and the extras panel change.
  const selectStop = (index) => {
    stopIndex = index;
    panel.querySelectorAll('[data-gd-row]').forEach((row) => row.classList.toggle('is-selected', Number(row.dataset.gdRow) === index));
    panel.querySelectorAll('[data-gd-stop]').forEach((stop) => stop.classList.toggle('is-selected', Number(stop.dataset.gdStop) === index));

    const extras = panel.querySelector('.gd-extras');
    const layer = selectedLayer(readState());
    if (extras && layer?.kind === 'gradient') extras.outerHTML = stopExtras(layer, axisFor(layer));
  };

  // Focusing a row's field selects its stop in the preview.
  panel?.addEventListener('focusin', (event) => {
    const row = event.target.closest('[data-gd-row]');
    if (row && Number(row.dataset.gdRow) !== stopIndex) selectStop(Number(row.dataset.gdRow));
  });

  panel?.addEventListener('keydown', (event) => {
    // On a focused preset: Alt + arrow keys move it, Delete removes it.
    const preset = event.target.closest?.('[data-gd-apply]');
    if (preset) {
      const index = Number(preset.dataset.gdApply);

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        removePreset(index);
      } else if (event.altKey && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        const step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
        movePreset(index, index + step);
        panel.querySelector(`[data-gd-apply="${clamp(index + step, 0, presetList.length - 1)}"]`)?.focus();
      }
      return;
    }

    const stop = event.target.closest('[data-gd-stop]');
    if (!stop) return;

    const index = Number(stop.dataset.gdStop);
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      mutate((layer) => {
        if (model.removeStop(layer, index)) stopIndex = clamp(index - 1, 0, lastStopIndex(layer));
      });
      return;
    }

    const steps = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };
    if (!steps[event.key]) return;
    event.preventDefault();
    mutate((layer, state, axis) => {
      const ts = model.effectiveTs(layer, axis);
      const amount = (steps[event.key] * (event.shiftKey ? 10 : 1)) / 100;
      stopIndex = model.moveStop(layer, index, clamp(ts[index] + amount, 0, 1), axis);
    }, 'focus');
    panel.querySelector(`[data-gd-stop="${stopIndex}"]`)?.focus();
  });
})();

export {};