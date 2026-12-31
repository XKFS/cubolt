// @ts-nocheck
/*
 * Feature: Animation section.
 *
 * A standalone inspector card (not part of Decoration) with:
 *   - preview object animated with the selected keyframes
 *   - animation name presets / new keyframes
 *   - duration + delay (ms)
 *   - easing presets
 *   - repeat / infinite, direction, fill mode, running / paused
 *   - keyframe timeline (opacity + transform tracks) with draggable stops
 *
 * All values are written as real animation-* declarations on the selected
 * rule, and @keyframes rules live in the editor CSS composer so they export
 * with the page.
 */
(() => {
  const api = window.CuboltProto;
  const shared = window.CuboltShared;
  if (!api || !api.addSector || !api.getEditor || !shared) return;

  const panel = document.querySelector('.design-panel');
  const { esc, clamp, round, splitTokens, trackDrag } = shared;
  const editor = api.getEditor();

  /* ------------------------------------------------------------------ *
   * Icons + easing diagrams
   * ------------------------------------------------------------------ */

  const icon = (body, cls = 'dec-icon') =>
    `<svg class="${cls}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  const CHEVRON = icon('<path d="M6 4l4 4-4 4"/>');
  const REFRESH = icon('<path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3"/>');
  const PLUS = icon('<path d="M8 3v10M3 8h10"/>');

  /* ------------------------------------------------------------------ *
   * Cubic bezier easing curve editor
   * ------------------------------------------------------------------ */

  const BEZIER_SETTINGS = {
    linear: { x1: 0, y1: 0, x2: 1, y2: 1 },
    ease: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 },
    'ease-in': { x1: 0.42, y1: 0, x2: 0.75, y2: 1 },
    'ease-out': { x1: 0, y1: 0, x2: 0.58, y2: 1 },
    'ease-in-out': { x1: 0.42, y1: 0, x2: 0.58, y2: 1 },
  };

  const parseBezier = (timing) => {
    const raw = String(timing ?? '').trim().toLowerCase();
    const match = raw.match(/^cubic-bezier\(([^)]+)\)$/);
    if (match) {
      const nums = match[1].split(',').map((part) => Number.parseFloat(part.trim()));
      if (nums.length >= 4 && nums.every(Number.isFinite)) {
        return {
          x1: clamp(nums[0], 0, 1),
          y1: clamp(nums[1], -0.5, 1.5),
          x2: clamp(nums[2], 0, 1),
          y2: clamp(nums[3], -0.5, 1.5),
        };
      }
    }
    const preset = BEZIER_SETTINGS[raw];
    return preset ? { ...preset } : { ...BEZIER_SETTINGS.ease };
  };

  const bezierString = (bez) =>
    `cubic-bezier(${round(bez.x1, 2)}, ${round(bez.y1, 2)}, ${round(bez.x2, 2)}, ${round(bez.y2, 2)})`;

  const bezierPoint = (x, y) => ({ x: 16 + x * 208, y: 104 - y * 88 });

  const bezierPathData = (bez) => {
    const start = bezierPoint(0, 0);
    const c1 = bezierPoint(bez.x1, bez.y1);
    const c2 = bezierPoint(bez.x2, bez.y2);
    const end = bezierPoint(1, 1);
    return `M${start.x} ${start.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}`;
  };

  const bezierSvg = (timing) => {
    const bez = parseBezier(timing);
    const start = bezierPoint(0, 0);
    const c1 = bezierPoint(bez.x1, bez.y1);
    const c2 = bezierPoint(bez.x2, bez.y2);
    const end = bezierPoint(1, 1);
    return `<div class="cb-curve" data-anim-curve>
      <svg viewBox="0 -32 240 176" role="img" aria-label="Cubic bezier curve">
        <line class="d" x1="16" y1="104" x2="224" y2="104" />
        <line class="d" x1="16" y1="16" x2="224" y2="16" />
        <line class="d" x1="16" y1="104" x2="224" y2="16" stroke-dasharray="3 4" />
        <path class="cb-curve__path" data-anim-curve-path d="${bezierPathData(bez)}" />
        <line class="cb-curve__arm" data-anim-curve-arm="1" x1="${start.x}" y1="${start.y}" x2="${c1.x}" y2="${c1.y}" />
        <line class="cb-curve__arm" data-anim-curve-arm="2" x1="${end.x}" y1="${end.y}" x2="${c2.x}" y2="${c2.y}" />
        <circle class="cb-curve__pt" data-anim-bezier-handle="1" cx="${c1.x}" cy="${c1.y}" r="5" />
        <circle class="cb-curve__pt" data-anim-bezier-handle="2" cx="${c2.x}" cy="${c2.y}" r="5" />
      </svg>
    </div>`;
  };

  const paintBezier = (root, bez) => {
    if (!root) return;
    const start = bezierPoint(0, 0);
    const c1 = bezierPoint(bez.x1, bez.y1);
    const c2 = bezierPoint(bez.x2, bez.y2);
    const end = bezierPoint(1, 1);
    root.querySelector('[data-anim-curve-path]')?.setAttribute('d', bezierPathData(bez));
    const arm1 = root.querySelector('[data-anim-curve-arm="1"]');
    if (arm1) {
      arm1.setAttribute('x1', String(start.x));
      arm1.setAttribute('y1', String(start.y));
      arm1.setAttribute('x2', String(c1.x));
      arm1.setAttribute('y2', String(c1.y));
    }
    const arm2 = root.querySelector('[data-anim-curve-arm="2"]');
    if (arm2) {
      arm2.setAttribute('x1', String(end.x));
      arm2.setAttribute('y1', String(end.y));
      arm2.setAttribute('x2', String(c2.x));
      arm2.setAttribute('y2', String(c2.y));
    }
    const h1 = root.querySelector('[data-anim-bezier-handle="1"]');
    if (h1) {
      h1.setAttribute('cx', String(c1.x));
      h1.setAttribute('cy', String(c1.y));
    }
    const h2 = root.querySelector('[data-anim-bezier-handle="2"]');
    if (h2) {
      h2.setAttribute('cx', String(c2.x));
      h2.setAttribute('cy', String(c2.y));
    }
  };

  const viz = (body) => `<svg class="cb-viz" viewBox="0 0 24 16" aria-hidden="true">${body}</svg>`;

  const EASING = [
    { value: 'linear', title: 'Linear', viz: viz('<path d="M3.5 13 L20.5 3" stroke-width="1.8"/><line class="d" x1="3" y1="13.5" x2="21" y2="13.5" stroke-width="0.8"/><line class="d" x1="3" y1="2.5" x2="3" y2="13.5" stroke-width="0.8"/>') },
    { value: 'ease', title: 'Ease', viz: viz('<path d="M3.5 13 C 6 5, 8 3, 20.5 3" stroke-width="1.8"/><line class="d" x1="3" y1="13.5" x2="21" y2="13.5" stroke-width="0.8"/><line class="d" x1="3" y1="2.5" x2="3" y2="13.5" stroke-width="0.8"/>') },
    { value: 'ease-in', title: 'Ease in', viz: viz('<path d="M3.5 13 C 11 13, 17 8, 20.5 3" stroke-width="1.8"/><line class="d" x1="3" y1="13.5" x2="21" y2="13.5" stroke-width="0.8"/><line class="d" x1="3" y1="2.5" x2="3" y2="13.5" stroke-width="0.8"/>') },
    { value: 'ease-out', title: 'Ease out', viz: viz('<path d="M3.5 13 C 7 8, 13 3, 20.5 3" stroke-width="1.8"/><line class="d" x1="3" y1="13.5" x2="21" y2="13.5" stroke-width="0.8"/><line class="d" x1="3" y1="2.5" x2="3" y2="13.5" stroke-width="0.8"/>') },
    { value: 'ease-in-out', title: 'Ease in out', viz: viz('<path d="M3.5 13 C 12 13, 12 3, 20.5 3" stroke-width="1.8"/><line class="d" x1="3" y1="13.5" x2="21" y2="13.5" stroke-width="0.8"/><line class="d" x1="3" y1="2.5" x2="3" y2="13.5" stroke-width="0.8"/>') },
  ];

  /* ------------------------------------------------------------------ *
   * Fields + rows
   * ------------------------------------------------------------------ */

  const UP = icon('<path d="M4 10l4-4 4 4"/>');
  const DOWN = icon('<path d="M4 6l4 4 4-4"/>');

  const field = ({ key, value = '', placeholder = '', affix = '', step = 0, cls = '', aria = '', extra = '' }) =>
    `<div class="cb-field${cls ? ` ${cls}` : ''}">
      <input data-anim="${esc(key)}"${extra} value="${esc(value)}" placeholder="${esc(
        placeholder,
      )}" inputmode="decimal" spellcheck="false" autocomplete="off"${aria ? ` aria-label="${esc(aria)}"` : ''} />
      ${affix ? `<span class="cb-affix">${esc(affix)}</span>` : ''}
      ${
        step
          ? `<span class="cb-step"><button type="button" tabindex="-1" data-anim-step="${esc(key)}" data-step="${step}" title="Increase" aria-label="Increase">${UP}</button><button type="button" tabindex="-1" data-anim-step="${esc(key)}" data-step="${-step}" title="Decrease" aria-label="Decrease">${DOWN}</button></span>`
          : ''
      }
    </div>`;

  const row = (label, control, { stack = false, set = false, cls = '' } = {}) =>
    `<div class="cb-row${stack ? ' cb-row--stack' : ''}${set ? ' is-set' : ''}${
      cls ? ` ${cls}` : ''
    }"><span class="cb-label">${esc(label)}</span>${stack ? `<div class="cb-stack">${control}</div>` : control}</div>`;

  const iconBtn = (attrs, glyph, title, label = title, pressed = null) =>
    `<button type="button" class="cb-iconbtn" ${attrs} title="${esc(title)}" aria-label="${esc(label)}"${
      pressed === null ? '' : ` aria-pressed="${pressed}"`
    }>${glyph}</button>`;

  const tabs = (items, active, keyAttr, cls = 'cb-tab--sm') =>
    `<div class="cb-tabs cb-tabs--fill" role="tablist">${items
      .map(
        (item) =>
          `<button type="button" role="tab" class="cb-tab ${item.viz ? 'cb-tab--viz' : cls}${
            item.value === active ? ' is-active' : ''
          }" ${keyAttr}="${esc(item.value)}" aria-selected="${item.value === active}"${
            item.title ? ` title="${esc(item.title)}" aria-label="${esc(item.title)}"` : ''
          }>${item.viz || esc(item.label)}</button>`,
      )
      .join('')}</div>`;

  const select = (key, options, active, extra = '') =>
    `<select class="cb-select" data-anim="${esc(key)}"${extra}>${options
      .map((value) => `<option value="${esc(value)}"${value === active ? ' selected' : ''}>${esc(value)}</option>`)
      .join('')}</select>`;

  /* ------------------------------------------------------------------ *
   * Animation model
   * ------------------------------------------------------------------ */

  const PRESET_STOPS = {
    'fade-in': [
      { offset: 0, opacity: '0', transform: '' },
      { offset: 100, opacity: '1', transform: '' },
    ],
    'slide-up': [
      { offset: 0, opacity: '0', transform: 'translateY(24px)' },
      { offset: 100, opacity: '1', transform: 'translateY(0)' },
    ],
    pulse: [
      { offset: 0, opacity: '', transform: 'scale(1)' },
      { offset: 50, opacity: '', transform: 'scale(1.06)' },
      { offset: 100, opacity: '', transform: 'scale(1)' },
    ],
    spin: [
      { offset: 0, opacity: '', transform: 'rotate(0deg)' },
      { offset: 100, opacity: '', transform: 'rotate(360deg)' },
    ],
  };
  const PRESET_NAMES = Object.keys(PRESET_STOPS);

  const ANIM_LONGHANDS = [
    'animation-name',
    'animation-duration',
    'animation-delay',
    'animation-timing-function',
    'animation-iteration-count',
    'animation-direction',
    'animation-fill-mode',
    'animation-play-state',
  ];

  const TIME_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:ms|s)$/i;
  const EASING_WORDS = ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end'];
  const DIRECTIONS = ['normal', 'reverse', 'alternate', 'alternate-reverse'];
  const FILLS = ['none', 'forwards', 'backwards', 'both'];

  const parseTimeMs = (raw, fallback = null) => {
    const text = String(raw ?? '').trim();
    if (!text) return fallback;
    const match = text.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*(ms|s)?$/i);
    if (!match) return fallback;
    const n = Number.parseFloat(match[1]);
    if (!Number.isFinite(n)) return fallback;
    const unit = (match[2] || 'ms').toLowerCase();
    return Math.round(unit === 's' ? n * 1000 : n);
  };

  const isTimingToken = (token) => {
    const lower = String(token ?? '').toLowerCase();
    return EASING_WORDS.includes(lower) || /^(cubic-bezier|steps|linear)\(/i.test(lower);
  };

  const isDirectionToken = (token) => DIRECTIONS.includes(String(token ?? '').toLowerCase());
  const isFillToken = (token) => FILLS.includes(String(token ?? '').toLowerCase());

  // Read the animation state from longhands, falling back to the shorthand
  // when an imported page only declares `animation`.
  const readAnimation = () => {
    const state = {
      name: '',
      durationMs: null,
      delayMs: null,
      timing: '',
      iteration: '',
      direction: '',
      fill: '',
      playState: '',
    };

    if (api.hasValue('animation')) {
      const raw = api.getValue('animation', '').trim();
      const entry = raw ? raw.split(',')[0].trim() : '';
      if (entry && entry !== 'none') {
        let times = 0;
        splitTokens(entry).forEach((token) => {
          const lower = token.toLowerCase();
          if (TIME_RE.test(token) || token === '0') {
            if (times === 0) state.durationMs = parseTimeMs(token, 0);
            else if (times === 1) state.delayMs = parseTimeMs(token, 0);
            times += 1;
          } else if (isTimingToken(token)) {
            state.timing = token;
          } else if (isDirectionToken(lower)) {
            state.direction = lower;
          } else if (isFillToken(lower)) {
            state.fill = lower;
          } else if (lower === 'running' || lower === 'paused') {
            state.playState = lower;
          } else if (lower === 'infinite' || /^\d+(?:\.\d+)?$/.test(lower)) {
            state.iteration = lower;
          } else {
            state.name = token;
          }
        });
      }
    }

    if (api.hasValue('animation-name')) state.name = api.getValue('animation-name', '').trim();
    if (api.hasValue('animation-duration')) {
      state.durationMs = parseTimeMs(api.getValue('animation-duration', ''), state.durationMs ?? 0);
    }
    if (api.hasValue('animation-delay')) {
      state.delayMs = parseTimeMs(api.getValue('animation-delay', ''), state.delayMs ?? 0);
    }
    if (api.hasValue('animation-timing-function')) {
      state.timing = api.getValue('animation-timing-function', '').trim();
    }
    if (api.hasValue('animation-iteration-count')) {
      state.iteration = api.getValue('animation-iteration-count', '').trim();
    }
    if (api.hasValue('animation-direction')) {
      state.direction = api.getValue('animation-direction', '').trim().toLowerCase();
    }
    if (api.hasValue('animation-fill-mode')) {
      state.fill = api.getValue('animation-fill-mode', '').trim().toLowerCase();
    }
    if (api.hasValue('animation-play-state')) {
      state.playState = api.getValue('animation-play-state', '').trim().toLowerCase();
    }
    return state;
  };

  // Materialise a shorthand into longhands before any individual field edit so
  // the shorthand does not silently win over our longhand.
  const materializeShorthand = () => {
    if (!api.hasValue('animation')) return;
    const info = readAnimation();
    api.setStyle('animation', '', { avoidStore: true });
    const writeIfMissing = (prop, value) => {
      if (!value || api.hasValue(prop)) return;
      api.setStyle(prop, value, { avoidStore: true });
    };
    writeIfMissing('animation-name', info.name || 'none');
    writeIfMissing('animation-duration', `${info.durationMs ?? 0}ms`);
    writeIfMissing('animation-timing-function', info.timing || 'ease');
    writeIfMissing('animation-delay', `${info.delayMs ?? 0}ms`);
    writeIfMissing('animation-iteration-count', info.iteration || '1');
    writeIfMissing('animation-direction', info.direction || 'normal');
    writeIfMissing('animation-fill-mode', info.fill || 'none');
    writeIfMissing('animation-play-state', info.playState || 'running');
  };

  const writeAnim = (prop, value, opts = {}) => {
    if (prop !== 'animation') materializeShorthand();
    api.setStyle(prop, value, opts);
  };

  /* ------------------------------------------------------------------ *
   * Keyframes stored in the CSS composer (@keyframes)
   * ------------------------------------------------------------------ */

  const cssc = () => editor.Css;

  const isKfRule = (rule, name) =>
    rule?.get?.('atRuleType') === 'keyframes' && rule?.get?.('mediaText') === name;

  const offsetFromSelector = (raw) => {
    const text = String(raw ?? '').trim().toLowerCase();
    if (text === 'from') return 0;
    if (text === 'to') return 100;
    const n = Number.parseFloat(text);
    return Number.isFinite(n) ? clamp(n, 0, 100) : 0;
  };

  const readKfStops = (name) => {
    if (!name) return [];
    const rules = cssc()
      .getAll()
      .filter((rule) => isKfRule(rule, name));
    const stops = rules.map((rule) => {
      const selector = rule.get('selectorsAdd') || rule.selectorsToString?.() || '';
      const style = rule.getStyle?.() || {};
      return {
        offset: offsetFromSelector(selector),
        opacity: typeof style.opacity === 'string' ? style.opacity : '',
        transform: typeof style.transform === 'string' ? style.transform : '',
      };
    });
    stops.sort((a, b) => a.offset - b.offset);
    return stops;
  };

  const writeKfStops = (name, stops) => {
    if (!name) return;
    const existing = cssc()
      .getAll()
      .filter((rule) => isKfRule(rule, name));
    if (existing.length) cssc().remove(existing);
    const sorted = stops
      .map((stop) => ({ ...stop, offset: clamp(Number(stop.offset) || 0, 0, 100) }))
      .sort((a, b) => a.offset - b.offset);
    const json = sorted
      .map((stop) => {
        const style = {};
        if (stop.opacity !== '' && stop.opacity != null) style.opacity = String(stop.opacity);
        if (stop.transform) style.transform = String(stop.transform);
        return {
          selectors: [],
          selectorsAdd: `${round(stop.offset, 2)}%`,
          atRuleType: 'keyframes',
          mediaText: name,
          style,
        };
      })
      .filter((rule) => Object.keys(rule.style).length);
    if (!json.length) return;
    cssc().addCollection(json);
  };

  const presetStops = (name) => {
    const base = PRESET_STOPS[name] || PRESET_STOPS['fade-in'];
    return base.map((stop) => ({ ...stop }));
  };

  const uniqueKfName = (base = 'custom-anim') => {
    const names = new Set(
      cssc()
        .getAll()
        .filter((rule) => rule?.get?.('atRuleType') === 'keyframes')
        .map((rule) => rule.get('mediaText')),
    );
    if (!names.has(base)) return base;
    let i = 2;
    while (names.has(`${base}-${i}`)) i += 1;
    return `${base}-${i}`;
  };

  const resolveName = (info) => info.name || 'fade-in';

  const resolveStops = (info) => {
    const name = resolveName(info);
    const stored = readKfStops(name);
    if (stored.length) return stored;
    return presetStops(name);
  };

  const ensureKeyframes = (name) => {
    if (!name) return;
    if (!readKfStops(name).length) writeKfStops(name, presetStops(name));
  };

  /* ------------------------------------------------------------------ *
   * View state
   * ------------------------------------------------------------------ */

  let animOpen = true;
  let activeKf = 0;
  let activeTrack = 'opacity';
  let selectedComponent = null;
  let suppressClick = false;

  const resetForSelection = () => {
    const selector = api.currentSelector();
    if (selector === selectedComponent) return;
    selectedComponent = selector;
    activeKf = 0;
    activeTrack = 'opacity';
  };

  /* ------------------------------------------------------------------ *
   * Render
   * ------------------------------------------------------------------ */

  const renderTimeline = (stops, name) => {
    activeKf = clamp(activeKf, 0, Math.max(0, stops.length - 1));
    const hasOpacity = stops.some((stop) => stop.opacity !== '');
    const hasTransform = stops.some((stop) => Boolean(stop.transform));
    const tracks = [];
    if (hasOpacity) tracks.push('opacity');
    if (hasTransform) tracks.push('transform');
    if (!tracks.length) tracks.push('opacity');
    if (!tracks.includes(activeTrack)) activeTrack = tracks[0];
    const activeStop = stops[activeKf] || null;
    const playheadLeft = activeStop ? round(activeStop.offset, 2) : 50;

    const trackMarkup = tracks
      .map(
        (track) => `<div class="cb-timeline__track">
          <span class="cb-timeline__name">${esc(track)}</span>
          <div class="cb-timeline__lane" data-anim-lane="${track}">
            <span class="cb-playhead" style="left:${playheadLeft}%"></span>
            ${stops
              .map(
                (stop, index) =>
                  `<button type="button" class="cb-kf${index === activeKf ? ' is-on' : ''}" data-anim-kf="${index}" data-anim-track="${esc(
                    track,
                  )}" style="--x:${round(stop.offset, 2)}%" aria-label="${round(stop.offset, 0)}%"></button>`,
              )
              .join('')}
          </div>
        </div>`,
      )
      .join('');

    return `<div class="cb-timeline" data-anim-timeline data-anim-name="${esc(name)}">
      <div class="cb-timeline__ruler"><span>0%</span><span>50%</span><span>100%</span></div>
      ${trackMarkup}
    </div>`;
  };

  const renderTimingCurve = (timing, set) => `<div class="dec-curve-block">
      ${bezierSvg(timing)}
      ${row(
        'Curve',
        field({
          key: 'timing',
          value: bezierString(parseBezier(timing)),
          type: 'text',
          cls: 'cb-field--mono cb-field--sm',
          aria: 'Cubic bezier',
        }),
        { stack: true, set },
      )}
    </div>`;

  const renderAnimation = () => {
    resetForSelection();
    const info = readAnimation();
    const name = resolveName(info);
    const stops = resolveStops(info);
    const hasOwnName = api.hasValue('animation-name') || api.hasValue('animation');
    const hasOwnDuration = api.hasValue('animation-duration') || api.hasValue('animation');
    const hasOwnDelay = api.hasValue('animation-delay') || api.hasValue('animation');
    const hasOwnTiming = api.hasValue('animation-timing-function') || api.hasValue('animation');
    const hasOwnIteration = api.hasValue('animation-iteration-count') || api.hasValue('animation');

    const durationMs = info.durationMs ?? 300;
    const delayMs = info.delayMs ?? 0;
    const timing = info.timing || 'ease';
    const iteration = info.iteration || '1';
    const direction = info.direction || 'normal';
    const fill = info.fill || 'none';
    const playState = info.playState || 'running';

    const nameOptions = [...PRESET_NAMES];
    if (activeTrack && !nameOptions.includes('opacity')) nameOptions.push('opacity');
    if (info.name && !nameOptions.includes(info.name)) nameOptions.push(info.name);
    if (!nameOptions.includes('')) nameOptions.unshift('');
    const nameSelect = `<select class="cb-select" data-anim="name">${nameOptions
      .map((value) => {
        const label = value === '' ? '— none —' : value === 'slide-up' ? 'slide-up' : value;
        return `<option value="${esc(value)}"${value === (info.name || '') ? ' selected' : ''}>${esc(label)}</option>`;
      })
      .join('')}<option value="__new">+ New keyframes</option></select>`;

    const easingTabs = tabs(EASING, timing, 'data-anim-ease', 'cb-tab--viz');
    const timeRow = `<div class="cb-cols-2">
      ${row(
        'Time',
        field({
          key: 'duration',
          value: String(durationMs),
          affix: 'ms',
          step: 10,
          aria: 'Animation duration',
        }),
        { stack: true, set: hasOwnDuration, cls: 'cb-row--stack' },
      )}
      ${row(
        'Delay',
        field({
          key: 'delay',
          value: String(delayMs),
          affix: 'ms',
          step: 10,
          aria: 'Animation delay',
        }),
        { stack: true, set: hasOwnDelay, cls: 'cb-row--stack' },
      )}
    </div>`;

    const repeatRow = row(
      'Repeat',
      `<div class="cb-cols-2">
        ${field({ key: 'repeat', value: iteration === 'infinite' ? '1' : iteration, step: 1, aria: 'Iteration count' })}
        <button type="button" class="cb-tab cb-tab--sm${iteration === 'infinite' ? ' is-active' : ''}" data-anim-repeat-inf aria-pressed="${
          iteration === 'infinite'
        }" title="Infinite" aria-label="Infinite">&#8734;</button>
      </div>`,
      { stack: true, set: hasOwnIteration },
    );

    const captionName = name || 'fade-in';
    const body = `
      ${row('Name', nameSelect, { stack: true, set: hasOwnName })}
      ${timeRow}
      ${row('Easing', easingTabs, { stack: true, set: hasOwnTiming })}
      ${renderTimingCurve(timing, hasOwnTiming)}
      ${repeatRow}
      ${row('Direction', select('direction', DIRECTIONS, direction), { stack: true, set: api.hasValue('animation-direction') })}
      ${row('Fill', select('fill', FILLS, fill), { stack: true, set: api.hasValue('animation-fill-mode') })}
      ${row(
        'State',
        tabs(
          [
            { value: 'running', label: 'Running' },
            { value: 'paused', label: 'Paused' },
          ],
          playState === 'paused' ? 'paused' : 'running',
          'data-anim-playstate',
        ),
        { stack: true, set: api.hasValue('animation-play-state') },
      )}
      ${renderTimeline(stops, captionName)}
      <div class="cb-inline">
        <button type="button" class="cb-btn cb-btn--sm" data-anim-add-kf>${PLUS}<span>Add keyframe</span></button>
      </div>`;

    return `<div class="cubolt-animation dec">
      <section class="cb-group dec-group--root${animOpen ? ' is-open' : ''}">
        <div class="cb-group__head">
          <button type="button" class="cb-group__toggle" data-anim-group="animation" aria-expanded="${animOpen}">${CHEVRON}Animation</button>
          <div class="cb-group__tools">${iconBtn('data-anim-reset="animation"', REFRESH, 'Reset Animation', 'Reset Animation')}</div>
        </div>
        <div class="cb-group__body">${animOpen ? `<div class="dec-pad">${body}</div>` : ''}</div>
      </section>
    </div>`;
  };

  api.addSector({ id: 'animation', label: 'Animation', render: renderAnimation }, { after: 'decoration', open: true });

  /* ------------------------------------------------------------------ *
   * Writes
   * ------------------------------------------------------------------ */

  const ensureAnimationName = (name) => {
    if (!name) return;
    ensureKeyframes(name);
    if (api.getValue('animation-name', '').trim() !== name) {
      writeAnim('animation-name', name);
    }
  };

  const writeAnimationField = (target, live) => {
    const key = target.dataset.anim;
    if (!key) return false;
    const raw = String(target.value ?? '').trim();
    const opts = live ? { avoidStore: true } : {};

    if (key === 'duration' || key === 'delay') {
      if (!raw) {
        writeAnim(key === 'duration' ? 'animation-duration' : 'animation-delay', '', opts);
        return !live;
      }
      const ms = parseTimeMs(raw, null);
      if (ms === null) return false;
      const prop = key === 'duration' ? 'animation-duration' : 'animation-delay';
      writeAnim(prop, `${clamp(ms, 0, 600000)}ms`, opts);
      return !live;
    }

    if (key === 'timing') {
      if (!raw) {
        writeAnim('animation-timing-function', '', opts);
        return !live;
      }
      const lower = raw.toLowerCase();
      if (EASING_WORDS.includes(lower)) {
        writeAnim('animation-timing-function', lower, opts);
        return !live;
      }
      const match = raw.match(/^cubic-bezier\(([^)]+)\)$/i);
      if (!match) return false;
      const nums = match[1].split(',').map((part) => Number.parseFloat(part.trim()));
      if (nums.length < 4 || !nums.every(Number.isFinite)) return false;
      const bez = {
        x1: clamp(nums[0], 0, 1),
        y1: clamp(nums[1], -0.5, 1.5),
        x2: clamp(nums[2], 0, 1),
        y2: clamp(nums[3], -0.5, 1.5),
      };
      writeAnim('animation-timing-function', bezierString(bez), opts);
      return !live;
    }

    if (key === 'repeat') {
      if (!raw) {
        writeAnim('animation-iteration-count', '', opts);
        return !live;
      }
      const lower = raw.toLowerCase();
      if (lower === 'infinite') writeAnim('animation-iteration-count', 'infinite', opts);
      else if (/^\d+(?:\.\d+)?$/.test(lower)) writeAnim('animation-iteration-count', lower, opts);
      else return false;
      return !live;
    }

    return false;
  };

  const clearAnimation = () => {
    const info = readAnimation();
    const name = info.name;
    ['animation', ...ANIM_LONGHANDS].forEach((prop) => {
      if (api.hasValue(prop)) api.setStyle(prop, '');
    });
    if (name) {
      const stillUsed = cssc()
        .getAll()
        .some((rule) => {
          const style = rule.getStyle?.() || {};
          return (
            String(style['animation-name'] || '')
              .split(',')
              .map((item) => item.trim())
              .includes(name) || new RegExp(`(^|[\\s,])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[\\s,])`).test(String(style.animation || ''))
          );
        });
      if (!stillUsed) {
        const rules = cssc()
          .getAll()
          .filter((rule) => isKfRule(rule, name));
        if (rules.length) cssc().remove(rules);
      }
    }
    activeKf = 0;
  };

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  const handleClick = (event) => {
    const target = event.target;
    if (!target?.closest) return;
    if (suppressClick) {
      suppressClick = false;
      return;
    }

    const groupToggle = target.closest('[data-anim-group]');
    if (groupToggle) {
      animOpen = !animOpen;
      api.refresh();
      return;
    }

    const reset = target.closest('[data-anim-reset]');
    if (reset) {
      clearAnimation();
      api.refresh();
      return;
    }

    const easeTab = target.closest('[data-anim-ease]');
    if (easeTab) {
      writeAnim('animation-timing-function', easeTab.dataset.animEase);
      api.refresh();
      return;
    }

    const repeatInf = target.closest('[data-anim-repeat-inf]');
    if (repeatInf) {
      const info = readAnimation();
      const next = info.iteration === 'infinite' ? '1' : 'infinite';
      writeAnim('animation-iteration-count', next);
      api.refresh();
      return;
    }

    const playStateTab = target.closest('[data-anim-playstate]');
    if (playStateTab) {
      writeAnim('animation-play-state', playStateTab.dataset.animPlaystate);
      api.refresh();
      return;
    }

    const step = target.closest('[data-anim-step]');
    if (step) {
      const input = step.closest('.cb-field')?.querySelector('input[data-anim]');
      if (input) {
        event.preventDefault();
        const current = Number.parseFloat(input.value);
        const delta = Number.parseFloat(step.dataset.step || '1');
        input.value = String(round((Number.isFinite(current) ? current : 0) + delta, 2));
        writeAnimationField(input, false);
        api.refresh();
      }
      return;
    }

    const kf = target.closest('[data-anim-kf]');
    if (kf) {
      const index = Number(kf.dataset.animKf);
      activeKf = Number.isFinite(index) ? index : 0;
      if (kf.dataset.animTrack) activeTrack = kf.dataset.animTrack;
      api.refresh();
      return;
    }

    const addKf = target.closest('[data-anim-add-kf]');
    if (addKf) {
      const info = readAnimation();
      const name = resolveName(info);
      const stops = resolveStops(info).map((stop) => ({ ...stop }));
      const current = stops[clamp(activeKf, 0, Math.max(0, stops.length - 1))] || {
        offset: 0,
        opacity: '0',
        transform: '',
      };
      const used = new Set(stops.map((stop) => Math.round(stop.offset)));
      let offset = 50;
      if (used.has(offset)) {
        const lower = stops
          .map((stop) => stop.offset)
          .filter((value) => value < offset)
          .sort((a, b) => b - a)[0];
        const upper = stops
          .map((stop) => stop.offset)
          .filter((value) => value > offset)
          .sort((a, b) => a - b)[0];
        if (lower != null && upper != null) offset = round((lower + upper) / 2, 1);
        else if (lower != null) offset = round((lower + 100) / 2, 1);
        else if (upper != null) offset = round(upper / 2, 1);
      }
      const next = { ...current, offset };
      stops.push(next);
      stops.sort((a, b) => a.offset - b.offset);
      writeKfStops(name, stops);
      ensureAnimationName(name);
      activeKf = stops.findIndex((stop) => stop === next);
      if (activeTrack !== 'transform') activeTrack = stops.some((stop) => stop.opacity !== '') ? 'opacity' : 'transform';
      api.refresh();
      return;
    }
  };

  const handleSelectChange = (target) => {
    if (target.matches('select[data-anim="name"]')) {
      let value = target.value;
      if (value === '__new') {
        value = uniqueKfName('custom-anim');
        writeKfStops(value, presetStops('fade-in'));
      } else if (value) {
        ensureKeyframes(value);
      }
      writeAnim('animation-name', value);
      activeKf = 0;
      api.refresh();
      return true;
    }
    if (target.matches('select[data-anim="direction"]')) {
      writeAnim('animation-direction', target.value);
      api.refresh();
      return true;
    }
    if (target.matches('select[data-anim="fill"]')) {
      writeAnim('animation-fill-mode', target.value);
      api.refresh();
      return true;
    }
    return false;
  };

  const handleChange = (target) => {
    if (!target?.matches?.('[data-anim]')) return;
    if (target.tagName === 'SELECT') {
      if (handleSelectChange(target)) return;
      return;
    }
    if (target.type === 'checkbox' || target.type === 'color') return;
    writeAnimationField(target, false);
    api.refresh();
  };

  const handleInput = (target) => {
    if (!target?.matches?.('[data-anim]')) return;
    if (target.tagName === 'SELECT' || target.type === 'checkbox' || target.type === 'color') return;
    writeAnimationField(target, true);
  };

  const handlePointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const target = event.target;
    if (!target?.closest) return;

    const bezHandle = target.closest('[data-anim-bezier-handle]');
    if (bezHandle) {
      event.preventDefault();
      const handle = Number(bezHandle.dataset.animBezierHandle) === 2 ? 2 : 1;
      const info = readAnimation();
      const bez = parseBezier(info.timing || 'ease');
      const root = bezHandle.closest('[data-anim-curve]') || bezHandle.closest('.cb-curve');
      const svg = root?.querySelector('svg') || root;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      let moved = false;
      trackDrag(event, {
        cursor: 'crosshair',
        onMove: ({ dx, dy, event: moveEvent }) => {
          if (!moved && Math.hypot(dx, dy) < 2) return;
          moved = true;
          const relX = clamp((moveEvent.clientX - rect.left) / (rect.width || 1), 0, 1);
          const relY = clamp((moveEvent.clientY - rect.top) / (rect.height || 1), 0, 1);
          const svgX = relX * 240;
          const svgY = relY * 176 - 32;
          const x = clamp((svgX - 16) / 208, 0, 1);
          const y = clamp((104 - svgY) / 88, -0.5, 1.5);
          if (handle === 1) {
            bez.x1 = x;
            bez.y1 = y;
          } else {
            bez.x2 = x;
            bez.y2 = y;
          }
          writeAnim('animation-timing-function', bezierString(bez), { avoidStore: true });
          paintBezier(root, bez);
          const input = root?.parentElement?.querySelector?.('input[data-anim="timing"]');
          if (input) input.value = bezierString(bez);
        },
        onEnd: () => {
          if (!moved) return;
          writeAnim('animation-timing-function', bezierString(bez));
          api.refresh();
        },
      });
      return;
    }

    const kf = target.closest('[data-anim-kf]');
    if (!kf) return;
    event.preventDefault();
    const index = Number(kf.dataset.animKf);
    const lane = kf.closest('.cb-timeline__lane');
    if (!lane || !Number.isFinite(index)) return;
    const info = readAnimation();
    const name = resolveName(info);
    const stops = resolveStops(info).map((stop) => ({ ...stop }));
    if (!stops[index]) return;
    activeKf = index;
    if (kf.dataset.animTrack) activeTrack = kf.dataset.animTrack;
    const rect = lane.getBoundingClientRect();
    let moved = false;
    trackDrag(event, {
      cursor: 'ew-resize',
      onMove: ({ dx, event: moveEvent }) => {
        if (!moved && Math.abs(dx) < 2) return;
        moved = true;
        const offset = clamp(((moveEvent.clientX - rect.left) / (rect.width || 1)) * 100, 0, 100);
        stops[index].offset = round(offset, 1);
        kf.style.setProperty('--x', `${round(offset, 1)}%`);
        lane.querySelectorAll('.cb-kf').forEach((marker) => {
          marker.classList.toggle('is-on', marker === kf);
        });
        const playhead = lane.querySelector('.cb-playhead');
        if (playhead) playhead.style.left = `${round(offset, 1)}%`;
      },
      onEnd: () => {
        if (!moved) return;
        suppressClick = true;
        setTimeout(() => {
          suppressClick = false;
        }, 0);
        stops.sort((a, b) => a.offset - b.offset);
        writeKfStops(name, stops);
        ensureAnimationName(name);
        activeKf = stops.findIndex((stop) => Math.abs(stop.offset - stops[Math.min(index, stops.length - 1)].offset) < 1e-6);
        api.refresh();
      },
    });
  };

  panel?.addEventListener('click', handleClick);
  panel?.addEventListener('input', (event) => handleInput(event.target));
  panel?.addEventListener('change', (event) => handleChange(event.target), true);
  panel?.addEventListener('pointerdown', handlePointerDown);
})();

export {};
