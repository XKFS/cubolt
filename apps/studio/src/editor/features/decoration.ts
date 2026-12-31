// @ts-nocheck
/*
 * Feature: UI-kit Decoration card.
 *
 * Replaces the stock Background / Border / Effects sectors with one Decoration
 * card: Background layers, Gradient editor, Border visual box, Outline, Border
 * image, Shadows, Text shadow, Opacity, Transform and Transition. Everything
 * reads and writes real CSS on the selected rule through window.CuboltProto;
 * gradients use CuboltGradientModel.
 */
import { ColorPickerPopup, pickerColorValue } from '../color-picker';

(() => {
  const api = window.CuboltProto;
  const shared = window.CuboltShared;
  const model = window.CuboltGradientModel;
  if (!api || !api.replaceSectors || !shared || !model) return;

  const panel = document.querySelector('.design-panel');
  const { esc, clamp, round, splitTokens, splitList, splitValue, toHex, trackDrag } = shared;

  /* ------------------------------------------------------------------ *
   * Icons, diagrams, fields
   * ------------------------------------------------------------------ */

  const icon = (body, cls = 'dec-icon') =>
    `<svg class="${cls}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  const CHEVRON = icon('<path d="M6 4l4 4-4 4"/>');
  const REFRESH = icon('<path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3"/>');
  const GRIP = icon('<circle cx="6" cy="4" r=".8" fill="currentColor" stroke="none"/><circle cx="10" cy="4" r=".8" fill="currentColor" stroke="none"/><circle cx="6" cy="8" r=".8" fill="currentColor" stroke="none"/><circle cx="10" cy="8" r=".8" fill="currentColor" stroke="none"/><circle cx="6" cy="12" r=".8" fill="currentColor" stroke="none"/><circle cx="10" cy="12" r=".8" fill="currentColor" stroke="none"/>');
  const EYE = icon('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="2"/>');
  const EYE_OFF = icon('<path d="M2 2l12 12M6.2 4A7.7 7.7 0 0 1 8 3.5c4 0 6.5 4.5 6.5 4.5a13 13 0 0 1-2.1 2.6M9.8 12A7.7 7.7 0 0 1 8 12.5C4 12.5 1.5 8 1.5 8a13 13 0 0 1 2-2.5"/>');
  const TRASH = icon('<path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.5 8h6l.5-8M6.7 7v4M9.3 7v4"/>');
  const PLUS = icon('<path d="M8 3v10M3 8h10"/>');
  const LINK = icon('<path d="M6.5 9.5l3-3M7 5l1-1a2.5 2.5 0 0 1 3.5 3.5L10 9M9 11l-1 1a2.5 2.5 0 0 1-3.5-3.5L6 7"/>');
  const COPY = icon('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v5.5a1 1 0 0 0 1 1h1.5"/>');
  const SLIDERS = icon('<path d="M3 5h10M3 11h10"/><circle cx="6" cy="5" r="1.5" fill="currentColor"/><circle cx="10" cy="11" r="1.5" fill="currentColor"/>');
  const SQUARE = icon('<rect x="3" y="3" width="10" height="10" rx="2"/>');
  const UP = icon('<path d="M4 10l4-4 4 4"/>');
  const DOWN = icon('<path d="M4 6l4 4 4-4"/>');

  const viz = (body) => `<svg class="cb-viz" viewBox="0 0 24 16" aria-hidden="true">${body}</svg>`;

  const VIZ = {
    bgAuto: '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect x="8.5" y="5.5" width="7" height="5" rx="0.8"/>',
    bgCover: '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f d" x="2.6" y="3" width="18.8" height="10" rx="1"/><line x1="5" y1="11" x2="9" y2="7"/><line x1="10" y1="11" x2="14" y2="7"/>',
    bgContain: '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f d" x="5.5" y="4" width="13" height="8" rx="1"/>',
    repNo: '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="4" y="4" width="3.4" height="3.4" rx="0.6"/>',
    repAll: '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="4" y="4" width="3.4" height="3.4" rx="0.6"/><rect class="f" x="9.5" y="4" width="3.4" height="3.4" rx="0.6"/><rect class="f" x="15" y="4" width="3.4" height="3.4" rx="0.6"/><rect class="f" x="4" y="9" width="3.4" height="3.4" rx="0.6"/><rect class="f" x="9.5" y="9" width="3.4" height="3.4" rx="0.6"/><rect class="f" x="15" y="9" width="3.4" height="3.4" rx="0.6"/>',
    repX: '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="4" y="6.3" width="3.4" height="3.4" rx="0.6"/><rect class="f" x="9.5" y="6.3" width="3.4" height="3.4" rx="0.6"/><rect class="f" x="15" y="6.3" width="3.4" height="3.4" rx="0.6"/>',
    repY: '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="9.3" y="3.2" width="3" height="3" rx="0.6"/><rect class="f" x="9.3" y="6.8" width="3" height="3" rx="0.6"/><rect class="f" x="9.3" y="10.4" width="3" height="3" rx="0.6"/>',
    repSpace: '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="4" y="4.6" width="3.2" height="3.2" rx="0.6"/><rect class="f" x="10.3" y="4.6" width="3.2" height="3.2" rx="0.6"/><rect class="f" x="16.6" y="4.6" width="3.2" height="3.2" rx="0.6"/>',
    repRound: '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="3.5" y="4" width="5.5" height="8" rx="0.6"/><rect class="f" x="9.2" y="4" width="5.5" height="8" rx="0.6"/><rect class="f" x="14.9" y="4" width="5.5" height="8" rx="0.6"/>',
    gradLinear: '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><line class="d" x1="5" y1="12" x2="19" y2="4"/><line class="d" x1="5" y1="8" x2="19" y2="8" stroke-dasharray="0.1 0.1"/><line class="d" x1="5" y1="14" x2="19" y2="6"/>',
    gradRadial: '<circle cx="12" cy="8" r="2"/><circle class="d" cx="12" cy="8" r="4.6"/><circle class="d" cx="12" cy="8" r="7"/>',
    gradConic: '<circle cx="12" cy="8" r="6.6"/><line x1="12" y1="8" x2="12" y2="1.4"/><line x1="12" y1="8" x2="18" y2="11"/><line class="d" x1="12" y1="8" x2="6.2" y2="11.4"/>',
    styleNone: '<circle cx="12" cy="8" r="4.6"/><line x1="8.8" y1="11.2" x2="15.2" y2="4.8"/>',
    styleSolid: '<line x1="3" y1="8" x2="21" y2="8" stroke-width="2.6"/>',
    styleDashed: '<line x1="3" y1="8" x2="21" y2="8" stroke-width="2.6" stroke-dasharray="4.2 3"/>',
    styleDotted: '<line x1="3.5" y1="8" x2="20.5" y2="8" stroke-width="2.6" stroke-dasharray="0.1 4.2"/>',
    styleDouble: '<line x1="3" y1="6" x2="21" y2="6" stroke-width="1.5"/><line x1="3" y1="10" x2="21" y2="10" stroke-width="1.5"/>',
    styleGroove: '<line class="d" x1="3" y1="6.4" x2="21" y2="6.4" stroke-width="1.7"/><line x1="3" y1="9.6" x2="21" y2="9.6" stroke-width="1.7"/>',
    styleRidge: '<line x1="3" y1="6.4" x2="21" y2="6.4" stroke-width="1.7"/><line class="d" x1="3" y1="9.6" x2="21" y2="9.6" stroke-width="1.7"/>',
  };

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

  const field = ({ key, value = '', placeholder = '', pre = '', affix = '', axis = '', type = 'decimal', step = 0, extra = '', cls = '', aria = '' }) =>
    `<div class="cb-field${cls ? ` ${cls}` : ''}">${
      pre ? `<span class="cb-affix cb-affix--pre">${esc(pre)}</span>` : ''
    }<input data-dec="${esc(key)}"${extra} value="${esc(value)}" placeholder="${esc(
      placeholder,
    )}" ${type === 'text' ? '' : `inputmode="${type}"`}${axis ? ` data-axis="${esc(axis)}"` : ''} spellcheck="false" autocomplete="off"${
      aria ? ` aria-label="${esc(aria)}"` : ''
    } />${affix ? `<span class="cb-affix">${esc(affix)}</span>` : ''}${
      step
        ? `<span class="cb-step"><button type="button" tabindex="-1" data-dec-step="${esc(key)}" data-step="${step}" title="Increase" aria-label="Increase">${UP}</button><button type="button" tabindex="-1" data-dec-step="${esc(
            key,
          )}" data-step="${-step}" title="Decrease" aria-label="Decrease">${DOWN}</button></span>`
        : ''
    }</div>`;

  const row = (label, control, { set = false, stack = false, top = false, cls = '' } = {}) =>
    `<div class="cb-row${stack ? ' cb-row--stack' : ''}${top ? ' cb-row--top' : ''}${
      set ? ' is-set' : ''
    }${cls ? ` ${cls}` : ''}"><span class="cb-label">${esc(label)}</span>${
      stack ? `<div class="cb-stack">${control}</div>` : control
    }</div>`;

  const iconBtn = (attrs, glyph, title, label = title, pressed = null) =>
    `<button type="button" class="cb-iconbtn" ${attrs} title="${esc(title)}" aria-label="${esc(label)}"${
      pressed === null ? '' : ` aria-pressed="${pressed}"`
    }>${glyph}</button>`;

  const group = (id, title, body, reset) => {
    const open = openGroups.has(id);
    return `<section class="cb-group${open ? ' is-open' : ''}">
      <div class="cb-group__head">
        <button type="button" class="cb-group__toggle" data-dec-group="${esc(id)}" aria-expanded="${open}">${CHEVRON}${esc(title)}</button>
        <div class="cb-group__tools">${iconBtn(`data-dec-reset="${esc(reset)}"`, REFRESH, `Reset ${title}`, `Reset ${title}`)}</div>
      </div>
      <div class="cb-group__body">${body}</div>
    </section>`;
  };

  /* ------------------------------------------------------------------ *
   * Colour helpers and picker
   * ------------------------------------------------------------------ */

  const colorData = (value, fallback = '#000000') => {
    const parsed = model.parseColor(value);
    if (!parsed) return { r: 0, g: 0, b: 0, a: 1, hex: toHex(value, fallback), alpha: 1 };
    const hex = `#${[parsed.r, parsed.g, parsed.b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
    return { ...parsed, hex, alpha: parsed.a };
  };

  const rgbaCss = ({ r, g, b, a }) =>
    a >= 0.995 ? `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}` : `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${round(a, 2)})`;

  const withAlpha = (value, alpha) => {
    const c = colorData(value);
    return rgbaCss({ ...c, a: clamp(alpha, 0, 1) });
  };

  const openPicker = (anchor, initial, onChange, onCommit) => {
    let changed = false;
    let last = initial;
    ColorPickerPopup.toggle({
      anchor,
      color: initial || '#000000',
      onChange: (color) => {
        changed = true;
        last = pickerColorValue(color);
        onChange(last, color);
      },
      onClose: () => {
        if (!changed) return;
        changed = false;
        onCommit(last);
      },
    });
  };

  const colorField = ({ kind, color, value, placeholder = '', alpha = null, extra = '', showHash = true }) => {
    const c = colorData(color || '#000000');
    const textValue = value !== undefined ? value : showHash ? c.hex : c.hex.slice(1).toUpperCase();
    const alphaMarkup = alpha
      ? `<span class="cb-affix dec-alpha-affix"><input class="dec-alpha-input" data-dec="${esc(alpha)}" data-index="${esc(extra)}" value="${Math.round(c.a * 100)}" inputmode="numeric" aria-label="Alpha" />%</span>`
      : '';
    const hiddenInput = extra ? ` data-index="${esc(extra)}"` : '';
    return `<div class="cb-field cb-color">
      <label class="cb-swatch" style="--swatch:${esc(c.hex)};--c:${esc(c.hex)}" title="Pick colour">
        <input type="color" data-dec-color="${esc(kind)}"${hiddenInput} value="${esc(c.hex)}" aria-label="Pick colour" />
      </label>
      <input data-dec="${esc(kind)}-text"${hiddenInput} value="${esc(textValue)}" placeholder="${esc(
        placeholder,
      )}" spellcheck="false" autocomplete="off" aria-label="Colour" />${alphaMarkup}
    </div>`;
  };

  /* ------------------------------------------------------------------ *
   * View state
   * ------------------------------------------------------------------ */

  const openGroups = new Set([
    'decoration',
    'background',
    'gradient',
    'border',
    'shadows',
    'text-shadow',
    'opacity',
    'effects',
    'backdrop',
    'transform',
    '3d',
    'transition',
    'clip-path',
    'mask',
    'shape-outside',
    'container',
    'containment',
  ]);
  const openBgLayers = new Set([0]);
  const openShadows = new Set([0]);
  let activeStop = 1;
  let gradView = 'bar';
  let activeShadow = 0;
  let activeText = 0;
  let activeTransition = 0;
  let activeBorderSide = 'all';
  let linkSides = false;
  let linkCorners = true;
  let selectedComponent = null;
  const bgStash = new Map();
  let hiddenBox = [];
  let hiddenText = [];
  let suppressClick = false;

  const resetForSelection = () => {
    const selector = api.currentSelector();
    if (selector === selectedComponent) return;
    selectedComponent = selector;
    activeStop = 1;
    activeShadow = 0;
    activeText = 0;
    activeTransition = 0;
    activeBorderSide = 'all';
    hiddenBox = [];
    hiddenText = [];
    bgStash.clear();
  };

  /* ------------------------------------------------------------------ *
   * Background model access
   * ------------------------------------------------------------------ */

  const BG_DEFAULTS = {
    size: 'auto',
    position: '0% 0%',
    repeat: 'repeat',
    attach: 'scroll',
    clip: 'border-box',
    origin: 'padding-box',
    blend: 'normal',
  };

  const bgRead = () => {
    if (api.hasValue('background-image')) {
      return { source: 'background-image', ...model.parseBackground(api.getValue('background-image', ''), 'background-image') };
    }
    if (api.hasValue('background')) {
      const raw = api.getValue('background', '');
      if (/gradient\(|url\(/i.test(raw)) {
        return { source: 'background', ...model.parseBackground(raw, 'background') };
      }
    }
    return { source: null, layers: [], trailing: '', important: false };
  };

  const bgColors = new Set(['background-color']);
  const bgSerialize = (bg, source = bg.source || 'background-image') => {
    const layers = bg.layers.map((layer) => layer._raw || layer);
    return model.serializeBackground({ layers, trailing: bg.trailing, important: bg.important }, source);
  };

  const bgWrite = (bg, { live = false, source = bg.source || 'background-image' } = {}) => {
    if (!bg.layers.length) {
      if (source === 'background') api.setStyle('background', '');
      else api.setStyle('background-image', '');
      return;
    }
    const value = bgSerialize(bg, source);
    api.setStyle(source, value, live ? { avoidStore: true } : {});
  };

  const parseBgExtra = (extra) => {
    const text = String(extra || '').trim();
    const tokens = [];
    splitTokens(text).forEach((token) => {
      let depth = 0;
      let current = '';
      for (const char of token) {
        if (char === '(') depth += 1;
        if (char === ')') depth = Math.max(0, depth - 1);
        if (char === '/' && depth === 0) {
          if (current) tokens.push(current);
          tokens.push('/');
          current = '';
        } else {
          current += char;
        }
      }
      if (current) tokens.push(current);
    });
    const meta = { ...BG_DEFAULTS };
    if (!tokens.length) return meta;
    const repeatSet = new Set(['repeat', 'no-repeat', 'repeat-x', 'repeat-y', 'space', 'round']);
    const attachSet = new Set(['scroll', 'fixed', 'local']);
    const boxSet = new Set(['border-box', 'padding-box', 'content-box', 'text']);
    const blendSet = new Set(['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity']);
    const pos = [];
    const boxes = [];
    let slash = -1;
    tokens.forEach((token, index) => {
      if (token === '/') slash = index;
    });
    tokens.forEach((token, index) => {
      const lower = token.toLowerCase();
      if (lower === '/') return;
      if (slash > -1 && index > slash) return;
      if (repeatSet.has(lower)) meta.repeat = lower;
      else if (attachSet.has(lower)) meta.attach = lower;
      else if (boxSet.has(lower)) boxes.push(lower);
      else if (blendSet.has(lower)) meta.blend = lower;
      else if (lower !== 'none') pos.push(token);
    });
    if (pos.length) meta.position = pos.slice(0, 2).join(' ');
    if (slash > -1) {
      const sizes = [];
      for (let i = slash + 1; i < tokens.length; i += 1) {
        const lower = tokens[i].toLowerCase();
        if (repeatSet.has(lower) || attachSet.has(lower) || boxSet.has(lower) || blendSet.has(lower)) break;
        sizes.push(tokens[i]);
      }
      if (sizes.length) meta.size = sizes.slice(0, 2).join(' ');
    }
    if (boxes.length === 1) {
      meta.origin = boxes[0];
      meta.clip = boxes[0];
    } else if (boxes.length >= 2) {
      meta.origin = boxes[0];
      meta.clip = boxes[1];
    }
    return meta;
  };

  const serializeBgExtra = (meta) => {
    const parts = [];
    const pos = meta.position || BG_DEFAULTS.position;
    const size = meta.size || BG_DEFAULTS.size;
    if (size !== BG_DEFAULTS.size) {
      parts.push(pos, '/', size);
    } else if (pos !== BG_DEFAULTS.position) {
      parts.push(pos);
    }
    if (meta.repeat && meta.repeat !== BG_DEFAULTS.repeat) parts.push(meta.repeat);
    if (meta.attach && meta.attach !== BG_DEFAULTS.attach) parts.push(meta.attach);
    if (meta.origin && meta.origin !== BG_DEFAULTS.origin) parts.push(meta.origin);
    if (meta.clip && meta.clip !== BG_DEFAULTS.clip) parts.push(meta.clip);
    if (meta.blend && meta.blend !== BG_DEFAULTS.blend) parts.push(meta.blend);
    return parts.join(' ');
  };

  const bgLonghandValue = (prop, index, count) => {
    const raw = api.getValue(prop, '');
    if (raw) {
      const items = splitList(raw);
      if (index < items.length && items[index]) return items[index];
      if (items.length === 1 && items[0]) return items[0];
    }
    const computed = api.computedValue(prop);
    if (computed) {
      const items = splitList(computed);
      if (index < items.length && items[index]) return items[index];
      if (items[0]) return items[0];
    }
    return '';
  };

  const bgLayerMeta = (bg, index) => {
    if (bg.source === 'background') return parseBgExtra(bg.layers[index].extra || '');
    const count = bg.layers.length;
    const get = (prop, fallbackKey) => {
      const value = bgLonghandValue(prop, index, count);
      return value || BG_DEFAULTS[fallbackKey] || '';
    };
    const origin = get('background-origin', 'origin');
    const clip = get('background-clip', 'clip');
    return {
      size: get('background-size', 'size'),
      position: get('background-position', 'position'),
      repeat: get('background-repeat', 'repeat'),
      attach: get('background-attachment', 'attach'),
      blend: get('background-blend-mode', 'blend'),
      origin,
      clip,
    };
  };

  const setBgLayerMeta = (bg, index, patch, { live = false } = {}) => {
    const count = bg.layers.length;
    if (bg.source === 'background') {
      const meta = { ...parseBgExtra(bg.layers[index].extra || ''), ...patch };
      bg.layers[index].extra = serializeBgExtra(meta);
      bgWrite(bg, { live, source: 'background' });
      return;
    }
    const map = {
      size: 'background-size',
      position: 'background-position',
      repeat: 'background-repeat',
      attach: 'background-attachment',
      clip: 'background-clip',
      origin: 'background-origin',
      blend: 'background-blend-mode',
    };
    // If the layer came from a shorthand, split it into background-image +
    // longhands first so the edit has a concrete property to target.
    if (!api.hasValue('background-image')) {
      const image = model.serializeBackground(
        { layers: bg.layers.map((l) => l._raw || l), trailing: '', important: bg.important },
        'background-image',
      );
      api.setStyle('background-image', image, live ? { avoidStore: true } : {});
      if (bg.trailing) api.setStyle('background-color', bg.trailing, live ? { avoidStore: true } : {});
      api.setStyle('background', '', live ? { avoidStore: true } : {});
      bg.source = 'background-image';
    }
    Object.entries(patch).forEach(([key, value]) => {
      const prop = map[key];
      if (!prop) return;
      const existing = api.getValue(prop, '');
      const items = existing ? splitList(existing) : [];
      const fallback = BG_DEFAULTS[key];
      for (let i = 0; i < count; i += 1) {
        const current = items[i] || (items.length === 1 ? items[0] : '') || fallback;
        if (!items[i] && items.length) items.push(current);
      }
      const out = [];
      for (let i = 0; i < count; i += 1) {
        if (i === index) out.push(value);
        else out.push(items[i] || (items.length === 1 ? items[0] : '') || fallback);
      }
      api.setStyle(prop, out.join(', '), live ? { avoidStore: true } : {});
    });
  };

  const activeBgColor = () => {
    if (api.hasValue('background-color')) return api.getValue('background-color', '');
    const bg = bgRead();
    if (bg.trailing) return bg.trailing;
    if (api.hasValue('background')) {
      const parsed = model.parseBackground(api.getValue('background', ''), 'background');
      if (parsed.trailing) return parsed.trailing;
    }
    return api.computedValue('background-color') || 'transparent';
  };

  const bgLayerTitle = (layer) => layer._raw ? layer._raw.css : model.layerCss(layer);

  const layerFromCss = (css) => model.parseGradient(css) || { kind: 'raw', css, extra: '' };

  const makeBgLayer = () =>
    model.newLayer('linear', [['#4f4f4f', 0], ['#1b1b1b', 100]], { angle: 180 });

  /* ------------------------------------------------------------------ *
   * Background card
   * ------------------------------------------------------------------ */

  const BG_POSITIONS = ['0% 0%', '50% 0%', '100% 0%', '0% 50%', '50% 50%', '100% 50%', '0% 100%', '50% 100%', '100% 100%'];

  const posNumber = (token, fallback) => {
    const text = String(token ?? '').trim().toLowerCase();
    const words = { left: 0, top: 0, center: 50, right: 100, bottom: 100 };
    if (text in words) return words[text];
    const m = text.match(/^(-?\d*\.?\d+)/);
    return m ? Number.parseFloat(m[1]) : fallback;
  };

  const positionXY = (position, i = 0) => {
    const tokens = splitTokens(position || '0% 0%');
    let xToken = tokens[0] || '0%';
    let yToken = tokens[1] || '50%';
    const isY = (t) => /^(top|bottom)$/i.test(t);
    const isX = (t) => /^(left|right)$/i.test(t);
    if (isY(xToken) || isX(yToken)) [xToken, yToken] = [yToken, xToken];
    return { x: posNumber(xToken, 0), y: posNumber(yToken, 50) };
  };

  const renderBackground = (bg) => {
    const color = activeBgColor();
    const ownColor = api.hasValue('background-color')
      ? api.getValue('background-color', '')
      : bg.trailing || '';
    const layers = bg.layers;
    const items = layers
      .map((layer, index) => {
        const css = bgLayerTitle(layer);
        const hidden = bgStash.has(index);
        const open = openBgLayers.has(index);
        const meta = bgLayerMeta(bg, index);
        const size = (meta.size || 'auto').toLowerCase();
        const repeat = (meta.repeat || 'repeat').toLowerCase();
        const attach = (meta.attach || 'scroll').toLowerCase();
        const pos = meta.position || '0% 0%';
        const xy = positionXY(pos, index);
        const posCanon = `${xy.x}% ${xy.y}%`;
        const swatch = hidden
          ? ''
          : layer.kind === 'gradient'
            ? `linear-gradient(${esc(css.replace(/^[^(]*\(/, '').replace(/\)$/, ''))})`
            : css;
        const body = `
          ${row('Size', tabs([
            { value: 'auto', title: 'Auto', viz: viz(VIZ.bgAuto) },
            { value: 'cover', title: 'Cover', viz: viz(VIZ.bgCover) },
            { value: 'contain', title: 'Contain', viz: viz(VIZ.bgContain) },
          ], size, 'data-dec-bg-size', 'cb-tab--viz') + '<span hidden data-dec-bg-size-layer="' + index + '"></span>', { stack: true, set: api.hasValue('background-size'), cls: 'dec-bg-size' })}
          ${row('Position', `<div class="cb-inline"><div class="cb-pad" role="group" aria-label="Background position">${BG_POSITIONS.map(
            (point) =>
              `<button type="button" data-dec-bg-pos="${point}" data-dec-bg-layer="${index}" aria-pressed="${
                posCanon === point || (point === '0% 0%' && pos.trim().toLowerCase() === 'left top')
              }" title="${point}" aria-label="${point}"></button>`,
          ).join('')}</div><div class="cb-stack cb-grow">${field({
            key: 'bg-pos-x',
            extra: ` data-index="${index}"`,
            value: String(xy.x),
            affix: '%',
            axis: 'x',
            cls: 'cb-field--sm',
          })}${field({
            key: 'bg-pos-y',
            extra: ` data-index="${index}"`,
            value: String(xy.y),
            affix: '%',
            axis: 'y',
            cls: 'cb-field--sm',
          })}</div></div>`, { set: api.hasValue('background-position') || api.hasValue('background') })}
          ${row('Repeat', tabs([
            { value: 'no-repeat', title: 'No repeat', viz: viz(VIZ.repNo) },
            { value: 'repeat', title: 'Repeat', viz: viz(VIZ.repAll) },
            { value: 'repeat-x', title: 'Repeat X', viz: viz(VIZ.repX) },
            { value: 'repeat-y', title: 'Repeat Y', viz: viz(VIZ.repY) },
            { value: 'space', title: 'Space', viz: viz(VIZ.repSpace) },
            { value: 'round', title: 'Round', viz: viz(VIZ.repRound) },
          ], repeat, 'data-dec-bg-repeat', 'cb-tab--viz') + '<span hidden data-dec-bg-repeat-layer="' + index + '"></span>', { stack: true, set: api.hasValue('background-repeat'), cls: 'dec-bg-repeat' })}
          ${row('Attach', tabs([
            { value: 'scroll', label: 'Scroll' },
            { value: 'fixed', label: 'Fixed' },
            { value: 'local', label: 'Local' },
          ], attach, 'data-dec-bg-attach'), { stack: true, set: api.hasValue('background-attachment'), cls: 'dec-bg-attach' })}
          ${row('Clip', `<select class="cb-select" data-dec-bg-select="clip" data-index="${index}">${['border-box', 'padding-box', 'content-box', 'text'].map((v) => `<option value="${v}"${meta.clip === v ? ' selected' : ''}>${v}</option>`).join('')}</select>`, { set: api.hasValue('background-clip') })}
          ${row('Origin', `<select class="cb-select" data-dec-bg-select="origin" data-index="${index}">${['padding-box', 'border-box', 'content-box'].map((v) => `<option value="${v}"${meta.origin === v ? ' selected' : ''}>${v}</option>`).join('')}</select>`, { set: api.hasValue('background-origin') })}
          ${row('Blend', `<select class="cb-select" data-dec-bg-select="blend" data-index="${index}">${['normal', 'multiply', 'screen', 'overlay', 'luminosity'].map((v) => `<option value="${v}"${meta.blend === v ? ' selected' : ''}>${v}</option>`).join('')}</select>`, { set: api.hasValue('background-blend-mode') })}
        `;
        return `<div class="cb-item${open ? ' is-open' : ''}${hidden ? ' is-off' : ''}">
          <div class="cb-item__head">
            <span class="cb-item__grip">${GRIP}</span>
            <span class="cb-swatch" style="background:${esc(swatch || 'transparent')};--swatch:${esc(hidden ? 'transparent' : css)}"></span>
            <button type="button" class="cb-item__title" data-dec-bg-toggle="${index}">${esc(css || 'none')}</button>
            ${iconBtn(`data-dec-bg-eye="${index}"`, hidden ? EYE_OFF : EYE, 'Toggle', 'Toggle', !hidden)}
            ${iconBtn(`data-dec-bg-remove="${index}"`, TRASH, 'Remove', 'Remove')}
          </div>
          ${open ? `<div class="cb-item__body">${body}</div>` : ''}
        </div>`;
      })
      .join('');
    const body = `
      ${row('Color', colorField({
        kind: 'bg-color',
        color,
        value: ownColor,
        placeholder: colorData(color).hex.slice(1).toUpperCase(),
        showHash: false,
      }), { stack: true, set: api.hasValue('background-color') || Boolean(bg.trailing) })}
      <div class="cb-caption">Layers</div>
      <div class="cb-repeat">${items}</div>
      <button type="button" class="cb-btn cb-btn--dashed cb-btn--block" data-dec="bg-add">${PLUS}<span>Add layer</span></button>`;
    return group(
      'background',
      'Background',
      body,
      'background-color,background-image,background,border-image',
    );
  };

  /* ------------------------------------------------------------------ *
   * Gradient card
   * ------------------------------------------------------------------ */

  const GRAD_TYPES = [
    { value: 'linear', title: 'Linear', viz: viz(VIZ.gradLinear) },
    { value: 'radial', title: 'Radial', viz: viz(VIZ.gradRadial) },
    { value: 'conic', title: 'Conic', viz: viz(VIZ.gradConic) },
  ];

  const findGradient = (bg) => {
    for (let i = 0; i < bg.layers.length; i += 1) {
      if (bg.layers[i].kind === 'gradient') return i;
    }
    return -1;
  };

  const gradTitle = (layer) => model.gradientCss(layer);

  const gradGeometry = (layer) => {
    const size = { w: 272, h: 156 };
    const axis = model.makeAxis(layer, size, { inset: 8 });
    const k = 156 / 100;
    return { size, axis, k };
  };

  const gradientView = (layer, index, bg) => {
    const stops = layer.stops;
    activeStop = clamp(activeStop, 0, stops.length - 1);
    const { axis, k } = gradGeometry(layer);
    const ts = model.effectiveTs(layer, axis);
    const css = gradTitle(layer);
    const point = (p) => ({ x: round(p.x * k, 2), y: round(p.y * k, 2) });
    let lines = '';
    let rings = '';
    let handles = '';

    if (layer.type === 'linear') {
      const a = point(axis.chord.a);
      const b = point(axis.chord.b);
      lines = `<line class="halo" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/><line class="ln" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
    } else if (layer.type === 'radial') {
      const c = point(axis.center);
      rings = `<ellipse class="ring" cx="${c.x}" cy="${c.y}" rx="${round(axis.rx * k, 2)}" ry="${round(axis.ry * k, 2)}"/><line class="ln" x1="${c.x}" y1="${c.y}" x2="${round(axis.chord.b.x * k, 2)}" y2="${round(axis.chord.b.y * k, 2)}"/>`;
    } else {
      const c = point(axis.center);
      const r = round(axis.ring * k, 2);
      const p0 = point(axis.point(0));
      const p1 = point(axis.point(1 / 3));
      const p2 = point(axis.point(2 / 3));
      rings = `<circle class="ring" cx="${c.x}" cy="${c.y}" r="${r}"/><line class="halo" x1="${c.x}" y1="${c.y}" x2="${p0.x}" y2="${p0.y}"/><line class="ln" x1="${c.x}" y1="${c.y}" x2="${p0.x}" y2="${p0.y}"/><line class="ln" x1="${c.x}" y1="${c.y}" x2="${p1.x}" y2="${p1.y}"/><line class="halo" x1="${c.x}" y1="${c.y}" x2="${p2.x}" y2="${p2.y}"/>`;
    }

    handles = stops
      .map((stop, i) => {
        const p = point(axis.displayPoint(ts[i]));
        return `<circle data-dec-grad-handle="${i}" cx="${p.x}" cy="${p.y}" r="${
          i === activeStop ? 8 : 7
        }" class="${i === activeStop ? 'on' : ''}" style="--c:${esc(stop.color)}" aria-label="Stop ${i + 1}"/>`;
      })
      .join('');

    const bar = `<div class="cb-pane" data-dec-grad-pane="bar"${gradView === 'bar' ? '' : ' hidden'}>
        <div class="cb-stack">
          <div class="cb-gradbar" data-dec-grad-bar data-index="${index}" style="--g:${esc(css)}"></div>
          <div class="cb-stops" data-dec-grad-stops data-index="${index}">${stops
            .map(
              (stop, i) =>
                `<button type="button" class="cb-stop${i === activeStop ? ' is-on' : ''}" data-dec-grad-stop="${i}" aria-label="Stop ${
                  i + 1
                }" style="--x:${round(ts[i] * 100, 2)}%;--c:${esc(stop.color)}"></button>`,
            )
            .join('')}</div>
        </div>
      </div>`;
    const preview = `<div class="cb-pane" data-dec-grad-pane="preview"${gradView === 'preview' ? '' : ' hidden'}>
        <div class="cb-gradbox" data-dec-grad-box data-index="${index}" style="--g:${esc(css)}">
          <svg viewBox="0 0 272 156" aria-label="Gradient line">${rings}${lines}${handles}</svg>
        </div>
        <p class="cb-hint">Drag a handle on the box to move a stop. Drag the line ends to change the angle.</p>
      </div>`;

    return `<div class="cb-stack">
        <div class="cb-tabs cb-tabs--fill" role="tablist" aria-label="Editor view">
          <button type="button" role="tab" class="cb-tab${gradView === 'bar' ? ' is-active' : ''}" data-dec-grad-view="bar" aria-selected="${gradView === 'bar'}">${SLIDERS}Bar</button>
          <button type="button" role="tab" class="cb-tab${gradView === 'preview' ? ' is-active' : ''}" data-dec-grad-view="preview" aria-selected="${gradView === 'preview'}">${SQUARE}Preview</button>
        </div>
        ${bar}${preview}
      </div>`;
  };

  const gradientPositionValue = (layer) => {
    if (!layer.at) return 'center';
    const x = layer.at.x;
    const y = layer.at.y;
    if (x.u === '%' && y.u === '%') {
      if (x.v === 50 && y.v === 0) return 'top';
      if (x.v === 0 && y.v === 100) return 'bottom left';
      if (x.v === 50 && y.v === 50) return 'center';
      if (x.v === 30 && y.v === 40) return 'at 30% 40%';
      return `at ${x.v}% ${y.v}%`;
    }
    return 'at 30% 40%';
  };

  const renderGradient = (bg, gradIndex) => {
    if (gradIndex < 0) {
      return group('gradient', 'Gradient', `<button type="button" class="cb-btn cb-btn--dashed cb-btn--block" data-dec="grad-add">${PLUS}<span>Add gradient</span></button>`, 'background-image,background');
    }
    const layer = bg.layers[gradIndex];
    if (layer.type !== 'gradient' && layer.kind === 'gradient') layer.kind = 'gradient';
    const { axis } = gradGeometry(layer);
    const stops = layer.stops;
    activeStop = clamp(activeStop, 0, stops.length - 1);
    const ts = model.effectiveTs(layer, axis);
    const angle = layer.type === 'linear'
      ? round(layer.angle ?? model.linearAngle(layer, (272 / 156) * 100, 100), 1)
      : layer.type === 'conic'
        ? round(layer.from ?? 0, 1)
        : 0;
    const posValue = gradientPositionValue(layer);
    const posOptions = [
      ['center', 'center'],
      ['top', 'top'],
      ['bottom left', 'bottom left'],
      ['at 30% 40%', 'at 30% 40%'],
    ];
    if (!posOptions.some(([value]) => value === posValue)) posOptions.push([posValue, posValue]);
    const body = `
      ${row('Type', tabs(GRAD_TYPES, layer.type, 'data-dec-grad-type', 'cb-tab--viz'), { set: true, stack: true })}
      ${gradientView(layer, gradIndex, bg)}
      ${row('Angle', `<div class="cb-inline"><span class="cb-dial" data-dec-grad-dial style="--a:${angle}deg" title="Drag to rotate"></span><div class="cb-grow">${field({
        key: 'grad-angle',
        value: String(angle),
        axis: 'angle',
        affix: '°',
        step: 1,
        extra: ` data-index="${gradIndex}"`,
      })}</div></div>`, { set: layer.angle !== null || layer.type === 'conic' })}
      ${row('Repeat', tabs([
        { value: 'once', label: 'Once' },
        { value: 'repeating', label: 'Repeating' },
      ], layer.repeating ? 'repeating' : 'once', 'data-dec-grad-repeat'), { set: layer.repeating, stack: true })}
      ${row('Position', `<select class="cb-select" data-dec-grad-position data-index="${gradIndex}">${posOptions
        .map(([value, label]) => `<option value="${esc(value)}"${value === posValue ? ' selected' : ''}>${esc(label)}</option>`)
        .join('')}</select>`, { set: Boolean(layer.at) })}
      <div class="cb-caption">Stops</div>
      <div class="cb-repeat">${stops
        .map(
          (stop, i) => `<div class="cb-item${i === activeStop ? ' is-open' : ''}">
            <div class="cb-item__head">
              <label class="cb-swatch" style="--swatch:${esc(stop.color)};--c:${esc(stop.color)};background:${esc(stop.color)}" title="Stop colour">
                <input type="color" data-dec-color="grad-stop-color" data-index="${i}" value="${esc(colorData(stop.color).hex)}" aria-label="Stop ${i + 1} colour" />
              </label>
              <button type="button" class="cb-item__title" data-dec-grad-select="${i}">${esc(stop.color)}</button>
              <span class="cb-hint cb-mono" data-stop>${esc(String(round(ts[i] * 100, 1)))}%</span>
              ${iconBtn(`data-dec-grad-stop-remove="${i}"${stops.length <= 2 ? ' disabled' : ''}`, TRASH, 'Remove', 'Remove stop')}
            </div>
          </div>`,
        )
        .join('')}</div>
      <div class="cb-inline">
        <button type="button" class="cb-btn cb-btn--sm" data-dec="grad-reverse">${REFRESH}<span>Reverse</span></button>
        <button type="button" class="cb-btn cb-btn--sm" data-dec="grad-even">${SLIDERS}<span>Even</span></button>
        <button type="button" class="cb-btn cb-btn--sm" data-dec="grad-copy">${COPY}<span>Copy CSS</span></button>
      </div>`;
    return group('gradient', 'Gradient', body, 'background-image,background');
  };

  /* ------------------------------------------------------------------ *
   * Border model
   * ------------------------------------------------------------------ */

  const SIDES = ['top', 'right', 'bottom', 'left'];
  const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];
  const CORNER_SHORT = { 'top-left': 'tl', 'top-right': 'tr', 'bottom-right': 'br', 'bottom-left': 'bl' };
  const BORDER_STYLES = ['none', 'solid', 'dashed', 'dotted', 'double', 'groove', 'ridge'];
  const STYLE_VIZ = {
    none: VIZ.styleNone,
    solid: VIZ.styleSolid,
    dashed: VIZ.styleDashed,
    dotted: VIZ.styleDotted,
    double: VIZ.styleDouble,
    groove: VIZ.styleGroove,
    ridge: VIZ.styleRidge,
  };

  const parseBorderShorthand = (value) => {
    const result = {};
    splitTokens(value).forEach((token) => {
      const lower = token.toLowerCase();
      if (['none', 'hidden', 'solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'inset', 'outset'].includes(lower)) {
        result.style = lower;
      } else if (/^(thin|medium|thick)$/i.test(token) || /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[a-z%]+)?$/i.test(token) || /^0$/.test(token)) {
        result.width = token;
      } else if (!result.color) {
        result.color = token;
      }
    });
    return result;
  };

  const expandFour = (value) => {
    const parts = splitTokens(value);
    if (!parts.length) return ['', '', '', ''];
    if (parts.length === 1) return [parts[0], parts[0], parts[0], parts[0]];
    if (parts.length === 2) return [parts[0], parts[1], parts[0], parts[1]];
    if (parts.length === 3) return [parts[0], parts[1], parts[2], parts[1]];
    return [parts[0], parts[1], parts[2], parts[3]];
  };

  const readRuleBorder = () => {
    const style = {};
    const base = api.hasValue('border') ? parseBorderShorthand(api.getValue('border', '')) : {};
    const widths = api.hasValue('border-width') ? expandFour(api.getValue('border-width', '')) : null;
    const styles = api.hasValue('border-style') ? expandFour(api.getValue('border-style', '')) : null;
    const colors = api.hasValue('border-color') ? expandFour(api.getValue('border-color', '')) : null;
    SIDES.forEach((side, index) => {
      const value = { width: base.width || '', style: base.style || '', color: base.color || '' };
      if (widths) value.width = widths[index];
      if (styles) value.style = styles[index];
      if (colors) value.color = colors[index];
      if (api.hasValue(`border-${side}`)) {
        Object.assign(value, parseBorderShorthand(api.getValue(`border-${side}`, '')));
      }
      if (api.hasValue(`border-${side}-width`)) value.width = api.getValue(`border-${side}-width`, '');
      if (api.hasValue(`border-${side}-style`)) value.style = api.getValue(`border-${side}-style`, '');
      if (api.hasValue(`border-${side}-color`)) value.color = api.getValue(`border-${side}-color`, '');
      style[side] = value;
    });
    return style;
  };

  const isZero = (value) => {
    const m = String(value || '').trim().match(/^(-?(?:\d+\.?\d*|\.\d+))/);
    return Boolean(m) && Number.parseFloat(m[1]) === 0;
  };

  const normComputedColor = (value) => {
    const v = String(value || '').trim();
    if (!v) return '';
    const rgb = v.match(/^rgba?\(([^)]+)\)$/i);
    if (rgb) {
      const parts = rgb[1].split(/[,\s/]+/).filter(Boolean);
      const alpha = parts[3];
      if (alpha !== undefined && Number.parseFloat(alpha) < 1) return v;
    }
    return toHex(v, v);
  };

  const readComputedBorder = () => {
    const out = {};
    SIDES.forEach((side) => {
      const style = api.computedValue(`border-${side}-style`);
      const width = api.computedValue(`border-${side}-width`);
      const color = api.computedValue(`border-${side}-color`);
      const visible = Boolean(style) && style !== 'none' && style !== 'hidden' && !isZero(width);
      out[side] = visible
        ? { width, style, color: normComputedColor(color) }
        : { width: '', style: '', color: '' };
    });
    return out;
  };

  const readEffectiveBorder = () => {
    const rule = readRuleBorder();
    const computed = readComputedBorder();
    const out = {};
    SIDES.forEach((side) => {
      out[side] = {
        width: rule[side].width || computed[side].width,
        style: rule[side].style || computed[side].style,
        color: rule[side].color || computed[side].color,
      };
    });
    return out;
  };

  const readRuleRadius = () => {
    const result = { 'top-left': '', 'top-right': '', 'bottom-right': '', 'bottom-left': '' };
    if (api.hasValue('border-radius')) {
      const expanded = expandFour(api.getValue('border-radius', '').split('/')[0]);
      CORNERS.forEach((corner, i) => {
        result[corner] = expanded[i];
      });
    }
    CORNERS.forEach((corner) => {
      if (api.hasValue(`border-${corner}-radius`)) {
        result[corner] = api.getValue(`border-${corner}-radius`, '');
      }
    });
    return result;
  };

  const readEffectiveRadius = () => {
    const rule = readRuleRadius();
    const out = {};
    CORNERS.forEach((corner) => {
      const computed = api.computedValue(`border-${corner}-radius`).split('/')[0].trim().split(/\s+/)[0] || '';
      out[corner] = rule[corner] || (computed && !isZero(computed) ? computed : '');
    });
    return out;
  };

  const writeBorderAll = (values, live = false) => {
    const opts = live ? { avoidStore: true } : {};
    const patch = {};
    if (api.hasValue('border')) patch.border = '';
    if (api.hasValue('border-width')) patch['border-width'] = '';
    if (api.hasValue('border-style')) patch['border-style'] = '';
    if (api.hasValue('border-color')) patch['border-color'] = '';
    SIDES.forEach((side) => {
      if (api.hasValue(`border-${side}`)) patch[`border-${side}`] = '';
    });
    SIDES.forEach((side) => {
      const value = values[side];
      patch[`border-${side}-width`] = value.width || '';
      patch[`border-${side}-style`] = value.style || '';
      patch[`border-${side}-color`] = value.color || '';
    });
    api.setStyles(patch, opts);
  };

  const writeRadiusAll = (values, live = false) => {
    const opts = live ? { avoidStore: true } : {};
    const patch = {};
    if (api.hasValue('border-radius')) patch['border-radius'] = '';
    CORNERS.forEach((corner) => {
      patch[`border-${corner}-radius`] = values[corner] || '';
    });
    api.setStyles(patch, opts);
  };

  const numText = (value) => {
    const text = String(value ?? '').trim();
    const m = text.match(/^(-?(?:\d+\.?\d*|\.\d+))\s*(?:px)?$/i);
    return m ? m[1] : text;
  };

  const withUnit = (raw, unit = 'px') => {
    const text = String(raw ?? '').trim();
    if (!text) return '';
    if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(text)) return `${text}${unit}`;
    return text;
  };

  const borderSideVisible = (value) => {
    const { width, style } = value;
    return Boolean(style && style !== 'none' && style !== 'hidden' && !isZero(width));
  };

  // The preview box is a thin monochrome outline: it only communicates which
  // sides and corners are set, never the real border width or colour.
  const borderPreviewWidth = (value) => {
    if (!borderSideVisible(value)) return '0px';
    const w = Number.parseFloat(value.width);
    return Number.isFinite(w) && w > 0 && w < 2 ? '1px' : '2px';
  };

  const ensureVisibleBorder = (value) => {
    if (!value.width || isZero(value.width)) return value;
    if (!value.style) value.style = 'solid';
    if (!value.color) value.color = 'currentColor';
    return value;
  };

  /**
   * Repaint the border diagram and its side/corner inputs while a drag or
   * field scrub is in progress. The panel is not re-rendered during a drag
   * (that would drop the pointer target), so the preview has to be patched in
   * place for the widget to track the canvas in real time.
   */
  const syncBorderBoxLive = (values, radii) => {
    const box = panel?.querySelector?.('[data-dec-border-box]');
    if (!box) return;
    const rect = box.querySelector('[data-dec-border-rect]');
    if (rect) {
      CORNERS.forEach((corner) => {
        rect.style.setProperty(`--r${CORNER_SHORT[corner]}`, radii[corner] || '0px');
      });
      rect.style.borderStyle = SIDES.map((side) =>
        borderSideVisible(values[side]) ? 'solid' : 'none',
      ).join(' ');
      rect.style.borderWidth = SIDES.map((side) => borderPreviewWidth(values[side])).join(' ');
      rect.style.borderRadius = CORNERS.map((corner) => radii[corner] || '0px').join(' ');
    }
    SIDES.forEach((side) => {
      const input = box.querySelector(`.cb-bbox__w.${side[0]}`);
      if (input && document.activeElement !== input) input.value = numText(values[side].width);
    });
    CORNERS.forEach((corner) => {
      const input = box.querySelector(`.cb-bbox__r.${CORNER_SHORT[corner]}`);
      if (input && document.activeElement !== input) input.value = numText(radii[corner] || '');
    });
    const styleKey = values.top?.style || 'none';
    const core = box.querySelector('.cb-bbox__core');
    if (core) {
      const label = core.querySelector('span');
      if (!label || label.textContent !== styleKey) {
        core.innerHTML = `${viz(STYLE_VIZ[styleKey] || VIZ.styleNone)}<span>${esc(styleKey)}</span>`;
      }
    }
    box.querySelectorAll('[data-dec-border-style]').forEach((button) => {
      const active = button.dataset.decBorderStyle === styleKey;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  };

  const borderScopeSides = () => (activeBorderSide === 'all' ? SIDES : [activeBorderSide]);

  const applyBorderEdit = (mutate) => {
    const values = readEffectiveBorder();
    mutate(values);
    writeBorderAll(values);
  };

  const renderBorder = () => {
    const values = readEffectiveBorder();
    const radii = readEffectiveRadius();
    const own = readRuleBorder();
    const first = values.top;
    const commonStyle = SIDES.every((side) => values[side].style === values[firstSide()].style)
      ? values[firstSide()].style || 'none'
      : values[firstSide()].style || 'none';
    const styleLabel = (STYLE_VIZ[values[firstSide()].style] ? values[firstSide()].style : values[firstSide()].style) || 'none';
    const colorSide = SIDES.find((side) => values[side].style) || 'top';
    const color = values[colorSide].color || values.top.color || '#bdbdbd';
    const colorHex = colorData(color).hex;
    const sideVisible = (side) => borderSideVisible(values[side]);
    const previewWidth = (side) => borderPreviewWidth(values[side]);
    const radiusVars = CORNERS.map((c) => `--r${CORNER_SHORT[c]}:${radii[c] || '0px'}`).join(';');
    const rectStyle = `${radiusVars};border-color:var(--muted);border-style:${esc(
      SIDES.map((side) => (sideVisible(side) ? 'solid' : 'none')).join(' '),
    )};border-width:${esc(
      SIDES.map(previewWidth).join(' '),
    )};border-radius:${esc(CORNERS.map((corner) => radii[corner] || '0px').join(' '))};`;
    const widthInput = (side) =>
      `<input class="cb-bbox__w ${side[0]}" data-dec="border-width" data-side="${side}" value="${esc(
        numText(values[side].width),
      )}" placeholder="0" aria-label="${side} width" inputmode="decimal" spellcheck="false" autocomplete="off" />`;
    const radiusInput = (corner) =>
      `<input class="cb-bbox__r ${CORNER_SHORT[corner]}" data-dec="border-radius" data-corner="${corner}" value="${esc(
        numText(radii[corner]),
      )}" placeholder="0" aria-label="${corner.replace('-', ' ')} radius" inputmode="decimal" spellcheck="false" autocomplete="off" />`;
    const handle = (cls, kind, label) =>
      `<i class="cb-bbox__h ${cls}" data-dec-border-handle="${kind}" data-side="${cls.replace(' c ', '')}" title="${label}"></i>`;
    const styleItems = BORDER_STYLES.map((style) => ({
      value: style,
      title: style[0].toUpperCase() + style.slice(1),
      viz: viz(STYLE_VIZ[style]),
    }));
    const editItems = [
      { value: 'all', label: 'All' },
      { value: 'top', label: 'Top' },
      { value: 'right', label: 'Right' },
      { value: 'bottom', label: 'Bottom' },
      { value: 'left', label: 'Left' },
    ];
    const body = `
      <div class="cb-bbox" data-dec-border-box>
        <div class="cb-bbox__rect" data-dec-border-rect style="${rectStyle}">
          <div class="cb-bbox__core">${viz(STYLE_VIZ[values[firstSide()].style] || VIZ.styleNone)}<span>${esc(
            styleLabel,
          )}</span></div>
          ${widthInput('top')}${widthInput('right')}${widthInput('bottom')}${widthInput('left')}
          ${radiusInput('top-left')}${radiusInput('top-right')}${radiusInput('bottom-right')}${radiusInput('bottom-left')}
          ${handle('t', 'border-top', 'Top border')}${handle('r', 'border-right', 'Right border')}${handle(
            'b',
            'border-bottom',
            'Bottom border',
          )}${handle('l', 'border-left', 'Left border')}
          ${handle('c tl', 'corner-top-left', 'Top-left radius')}${handle('c tr', 'corner-top-right', 'Top-right radius')}${handle(
            'c br',
            'corner-bottom-right',
            'Bottom-right radius',
          )}${handle('c bl', 'corner-bottom-left', 'Bottom-left radius')}
        </div>
      </div>
      <div class="cb-inline">
        <span class="cb-label">Link</span>
        <span class="cb-push"></span>
        <button type="button" class="cb-btn cb-btn--sm" data-dec-border-link="sides" aria-pressed="${linkSides}">${LINK}<span>Sides</span></button>
        <button type="button" class="cb-btn cb-btn--sm" data-dec-border-link="corners" aria-pressed="${linkCorners}">${LINK}<span>Corners</span></button>
      </div>
      ${row('Edit', tabs(editItems, activeBorderSide, 'data-dec-border-edit'), { stack: true, set: activeBorderSide !== 'all' })}
      ${row('Style', tabs(styleItems, values[firstSide()].style || 'none', 'data-dec-border-style', 'cb-tab--viz'), { stack: true, set: Boolean(own.top.style || own.right.style || own.bottom.style || own.left.style) })}
      ${row('Color', colorField({
        kind: 'border-color',
        color,
        value: colorHex.slice(1).toUpperCase(),
        showHash: false,
      }), { stack: true, set: Boolean(own.top.color || own.right.color || own.bottom.color || own.left.color) })}`;
    return group('border', 'Border', body, 'border,border-width,border-style,border-color,border-color-values,border-radius');
  };

  function firstSide() {
    return 'top';
  }

  /* ------------------------------------------------------------------ *
   * Outline and border image
   * ------------------------------------------------------------------ */

  const styleVal = (prop, fallback = '') =>
    api.hasValue(prop) ? api.getValue(prop, '') : api.computedValue(prop) || fallback;

  const OUTLINE_STYLES = ['none', 'solid', 'dashed', 'dotted', 'double'];

  const renderOutline = () => {
    const os = (styleVal('outline-style', 'none') || 'none').toLowerCase();
    const ow = styleVal('outline-width', '0px');
    const oc = styleVal('outline-color', '#e8e8e8');
    const oo = styleVal('outline-offset', '0px');
    const outlineCss = `${ow} ${os} ${oc}`;
    return group(
      'outline',
      'Outline',
      `<div class="cb-prev dec-outline-prev"><div class="cb-prev__obj" style="outline:${esc(outlineCss)};outline-offset:${esc(
        oo,
      )}"></div></div>
      ${row('Style', tabs(
        OUTLINE_STYLES.map((s) => ({ value: s, title: s[0].toUpperCase() + s.slice(1), viz: viz(STYLE_VIZ[s]) })),
        OUTLINE_STYLES.includes(os) ? os : 'solid',
        'data-dec-outline-style',
        'cb-tab--viz',
      ), { stack: true, set: api.hasValue('outline-style') })}
      ${row('Width', field({
        key: 'outline-width',
        value: numText(ow),
        affix: 'px',
        step: 1,
        placeholder: '0',
        aria: 'Outline width',
      }), { set: api.hasValue('outline-width') })}
      ${row('Color', colorField({
        kind: 'outline-color',
        color: oc,
        value: colorData(oc).hex.slice(1).toUpperCase(),
        showHash: false,
      }), { stack: true, set: api.hasValue('outline-color') })}
      ${row('Offset', field({
        key: 'outline-offset',
        value: numText(oo),
        affix: 'px',
        step: 1,
        placeholder: '0',
        aria: 'Outline offset',
      }), { set: api.hasValue('outline-offset') })}`,
      'outline,outline-style,outline-width,outline-color,outline-offset',
    );
  };

  const renderBorderImage = () => {
    const source = api.hasValue('border-image-source') ? api.getValue('border-image-source', '') : '';
    const slice = api.hasValue('border-image-slice') ? api.getValue('border-image-slice', '') : '';
    const repeat = api.hasValue('border-image-repeat') ? api.getValue('border-image-repeat', '') : 'stretch';
    const repeatValue = repeat.split(/\s+/)[0] || 'stretch';
    return group(
      'border-image',
      'Border image',
      `${row('Source', `<input class="cb-input cb-input--mono" data-dec="border-image-source" value="${esc(
        source,
      )}" placeholder="url(frame.png)" spellcheck="false" autocomplete="off" aria-label="Border image source" />`, {
        set: api.hasValue('border-image-source'),
      })}
      ${row('Slice', field({
        key: 'border-image-slice',
        value: numText(slice),
        step: 1,
        placeholder: '30',
        aria: 'Border image slice',
      }), { set: api.hasValue('border-image-slice') })}
      ${row('Repeat', `<select class="cb-select" data-dec="border-image-repeat">${['stretch', 'repeat', 'round', 'space']
        .map((v) => `<option value="${v}"${repeatValue === v ? ' selected' : ''}>${v}</option>`)
        .join('')}</select>`, { set: api.hasValue('border-image-repeat') })}`,
      'border-image,border-image-source,border-image-slice,border-image-repeat',
    );
  };

  /* ------------------------------------------------------------------ *
   * Shadows and text shadow
   * ------------------------------------------------------------------ */

  const isLengthToken = (token) => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:px|em|rem|%|vw|vh)?$/i.test(token);

  const parseShadowList = (value, { inset = false } = {}) => {
    const raw = String(value ?? '').trim();
    if (!raw || raw === 'none') return [];
    return splitList(raw)
      .map((entry) => {
        if (!entry) return null;
        const tokens = splitTokens(entry);
        const item = { inset: false, x: 0, y: 0, blur: 0, spread: 0, color: 'currentColor' };
        const lengths = [];
        let color = '';
        tokens.forEach((token) => {
          const lower = token.toLowerCase();
          if (inset && lower === 'inset') {
            item.inset = true;
          } else if (isLengthToken(token)) {
            lengths.push(Number.parseFloat(token) || 0);
          } else if (!color) {
            color = token;
          } else {
            color += ` ${token}`;
          }
        });
        item.x = lengths[0] || 0;
        item.y = lengths[1] || 0;
        item.blur = lengths[2] || 0;
        item.spread = inset ? lengths[3] || 0 : 0;
        item.color = color || 'currentColor';
        return item;
      })
      .filter(Boolean);
  };

  const px = (value) => {
    const n = round(Number(value) || 0, 2);
    return n === 0 ? '0' : `${n}px`;
  };

  const compactColor = (value) => {
    const c = colorData(value);
    if (c.a >= 0.995) return c.hex;
    const alpha = String(round(c.a, 2));
    return `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${alpha.startsWith('0.') ? alpha.slice(1) : alpha})`;
  };

  const compactPx = (value) => {
    const n = round(Number(value) || 0, 2);
    return n === 0 ? '0' : `${n}px`;
  };

  const serializeBoxShadow = (s) =>
    `${s.inset ? 'inset ' : ''}${px(s.x)} ${px(s.y)} ${px(s.blur)} ${px(s.spread)} ${s.color}`;

  const serializeTextShadow = (s) => `${px(s.x)} ${px(s.y)} ${px(s.blur)} ${s.color}`;

  const summaryShadow = (s) =>
    `${s.inset ? 'inset ' : ''}${compactPx(s.x)} ${compactPx(s.y)} ${compactPx(s.blur)} ${compactPx(s.spread)} ${compactColor(s.color)}`;

  const summaryTextShadow = (s) =>
    `${compactPx(s.x)} ${compactPx(s.y)} ${compactPx(s.blur)} ${compactColor(s.color)}`;

  const readBoxShadows = () => parseShadowList(api.getValue('box-shadow', ''), { inset: true });
  const writeBoxShadows = (list, live = false) => {
    const value = list.map(serializeBoxShadow).join(', ');
    api.setStyle('box-shadow', value, live ? { avoidStore: true } : {});
  };
  const readTextShadows = () => parseShadowList(api.getValue('text-shadow', ''));
  const writeTextShadows = (list, live = false) => {
    const value = list.map(serializeTextShadow).join(', ');
    api.setStyle('text-shadow', value, live ? { avoidStore: true } : {});
  };

  const boxItems = () => [
    ...readBoxShadows().map((shadow) => ({ shadow, hidden: false })),
    ...hiddenBox.map((css) => ({ shadow: parseShadowList(css, { inset: true })[0], hidden: true })).filter((x) => x.shadow),
  ];

  const textItems = () => [
    ...readTextShadows().map((shadow) => ({ shadow, hidden: false })),
    ...hiddenText.map((css) => ({ shadow: parseShadowList(css)[0], hidden: true })).filter((x) => x.shadow),
  ];

  const SHADOW_PRESETS = [
    { value: 'soft', label: 'Soft', shadow: { inset: false, x: 0, y: 8, blur: 24, spread: 0, color: 'rgba(0, 0, 0, 0.6)' } },
    { value: 'hard', label: 'Hard', shadow: { inset: false, x: 0, y: 0, blur: 0, spread: 1, color: 'rgba(255, 255, 255, 0.12)' } },
    { value: 'glow', label: 'Glow', shadow: { inset: false, x: 0, y: 0, blur: 24, spread: 4, color: 'rgba(79, 140, 255, 0.45)' } },
    { value: 'inner', label: 'Inner', shadow: { inset: true, x: 0, y: 1, blur: 0, spread: 0, color: 'rgba(255, 255, 255, 0.2)' } },
  ];

  const renderShadows = () => {
    const visible = readBoxShadows();
    const items = boxItems();
    if (!items.length) activeShadow = 0;
    else activeShadow = clamp(activeShadow, 0, Math.max(0, visible.length - 1));
    const active = visible[activeShadow] || null;
    const previewCss = active ? serializeBoxShadow(active) : '0 8px 24px rgba(0, 0, 0, 0.6)';
    const preview = `<div class="cb-prev"><div class="cb-prev__obj cb-prev__obj--shadow" style="box-shadow:${esc(
      previewCss,
    )}"></div></div>`;
    const rows = items
      .map((entry, index) => {
        const s = entry.shadow;
        const isActive = !entry.hidden && index === activeShadow;
        const open = isActive && openShadows.has(index);
        const head = `<div class="cb-item__head">
            <span class="cb-item__grip">${GRIP}</span>
            <button type="button" class="cb-item__title" data-dec-shadow-toggle="${index}">${esc(summaryShadow(s))}</button>
            ${iconBtn(`data-dec-shadow-eye="${index}"`, entry.hidden ? EYE_OFF : EYE, 'Toggle', 'Toggle', !entry.hidden)}
            ${iconBtn(`data-dec-shadow-remove="${index}"`, TRASH, 'Remove', 'Remove shadow')}
          </div>`;
        if (entry.hidden || !open) {
          return `<div class="cb-item${isActive ? ' is-open' : ''}${entry.hidden ? ' is-off' : ''}">${head}</div>`;
        }
        const c = colorData(s.color);
        return `<div class="cb-item is-open">${head}
          <div class="cb-item__body">
            <div class="cb-offsetrow">
              <div class="cb-offset" data-dec-offset="shadow" data-index="${index}" role="slider" aria-label="Offset" style="--x:${s.x};--y:${s.y}">
                <i class="cb-offset__dot"></i><span class="cb-offset__lbl">${round(s.x, 1)}, ${round(s.y, 1)}</span>
              </div>
              <div class="cb-stack">
                ${field({ key: 'shadow-x', extra: ` data-index="${index}"`, value: String(round(s.x, 2)), pre: 'X', affix: 'px', axis: 'x', cls: 'cb-field--sm' })}
                ${field({ key: 'shadow-y', extra: ` data-index="${index}"`, value: String(round(s.y, 2)), pre: 'Y', affix: 'px', axis: 'y', cls: 'cb-field--sm' })}
                ${field({ key: 'shadow-blur', extra: ` data-index="${index}"`, value: String(round(s.blur, 2)), pre: 'Blur', affix: 'px', cls: 'cb-field--sm' })}
                ${field({ key: 'shadow-spread', extra: ` data-index="${index}"`, value: String(round(s.spread, 2)), pre: 'Spread', affix: 'px', cls: 'cb-field--sm' })}
              </div>
            </div>
            ${row('Color', colorField({
              kind: 'shadow-color',
              color: s.color,
              value: c.hex.slice(1).toUpperCase(),
              showHash: false,
              alpha: 'shadow-alpha',
              extra: index,
            }), { stack: true })}
            <label class="cb-check"><input type="checkbox" data-dec="shadow-inset" data-index="${index}"${s.inset ? ' checked' : ''} />Inset</label>
          </div>
        </div>`;
      })
      .join('');
    const activeValue = active ? serializeBoxShadow(active) : '';
    const activePreset = SHADOW_PRESETS.find((p) => serializeBoxShadow(p.shadow) === activeValue)?.value || 'soft';
    return group(
      'shadows',
      'Shadows',
      `<div class="cb-stack" style="--sx:${active ? active.x : 0};--sy:${active ? active.y : 8}">
        ${preview}
        <div class="cb-repeat">${rows}</div>
        <button type="button" class="cb-btn cb-btn--dashed cb-btn--block" data-dec="shadow-add">${PLUS}<span>Add shadow</span></button>
        ${row('Presets', tabs(SHADOW_PRESETS.map((p) => ({ value: p.value, label: p.label })), activePreset, 'data-dec-shadow-preset'), { stack: true })}
      </div>`,
      'box-shadow',
    );
  };

  const renderTextShadow = () => {
    const visible = readTextShadows();
    const items = textItems();
    if (!visible.length) activeText = 0;
    else activeText = clamp(activeText, 0, visible.length - 1);
    const active = visible[activeText] || null;
    const c = active ? colorData(active.color) : colorData('#000000');
    const previewCss = active ? serializeTextShadow(active) : '0 2px 8px rgba(0, 0, 0, 0.8)';
    const preview = `<div class="cb-prev cb-prev--text"><span class="cb-prev__text" style="text-shadow:${esc(
      previewCss,
    )}">Shadow</span></div>`;
    const rows =
      items.length > 1
        ? `<div class="cb-repeat">${items
            .map((entry, index) => {
              const s = entry.shadow;
              const isActive = !entry.hidden && index === activeText;
              return `<div class="cb-item${isActive ? ' is-open' : ''}${entry.hidden ? ' is-off' : ''}">
                <div class="cb-item__head">
                  <span class="cb-swatch" style="--swatch:${esc(s.color)};--c:${esc(s.color)};background:${esc(s.color)}"></span>
                  <button type="button" class="cb-item__title" data-dec-text-select="${index}">${esc(summaryTextShadow(s))}</button>
                  ${iconBtn(`data-dec-text-eye="${index}"`, entry.hidden ? EYE_OFF : EYE, 'Toggle', 'Toggle', !entry.hidden)}
                  ${iconBtn(`data-dec-text-remove="${index}"`, TRASH, 'Remove', 'Remove shadow')}
                </div>
              </div>`;
            })
            .join('')}</div>`
        : '';
    const controls = active
      ? `<div class="cb-offsetrow">
          <div class="cb-offset" data-dec-offset="text" data-index="${activeText}" role="slider" aria-label="Offset" style="--x:${active.x};--y:${active.y}">
            <i class="cb-offset__dot"></i><span class="cb-offset__lbl">${round(active.x, 1)}, ${round(active.y, 1)}</span>
          </div>
          <div class="cb-stack">
            ${field({ key: 'text-shadow-x', extra: ` data-index="${activeText}"`, value: String(round(active.x, 2)), pre: 'X', affix: 'px', axis: 'x', cls: 'cb-field--sm' })}
            ${field({ key: 'text-shadow-y', extra: ` data-index="${activeText}"`, value: String(round(active.y, 2)), pre: 'Y', affix: 'px', axis: 'y', cls: 'cb-field--sm' })}
            ${field({ key: 'text-shadow-blur', extra: ` data-index="${activeText}"`, value: String(round(active.blur, 2)), pre: 'Blur', affix: 'px', cls: 'cb-field--sm' })}
            ${colorField({
              kind: 'text-shadow-color',
              color: active.color,
              value: c.hex.slice(1).toUpperCase(),
              showHash: false,
              alpha: 'text-shadow-alpha',
              extra: activeText,
            })}
          </div>
        </div>`
      : '';
    return group(
      'text-shadow',
      'Text shadow',
      `<div class="cb-stack" style="--sx:${active ? active.x : 0};--sy:${active ? active.y : 2}">
        ${preview}
        ${rows}
        ${controls}
        <div class="cb-inline"><button type="button" class="cb-btn cb-btn--dashed cb-btn--sm" data-dec="text-shadow-add">${PLUS}<span>Add another</span></button></div>
      </div>`,
      'text-shadow',
    );
  };

  /* ------------------------------------------------------------------ *
   * Effects: opacity, transform and transition
   * ------------------------------------------------------------------ */

  const parseFunctionList = (value) => {
    const raw = String(value ?? '').trim();
    if (!raw || raw === 'none') return [];
    const out = [];
    let index = 0;
    while (index < raw.length) {
      while (index < raw.length && /[\s,]/.test(raw[index])) index += 1;
      const start = index;
      while (index < raw.length && /[a-z0-9-]/i.test(raw[index])) index += 1;
      const type = raw.slice(start, index);
      if (!type) {
        index += 1;
        continue;
      }
      while (index < raw.length && /\s/.test(raw[index])) index += 1;
      if (raw[index] !== '(') continue;
      index += 1;
      let depth = 1;
      const argStart = index;
      while (index < raw.length && depth > 0) {
        if (raw[index] === '(') depth += 1;
        else if (raw[index] === ')') depth -= 1;
        index += 1;
      }
      const args = raw.slice(argStart, depth === 0 ? index - 1 : index).trim();
      out.push({ type, args });
    }
    return out;
  };

  const ORIGIN_CELLS = [
    ['left', 'top'], ['center', 'top'], ['right', 'top'],
    ['left', 'center'], ['center', 'center'], ['right', 'center'],
    ['left', 'bottom'], ['center', 'bottom'], ['right', 'bottom'],
  ];

  const originKey = (raw) => {
    const tokens = splitTokens(String(raw ?? '').trim()).map((token) => token.toLowerCase());
    if (!tokens.length) return 'center center';
    let xTok = tokens[0] || 'center';
    let yTok = tokens[1] || 'center';
    if (['top', 'bottom'].includes(xTok)) {
      if (tokens.length === 1) {
        yTok = xTok;
        xTok = 'center';
      } else {
        [xTok, yTok] = [yTok, xTok];
      }
    }
    const axis = (token, kind) => {
      if (kind === 'x' && ['left', 'right', 'center'].includes(token)) return token;
      if (kind === 'y' && ['top', 'bottom', 'center'].includes(token)) return token;
      const num = Number.parseFloat(token);
      if (Number.isFinite(num) && token.endsWith('%')) {
        if (num <= 25) return kind === 'x' ? 'left' : 'top';
        if (num >= 75) return kind === 'x' ? 'right' : 'bottom';
      }
      return 'center';
    };
    return `${axis(xTok, 'x')} ${axis(yTok, 'y')}`;
  };

  const originPad = (prop, attr, label) => {
    const raw = api.hasValue(prop) ? api.getValue(prop, '') : api.computedValue(prop);
    const active = originKey(raw);
    return `<div class="cb-origin" role="group" aria-label="${esc(label)}">${ORIGIN_CELLS.map(([x, y]) => {
      const key = `${x} ${y}`;
      return `<button type="button" class="cb-origin__cell${key === active ? ' is-on' : ''}" ${attr}="${key}" title="${esc(
        key,
      )}" aria-label="${esc(key)}" aria-pressed="${key === active}"><span></span></button>`;
    }).join('')}</div>`;
  };

  const FILTER_DEFS = [
    { type: 'blur', label: 'Blur', unit: 'px', min: 0, max: 40, step: 1, def: 4 },
    { type: 'brightness', label: 'Brightness', unit: '%', min: 0, max: 300, step: 1, def: 115 },
    { type: 'contrast', label: 'Contrast', unit: '%', min: 0, max: 300, step: 1, def: 115 },
    { type: 'grayscale', label: 'Grayscale', unit: '%', min: 0, max: 100, step: 1, def: 100 },
    { type: 'hue-rotate', label: 'Hue rotate', unit: 'deg', min: -180, max: 180, step: 1, def: 90 },
    { type: 'invert', label: 'Invert', unit: '%', min: 0, max: 100, step: 1, def: 100 },
    { type: 'saturate', label: 'Saturate', unit: '%', min: 0, max: 300, step: 1, def: 120 },
    { type: 'sepia', label: 'Sepia', unit: '%', min: 0, max: 100, step: 1, def: 100 },
    { type: 'drop-shadow', label: 'Drop shadow', text: true, def: '0 6px 16px rgba(0, 0, 0, 0.35)' },
  ];

  const filterDef = (type) => FILTER_DEFS.find((def) => def.type === type);

  const parseFilterList = (raw) =>
    parseFunctionList(raw).map(({ type, args }) => {
      const def = filterDef(type);
      if (!def || def.text) return { type, value: args, unit: '' };
      const match = args.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*([a-z%]*)$/i);
      if (!match) return { type, value: args, unit: '' };
      let value = match[1];
      let unit = (match[2] || def.unit || '').toLowerCase();
      if (def.unit === '%' && !match[2]) {
        value = String(round(Number.parseFloat(match[1]) * 100, 2));
        unit = '%';
      }
      if (!unit) unit = def.unit || '';
      return { type, value, unit };
    });

  const serializeFilterItem = (item) => {
    const def = filterDef(item.type);
    if (!def || def.text) return `${item.type}(${item.value})`;
    return `${item.type}(${item.value}${item.unit ?? def.unit ?? ''})`;
  };

  const serializeFilterList = (list) => list.map(serializeFilterItem).join(' ');

  const readFilterList = () => {
    if (api.hasValue('filter')) return parseFilterList(api.getValue('filter', ''));
    const computed = api.computedValue('filter');
    if (!computed || computed === 'none') return [];
    return parseFilterList(computed);
  };

  const writeFilterList = (list, live = false) => {
    api.setStyle('filter', list.length ? serializeFilterList(list) : '', live ? { avoidStore: true } : {});
  };

  const readBackdrop = () => {
    const has = api.hasValue('backdrop-filter');
    const list = has ? parseFilterList(api.getValue('backdrop-filter', '')) : [];
    const blurEntry = list.find((item) => item.type === 'blur');
    const satEntry = list.find((item) => item.type === 'saturate');
    return {
      list,
      has,
      blur: blurEntry ? Number.parseFloat(blurEntry.value) || 0 : has ? 0 : 6,
      saturate: satEntry ? Number.parseFloat(satEntry.value) || 0 : has ? 100 : 120,
    };
  };

  const writeBackdrop = (blur, saturate, live = false) => {
    const opts = live ? { avoidStore: true } : {};
    if (blur <= 0 && Math.abs(saturate - 100) < 0.01) {
      api.setStyle('backdrop-filter', '', opts);
      return;
    }
    const { list } = readBackdrop();
    const next = list.map((item) => ({ ...item }));
    const upsert = (type, value, unit) => {
      const entry = { type, value: String(round(value, 2)), unit };
      const index = next.findIndex((item) => item.type === type);
      if (index >= 0) next[index] = entry;
      else next.push(entry);
    };
    upsert('blur', clamp(blur, 0, 40), 'px');
    upsert('saturate', clamp(saturate, 0, 300), '%');
    api.setStyle('backdrop-filter', serializeFilterList(next), opts);
  };

  const CLIP_PRESETS = [
    { id: 'none', label: 'None', value: '' },
    { id: 'circle', label: 'Circle', value: 'circle(50% at 50% 50%)' },
    { id: 'ellipse', label: 'Ellipse', value: 'ellipse(50% 35% at 50% 50%)' },
    { id: 'inset', label: 'Inset', value: 'inset(10% 10% 10% 10% round 12px)' },
    { id: 'triangle', label: 'Triangle', value: 'polygon(50% 0%, 100% 100%, 0% 100%)' },
    { id: 'hexagon', label: 'Hexagon', value: 'polygon(25% 5%, 75% 5%, 100% 50%, 75% 95%, 25% 95%, 0% 50%)' },
    {
      id: 'star',
      label: 'Star',
      value: 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)',
    },
    { id: 'custom', label: 'Custom', value: 'polygon(10% 0%, 100% 20%, 90% 100%, 0% 80%)' },
  ];

  const normalizeCssValue = (value) =>
    String(value ?? '')
      .replace(/\s+/g, ' ')
      .replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')')
      .replace(/,\s*/g, ', ')
      .trim()
      .toLowerCase();

  const SHAPE_PRESETS = {
    circle: 'circle(50% at 50% 50%)',
    ellipse: 'ellipse(50% 40% at 50% 50%)',
    inset: 'inset(10% round 12px)',
    polygon: 'polygon(50% 0%, 100% 100%, 0% 100%)',
  };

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
    return `<div class="cb-curve" data-dec-curve>
      <svg viewBox="0 -32 240 176" role="img" aria-label="Cubic bezier curve">
        <line class="d" x1="16" y1="104" x2="224" y2="104" />
        <line class="d" x1="16" y1="16" x2="224" y2="16" />
        <line class="d" x1="16" y1="104" x2="224" y2="16" stroke-dasharray="3 4" />
        <path class="cb-curve__path" data-dec-curve-path d="${bezierPathData(bez)}" />
        <line class="cb-curve__arm" data-dec-curve-arm="1" x1="${start.x}" y1="${start.y}" x2="${c1.x}" y2="${c1.y}" />
        <line class="cb-curve__arm" data-dec-curve-arm="2" x1="${end.x}" y1="${end.y}" x2="${c2.x}" y2="${c2.y}" />
        <circle class="cb-curve__pt" data-dec-bezier-handle="1" cx="${c1.x}" cy="${c1.y}" r="5" />
        <circle class="cb-curve__pt" data-dec-bezier-handle="2" cx="${c2.x}" cy="${c2.y}" r="5" />
      </svg>
    </div>`;
  };

  const paintBezier = (root, bez) => {
    if (!root) return;
    const start = bezierPoint(0, 0);
    const c1 = bezierPoint(bez.x1, bez.y1);
    const c2 = bezierPoint(bez.x2, bez.y2);
    const end = bezierPoint(1, 1);
    root.querySelector('[data-dec-curve-path]')?.setAttribute('d', bezierPathData(bez));
    const arm1 = root.querySelector('[data-dec-curve-arm="1"]');
    if (arm1) {
      arm1.setAttribute('x1', String(start.x));
      arm1.setAttribute('y1', String(start.y));
      arm1.setAttribute('x2', String(c1.x));
      arm1.setAttribute('y2', String(c1.y));
    }
    const arm2 = root.querySelector('[data-dec-curve-arm="2"]');
    if (arm2) {
      arm2.setAttribute('x1', String(end.x));
      arm2.setAttribute('y1', String(end.y));
      arm2.setAttribute('x2', String(c2.x));
      arm2.setAttribute('y2', String(c2.y));
    }
    const h1 = root.querySelector('[data-dec-bezier-handle="1"]');
    if (h1) {
      h1.setAttribute('cx', String(c1.x));
      h1.setAttribute('cy', String(c1.y));
    }
    const h2 = root.querySelector('[data-dec-bezier-handle="2"]');
    if (h2) {
      h2.setAttribute('cx', String(c2.x));
      h2.setAttribute('cy', String(c2.y));
    }
  };

  const selectOptions = (values, active) => {
    const list = values.includes(active) || active === '' || active == null ? values : [active, ...values];
    return list
      .map((value) => `<option value="${esc(value)}"${value === active ? ' selected' : ''}>${esc(value || '—')}</option>`)
      .join('');
  };

  const TRANSFORM_TYPES = [
    { value: 'scaleX', label: 'Scale X', unit: '', step: 0.01 },
    { value: 'scaleY', label: 'Scale Y', unit: '', step: 0.01 },
    { value: 'scaleZ', label: 'Scale Z', unit: '', step: 0.01 },
    { value: 'rotateX', label: 'Rotate X', unit: 'deg', step: 1 },
    { value: 'rotateY', label: 'Rotate Y', unit: 'deg', step: 1 },
    { value: 'rotateZ', label: 'Rotate Z', unit: 'deg', step: 1 },
    { value: 'translateX', label: 'Translate X', unit: 'px', step: 1 },
    { value: 'translateY', label: 'Translate Y', unit: 'px', step: 1 },
    { value: 'translateZ', label: 'Translate Z', unit: 'px', step: 1 },
    { value: 'skewX', label: 'Skew X', unit: 'deg', step: 1 },
    { value: 'skewY', label: 'Skew Y', unit: 'deg', step: 1 },
  ];

  const transformSpec = (type) => TRANSFORM_TYPES.find((item) => item.value === type);

  const normalizeTransformUnit = (type, unit) => {
    const spec = transformSpec(type);
    const current = String(unit || '').toLowerCase();
    if (!spec) return current;
    if (type.startsWith('scale')) return '';
    if (type.startsWith('rotate') || type.startsWith('skew')) {
      return ['deg', 'rad', 'grad', 'turn'].includes(current) ? current : 'deg';
    }
    return ['px', '%', 'em', 'rem', 'vw', 'vh'].includes(current) ? current : 'px';
  };

  const parseTransformList = (value) => {
    const raw = String(value ?? '').trim();
    if (!raw || raw === 'none') return [];
    const out = [];
    let index = 0;
    while (index < raw.length) {
      while (index < raw.length && /[\s,]/.test(raw[index])) index += 1;
      const start = index;
      while (index < raw.length && raw[index] !== '(') index += 1;
      if (index >= raw.length) break;
      const type = raw.slice(start, index).trim();
      index += 1;
      let depth = 1;
      const argStart = index;
      while (index < raw.length && depth > 0) {
        if (raw[index] === '(') depth += 1;
        else if (raw[index] === ')') depth -= 1;
        index += 1;
      }
      const arg = raw.slice(argStart, depth === 0 ? index - 1 : index).trim();
      if (!type) continue;
      const match = arg.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*([a-z%]*)$/i);
      if (match) {
        out.push({
          type,
          value: match[1],
          unit: normalizeTransformUnit(type, match[2] || transformSpec(type)?.unit || ''),
        });
      } else {
        out.push({ type, value: arg, unit: '' });
      }
    }
    return out;
  };

  const readTransformList = () => {
    if (api.hasValue('transform')) return parseTransformList(api.getValue('transform', ''));
    const computed = api.computedValue('transform');
    if (!computed || computed === 'none' || /^matrix/i.test(computed)) return [];
    return parseTransformList(computed);
  };

  const writeTransformList = (list, live = false) => {
    const value = list.map((item) => `${item.type}(${item.value}${item.unit})`).join(' ');
    api.setStyle('transform', value, live ? { avoidStore: true } : {});
  };

  const renderOpacity = () => {
    const raw = api.hasValue('opacity') ? api.getValue('opacity', '') : api.computedValue('opacity');
    const parsed = Number.parseFloat(raw);
    const percent = Math.round(clamp(Number.isFinite(parsed) ? parsed : 1, 0, 1) * 100);
    const body = row(
      'Opacity',
      `<div class="cb-slider dec-slider">
        <input class="cb-range" type="range" min="0" max="100" step="1" value="${percent}" style="--p:${percent}%" data-dec="opacity-range" aria-label="Opacity" />
        ${field({ key: 'opacity', value: String(percent), affix: '%', cls: 'cb-field--sm', aria: 'Opacity' })}
      </div>`,
      { set: api.hasValue('opacity') },
    );
    return group('opacity', 'Opacity', body, 'opacity');
  };

  const renderTransform = () => {
    const list = readTransformList();
    const rows = list
      .map((item, index) => {
        const spec = transformSpec(item.type);
        const types = TRANSFORM_TYPES.some((type) => type.value === item.type)
          ? TRANSFORM_TYPES
          : [{ value: item.type, label: item.type }, ...TRANSFORM_TYPES];
        const numeric = /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(item.value);
        const unit = numeric ? normalizeTransformUnit(item.type, item.unit || spec?.unit || '') : '';
        const options = types
          .map(
            (type) =>
              `<option value="${esc(type.value)}"${type.value === item.type ? ' selected' : ''}>${esc(type.label)}</option>`,
          )
          .join('');
        return `<div class="dec-fx-row">
          <select class="cb-select dec-fx-select" data-dec-transform-type="${index}" aria-label="Transform type">${options}</select>
          ${field({
            key: 'transform-value',
            value: item.value,
            affix: unit,
            step: spec?.step || 1,
            extra: ` data-index="${index}"`,
            cls: 'cb-field--sm',
            aria: 'Transform value',
          })}
          ${iconBtn(`data-dec-transform-remove="${index}"`, TRASH, 'Remove transform', 'Remove transform')}
        </div>`;
      })
      .join('');
    const body = `${list.length ? `<div class="cb-repeat">${rows}</div>` : '<p class="cb-hint">No transforms applied.</p>'}
      <button type="button" class="cb-btn cb-btn--dashed cb-btn--block" data-dec="transform-add">${PLUS}<span>Add transform</span></button>
      ${row('Origin', originPad('transform-origin', 'data-dec-origin', 'Transform origin'), { stack: true, set: api.hasValue('transform-origin') })}`;
    return group('transform', 'Transform', body, 'transform');
  };

  const TRANSITION_PROPERTIES = [
    'all',
    'width',
    'height',
    'background-color',
    'color',
    'opacity',
    'transform',
    'box-shadow',
    'filter',
    'border-color',
  ];
  const TRANSITION_TIMINGS = ['ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end'];

  const isTimingToken = (token) => {
    const lower = token.toLowerCase();
    return TRANSITION_TIMINGS.includes(lower) || /^(cubic-bezier|steps|linear)\(/i.test(lower);
  };

  const isTimeToken = (token) => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:ms|s)$/i.test(token) || token === '0';

  const splitTimeToken = (token) => {
    const match = String(token ?? '')
      .trim()
      .match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*(ms|s)?$/i);
    if (!match) return { value: '0', unit: 's' };
    return { value: match[1], unit: (match[2] || 's').toLowerCase() };
  };

  const parseTransitionEntry = (entry) => {
    const layer = { property: 'all', durationValue: '0', durationUnit: 's', timing: 'ease', delayValue: '', delayUnit: 's' };
    let propertySet = false;
    let times = 0;
    splitTokens(entry).forEach((token) => {
      const lower = token.toLowerCase();
      if (isTimeToken(lower)) {
        const time = splitTimeToken(lower);
        if (times === 0) {
          layer.durationValue = time.value;
          layer.durationUnit = time.unit;
        } else if (times === 1) {
          layer.delayValue = time.value;
          layer.delayUnit = time.unit;
        }
        times += 1;
      } else if (isTimingToken(token)) {
        layer.timing = token;
      } else if (!propertySet && lower !== 'none') {
        layer.property = token;
        propertySet = true;
      }
    });
    return layer;
  };

  const readTransitionList = () => {
    if (api.hasValue('transition')) {
      const raw = api.getValue('transition', '').trim();
      if (!raw || raw === 'none') return [];
      return splitList(raw).filter(Boolean).map(parseTransitionEntry);
    }
    const props = api.hasValue('transition-property')
      ? splitList(api.getValue('transition-property', '')).filter(Boolean)
      : [];
    const durations = api.hasValue('transition-duration')
      ? splitList(api.getValue('transition-duration', '')).filter(Boolean)
      : [];
    const timings = api.hasValue('transition-timing-function')
      ? splitList(api.getValue('transition-timing-function', '')).filter(Boolean)
      : [];
    const delays = api.hasValue('transition-delay')
      ? splitList(api.getValue('transition-delay', '')).filter(Boolean)
      : [];
    const count = Math.max(props.length, durations.length, timings.length, delays.length);
    const out = [];
    for (let index = 0; index < count; index += 1) {
      const duration = splitTimeToken(durations[index] || '0s');
      const delay = delays[index] ? splitTimeToken(delays[index]) : null;
      out.push({
        property: props[index] || 'all',
        durationValue: duration.value,
        durationUnit: duration.unit,
        timing: timings[index] || 'ease',
        delayValue: delay ? delay.value : '',
        delayUnit: delay ? delay.unit : 's',
      });
    }
    return out;
  };

  const clearTransitionLonghands = (opts) => {
    ['transition-property', 'transition-duration', 'transition-timing-function', 'transition-delay'].forEach((prop) => {
      if (api.hasValue(prop)) api.setStyle(prop, '', opts);
    });
  };

  const serializeTransitionList = (list) =>
    list
      .map((layer) => {
        const parts = [layer.property || 'all', `${layer.durationValue}${layer.durationUnit}`, layer.timing || 'ease'];
        if (layer.delayValue !== '' && layer.delayValue != null) parts.push(`${layer.delayValue}${layer.delayUnit || 's'}`);
        return parts.join(' ');
      })
      .join(', ');

  const writeTransitionList = (list, live = false) => {
    const opts = live ? { avoidStore: true } : {};
    clearTransitionLonghands(opts);
    api.setStyle('transition', serializeTransitionList(list), opts);
    // The transition shorthand resets transition-behavior; keep it after the
    // shorthand in the rule so an allow-discrete override still wins.
    if (api.hasValue('transition-behavior')) {
      const behavior = api.getValue('transition-behavior', '');
      api.setStyle('transition-behavior', '', opts);
      api.setStyle('transition-behavior', behavior, opts);
    }
  };

  const renderTransition = () => {
    const list = readTransitionList();
    activeTransition = clamp(activeTransition, 0, Math.max(0, list.length - 1));
    const rows = list
      .map((layer, index) => {
        const properties = TRANSITION_PROPERTIES.includes(layer.property)
          ? TRANSITION_PROPERTIES
          : [...TRANSITION_PROPERTIES, layer.property];
        const timings = TRANSITION_TIMINGS.includes(layer.timing)
          ? TRANSITION_TIMINGS
          : [...TRANSITION_TIMINGS, layer.timing];
        const propertyOptions = properties
          .map(
            (value) =>
              `<option value="${esc(value)}"${value === layer.property ? ' selected' : ''}>${esc(value)}</option>`,
          )
          .join('');
        const timingOptions = timings
          .map(
            (value) =>
              `<option value="${esc(value)}"${value === layer.timing ? ' selected' : ''}>${esc(value)}</option>`,
          )
          .join('');
        return `<div class="dec-fx-card${index === activeTransition ? ' is-active' : ''}" data-dec-transition-card="${index}">
          <div class="dec-fx-row">
            <select class="cb-select dec-fx-select" data-dec-transition-property="${index}" aria-label="Transition property">${propertyOptions}</select>
            ${iconBtn(`data-dec-transition-remove="${index}"`, TRASH, 'Remove transition', 'Remove transition')}
          </div>
          <div class="dec-fx-row">
            ${field({
              key: 'transition-duration',
              value: layer.durationValue,
              affix: layer.durationUnit,
              extra: ` data-index="${index}"`,
              cls: 'cb-field--sm',
              aria: 'Transition duration',
            })}
            ${field({
              key: 'transition-delay',
              value: layer.delayValue,
              placeholder: '0',
              affix: layer.delayUnit || 's',
              extra: ` data-index="${index}"`,
              cls: 'cb-field--sm',
              aria: 'Transition delay',
            })}
          </div>
          <div class="dec-fx-row">
            <select class="cb-select dec-fx-select" data-dec-transition-timing="${index}" aria-label="Timing function">${timingOptions}</select>
          </div>
        </div>`;
      })
      .join('');
    const behavior = api.hasValue('transition-behavior') ? api.getValue('transition-behavior', '') : 'normal';
    const activeLayer = list[activeTransition] || null;
    const easingViz = [
      { value: 'linear', label: 'Linear', path: 'M3.5 13 L20.5 3' },
      { value: 'ease', label: 'Ease', path: 'M3.5 13 C 6 5, 8 3, 20.5 3' },
      { value: 'ease-in', label: 'Ease in', path: 'M3.5 13 C 11 13, 17 8, 20.5 3' },
      { value: 'ease-out', label: 'Ease out', path: 'M3.5 13 C 7 8, 13 3, 20.5 3' },
      { value: 'ease-in-out', label: 'Ease in out', path: 'M3.5 13 C 12 13, 12 3, 20.5 3' },
    ];
    const curveSection = activeLayer
      ? `<div class="dec-curve-block">
          ${
            list.length > 1
              ? `<div class="cb-tabs cb-tabs--fill">${list
                  .map(
                    (layer, index) =>
                      `<button type="button" role="tab" class="cb-tab cb-tab--sm${
                        index === activeTransition ? ' is-active' : ''
                      }" data-dec-transition-select="${index}" aria-selected="${index === activeTransition}">${esc(
                        layer.property,
                      )}</button>`,
                  )
                  .join('')}</div>`
              : ''
          }
          <div class="cb-tabs cb-tabs--fill" role="tablist">${easingViz
            .map(
              (item) =>
                `<button type="button" role="tab" class="cb-tab cb-tab--viz${item.value === activeLayer.timing ? ' is-active' : ''}" data-dec-bezier-preset="${item.value}" title="${esc(
                  item.label,
                )}" aria-label="${esc(item.label)}" aria-selected="${item.value === activeLayer.timing}">${viz(
                  `<path d="${item.path}" stroke-width="1.8"/><line class="d" x1="3" y1="13.5" x2="21" y2="13.5" stroke-width="0.8"/><line class="d" x1="3" y1="2.5" x2="3" y2="13.5" stroke-width="0.8"/>`,
                )}</button>`,
            )
            .join('')}</div>
          ${bezierSvg(activeLayer.timing)}
          ${field({
            key: 'transition-bezier',
            value: bezierString(parseBezier(activeLayer.timing)),
            type: 'text',
            cls: 'cb-field--mono cb-field--sm',
            aria: 'Cubic bezier',
          })}
        </div>`
      : '';
    const body = `${list.length ? `<div class="cb-repeat">${rows}</div>` : '<p class="cb-hint">No transitions.</p>'}
      <button type="button" class="cb-btn cb-btn--dashed cb-btn--block" data-dec="transition-add">${PLUS}<span>Add transition</span></button>
      ${curveSection}
      ${row(
        'Behaviour',
        `<select class="cb-select" data-dec="transition-behavior" aria-label="Transition behaviour">${selectOptions(
          ['normal', 'allow-discrete'],
          behavior || 'normal',
        )}</select>`,
        { stack: true, set: api.hasValue('transition-behavior') },
      )}`;
    return group('transition', 'Transition', body, 'transition');
  };

  const renderEffects = () => {
    const blend = api.hasValue('mix-blend-mode')
      ? api.getValue('mix-blend-mode', '')
      : api.computedValue('mix-blend-mode') || 'normal';
    const list = readFilterList();
    const rows = list
      .map((item, index) => {
        const def = filterDef(item.type);
        let control;
        if (!def || def.text) {
          control = field({
            key: 'filter-value',
            value: item.value,
            type: 'text',
            placeholder: def?.def || '',
            extra: ` data-index="${index}"`,
            cls: 'cb-field--sm cb-field--mono',
            aria: `${item.type} value`,
          });
        } else {
          const num = Number.parseFloat(item.value);
          const value = Number.isFinite(num) ? num : def.def;
          const pct = clamp(((value - def.min) / (def.max - def.min || 1)) * 100, 0, 100);
          control = `<div class="cb-slider">
            <input class="cb-range" type="range" min="${def.min}" max="${def.max}" step="${def.step}" value="${round(
              value,
              2,
            )}" style="--p:${round(pct)}%" data-dec-filter-range="${index}" aria-label="${esc(def.label)}" />
            ${field({
              key: 'filter-value',
              value: String(round(value, 2)),
              affix: (item.unit ?? def.unit) || '',
              extra: ` data-index="${index}"`,
              cls: 'cb-field--sm',
              aria: `${def.label} amount`,
            })}
          </div>`;
        }
        return `<div class="dec-filter-row" data-dec-filter-row="${index}">
          <div class="dec-filter-row__head">
            <span class="dec-filter-row__name">${esc(def?.label || item.type)}</span>
            <code class="dec-filter-row__css">${esc(serializeFilterItem(item))}</code>
            ${iconBtn(`data-dec-filter-remove="${index}"`, TRASH, `Remove ${item.type}`, `Remove ${item.type}`)}
          </div>
          ${control}
        </div>`;
      })
      .join('');
    const body = `<div class="cb-prev cb-prev--blend">
        <div class="cb-blend" style="--blend:${esc(blend || 'normal')}"><i></i><i></i></div>
      </div>
      ${row(
        'Blend',
        `<select class="cb-select" data-dec="mix-blend-mode" aria-label="Mix blend mode">${selectOptions(
          [
            'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
            'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity',
          ],
          blend || 'normal',
        )}</select>`,
        { stack: true, set: api.hasValue('mix-blend-mode') },
      )}
      <div class="cb-caption">Filters</div>
      ${list.length ? `<div class="cb-repeat">${rows}</div>` : '<p class="cb-hint">No filters applied.</p>'}
      <div class="cb-inline cb-inline--wrap">${FILTER_DEFS.map(
        (def) => `<button type="button" class="cb-chip" data-dec-filter-add="${esc(def.type)}" title="Add ${esc(def.label)}">${esc(def.type)}</button>`,
      ).join('')}</div>`;
    return group('effects', 'Effects', body, 'effects');
  };

  const renderBackdrop = () => {
    const { blur, saturate } = readBackdrop();
    const blurPct = clamp((blur / 40) * 100, 0, 100);
    const satPct = clamp((saturate / 300) * 100, 0, 100);
    const body = `<div class="cb-prev cb-prev--glass">
        <div class="cb-glass"><i style="backdrop-filter:blur(${round(blur, 2)}px) saturate(${round(saturate, 2)}%)"></i></div>
      </div>
      ${row(
        'Blur',
        `<div class="cb-slider">
          <input class="cb-range" type="range" min="0" max="40" step="1" value="${round(blur, 2)}" style="--p:${round(blurPct)}%" data-dec-backdrop-range="blur" aria-label="Backdrop blur" />
          ${field({ key: 'backdrop-blur', value: String(round(blur, 2)), affix: 'px', cls: 'cb-field--sm', aria: 'Backdrop blur' })}
        </div>`,
        { stack: true, set: api.hasValue('backdrop-filter') },
      )}
      ${row(
        'Saturate',
        `<div class="cb-slider">
          <input class="cb-range" type="range" min="0" max="300" step="1" value="${round(saturate, 2)}" style="--p:${round(satPct)}%" data-dec-backdrop-range="saturate" aria-label="Backdrop saturate" />
          ${field({ key: 'backdrop-saturate', value: String(round(saturate, 2)), affix: '%', cls: 'cb-field--sm', aria: 'Backdrop saturate' })}
        </div>`,
        { stack: true, set: api.hasValue('backdrop-filter') },
      )}`;
    return group('backdrop', 'Backdrop', body, 'backdrop');
  };

  const renderClipPath = () => {
    const raw = api.hasValue('clip-path') ? api.getValue('clip-path', '') : '';
    const normalized = normalizeCssValue(raw);
    let active = 'none';
    if (raw) {
      const match = CLIP_PRESETS.find(
        (preset) => preset.id !== 'none' && preset.id !== 'custom' && normalizeCssValue(preset.value) === normalized,
      );
      active = match ? match.id : 'custom';
    }
    const tiles = `<div class="dec-tiles">${CLIP_PRESETS.map(
      (preset) =>
        `<button type="button" class="dec-tile${preset.id === active ? ' is-on' : ''}" data-dec-clip="${preset.id}" title="${esc(
          preset.label,
        )}" aria-label="${esc(preset.label)}" aria-pressed="${preset.id === active}">
          <span class="dec-tile__shape" style="clip-path:${preset.value ? esc(preset.value) : 'none'}"></span>
          <span class="dec-tile__label">${esc(preset.label)}</span>
        </button>`,
    ).join('')}</div>`;
    const preview = raw
      ? `<div class="cb-prev"><div class="cb-prev__obj cb-prev__obj--clip" style="clip-path:${esc(raw)}"></div></div>`
      : '';
    const body = `${preview}
      ${tiles}
      ${row(
        'Clip',
        field({
          key: 'clip-path',
          value: raw,
          placeholder: 'none',
          type: 'text',
          cls: 'cb-field--mono',
          aria: 'Clip path',
        }),
        { stack: true, set: api.hasValue('clip-path') },
      )}`;
    return group('clip-path', 'Clip path', body, 'clip-path');
  };

  const renderMask = () => {
    const image = api.hasValue('mask-image') ? api.getValue('mask-image', '') : '';
    const size = api.hasValue('mask-size') ? api.getValue('mask-size', '') : 'auto';
    const repeat = api.hasValue('mask-repeat') ? api.getValue('mask-repeat', '') : 'no-repeat';
    const mode = api.hasValue('mask-mode') ? api.getValue('mask-mode', '') : 'match-source';
    const preview = image
      ? `<div class="cb-prev cb-prev--mask"><div class="cb-prev__obj cb-prev__obj--mask" style="mask-image:${esc(
          image,
        )};mask-size:${esc(size)};mask-repeat:${esc(repeat)};mask-mode:${esc(mode)}"></div></div>`
      : '';
    const body = `${preview}
      ${row(
        'Image',
        field({
          key: 'mask-image',
          value: image,
          placeholder: 'linear-gradient(black, transparent)',
          type: 'text',
          cls: 'cb-field--mono',
          aria: 'Mask image',
        }),
        { stack: true, set: api.hasValue('mask-image') },
      )}
      ${row(
        'Size',
        `<select class="cb-select" data-dec="mask-size" aria-label="Mask size">${selectOptions(
          ['auto', 'cover', 'contain', '100% 100%', '50% 50%'],
          size || 'auto',
        )}</select>`,
        { stack: true, set: api.hasValue('mask-size') },
      )}
      ${row(
        'Repeat',
        `<select class="cb-select" data-dec="mask-repeat" aria-label="Mask repeat">${selectOptions(
          ['no-repeat', 'repeat', 'repeat-x', 'repeat-y', 'space', 'round'],
          repeat || 'no-repeat',
        )}</select>`,
        { stack: true, set: api.hasValue('mask-repeat') },
      )}
      ${row(
        'Mode',
        `<select class="cb-select" data-dec="mask-mode" aria-label="Mask mode">${selectOptions(
          ['match-source', 'alpha', 'luminance'],
          mode || 'match-source',
        )}</select>`,
        { stack: true, set: api.hasValue('mask-mode') },
      )}
      <p class="cb-hint">Use a gradient or URL. Size and repeat apply to each mask layer.</p>`;
    return group('mask', 'Mask', body, 'mask');
  };

  const renderShapeOutside = () => {
    const raw = api.hasValue('shape-outside') ? api.getValue('shape-outside', '') : '';
    const normalized = normalizeCssValue(raw);
    let shape = 'none';
    if (raw) {
      const found = Object.entries(SHAPE_PRESETS).find(([, value]) => normalizeCssValue(value) === normalized);
      shape = found ? found[0] : 'custom';
    }
    const margin = api.hasValue('shape-margin') ? api.getValue('shape-margin', '') : '';
    const preview = `<div class="cb-prev cb-prev--shape">
        <div class="cb-shapeprev" style="shape-outside:${esc(raw || 'none')}"></div>
        <div class="cb-shapeprev__text"><i></i><i></i><i></i><i></i><i></i></div>
      </div>`;
    const body = `${preview}
      ${row(
        'Shape',
        `<select class="cb-select" data-dec-shape-type aria-label="Shape outside type">${selectOptions(
          ['none', 'circle', 'ellipse', 'inset', 'polygon', 'custom'],
          shape,
        )}</select>`,
        { stack: true, set: api.hasValue('shape-outside') },
      )}
      ${row(
        'Value',
        field({
          key: 'shape-outside',
          value: raw,
          placeholder: 'circle(50%)',
          type: 'text',
          cls: 'cb-field--mono',
          aria: 'Shape outside',
        }),
        { stack: true, set: api.hasValue('shape-outside') },
      )}
      ${row(
        'Margin',
        field({ key: 'shape-margin', value: margin, placeholder: '0', affix: 'px', step: 1, cls: 'cb-field--sm', aria: 'Shape margin' }),
        { stack: true, set: api.hasValue('shape-margin') },
      )}`;
    return group('shape-outside', 'Shape outside', body, 'shape-outside');
  };

  const renderTransform3D = () => {
    const perspective = api.hasValue('perspective') ? api.getValue('perspective', '') : '';
    const style = api.hasValue('transform-style') ? api.getValue('transform-style', '') : 'flat';
    const backface = api.hasValue('backface-visibility') ? api.getValue('backface-visibility', '') : 'visible';
    const body = `${row(
        'Perspective',
        field({
          key: 'perspective',
          value: String(perspective || '').replace(/px$/i, ''),
          placeholder: 'none',
          affix: 'px',
          step: 1,
          cls: 'cb-field--sm',
          aria: 'Perspective',
        }),
        { stack: true, set: api.hasValue('perspective') },
      )}
      ${row('Origin', originPad('perspective-origin', 'data-dec-persp-origin', 'Perspective origin'), { stack: true, set: api.hasValue('perspective-origin') })}
      ${row(
        'Style',
        `<select class="cb-select" data-dec="transform-style" aria-label="Transform style">${selectOptions(
          ['flat', 'preserve-3d'],
          style || 'flat',
        )}</select>`,
        { stack: true, set: api.hasValue('transform-style') },
      )}
      ${row(
        'Backface',
        `<select class="cb-select" data-dec="backface-visibility" aria-label="Backface visibility">${selectOptions(
          ['visible', 'hidden'],
          backface || 'visible',
        )}</select>`,
        { stack: true, set: api.hasValue('backface-visibility') },
      )}`;
    return group('3d', '3D & perspective', body, '3d');
  };

  const renderContainer = () => {
    const type = api.hasValue('container-type') ? api.getValue('container-type', '') : 'normal';
    const name = api.hasValue('container-name') ? api.getValue('container-name', '') : '';
    const body = `${row(
        'Type',
        `<select class="cb-select" data-dec="container-type" aria-label="Container type">${selectOptions(
          ['normal', 'inline-size', 'size'],
          type || 'normal',
        )}</select>`,
        { stack: true, set: api.hasValue('container-type') },
      )}
      ${row(
        'Name',
        field({ key: 'container-name', value: name, placeholder: 'card', type: 'text', cls: 'cb-field--mono', aria: 'Container name' }),
        { stack: true, set: api.hasValue('container-name') },
      )}
      <p class="cb-hint">Sets a query container for <code>@container</code> rules on descendants.</p>`;
    return group('container', 'Container', body, 'container');
  };

  const renderContainment = () => {
    const contain = api.hasValue('contain') ? api.getValue('contain', '') : 'none';
    const visibility = api.hasValue('content-visibility') ? api.getValue('content-visibility', '') : 'visible';
    const intrinsic = api.hasValue('contain-intrinsic-size') ? api.getValue('contain-intrinsic-size', '') : '';
    const body = `${row(
        'Contain',
        `<select class="cb-select" data-dec="contain" aria-label="Contain">${selectOptions(
          ['none', 'strict', 'content', 'size', 'inline-size', 'layout', 'style', 'paint'],
          contain || 'none',
        )}</select>`,
        { stack: true, set: api.hasValue('contain') },
      )}
      ${row(
        'Visibility',
        `<select class="cb-select" data-dec="content-visibility" aria-label="Content visibility">${selectOptions(
          ['visible', 'auto', 'hidden'],
          visibility || 'visible',
        )}</select>`,
        { stack: true, set: api.hasValue('content-visibility') },
      )}
      ${row(
        'Intrinsic size',
        field({
          key: 'contain-intrinsic-size',
          value: intrinsic,
          placeholder: 'auto / 300px 200px',
          type: 'text',
          cls: 'cb-field--mono',
          aria: 'Contain intrinsic size',
        }),
        { stack: true, set: api.hasValue('contain-intrinsic-size') },
      )}`;
    return group('containment', 'Containment', body, 'containment');
  };

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      api.toast('Copied CSS');
    } catch {
      api.toast('Could not copy CSS', true);
    }
  };

  /* ------------------------------------------------------------------ *
   * Compose card + register sector
   * ------------------------------------------------------------------ */

  const renderDecoration = () => {
    resetForSelection();
    const bg = bgRead();
    const gradIndex = findGradient(bg);
    const rootOpen = openGroups.has('decoration');
    const cards = `${renderBackground(bg)}
      ${renderGradient(bg, gradIndex)}
      ${renderBorder()}
      ${renderOutline()}
      ${renderBorderImage()}
      ${renderShadows()}
      ${renderTextShadow()}
      ${renderOpacity()}
      ${renderEffects()}
      ${renderBackdrop()}
      ${renderTransform()}
      ${renderTransform3D()}
      ${renderTransition()}
      ${renderClipPath()}
      ${renderMask()}
      ${renderShapeOutside()}
      ${renderContainer()}
      ${renderContainment()}`;
    return `<div class="cubolt-decoration dec">
      <section class="cb-group dec-group--root${rootOpen ? ' is-open' : ''}">
        <div class="cb-group__head">
          <button type="button" class="cb-group__toggle" data-dec-group="decoration" aria-expanded="${rootOpen}">${CHEVRON}Decoration</button>
          <div class="cb-group__tools">${iconBtn('data-dec-reset="decoration"', REFRESH, 'Reset Decoration', 'Reset Decoration')}</div>
        </div>
        <div class="cb-group__body">${cards}</div>
      </section>
    </div>`;
  };

  api.replaceSectors(['background', 'border', 'decorations', 'decoration', 'extra', 'effects'], {
    id: 'decoration',
    label: 'Decoration',
    render: renderDecoration,
  });

  /* ------------------------------------------------------------------ *
   * Shared write helpers
   * ------------------------------------------------------------------ */

  const RESET_PROPS = {
    background: [
      'background', 'background-color', 'background-image', 'background-position',
      'background-size', 'background-repeat', 'background-attachment',
      'background-origin', 'background-clip', 'background-blend-mode',
    ],
    gradient: ['background', 'background-image'],
    border: [
      'border', 'border-width', 'border-style', 'border-color',
      ...SIDES.flatMap((side) => [`border-${side}`, `border-${side}-width`, `border-${side}-style`, `border-${side}-color`]),
      'border-radius', ...CORNERS.map((corner) => `border-${corner}-radius`),
    ],
    outline: ['outline', 'outline-style', 'outline-width', 'outline-color', 'outline-offset'],
    'border-image': ['border-image', 'border-image-source', 'border-image-slice', 'border-image-repeat'],
    shadows: ['box-shadow'],
    'text-shadow': ['text-shadow'],
    opacity: ['opacity'],
    effects: ['filter', 'mix-blend-mode'],
    backdrop: ['backdrop-filter'],
    transform: ['transform', 'transform-origin'],
    '3d': ['perspective', 'perspective-origin', 'transform-style', 'backface-visibility'],
    transition: [
      'transition',
      'transition-property',
      'transition-duration',
      'transition-timing-function',
      'transition-delay',
      'transition-behavior',
    ],
    'clip-path': ['clip-path'],
    mask: ['mask', 'mask-image', 'mask-size', 'mask-repeat', 'mask-mode'],
    'shape-outside': ['shape-outside', 'shape-margin'],
    container: ['container', 'container-type', 'container-name'],
    containment: ['contain', 'content-visibility', 'contain-intrinsic-size'],
  };

  RESET_PROPS.decoration = Array.from(new Set(Object.values(RESET_PROPS).flat()));

  const writeBgColor = (color, live = false) => {
    const bg = bgRead();
    const opts = live ? { avoidStore: true } : {};
    if (bg.source === 'background' && !api.hasValue('background-color')) {
      bg.trailing = color;
      bgWrite(bg, { live, source: 'background' });
      return;
    }
    api.setStyle('background-color', color, opts);
  };

  const parseColorText = (raw) => {
    let text = String(raw ?? '').trim();
    if (!text) return '';
    if (/^[0-9a-f]{3}$|^[0-9a-f]{4}$|^[0-9a-f]{6}$|^[0-9a-f]{8}$/i.test(text)) text = `#${text}`;
    if (/^#[0-9a-f]{3,8}$/i.test(text) || /^rgba?\(/i.test(text) || /^[a-z]+$/i.test(text)) return text;
    return null;
  };

  const writeBorderColor = (color, live = false) => {
    const sides = activeBorderSide === 'all' || linkSides ? SIDES : [activeBorderSide];
    const values = readEffectiveBorder();
    sides.forEach((side) => {
      values[side].color = color;
      if (color && color !== 'none') {
        if (!values[side].style) values[side].style = 'solid';
        if (!values[side].width || isZero(values[side].width)) values[side].width = '1px';
      }
    });
    writeBorderAll(values, live);
    if (live) syncBorderBoxLive(values, readEffectiveRadius());
  };

  const applyGradient = (fn, { live = false } = {}) => {
    const bg = bgRead();
    const index = findGradient(bg);
    if (index < 0) return null;
    const layer = bg.layers[index];
    const axis = model.makeAxis(layer, { w: 272, h: 156 }, { inset: 8 });
    const result = fn(layer, axis, index, bg);
    bgWrite(bg, { live });
    return { bg, index, layer, axis, result };
  };

  const ensureGradient = () => {
    const bg = bgRead();
    let index = findGradient(bg);
    if (index < 0) {
      if (!bg.source) bg.source = 'background-image';
      bg.layers.push(
        model.newLayer('linear', [['#161616', 0], ['#6a6a6a', 45], ['#eaeaea', 100]], { angle: 135 }),
      );
      index = bg.layers.length - 1;
      bgWrite(bg, { source: bg.source });
    }
    return index;
  };

  const fieldPropMap = {
    'shadow-x': 'x',
    'shadow-y': 'y',
    'shadow-blur': 'blur',
    'shadow-spread': 'spread',
    'text-shadow-x': 'x',
    'text-shadow-y': 'y',
    'text-shadow-blur': 'blur',
  };

  const writeShadowField = (key, raw, index, live) => {
    const isText = key.startsWith('text-shadow');
    const list = isText ? readTextShadows() : readBoxShadows();
    const shadow = list[index];
    if (!shadow) return;
    const prop = fieldPropMap[key];
    if (prop) shadow[prop] = Number.isFinite(Number.parseFloat(raw)) ? Number.parseFloat(raw) : 0;
    if (isText) writeTextShadows(list, live);
    else writeBoxShadows(list, live);
  };

  const writeShadowAlpha = (key, raw, index, live) => {
    const isText = key === 'text-shadow-alpha';
    const list = isText ? readTextShadows() : readBoxShadows();
    const shadow = list[index];
    if (!shadow) return;
    const pct = Number.parseFloat(raw);
    if (!Number.isFinite(pct)) return;
    shadow.color = withAlpha(shadow.color, clamp(pct, 0, 100) / 100);
    if (isText) writeTextShadows(list, live);
    else writeBoxShadows(list, live);
  };

  const writeShadowColorText = (key, raw, index, live) => {
    const parsed = parseColorText(raw);
    if (parsed === null) return;
    const isText = key === 'text-shadow-color-text';
    const list = isText ? readTextShadows() : readBoxShadows();
    const shadow = list[index];
    if (!shadow) return;
    const old = colorData(shadow.color);
    const next = colorData(parsed);
    const alpha = next.a >= 0.995 ? old.a : next.a;
    shadow.color = rgbaCss({ ...next, a: alpha });
    if (isText) writeTextShadows(list, live);
    else writeBoxShadows(list, live);
  };

  const applyColorKind = (kind, index, color, live) => {
    const opts = live ? { avoidStore: true } : {};
    if (kind === 'bg-color') {
      writeBgColor(color, live);
    } else if (kind === 'border-color') {
      writeBorderColor(color, live);
    } else if (kind === 'outline-color') {
      api.setStyle('outline-color', color, opts);
    } else if (kind === 'grad-stop-color') {
      applyGradient((layer) => {
        if (layer.stops[index]) layer.stops[index].color = color;
      }, { live });
    } else if (kind === 'shadow-color' || kind === 'text-shadow-color') {
      const isText = kind === 'text-shadow-color';
      const list = isText ? readTextShadows() : readBoxShadows();
      if (!list[index]) return;
      list[index].color = color;
      if (isText) writeTextShadows(list, live);
      else writeBoxShadows(list, live);
    } else if (kind === 'text-shadow-color') {
      // handled above
    }
  };

  const applyFieldValue = (target, live) => {
    const key = target.dataset.dec;
    if (!key) return false;
    const raw = target.value;
    const index = Number(target.dataset.index ?? -1);
    const opts = live ? { avoidStore: true } : {};

    if (key === 'bg-pos-x' || key === 'bg-pos-y') {
      const bg = bgRead();
      if (!bg.layers[index]) return false;
      const meta = bgLayerMeta(bg, index);
      const xy = positionXY(meta.position, index);
      const num = Number.parseFloat(raw);
      if (!Number.isFinite(num)) return false;
      if (key === 'bg-pos-x') xy.x = num;
      else xy.y = num;
      setBgLayerMeta(bg, index, { position: `${xy.x}% ${xy.y}%` }, { live });
      return !live;
    }

    if (key === 'grad-angle') {
      const num = Number.parseFloat(raw);
      if (!Number.isFinite(num)) return false;
      applyGradient((layer) => {
        if (layer.type === 'conic') layer.from = num;
        else {
          layer.angle = num;
          layer.to = '';
        }
      }, { live });
      const dial = panel?.querySelector('[data-dec-grad-dial]');
      if (dial) dial.style.setProperty('--a', `${num}deg`);
      return !live;
    }

    if (key === 'border-width') {
      const side = target.dataset.side;
      if (!side) return false;
      const sides = linkSides ? SIDES : [side];
      const next = withUnit(raw, 'px');
      const update = (values) => {
        sides.forEach((s) => {
          values[s].width = next;
          ensureVisibleBorder(values[s]);
        });
      };
      if (live) {
        const values = readEffectiveBorder();
        update(values);
        writeBorderAll(values, true);
        syncBorderBoxLive(values, readEffectiveRadius());
      } else {
        applyBorderEdit(update);
      }
      return !live;
    }

    if (key === 'border-radius') {
      const corner = target.dataset.corner;
      if (!corner) return false;
      const next = withUnit(raw, 'px');
      const corners = linkCorners ? CORNERS : [corner];
      const values = readEffectiveRadius();
      corners.forEach((c) => {
        values[c] = next;
      });
      writeRadiusAll(values, live);
      if (live) syncBorderBoxLive(readEffectiveBorder(), values);
      return !live;
    }

    if (key === 'outline-width' || key === 'outline-offset') {
      api.setStyle(key, withUnit(raw, 'px'), opts);
      return !live;
    }

    if (key === 'border-image-slice') {
      api.setStyle('border-image-slice', raw.trim(), opts);
      return !live;
    }

    if (key === 'border-image-source') {
      api.setStyle('border-image-source', raw.trim(), opts);
      return !live;
    }

    if (key in fieldPropMap) {
      writeShadowField(key, raw, index, live);
      return !live;
    }

    if (key === 'shadow-alpha' || key === 'text-shadow-alpha') {
      writeShadowAlpha(key, raw, index, live);
      return !live;
    }

    if (key === 'shadow-inset') {
      const list = readBoxShadows();
      if (!list[index]) return false;
      list[index].inset = target.checked;
      writeBoxShadows(list, false);
      return true;
    }

    if (key === 'bg-color-text') {
      const parsed = parseColorText(raw);
      if (parsed === null) return false;
      if (!parsed && raw.trim()) return false;
      writeBgColor(parsed, live);
      return !live;
    }

    if (key === 'border-color-text') {
      const parsed = parseColorText(raw);
      if (parsed === null || (!parsed && raw.trim())) return false;
      writeBorderColor(parsed, live);
      return !live;
    }

    if (key === 'outline-color-text') {
      const parsed = parseColorText(raw);
      if (parsed === null || (!parsed && raw.trim())) return false;
      api.setStyle('outline-color', parsed, opts);
      return !live;
    }

    if (key === 'shadow-color-text' || key === 'text-shadow-color-text') {
      writeShadowColorText(key, raw, index, live);
      return !live;
    }

    if (key === 'opacity' || key === 'opacity-range') {
      const pct = Number.parseFloat(raw);
      if (!Number.isFinite(pct)) return false;
      const clamped = clamp(pct, 0, 100);
      api.setStyle('opacity', String(round(clamped / 100, 2)), opts);
      const slider = target.closest('.cb-slider');
      const range = slider?.querySelector<HTMLInputElement>('[data-dec="opacity-range"]');
      const number = slider?.querySelector<HTMLInputElement>('input[data-dec="opacity"]');
      if (range) {
        range.value = String(round(clamped));
        range.style.setProperty('--p', `${round(clamped)}%`);
      }
      if (number && number !== target) number.value = String(round(clamped));
      return !live;
    }

    if (key === 'transform-value') {
      const list = readTransformList();
      const layer = list[index];
      if (!layer) return false;
      const text = String(raw ?? '').trim();
      if (!text) return false;
      const match = text.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*([a-z%]*)$/i);
      if (match) {
        layer.value = match[1];
        layer.unit = normalizeTransformUnit(layer.type, match[2] || transformSpec(layer.type)?.unit || layer.unit);
      } else {
        layer.value = text;
        layer.unit = '';
      }
      writeTransformList(list, live);
      return !live;
    }

    if (key === 'transition-duration') {
      const list = readTransitionList();
      const layer = list[index];
      if (!layer) return false;
      const match = String(raw ?? '')
        .trim()
        .match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*(ms|s)?$/i);
      if (!match) return false;
      layer.durationValue = match[1];
      layer.durationUnit = (match[2] || layer.durationUnit || 's').toLowerCase();
      writeTransitionList(list, live);
      return !live;
    }

    if (key === 'transition-delay') {
      const list = readTransitionList();
      const layer = list[index];
      if (!layer) return false;
      const text = String(raw ?? '').trim();
      if (!text) {
        layer.delayValue = '';
        layer.delayUnit = 's';
        writeTransitionList(list, live);
        return !live;
      }
      const match = text.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*(ms|s)?$/i);
      if (!match) return false;
      layer.delayValue = match[1];
      layer.delayUnit = (match[2] || layer.delayUnit || 's').toLowerCase();
      writeTransitionList(list, live);
      return !live;
    }

    if (key === 'transition-bezier') {
      const list = readTransitionList();
      const layer = list[activeTransition];
      if (!layer) return false;
      const match = String(raw ?? '').trim().match(/^cubic-bezier\(([^)]+)\)$/i);
      if (!match) return false;
      const nums = match[1].split(',').map((part) => Number.parseFloat(part.trim()));
      if (nums.length < 4 || !nums.every(Number.isFinite)) return false;
      layer.timing = bezierString({
        x1: clamp(nums[0], 0, 1),
        y1: clamp(nums[1], -0.5, 1.5),
        x2: clamp(nums[2], 0, 1),
        y2: clamp(nums[3], -0.5, 1.5),
      });
      writeTransitionList(list, live);
      return !live;
    }

    if (key === 'filter-value') {
      const list = readFilterList();
      const item = list[index];
      if (!item) return false;
      const def = filterDef(item.type);
      if (!def || def.text) {
        const text = String(raw ?? '').trim();
        if (!text) return false;
        item.value = text;
        item.unit = '';
      } else {
        const match = String(raw ?? '').trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*([a-z%]*)$/i);
        if (!match) return false;
        item.value = match[1];
        item.unit = match[2] ? match[2].toLowerCase() : def.unit || '';
        const rowEl = target.closest?.('.dec-filter-row');
        const range = rowEl?.querySelector<HTMLInputElement>('input[data-dec-filter-range]');
        if (range) {
          const min = Number.parseFloat(range.min) || 0;
          const max = Number.parseFloat(range.max) || 100;
          const value = clamp(Number.parseFloat(item.value), min, max);
          range.value = String(value);
          range.style.setProperty('--p', `${round(((value - min) / (max - min || 1)) * 100)}%`);
        }
      }
      writeFilterList(list, live);
      const code = target.closest?.('.dec-filter-row')?.querySelector('.dec-filter-row__css');
      if (code) code.textContent = serializeFilterItem(item);
      return !live;
    }

    if (key === 'backdrop-blur' || key === 'backdrop-saturate') {
      const num = Number.parseFloat(raw);
      if (!Number.isFinite(num)) return false;
      const { blur, saturate } = readBackdrop();
      const nextBlur = key === 'backdrop-blur' ? clamp(num, 0, 40) : blur;
      const nextSat = key === 'backdrop-saturate' ? clamp(num, 0, 300) : saturate;
      writeBackdrop(nextBlur, nextSat, live);
      syncBackdropControls(key, key === 'backdrop-blur' ? nextBlur : nextSat, target);
      return !live;
    }

    if (
      key === 'clip-path' ||
      key === 'mask-image' ||
      key === 'shape-outside' ||
      key === 'container-name' ||
      key === 'contain-intrinsic-size'
    ) {
      api.setStyle(key, String(raw ?? '').trim(), opts);
      return !live;
    }

    if (key === 'shape-margin') {
      const text = String(raw ?? '').trim();
      api.setStyle('shape-margin', text ? withUnit(text, 'px') : '', opts);
      return !live;
    }

    if (key === 'perspective') {
      const text = String(raw ?? '').trim();
      const value = !text ? '' : /^(none|inherit|initial|unset)$/i.test(text) ? text : withUnit(text, 'px');
      api.setStyle('perspective', value, opts);
      return !live;
    }

    return false;
  };

  const syncBackdropControls = (key, value, target) => {
    const rangeKey = key === 'backdrop-blur' ? 'blur' : 'saturate';
    const range = panel?.querySelector<HTMLInputElement>(`[data-dec-backdrop-range="${rangeKey}"]`);
    const min = range ? Number.parseFloat(range.min) : 0;
    const max = range ? Number.parseFloat(range.max) : 100;
    const pct = clamp(((value - min) / (max - min || 1)) * 100, 0, 100);
    if (range) {
      range.value = String(round(value, 2));
      range.style.setProperty('--p', `${round(pct)}%`);
    }
    const number = panel?.querySelector<HTMLInputElement>(`input[data-dec="${key}"]`);
    if (number && number !== target) number.value = String(round(value, 2));
    const glass = panel?.querySelector<HTMLElement>('.cb-glass i');
    if (glass) {
      const next = readBackdrop();
      glass.style.backdropFilter = `blur(${round(next.blur, 2)}px) saturate(${round(next.saturate, 2)}%)`;
    }
  };

  const applyFilterRange = (target, live) => {
    const index = Number(target.dataset.decFilterRange);
    const list = readFilterList();
    const item = list[index];
    if (!item) return false;
    const def = filterDef(item.type);
    const num = Number.parseFloat(target.value);
    if (!def || !Number.isFinite(num)) return false;
    const min = Number.parseFloat(target.min) || def.min;
    const max = Number.parseFloat(target.max) || def.max;
    const clamped = clamp(num, min, max);
    item.value = String(round(clamped, 2));
    item.unit = def.unit || '';
    writeFilterList(list, live);
    target.style.setProperty('--p', `${round(((clamped - min) / (max - min || 1)) * 100)}%`);
    const rowEl = target.closest?.('.dec-filter-row');
    const number = rowEl?.querySelector<HTMLInputElement>('input[data-dec="filter-value"]');
    if (number) number.value = String(round(clamped, 2));
    const code = rowEl?.querySelector('.dec-filter-row__css');
    if (code) code.textContent = serializeFilterItem(item);
    return !live;
  };

  const applyBackdropRange = (target, live) => {
    const kind = target.dataset.decBackdropRange;
    const num = Number.parseFloat(target.value);
    if (!Number.isFinite(num)) return false;
    const { blur, saturate } = readBackdrop();
    if (kind === 'blur') {
      const value = clamp(num, 0, 40);
      writeBackdrop(value, saturate, live);
      syncBackdropControls('backdrop-blur', value, target);
    } else {
      const value = clamp(num, 0, 300);
      writeBackdrop(blur, value, live);
      syncBackdropControls('backdrop-saturate', value, target);
    }
    return !live;
  };

  /* ------------------------------------------------------------------ *
   * Events: click
   * ------------------------------------------------------------------ */

  const bgItemIndex = (el) => {
    const item = el?.closest?.('.cb-item');
    if (!item) return -1;
    const parent = item.parentElement;
    return parent ? Array.from(parent.children).indexOf(item) : -1;
  };

  const handleColorInput = (input) => {
    const kind = input.dataset.decColor;
    if (!kind) return;
    const index = Number(input.dataset.index ?? -1);
    const anchor = input.closest('.cb-swatch') || input.closest('.cb-color') || input;
    openPicker(
      anchor,
      input.value || '#000000',
      (value) => {
        applyColorKind(kind, index, value, true);
        const text = input.closest('.cb-color')?.querySelector('[data-dec$="-text"]');
        if (text && /^#[0-9a-f]{6}$/i.test(value)) text.value = value.slice(1).toUpperCase();
        const swatch = input.closest('.cb-swatch');
        if (swatch) {
          swatch.style.setProperty('--swatch', value);
          swatch.style.setProperty('--c', value);
          if (swatch.style.background) swatch.style.background = value;
        }
      },
      (value) => {
        applyColorKind(kind, index, value, false);
        api.refresh();
      },
    );
  };

  const handleClick = (event) => {
    const target = event.target;
    if (suppressClick) {
      suppressClick = false;
      return;
    }

    const colorInput = target.closest?.('input[data-dec-color]');
    if (colorInput) {
      event.preventDefault();
      event.stopPropagation();
      handleColorInput(colorInput);
      return;
    }

    const groupToggle = target.closest?.('[data-dec-group]');
    if (groupToggle) {
      const id = groupToggle.dataset.decGroup;
      if (openGroups.has(id)) openGroups.delete(id);
      else openGroups.add(id);
      api.refresh();
      return;
    }

    const reset = target.closest?.('[data-dec-reset]');
    if (reset) {
      const key = reset.dataset.decReset;
      const props =
        RESET_PROPS[key] ||
        String(key || '')
          .split(',')
          .map((prop) => prop.trim())
          .filter(Boolean);
      props.forEach((prop) => api.setStyle(prop, ''));
      if (props.includes('background') || props.includes('background-image')) {
        bgStash.clear();
        openBgLayers.clear();
      }
      if (props.includes('box-shadow')) hiddenBox = [];
      if (props.includes('text-shadow')) hiddenText = [];
      api.refresh();
      return;
    }

    const step = target.closest?.('[data-dec-step]');
    if (step) {
      const input = step.closest('.cb-field')?.querySelector('input[data-dec]');
      if (input) {
        event.preventDefault();
        const current = Number.parseFloat(input.value);
        const delta = Number.parseFloat(step.dataset.step || '1');
        const next = round((Number.isFinite(current) ? current : 0) + delta, 3);
        input.value = String(next);
        applyFieldValue(input, false);
        api.refresh();
      }
      return;
    }

    /* Background actions */
    const bgToggle = target.closest?.('[data-dec-bg-toggle]');
    if (bgToggle) {
      const index = Number(bgToggle.dataset.decBgToggle);
      if (openBgLayers.has(index)) openBgLayers.delete(index);
      else openBgLayers.add(index);
      api.refresh();
      return;
    }

    const bgEye = target.closest?.('[data-dec-bg-eye]');
    if (bgEye) {
      const index = Number(bgEye.dataset.decBgEye);
      const bg = bgRead();
      const layer = bg.layers[index];
      if (!layer || !bg.source) return;
      if (bgStash.has(index)) {
        const restored = layerFromCss(bgStash.get(index));
        restored.extra = layer.extra || '';
        bg.layers[index] = restored;
        bgStash.delete(index);
      } else {
        bgStash.set(index, bgLayerTitle(layer));
        bg.layers[index] = { kind: 'raw', css: 'none', extra: layer.extra || '' };
      }
      bgWrite(bg);
      api.refresh();
      return;
    }

    const bgRemove = target.closest?.('[data-dec-bg-remove]');
    if (bgRemove) {
      const index = Number(bgRemove.dataset.decBgRemove);
      const bg = bgRead();
      if (!bg.layers[index]) return;
      bg.layers.splice(index, 1);
      const nextStash = new Map();
      bgStash.forEach((value, key) => {
        if (key < index) nextStash.set(key, value);
        else if (key > index) nextStash.set(key - 1, value);
      });
      bgStash.clear();
      nextStash.forEach((value, key) => bgStash.set(key, value));
      openBgLayers.delete(index);
      if (!bg.layers.length) {
        if (bg.source) api.setStyle(bg.source, '');
      } else {
        bgWrite(bg);
      }
      api.refresh();
      return;
    }

    const bgAdd = target.closest?.('[data-dec="bg-add"]');
    if (bgAdd) {
      const bg = bgRead();
      if (!bg.source) bg.source = 'background-image';
      bg.layers.push(makeBgLayer());
      openBgLayers.add(bg.layers.length - 1);
      bgWrite(bg);
      api.refresh();
      return;
    }

    const bgSize = target.closest?.('[data-dec-bg-size]');
    if (bgSize) {
      const index = bgItemIndex(bgSize);
      const bg = bgRead();
      if (bg.layers[index]) {
        setBgLayerMeta(bg, index, { size: bgSize.dataset.decBgSize });
        api.refresh();
      }
      return;
    }

    const bgPos = target.closest?.('[data-dec-bg-pos]');
    if (bgPos) {
      const index = Number(bgPos.dataset.decBgLayer ?? bgItemIndex(bgPos));
      const bg = bgRead();
      if (bg.layers[index]) {
        setBgLayerMeta(bg, index, { position: bgPos.dataset.decBgPos });
        api.refresh();
      }
      return;
    }

    const bgRepeat = target.closest?.('[data-dec-bg-repeat]');
    if (bgRepeat) {
      const index = bgItemIndex(bgRepeat);
      const bg = bgRead();
      if (bg.layers[index]) {
        setBgLayerMeta(bg, index, { repeat: bgRepeat.dataset.decBgRepeat });
        api.refresh();
      }
      return;
    }

    const bgAttach = target.closest?.('[data-dec-bg-attach]');
    if (bgAttach) {
      const index = bgItemIndex(bgAttach);
      const bg = bgRead();
      if (bg.layers[index]) {
        setBgLayerMeta(bg, index, { attach: bgAttach.dataset.decBgAttach });
        api.refresh();
      }
      return;
    }

    /* Gradient actions */
    const gradAdd = target.closest?.('[data-dec="grad-add"]');
    if (gradAdd) {
      ensureGradient();
      activeStop = 1;
      api.refresh();
      return;
    }

    const gradViewBtn = target.closest?.('[data-dec-grad-view]');
    if (gradViewBtn) {
      gradView = gradViewBtn.dataset.decGradView;
      api.refresh();
      return;
    }

    const gradType = target.closest?.('[data-dec-grad-type]');
    if (gradType) {
      applyGradient((layer, axis) => {
        model.setType(layer, gradType.dataset.decGradType, axis);
      });
      activeStop = clamp(activeStop, 0, 5);
      api.refresh();
      return;
    }

    const gradSelect = target.closest?.('[data-dec-grad-select]');
    if (gradSelect) {
      activeStop = Number(gradSelect.dataset.decGradSelect);
      api.refresh();
      return;
    }

    const gradStopRemove = target.closest?.('[data-dec-grad-stop-remove]');
    if (gradStopRemove) {
      const index = Number(gradStopRemove.dataset.decGradStopRemove);
      applyGradient((layer) => {
        model.removeStop(layer, index);
      });
      if (activeStop >= index) activeStop = Math.max(0, activeStop - 1);
      api.refresh();
      return;
    }

    const gradStopBtn = target.closest?.('[data-dec-grad-stop]');
    if (gradStopBtn && !event.defaultPrevented) {
      const index = Number(gradStopBtn.dataset.decGradStop);
      if (index === activeStop) {
        const bg = bgRead();
        const gIndex = findGradient(bg);
        const stop = gIndex >= 0 ? bg.layers[gIndex].stops[index] : null;
        if (stop) {
          openPicker(
            gradStopBtn,
            colorData(stop.color).hex,
            (value) => applyColorKind('grad-stop-color', index, value, true),
            (value) => {
              applyColorKind('grad-stop-color', index, value, false);
              api.refresh();
            },
          );
        }
        return;
      }
      activeStop = index;
      api.refresh();
      return;
    }

    const gradBar = target.closest?.('[data-dec-grad-bar]');
    if (gradBar) {
      const rect = gradBar.getBoundingClientRect();
      const t = clamp((event.clientX - rect.left) / (rect.width || 1), 0, 1);
      applyGradient((layer, axis) => {
        activeStop = model.addStop(layer, t, axis);
      });
      api.refresh();
      return;
    }

    const gradRepeat = target.closest?.('[data-dec-grad-repeat]');
    if (gradRepeat) {
      applyGradient((layer) => {
        layer.repeating = gradRepeat.dataset.decGradRepeat === 'repeating';
      });
      api.refresh();
      return;
    }

    const gradAction = target.closest?.('[data-dec]');
    if (gradAction && ['grad-reverse', 'grad-even', 'grad-copy'].includes(gradAction.dataset.dec)) {
      const action = gradAction.dataset.dec;
      if (action === 'grad-reverse') {
        applyGradient((layer, axis) => model.reverseStops(layer, axis));
        api.refresh();
      } else if (action === 'grad-even') {
        applyGradient((layer) => model.distributeStops(layer));
        api.refresh();
      } else {
        const result = applyGradient((layer) => layer);
        if (result) copyText(model.gradientCss(result.layer));
      }
      return;
    }

    /* Effects actions */
    const filterAdd = target.closest?.('[data-dec-filter-add]');
    if (filterAdd) {
      const type = filterAdd.dataset.decFilterAdd;
      const def = filterDef(type);
      if (!def) return;
      const list = readFilterList();
      if (list.some((item) => item.type === type)) return;
      list.push(
        def.text
          ? { type, value: def.def, unit: '' }
          : { type, value: String(def.def), unit: def.unit || '' },
      );
      writeFilterList(list);
      api.refresh();
      return;
    }

    const filterRemove = target.closest?.('[data-dec-filter-remove]');
    if (filterRemove) {
      const index = Number(filterRemove.dataset.decFilterRemove);
      const list = readFilterList();
      if (list[index]) {
        list.splice(index, 1);
        writeFilterList(list);
        api.refresh();
      }
      return;
    }

    const clipTile = target.closest?.('[data-dec-clip]');
    if (clipTile) {
      const preset = CLIP_PRESETS.find((item) => item.id === clipTile.dataset.decClip);
      if (!preset) return;
      api.setStyle('clip-path', preset.value);
      api.refresh();
      return;
    }

    const originCell = target.closest?.('[data-dec-origin]');
    if (originCell) {
      api.setStyle('transform-origin', originCell.dataset.decOrigin);
      api.refresh();
      return;
    }

    const perspOriginCell = target.closest?.('[data-dec-persp-origin]');
    if (perspOriginCell) {
      api.setStyle('perspective-origin', perspOriginCell.dataset.decPerspOrigin);
      api.refresh();
      return;
    }

    const bezierPreset = target.closest?.('[data-dec-bezier-preset]');
    if (bezierPreset) {
      const list = readTransitionList();
      const layer = list[activeTransition];
      if (!layer) return;
      layer.timing = bezierPreset.dataset.decBezierPreset;
      writeTransitionList(list);
      api.refresh();
      return;
    }

    const transitionSelect = target.closest?.('[data-dec-transition-select]');
    if (transitionSelect) {
      activeTransition = Number(transitionSelect.dataset.decTransitionSelect) || 0;
      api.refresh();
      return;
    }

    const transitionCard = target.closest?.('[data-dec-transition-card]');
    if (transitionCard && !target.closest('button, select, input, option')) {
      const index = Number(transitionCard.dataset.decTransitionCard) || 0;
      if (index !== activeTransition) {
        activeTransition = index;
        api.refresh();
      }
      return;
    }

    const transformAdd = target.closest?.('[data-dec="transform-add"]');
    if (transformAdd) {
      const list = readTransformList();
      list.push({ type: 'rotateZ', value: '0', unit: 'deg' });
      writeTransformList(list);
      api.refresh();
      return;
    }

    const transformRemove = target.closest?.('[data-dec-transform-remove]');
    if (transformRemove) {
      const index = Number(transformRemove.dataset.decTransformRemove);
      const list = readTransformList();
      if (list[index]) {
        list.splice(index, 1);
        writeTransformList(list);
        api.refresh();
      }
      return;
    }

    const transitionAdd = target.closest?.('[data-dec="transition-add"]');
    if (transitionAdd) {
      const list = readTransitionList();
      list.push({
        property: 'all',
        durationValue: '0.3',
        durationUnit: 's',
        timing: 'ease',
        delayValue: '',
        delayUnit: 's',
      });
      writeTransitionList(list);
      api.refresh();
      return;
    }

    const transitionRemove = target.closest?.('[data-dec-transition-remove]');
    if (transitionRemove) {
      const index = Number(transitionRemove.dataset.decTransitionRemove);
      const list = readTransitionList();
      if (list[index]) {
        list.splice(index, 1);
        writeTransitionList(list);
        api.refresh();
      }
      return;
    }

    /* Border actions */
    const borderHit = target.closest?.('[data-dec-border-handle]');
    if (borderHit) {
      const kind = borderHit.dataset.decBorderHandle || '';
      if (kind.startsWith('border-')) activeBorderSide = kind.slice('border-'.length);
      api.refresh();
      return;
    }

    const borderEdit = target.closest?.('[data-dec-border-edit]');
    if (borderEdit) {
      activeBorderSide = borderEdit.dataset.decBorderEdit || 'all';
      api.refresh();
      return;
    }

    const borderLink = target.closest?.('[data-dec-border-link]');
    if (borderLink) {
      if (borderLink.dataset.decBorderLink === 'sides') linkSides = !linkSides;
      else linkCorners = !linkCorners;
      api.refresh();
      return;
    }

    const borderStyle = target.closest?.('[data-dec-border-style]');
    if (borderStyle) {
      const value = borderStyle.dataset.decBorderStyle;
      const sides = activeBorderSide === 'all' || linkSides ? SIDES : [activeBorderSide];
      applyBorderEdit((values) => {
        sides.forEach((side) => {
          values[side].style = value;
        });
      });
      api.refresh();
      return;
    }

    const outlineStyle = target.closest?.('[data-dec-outline-style]');
    if (outlineStyle) {
      api.setStyle('outline-style', outlineStyle.dataset.decOutlineStyle);
      api.refresh();
      return;
    }

    /* Shadow actions */
    const shadowToggle = target.closest?.('[data-dec-shadow-toggle]');
    if (shadowToggle) {
      const index = Number(shadowToggle.dataset.decShadowToggle);
      const visible = readBoxShadows();
      if (index >= 0 && index < visible.length) {
        activeShadow = index;
        openShadows.add(index);
        api.refresh();
      }
      return;
    }

    const shadowEye = target.closest?.('[data-dec-shadow-eye]');
    if (shadowEye) {
      const index = Number(shadowEye.dataset.decShadowEye);
      const visible = readBoxShadows();
      if (index < visible.length) {
        const [removed] = visible.splice(index, 1);
        if (removed) hiddenBox.push(serializeBoxShadow(removed));
        writeBoxShadows(visible);
      } else {
        const hiddenIndex = index - visible.length;
        const css = hiddenBox.splice(hiddenIndex, 1)[0];
        const restored = css ? parseShadowList(css, { inset: true })[0] : null;
        if (restored) visible.push(restored);
        writeBoxShadows(visible);
      }
      activeShadow = 0;
      api.refresh();
      return;
    }

    const shadowRemove = target.closest?.('[data-dec-shadow-remove]');
    if (shadowRemove) {
      const index = Number(shadowRemove.dataset.decShadowRemove);
      const visible = readBoxShadows();
      if (index < visible.length) {
        visible.splice(index, 1);
        writeBoxShadows(visible);
      } else {
        hiddenBox.splice(index - visible.length, 1);
      }
      activeShadow = 0;
      api.refresh();
      return;
    }

    const shadowAdd = target.closest?.('[data-dec="shadow-add"]');
    if (shadowAdd) {
      const visible = readBoxShadows();
      visible.push({ inset: false, x: 0, y: 8, blur: 24, spread: 0, color: 'rgba(0, 0, 0, 0.6)' });
      writeBoxShadows(visible);
      activeShadow = visible.length - 1;
      openShadows.add(activeShadow);
      api.refresh();
      return;
    }

    const shadowPreset = target.closest?.('[data-dec-shadow-preset]');
    if (shadowPreset) {
      const preset = SHADOW_PRESETS.find((p) => p.value === shadowPreset.dataset.decShadowPreset);
      if (!preset) return;
      const visible = readBoxShadows();
      if (!visible.length) visible.push({ ...preset.shadow });
      else visible[clamp(activeShadow, 0, visible.length - 1)] = { ...preset.shadow };
      writeBoxShadows(visible);
      api.refresh();
      return;
    }

    /* Text shadow actions */
    const textSelect = target.closest?.('[data-dec-text-select]');
    if (textSelect) {
      const index = Number(textSelect.dataset.decTextSelect);
      if (index < readTextShadows().length) activeText = index;
      api.refresh();
      return;
    }

    const textEye = target.closest?.('[data-dec-text-eye]');
    if (textEye) {
      const index = Number(textEye.dataset.decTextEye);
      const visible = readTextShadows();
      if (index < visible.length) {
        const [removed] = visible.splice(index, 1);
        if (removed) hiddenText.push(serializeTextShadow(removed));
        writeTextShadows(visible);
      } else {
        const css = hiddenText.splice(index - visible.length, 1)[0];
        const restored = css ? parseShadowList(css)[0] : null;
        if (restored) visible.push(restored);
        writeTextShadows(visible);
      }
      activeText = 0;
      api.refresh();
      return;
    }

    const textRemove = target.closest?.('[data-dec-text-remove]');
    if (textRemove) {
      const index = Number(textRemove.dataset.decTextRemove);
      const visible = readTextShadows();
      if (index < visible.length) {
        visible.splice(index, 1);
        writeTextShadows(visible);
      } else {
        hiddenText.splice(index - visible.length, 1);
      }
      activeText = 0;
      api.refresh();
      return;
    }

    const textAdd = target.closest?.('[data-dec="text-shadow-add"]');
    if (textAdd) {
      const visible = readTextShadows();
      const base = visible[activeText] || { x: 0, y: 2, blur: 8, color: 'rgba(0, 0, 0, 0.8)' };
      visible.push({ ...base, x: 0, y: 2 });
      writeTextShadows(visible);
      activeText = visible.length - 1;
      api.refresh();
      return;
    }

    // Keep the border shadow field's inset checkbox from bubbling into other controls.
    if (target.closest?.('label.cb-check')) {
      event.stopPropagation();
    }
  };

  /* ------------------------------------------------------------------ *
   * Events: fields
   * ------------------------------------------------------------------ */

  const handleSelectChange = (target) => {
    if (target.matches('[data-dec-bg-select]')) {
      const index = Number(target.dataset.index);
      const key = target.dataset.decBgSelect;
      const bg = bgRead();
      if (bg.layers[index]) {
        setBgLayerMeta(bg, index, { [key]: target.value });
        api.refresh();
      }
      return true;
    }
    if (target.matches('[data-dec-grad-position]')) {
      const value = target.value;
      let at = null;
      if (value === 'top') at = { x: { v: 50, u: '%' }, y: { v: 0, u: '%' } };
      else if (value === 'bottom left') at = { x: { v: 0, u: '%' }, y: { v: 100, u: '%' } };
      else if (value === 'at 30% 40%') at = { x: { v: 30, u: '%' }, y: { v: 40, u: '%' } };
      else if (value.startsWith('at ')) {
        const m = value.match(/^at\s+(-?\d*\.?\d+)%\s+(-?\d*\.?\d+)%$/);
        if (m) at = { x: { v: Number(m[1]), u: '%' }, y: { v: Number(m[2]), u: '%' } };
      }
      applyGradient((layer) => {
        layer.at = at;
      });
      api.refresh();
      return true;
    }
    if (target.matches('[data-dec="border-image-repeat"]')) {
      api.setStyle('border-image-repeat', target.value);
      api.refresh();
      return true;
    }
    if (target.matches('[data-dec-transform-type]')) {
      const index = Number(target.dataset.decTransformType);
      const list = readTransformList();
      const layer = list[index];
      if (!layer) return true;
      layer.type = target.value;
      layer.unit = normalizeTransformUnit(layer.type, layer.unit);
      writeTransformList(list);
      api.refresh();
      return true;
    }
    if (target.matches('[data-dec-transition-property]')) {
      const index = Number(target.dataset.decTransitionProperty);
      const list = readTransitionList();
      if (!list[index]) return true;
      list[index].property = target.value;
      writeTransitionList(list);
      api.refresh();
      return true;
    }
    if (target.matches('[data-dec-transition-timing]')) {
      const index = Number(target.dataset.decTransitionTiming);
      const list = readTransitionList();
      if (!list[index]) return true;
      activeTransition = index;
      list[index].timing = target.value;
      writeTransitionList(list);
      api.refresh();
      return true;
    }
    if (target.matches('[data-dec-shape-type]')) {
      const value = target.value;
      if (value === 'none') api.setStyle('shape-outside', '');
      else if (value === 'custom') {
        if (!api.hasValue('shape-outside')) api.setStyle('shape-outside', SHAPE_PRESETS.circle);
      } else if (SHAPE_PRESETS[value]) {
        api.setStyle('shape-outside', SHAPE_PRESETS[value]);
      }
      api.refresh();
      return true;
    }
    return false;
  };

  const handleFieldChange = (target, live) => {
    if (
      target.matches?.(
        'select[data-dec], select[data-dec-transform-type], select[data-dec-transition-property], select[data-dec-transition-timing], select[data-dec-shape-type], [data-dec-filter-range], [data-dec-backdrop-range]',
      )
    ) {
      if (target.matches('[data-dec-filter-range]')) {
        applyFilterRange(target, live);
        if (!live) api.refresh();
        return;
      }
      if (target.matches('[data-dec-backdrop-range]')) {
        applyBackdropRange(target, live);
        if (!live) api.refresh();
        return;
      }
      if (handleSelectChange(target)) return;
      if (target.matches('select[data-dec]')) {
        api.setStyle(target.dataset.dec, target.value, live ? { avoidStore: true } : {});
        if (!live) api.refresh();
      }
      return;
    }
    if (target.matches?.('[data-dec]')) {
      if (target.type === 'checkbox') {
        applyFieldValue(target, false);
        api.refresh();
        return;
      }
      if (target.type === 'color') return;
      const refresh = applyFieldValue(target, live);
      if (refresh && !live) api.refresh();
    }
  };

  /* ------------------------------------------------------------------ *
   * Events: pointer drags
   * ------------------------------------------------------------------ */

  const dragDelta = (target, dx, dy) => {
    switch (target) {
      case 'top':
        return -dy;
      case 'bottom':
        return dy;
      case 'left':
        return -dx;
      case 'right':
        return dx;
      case 'top-left':
        return (-dx - dy) / 2;
      case 'top-right':
        return (dx - dy) / 2;
      case 'bottom-right':
        return (dx + dy) / 2;
      case 'bottom-left':
        return (-dx + dy) / 2;
      default:
        return 0;
    }
  };

  const borderWidthToPx = (value) => {
    const words = { thin: 1, medium: 3, thick: 5 };
    const word = String(value || '').trim().toLowerCase();
    if (word in words) return words[word];
    return Number.parseFloat(value) || 0;
  };

  const handlePointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const target = event.target;
    if (!target?.closest) return;

    const bezHandle = target.closest('[data-dec-bezier-handle]');
    if (bezHandle) {
      event.preventDefault();
      const handle = Number(bezHandle.dataset.decBezierHandle) === 2 ? 2 : 1;
      const list = readTransitionList();
      const layer = list[activeTransition];
      if (!layer) return;
      const root = bezHandle.closest('[data-dec-curve]') || bezHandle.closest('.cb-curve');
      const svg = root?.querySelector('svg') || root;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const bez = parseBezier(layer.timing);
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
          layer.timing = bezierString(bez);
          writeTransitionList(list, true);
          paintBezier(root, bez);
          const input = root?.parentElement?.querySelector?.('input[data-dec="transition-bezier"]');
          if (input) input.value = layer.timing;
        },
        onEnd: () => {
          if (!moved) return;
          writeTransitionList(list, false);
          api.refresh();
        },
      });
      return;
    }

    const dial = target.closest('[data-dec-grad-dial]');
    if (dial) {
      event.preventDefault();
      const bg = bgRead();
      const gIndex = findGradient(bg);
      if (gIndex < 0) return;
      const layer = bg.layers[gIndex];
      const rect = dial.getBoundingClientRect();
      let moved = false;
      trackDrag(event, {
        cursor: 'grabbing',
        onMove: ({ dx, dy, event: moveEvent }) => {
          if (!moved && Math.hypot(dx, dy) < 2) return;
          moved = true;
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const vx = moveEvent.clientX - cx;
          const vy = moveEvent.clientY - cy;
          if (Math.hypot(vx, vy) < 2) return;
          const deg = round(model.normalizeAngle((Math.atan2(vx, -vy) * 180) / Math.PI), 1);
          if (layer.type === 'conic') layer.from = deg;
          else {
            layer.angle = deg;
            layer.to = '';
          }
          bgWrite(bg, { live: true });
          const liveDial = panel?.querySelector('[data-dec-grad-dial]');
          if (liveDial) liveDial.style.setProperty('--a', `${deg}deg`);
          const input = panel?.querySelector('input[data-dec="grad-angle"]');
          if (input) input.value = String(deg);
        },
        onEnd: () => {
          if (!moved) return;
          bgWrite(bg);
          api.refresh();
        },
      });
      return;
    }

    const stop = target.closest('[data-dec-grad-stop]');
    if (stop) {
      event.preventDefault();
      let index = Number(stop.dataset.decGradStop);
      activeStop = index;
      const bg = bgRead();
      const gIndex = findGradient(bg);
      if (gIndex < 0) return;
      const layer = bg.layers[gIndex];
      const axis = model.makeAxis(layer, { w: 272, h: 156 }, { inset: 8 });
      const container = stop.closest('.cb-stops');
      const rect = container.getBoundingClientRect();
      let moved = false;
      trackDrag(event, {
        cursor: 'ew-resize',
        onMove: ({ dx, event: moveEvent }) => {
          if (!moved && Math.abs(dx) < 2) return;
          moved = true;
          const t = clamp((moveEvent.clientX - rect.left) / (rect.width || 1), 0, 1);
          index = model.moveStop(layer, index, t, axis);
          activeStop = index;
          bgWrite(bg, { live: true });
          const bar = panel?.querySelector('[data-dec-grad-bar]');
          if (bar) bar.style.setProperty('--g', model.layerCss(layer));
          stop.style.setProperty('--x', `${round(t * 100, 2)}%`);
        },
        onEnd: () => {
          if (!moved) return;
          suppressClick = true;
          setTimeout(() => {
            suppressClick = false;
          }, 0);
          bgWrite(bg);
          api.refresh();
        },
      });
      return;
    }

    const gradHandle = target.closest('[data-dec-grad-handle]');
    if (gradHandle) {
      event.preventDefault();
      let index = Number(gradHandle.dataset.decGradHandle);
      const bg = bgRead();
      const gIndex = findGradient(bg);
      if (gIndex < 0) return;
      const layer = bg.layers[gIndex];
      const box = gradHandle.closest('.cb-gradbox');
      const rect = box.getBoundingClientRect();
      let axis = model.makeAxis(layer, { w: 272, h: 156 }, { inset: 8 });
      let moved = false;
      trackDrag(event, {
        cursor: 'grabbing',
        onMove: ({ dx, dy, event: moveEvent }) => {
          if (!moved && Math.hypot(dx, dy) < 2) return;
          moved = true;
          const pxX = ((moveEvent.clientX - rect.left) / (rect.width || 272)) * 272;
          const pxY = ((moveEvent.clientY - rect.top) / (rect.height || 156)) * 156;
          const k = 156 / 100;
          const pt = { x: pxX / k, y: pxY / k };
          const last = layer.stops.length - 1;
          if (layer.type === 'linear' && (index === 0 || index === last)) {
            const angle = model.angleThrough(pt, index === 0 ? 'first' : 'last', { w: 272, h: 156 });
            if (angle !== null) {
              layer.angle = round(angle, 1);
              layer.to = '';
              axis = model.makeAxis(layer, { w: 272, h: 156 }, { inset: 8 });
            }
          } else {
            index = model.moveStop(layer, index, axis.tFromPoint(pt), axis);
            axis = model.makeAxis(layer, { w: 272, h: 156 }, { inset: 8 });
          }
          activeStop = index;
          bgWrite(bg, { live: true });
          box.style.setProperty('--g', model.layerCss(layer));
        },
        onEnd: () => {
          if (!moved) return;
          bgWrite(bg);
          api.refresh();
        },
      });
      return;
    }

    const pad = target.closest('[data-dec-offset]');
    if (pad) {
      event.preventDefault();
      const kind = pad.dataset.decOffset;
      const index = Number(pad.dataset.index);
      const isText = kind === 'text';
      const list = isText ? readTextShadows() : readBoxShadows();
      const shadow = list[index];
      if (!shadow) return;
      const rect = pad.getBoundingClientRect();
      const factor = (rect.width || 112) / 40;
      const start = { x: shadow.x, y: shadow.y };
      let moved = false;
      trackDrag(event, {
        cursor: 'crosshair',
        onMove: ({ dx, dy }) => {
          if (!moved && Math.hypot(dx, dy) < 2) return;
          moved = true;
          shadow.x = round(start.x + dx / factor, 1);
          shadow.y = round(start.y + dy / factor, 1);
          if (isText) writeTextShadows(list, true);
          else writeBoxShadows(list, true);
          pad.style.setProperty('--x', shadow.x);
          pad.style.setProperty('--y', shadow.y);
          const label = pad.querySelector('.cb-offset__lbl');
          if (label) label.textContent = `${round(shadow.x, 1)}, ${round(shadow.y, 1)}`;
          const row = pad.closest('.cb-offsetrow');
          const prefix = isText ? 'text-shadow' : 'shadow';
          const xInput = row?.querySelector(`input[data-dec="${prefix}-x"]`);
          if (xInput) xInput.value = String(round(shadow.x, 2));
          const yInput = row?.querySelector(`input[data-dec="${prefix}-y"]`);
          if (yInput) yInput.value = String(round(shadow.y, 2));
        },
        onEnd: () => {
          if (!moved) return;
          if (isText) writeTextShadows(list, false);
          else writeBoxShadows(list, false);
          api.refresh();
        },
      });
      return;
    }

    const borderHandle = target.closest('[data-dec-border-handle]');
    if (borderHandle) {
      event.preventDefault();
      const kind = borderHandle.dataset.decBorderHandle;
      const isBorder = kind.startsWith('border-');
      const key = isBorder ? kind.slice('border-'.length) : kind.slice('corner-'.length);
      const startBorder = readEffectiveBorder();
      const startRadius = readEffectiveRadius();
      const startPx = isBorder ? borderWidthToPx(startBorder[key].width) : Number.parseFloat(startRadius[key]) || 0;
      if (isBorder) activeBorderSide = key;
      let moved = false;
      let finalValues = null;
      trackDrag(event, {
        cursor: 'grabbing',
        onMove: ({ dx, dy }) => {
          if (!moved && Math.hypot(dx, dy) < 2) return;
          moved = true;
          const next = clamp(round(startPx + dragDelta(key, dx, dy), 1), 0, 200);
          if (isBorder) {
            const values = {};
            SIDES.forEach((side) => {
              values[side] = { ...startBorder[side] };
            });
            const sides = linkSides ? SIDES : [key];
            sides.forEach((side) => {
              values[side].width = `${next}px`;
              ensureVisibleBorder(values[side]);
            });
            finalValues = values;
            writeBorderAll(values, true);
            syncBorderBoxLive(values, startRadius);
          } else {
            const values = { ...startRadius };
            const corners = linkCorners ? CORNERS : [key];
            corners.forEach((corner) => {
              values[corner] = `${next}px`;
            });
            finalValues = values;
            writeRadiusAll(values, true);
            syncBorderBoxLive(startBorder, values);
          }
        },
        onEnd: () => {
          if (moved && finalValues) {
            if (isBorder) writeBorderAll(finalValues);
            else writeRadiusAll(finalValues);
          }
          if (moved) api.refresh();
        },
      });
    }
  };

  panel?.addEventListener('click', handleClick);
  panel?.addEventListener('input', (event) => {
    const target = event.target;
    if (!target?.matches?.('[data-dec], [data-dec-filter-range], [data-dec-backdrop-range]')) return;
    if (target.matches('[data-dec-filter-range]')) {
      applyFilterRange(target, true);
      return;
    }
    if (target.matches('[data-dec-backdrop-range]')) {
      applyBackdropRange(target, true);
      return;
    }
    if (target.tagName === 'SELECT' || target.type === 'checkbox' || target.type === 'color') return;
    applyFieldValue(target, true);
  });
  panel?.addEventListener('change', (event) => {
    const target = event.target;
    if (
      !target?.matches?.(
        'select[data-dec], [data-dec], [data-dec-bg-select], [data-dec-grad-position], [data-dec-transform-type], [data-dec-transition-property], [data-dec-transition-timing], [data-dec-shape-type], [data-dec-filter-range], [data-dec-backdrop-range]',
      )
    ) {
      return;
    }
    if (target.matches('[data-dec-bg-select], [data-dec-grad-position]')) {
      handleSelectChange(target);
      return;
    }
    handleFieldChange(target, false);
  }, true);
  panel?.addEventListener('pointerdown', handlePointerDown);
})();

export {};
