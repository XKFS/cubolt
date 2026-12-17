// @ts-nocheck
/*
 * Gradient model: parsing, writing, geometry and stop editing.
 *
 * No DOM and no editor API, so it can be tested on its own (node) and used by
 * gradient.ts for the UI. Exposes window.CuboltGradientModel.
 *
 * A background value becomes layers:
 *
 *   { kind: 'gradient', type: 'linear' | 'radial' | 'conic', repeating, stops, interp, extra, ...type fields }
 *   { kind: 'raw', css, extra }       anything else (url(), image-set(), an unparsable gradient)
 *
 * and a stop is { color, pos, pos2, hint }:
 *
 *   pos / pos2   { v, u } position(s), or null (placed automatically)
 *   hint         { v, u } colour hint (midpoint) between the previous stop and this one
 *
 * `extra` carries the other tokens of a `background` shorthand layer (position, size,
 * repeat, ...), so editing the gradient leaves them alone.
 */
(() => {
  const shared = globalThis.CuboltShared;
  const { splitTokens, splitList, toPx, round } = shared;

  /* ------------------------------------------------------------------ *
   * Colour
   * ------------------------------------------------------------------ */

  // Used where there is no canvas (node tests); the browser path uses the canvas.
  const NAMED = {
    black: [0, 0, 0, 1],
    white: [255, 255, 255, 1],
    red: [255, 0, 0, 1],
    green: [0, 128, 0, 1],
    blue: [0, 0, 255, 1],
    yellow: [255, 255, 0, 1],
    transparent: [0, 0, 0, 0],
  };

  let canvasContext;
  const getContext = () => {
    if (canvasContext !== undefined) return canvasContext;
    try {
      canvasContext = globalThis.document?.createElement('canvas').getContext('2d') || null;
    } catch {
      canvasContext = null;
    }
    return canvasContext;
  };

  const fromRgbString = (text) => {
    const hex = text.match(/^#([0-9a-f]{3,8})$/i);
    if (hex) {
      let digits = hex[1];
      if (digits.length === 3 || digits.length === 4) digits = digits.replace(/./g, (char) => char + char);
      if (digits.length !== 6 && digits.length !== 8) return null;
      const [r, g, b] = [0, 2, 4].map((index) => Number.parseInt(digits.slice(index, index + 2), 16));
      const a = digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a: round(a, 3) };
    }
    const rgb = text.match(/^rgba?\(([^)]+)\)$/i);
    if (rgb) {
      const parts = rgb[1].split(/[,\s/]+/).filter(Boolean);
      const [r, g, b] = parts.slice(0, 3).map((part) => Number.parseFloat(part));
      if (![r, g, b].every(Number.isFinite)) return null;
      let a = parts[3] === undefined ? 1 : Number.parseFloat(parts[3]);
      if (parts[3]?.endsWith('%')) a /= 100;
      return { r: Math.round(r), g: Math.round(g), b: Math.round(b), a: Number.isFinite(a) ? a : 1 };
    }
    return null;
  };

  // Any CSS colour the browser understands to { r, g, b, a }, or null when it
  // cannot be resolved (var(), currentColor, unknown words).
  const parseColor = (css) => {
    const text = String(css ?? '').trim();
    if (!text || /^(currentcolor|inherit|initial|unset)$/i.test(text) || /var\(/i.test(text)) return null;

    const direct = fromRgbString(text);
    if (direct) return direct;

    const context = getContext();
    if (!context) {
      const named = NAMED[text.toLowerCase()];
      return named ? { r: named[0], g: named[1], b: named[2], a: named[3] } : null;
    }

    // An invalid colour leaves the previous fillStyle alone, so two different
    // starting points tell a valid colour from an invalid one.
    const resolve = (start) => {
      context.fillStyle = start;
      context.fillStyle = text;
      return context.fillStyle;
    };
    const first = resolve('#010203');
    if (first !== resolve('#fdfcfb')) return null;
    return fromRgbString(first);
  };

  const hex2 = (value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');

  const formatColor = ({ r, g, b, a }) =>
    a >= 1 ? `#${hex2(r)}${hex2(g)}${hex2(b)}` : `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${round(a, 2)})`;

  const mixColors = (from, to, amount) => ({
    r: from.r + (to.r - from.r) * amount,
    g: from.g + (to.g - from.g) * amount,
    b: from.b + (to.b - from.b) * amount,
    a: from.a + (to.a - from.a) * amount,
  });

  /* ------------------------------------------------------------------ *
   * Positions
   * ------------------------------------------------------------------ */

  const parsePos = (token) => {
    const text = String(token).trim();
    if (/^(calc|clamp|min|max)\(/i.test(text)) return { v: Number.NaN, u: 'raw', raw: text };
    const match = text.match(/^([-+]?(?:\d*\.?\d+))(%|px|em|rem|vw|vh|vmin|vmax|ch|ex|pt|deg|grad|rad|turn)?$/i);
    return match ? { v: Number.parseFloat(match[1]), u: (match[2] || '').toLowerCase() } : null;
  };

  const fmtNum = (value) => String(round(value, 2));
  const fmtPos = (pos) => (pos.u === 'raw' ? pos.raw : `${fmtNum(pos.v)}${pos.u}`);

  const parseAngle = (token) => {
    const match = String(token).match(/^([-+]?(?:\d*\.?\d+))(deg|grad|rad|turn)$/i);
    if (!match) return null;
    const value = Number.parseFloat(match[1]);
    const factors = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };
    return round(value * factors[match[2].toLowerCase()], 2);
  };

  const normalizeAngle = (degrees) => ((degrees % 360) + 360) % 360;

  const KEYWORD_PERCENT = { left: '0%', center: '50%', right: '100%', top: '0%', bottom: '100%' };

  // "at" positions: one or two values, keywords or lengths. Anything fancier
  // (four-value edge offsets) returns null and the layer stays raw.
  const parseAt = (tokens) => {
    if (!tokens.length || tokens.length > 2) return null;
    const lower = tokens.map((token) => token.toLowerCase());
    const isY = (word) => word === 'top' || word === 'bottom';
    const isX = (word) => word === 'left' || word === 'right';

    const value = (token, axis) => {
      const word = token.toLowerCase();
      if (KEYWORD_PERCENT[word]) {
        if ((axis === 'x' && isY(word)) || (axis === 'y' && isX(word))) return null;
        return parsePos(KEYWORD_PERCENT[word]);
      }
      return parsePos(token);
    };

    if (tokens.length === 1) {
      if (isY(lower[0])) return { x: parsePos('50%'), y: value(tokens[0], 'y') };
      const x = value(tokens[0], 'x');
      return x ? { x, y: parsePos('50%') } : null;
    }

    let [first, second] = tokens;
    if (isY(lower[0]) || (lower[1] !== 'center' && isX(lower[1]))) [first, second] = [second, first];
    const x = value(first, 'x');
    const y = value(second, 'y');
    return x && y ? { x, y } : null;
  };

  /* ------------------------------------------------------------------ *
   * Parsing
   * ------------------------------------------------------------------ */

  const GRADIENT = /^(repeating-)?(linear|radial|conic)-gradient\(([\s\S]*)\)$/i;
  const IMAGE_TOKEN = /^(?:(?:repeating-)?(?:linear|radial|conic)-gradient|-[a-z]+-(?:repeating-)?(?:linear|radial|conic)-gradient|url|image-set|image|cross-fade|element)\(/i;

  const CONFIG_START = {
    linear: /^(to\s|in\s|[-+]?\d*\.?\d+(deg|grad|rad|turn)\b)/i,
    radial: /^(circle|ellipse|closest-|farthest-|at\s|in\s|[-+]?\d*\.?\d+(px|em|rem|%|vw|vh|ch)(\s|$))/i,
    conic: /^(from\s|at\s|in\s)/i,
  };

  const parseInterp = (tokens, start) => tokens.slice(start + 1).join(' ').toLowerCase();

  const parseLinearConfig = (tokens) => {
    const out = { angle: null, to: '', interp: '' };
    for (let index = 0; index < tokens.length; index += 1) {
      const word = tokens[index].toLowerCase();
      if (word === 'to') {
        const sides = [];
        while (/^(top|bottom|left|right)$/i.test(tokens[index + 1] || '')) sides.push(tokens[(index += 1)].toLowerCase());
        out.to = sides.join(' ');
      } else if (word === 'in') {
        out.interp = parseInterp(tokens, index);
        break;
      } else {
        const angle = parseAngle(tokens[index]);
        if (angle === null) return null;
        out.angle = angle;
      }
    }
    return out;
  };

  const RADIAL_SIZES = ['closest-side', 'closest-corner', 'farthest-side', 'farthest-corner'];

  const parseRadialConfig = (tokens) => {
    const out = { shape: '', size: null, at: null, interp: '' };
    const lengths = [];
    for (let index = 0; index < tokens.length; index += 1) {
      const word = tokens[index].toLowerCase();
      if (word === 'circle' || word === 'ellipse') {
        out.shape = word;
      } else if (RADIAL_SIZES.includes(word)) {
        out.size = { keyword: word };
      } else if (word === 'at') {
        const position = [];
        while (index + 1 < tokens.length && tokens[index + 1].toLowerCase() !== 'in') position.push(tokens[(index += 1)]);
        out.at = parseAt(position);
        if (!out.at) return null;
      } else if (word === 'in') {
        out.interp = parseInterp(tokens, index);
        break;
      } else {
        const length = parsePos(tokens[index]);
        if (!length) return null;
        lengths.push(length);
      }
    }
    if (lengths.length) out.size = { lengths };
    return out;
  };

  const parseConicConfig = (tokens) => {
    const out = { from: null, at: null, interp: '' };
    for (let index = 0; index < tokens.length; index += 1) {
      const word = tokens[index].toLowerCase();
      if (word === 'from') {
        const angle = parseAngle(tokens[(index += 1)] || '');
        if (angle === null) return null;
        out.from = angle;
      } else if (word === 'at') {
        const position = [];
        while (index + 1 < tokens.length && tokens[index + 1].toLowerCase() !== 'in') position.push(tokens[(index += 1)]);
        out.at = parseAt(position);
        if (!out.at) return null;
      } else if (word === 'in') {
        out.interp = parseInterp(tokens, index);
        break;
      } else {
        return null;
      }
    }
    return out;
  };

  const CONFIG_PARSERS = { linear: parseLinearConfig, radial: parseRadialConfig, conic: parseConicConfig };

  // "red 20% 40%" -> a stop with a second position; "30%" alone -> a colour hint.
  const parseStopArg = (arg) => {
    const tokens = splitTokens(arg);
    const positions = [];
    while (tokens.length && positions.length < 2) {
      const pos = parsePos(tokens[tokens.length - 1]);
      if (!pos) break;
      positions.unshift(pos);
      tokens.pop();
    }
    if (!tokens.length) return positions.length === 1 ? { hint: positions[0] } : null;
    return { color: tokens.join(' '), pos: positions[0] || null, pos2: positions[1] || null, hint: null };
  };

  const parseStops = (args) => {
    const stops = [];
    let hint = null;
    for (const arg of args) {
      const parsed = parseStopArg(arg);
      if (!parsed) return null;
      if (parsed.hint) {
        hint = parsed.hint;
      } else {
        stops.push({ ...parsed, hint: stops.length ? hint : null });
        hint = null;
      }
    }
    return stops.length >= 2 ? stops : null;
  };

  const parseGradient = (css) => {
    const match = String(css).trim().match(GRADIENT);
    if (!match) return null;

    const type = match[2].toLowerCase();
    let args = splitList(match[3]);
    if (args.length < 2) return null;

    let config = { interp: '' };
    if (CONFIG_START[type].test(args[0].trim())) {
      config = CONFIG_PARSERS[type](splitTokens(args[0]));
      if (!config) return null;
      args = args.slice(1);
    }

    const stops = parseStops(args);
    if (!stops) return null;

    const defaults = {
      linear: { angle: null, to: '' },
      radial: { shape: '', size: null, at: null },
      conic: { from: null, at: null },
    }[type];

    return { kind: 'gradient', type, repeating: Boolean(match[1]), ...defaults, ...config, stops, extra: '' };
  };

  const toLayer = (image) => parseGradient(image) || { kind: 'raw', css: image, extra: '' };

  // A `background` shorthand layer is an image plus other tokens (position, size, repeat, colour).
  const splitLayer = (text) => {
    const tokens = splitTokens(text);
    const index = tokens.findIndex((token) => IMAGE_TOKEN.test(token));
    if (index === -1) return { image: '', extra: text.trim() };
    return { image: tokens[index], extra: tokens.filter((_, i) => i !== index).join(' ') };
  };

  // source is the property the value came from: 'background-image' or 'background'.
  const parseBackground = (value, source = 'background-image') => {
    const text = String(value ?? '');
    const important = /!important\s*$/i.test(text);
    const items = splitList(text.replace(/!important\s*$/i, ''));
    const layers = [];
    let trailing = '';

    items.forEach((item, index) => {
      if (source === 'background') {
        const { image, extra } = splitLayer(item);
        if (!image) {
          // A last layer without an image is the background colour: keep it, hide it.
          if (index === items.length - 1) trailing = extra;
          else layers.push({ kind: 'raw', css: '', extra });
          return;
        }
        layers.push({ ...toLayer(image), extra });
        return;
      }
      if (item.trim()) layers.push(toLayer(item.trim()));
    });

    return { layers, trailing, important };
  };

  /* ------------------------------------------------------------------ *
   * Writing
   * ------------------------------------------------------------------ */

  const stopsCss = (stops) =>
    stops
      .flatMap((stop) => {
        const parts = [];
        if (stop.hint) parts.push(fmtPos(stop.hint));
        parts.push([stop.color, stop.pos && fmtPos(stop.pos), stop.pos2 && fmtPos(stop.pos2)].filter(Boolean).join(' '));
        return parts;
      })
      .join(', ');

  const atCss = (at) => `${fmtPos(at.x)} ${fmtPos(at.y)}`;

  const configCss = (layer) => {
    const interp = layer.interp ? `in ${layer.interp}` : '';

    if (layer.type === 'linear') {
      const direction = layer.to ? `to ${layer.to}` : layer.angle === null ? '' : `${fmtNum(layer.angle)}deg`;
      return [direction, interp].filter(Boolean).join(' ');
    }

    if (layer.type === 'radial') {
      const size = !layer.size ? '' : layer.size.keyword || layer.size.lengths.map(fmtPos).join(' ');
      return [layer.shape, size, layer.at ? `at ${atCss(layer.at)}` : '', interp].filter(Boolean).join(' ');
    }

    return [layer.from === null ? '' : `from ${fmtNum(layer.from)}deg`, layer.at ? `at ${atCss(layer.at)}` : '', interp]
      .filter(Boolean)
      .join(' ');
  };

  const gradientCss = (layer) =>
    `${layer.repeating ? 'repeating-' : ''}${layer.type}-gradient(${[configCss(layer), stopsCss(layer.stops)].filter(Boolean).join(', ')})`;

  const layerCss = (layer) => (layer.kind === 'raw' ? layer.css : gradientCss(layer));

  const serializeBackground = ({ layers, trailing = '', important = false }, source = 'background-image') => {
    const parts = layers.map((layer) =>
      source === 'background' ? [layerCss(layer), layer.extra].filter(Boolean).join(' ') : layerCss(layer),
    );
    if (source === 'background' && trailing) parts.push(trailing);
    return parts.length ? parts.join(', ') + (important ? ' !important' : '') : '';
  };

  /* ------------------------------------------------------------------ *
   * Geometry
   *
   * Everything is in "units" where the box is (aspect * 100) wide and 100 tall,
   * so a drawing in units is the element scaled down uniformly. k is the number
   * of element pixels per unit.
   * ------------------------------------------------------------------ */

  const radians = (degrees) => (degrees * Math.PI) / 180;

  // `to top right` and friends depend on the box, so they are worked out per box.
  const cornerAngle = (to, width, height) => {
    const words = to.split(' ').filter(Boolean);
    const has = (word) => words.includes(word);
    if (words.length === 1) return { top: 0, right: 90, bottom: 180, left: 270 }[words[0]] ?? 180;
    const horizontal = has('right') ? 1 : -1;
    const vertical = has('bottom') ? 1 : -1;
    const direction = { x: horizontal * height, y: vertical * width };
    return normalizeAngle((Math.atan2(direction.x, -direction.y) * 180) / Math.PI);
  };

  const linearAngle = (layer, width, height) =>
    layer.to ? cornerAngle(layer.to, width, height) : layer.angle === null ? 180 : layer.angle;

  const toUnitsX = (pos, width, k) => {
    if (pos.u === '%') return (pos.v / 100) * width;
    if (pos.u === 'px') return pos.v / k;
    return (toPx(`${pos.v}${pos.u}`, 16, 0) || 0) / k;
  };

  const toUnitsY = (pos, height, k) => {
    if (pos.u === '%') return (pos.v / 100) * height;
    if (pos.u === 'px') return pos.v / k;
    return (toPx(`${pos.v}${pos.u}`, 16, 0) || 0) / k;
  };

  // How close to either end of the visible line a drag has to get to snap to the real
  // end of the gradient (0% or 100%), which can lie outside the box.
  const END_MAGNET = 0.025;

  // size: the element's size in px.
  // options.inset: how far (in units) to keep the drawn line and its points inside the box edge.
  //
  // Besides the true geometry (point, tAt), an axis has a *display* mapping: the part of
  // the gradient line that is inside the box, so the editor can draw the line and every
  // point inside the box. displayPoint(t) is where stop t is drawn; tFromPoint(p) is the
  // stop position for a pointer at p (snapping to 0 or 1 near the ends).
  const makeAxis = (layer, size, options = {}) => {
    const inset = options.inset || 0;
    const k = size.h / 100;
    const width = (size.w / size.h) * 100;
    const height = 100;
    const base = { type: layer.type, width, height, k };

    if (layer.type === 'linear') {
      const angle = linearAngle(layer, width, height);
      const direction = { x: Math.sin(radians(angle)), y: -Math.cos(radians(angle)) };
      const length = Math.abs(width * direction.x) + Math.abs(height * direction.y);
      const start = { x: width / 2 - (direction.x * length) / 2, y: height / 2 - (direction.y * length) / 2 };
      const end = { x: width / 2 + (direction.x * length) / 2, y: height / 2 + (direction.y * length) / 2 };
      const tAt = (p) => ((p.x - start.x) * direction.x + (p.y - start.y) * direction.y) / length;

      // The line through the centre, cut off where it leaves the box.
      const reach = (axisLength, extent) => (Math.abs(axisLength) > 1e-9 ? extent / 2 / Math.abs(axisLength) : Infinity);
      const half = Math.max(1, Math.min(reach(direction.x, width), reach(direction.y, height)) - inset);
      const chordStart = { x: width / 2 - direction.x * half, y: height / 2 - direction.y * half };
      const chordEnd = { x: width / 2 + direction.x * half, y: height / 2 + direction.y * half };
      const tA = tAt(chordStart);
      const tB = tAt(chordEnd);
      const along = (p) => ((p.x - chordStart.x) * direction.x + (p.y - chordStart.y) * direction.y) / (2 * half);

      return {
        ...base,
        angle,
        direction,
        start,
        end,
        length,
        lengthPx: length * k,
        chord: { a: chordStart, b: chordEnd },
        point: (t) => ({ x: start.x + direction.x * length * t, y: start.y + direction.y * length * t }),
        tAt,
        distance: (p) => Math.abs((p.x - start.x) * direction.y - (p.y - start.y) * direction.x),
        along,
        displayPoint: (t) => {
          const u = Math.min(Math.max((t - tA) / (tB - tA), 0), 1);
          return { x: chordStart.x + (chordEnd.x - chordStart.x) * u, y: chordStart.y + (chordEnd.y - chordStart.y) * u };
        },
        tFromPoint: (p, magnet = true) => {
          const u = along(p);
          if (magnet && u <= END_MAGNET) return 0;
          if (magnet && u >= 1 - END_MAGNET) return 1;
          return tA + u * (tB - tA);
        },
      };
    }

    const center = layer.at
      ? { x: toUnitsX(layer.at.x, width, k), y: toUnitsY(layer.at.y, height, k) }
      : { x: width / 2, y: height / 2 };

    if (layer.type === 'radial') {
      const left = center.x;
      const right = width - center.x;
      const top = center.y;
      const bottom = height - center.y;
      const corners = [Math.hypot(left, top), Math.hypot(right, top), Math.hypot(left, bottom), Math.hypot(right, bottom)];
      const circle = layer.shape === 'circle' || (!layer.shape && layer.size?.lengths?.length === 1);
      const keyword = layer.size?.keyword || (layer.size?.lengths ? '' : 'farthest-corner');

      let rx;
      let ry;
      if (layer.size?.lengths) {
        const [first, second = first] = layer.size.lengths;
        rx = first.u === '%' ? (first.v / 100) * width : first.v / k;
        ry = circle ? rx : second.u === '%' ? (second.v / 100) * height : second.v / k;
      } else if (circle) {
        const sides = [left, right, top, bottom];
        rx = { 'closest-side': Math.min(...sides), 'farthest-side': Math.max(...sides), 'closest-corner': Math.min(...corners), 'farthest-corner': Math.max(...corners) }[keyword];
        ry = rx;
      } else {
        const near = { x: Math.min(left, right), y: Math.min(top, bottom) };
        const far = { x: Math.max(left, right), y: Math.max(top, bottom) };
        const factor = Math.SQRT2;
        const sizes = {
          'closest-side': [near.x, near.y],
          'farthest-side': [far.x, far.y],
          'closest-corner': [near.x * factor, near.y * factor],
          'farthest-corner': [far.x * factor, far.y * factor],
        };
        [rx, ry] = sizes[keyword];
      }
      rx = Math.max(rx, 0.5);
      ry = Math.max(ry, 0.5);

      // The ray runs towards the side with more room, and is cut off at the box edge.
      const side = center.x > width * 0.65 ? -1 : 1;
      const room = Math.max(1, (side > 0 ? width - center.x : center.x) - inset);
      const tB = Math.min(1, room / rx);
      const visible = rx * tB;
      const along = (p) => ((p.x - center.x) * side) / visible;

      return {
        ...base,
        center,
        rx,
        ry,
        circle,
        side,
        lengthPx: rx * k,
        chord: { a: center, b: { x: center.x + side * visible, y: center.y } },
        point: (t) => ({ x: center.x + side * rx * t, y: center.y }),
        tAt: (p) => ((p.x - center.x) * side) / rx,
        distance: (p) => Math.abs(p.y - center.y),
        along,
        displayPoint: (t) => ({ x: center.x + side * visible * Math.min(Math.max(t / tB, 0), 1), y: center.y }),
        tFromPoint: (p, magnet = true) => {
          const u = along(p);
          if (magnet && u <= END_MAGNET) return 0;
          if (magnet && u >= 1 - END_MAGNET) return 1;
          return u * tB;
        },
      };
    }

    // conic: stops sit on a ring around the centre; t is the fraction of a turn from `from`.
    const from = layer.from === null ? 0 : layer.from;
    const room = Math.min(center.x, width - center.x, center.y, height - center.y) - inset;
    const ring = Math.max(10, Math.min(Math.min(width, height) * 0.36, room));
    const point = (t) => {
      const turn = radians(from + 360 * t);
      return { x: center.x + ring * Math.sin(turn), y: center.y - ring * Math.cos(turn) };
    };
    const tAt = (p) => {
      const heading = (Math.atan2(p.x - center.x, -(p.y - center.y)) * 180) / Math.PI;
      return normalizeAngle(heading - from) / 360;
    };
    return {
      ...base,
      center,
      from,
      ring,
      lengthPx: 0,
      point,
      tAt,
      distance: (p) => Math.abs(Math.hypot(p.x - center.x, p.y - center.y) - ring),
      along: () => 0.5,
      displayPoint: point,
      tFromPoint: tAt,
    };
  };

  // The angle that makes an end point of a linear gradient sit under the pointer.
  // The last stop is on the far side of the centre, the first on the near side.
  // Returns null when the pointer is too close to the centre to give a direction.
  const angleThrough = (point, role, size) => {
    const width = (size.w / size.h) * 100;
    const dx = point.x - width / 2;
    const dy = point.y - 50;
    if (Math.hypot(dx, dy) < 3) return null;
    const sign = role === 'first' ? -1 : 1;
    return normalizeAngle((Math.atan2(sign * dx, -sign * dy) * 180) / Math.PI);
  };

  /* ------------------------------------------------------------------ *
   * Stop positions
   * ------------------------------------------------------------------ */

  const posToT = (pos, axis) => {
    if (!pos || pos.u === 'raw') return null;
    switch (pos.u) {
      case '%':
        return pos.v / 100;
      case 'deg':
        return pos.v / 360;
      case 'turn':
        return pos.v;
      case 'rad':
        return pos.v / (2 * Math.PI);
      case 'grad':
        return pos.v / 400;
      case '':
        return pos.v === 0 ? 0 : null;
      default: {
        const px = toPx(`${pos.v}${pos.u}`, 16, null);
        return px !== null && axis.lengthPx ? px / axis.lengthPx : null;
      }
    }
  };

  // Where each stop really sits (0 to 1), following the CSS rules for stops
  // without a position: the first is 0, the last is 1, the rest are spread evenly.
  // monotonic: false skips the rule that a stop never sits before the one ahead of
  // it, which is what sorting needs (it wants to know where a dragged stop really is).
  const effectiveTs = (layer, axis, monotonic = true) => {
    const ts = layer.stops.map((stop) => posToT(stop.pos, axis));
    const last = ts.length - 1;
    if (ts[0] === null) ts[0] = 0;
    if (ts[last] === null) ts[last] = 1;

    if (monotonic) {
      let highest = -Infinity;
      ts.forEach((value, index) => {
        if (value === null) return;
        ts[index] = Math.max(value, highest);
        highest = ts[index];
      });
    }

    for (let index = 0; index < ts.length; index += 1) {
      if (ts[index] !== null) continue;
      let next = index;
      while (ts[next] === null) next += 1;
      const before = ts[index - 1];
      const after = ts[next];
      for (let fill = index; fill < next; fill += 1) {
        ts[fill] = before + ((after - before) * (fill - index + 1)) / (next - index + 1);
      }
      index = next;
    }
    return ts;
  };

  const posFromT = (t, unit, axis) => {
    if (axis.type === 'conic') return unit === '%' ? { v: round(t * 100, 1), u: '%' } : { v: round(t * 360, 1), u: 'deg' };
    if (unit === 'px' && axis.lengthPx) return { v: round(t * axis.lengthPx, 1), u: 'px' };
    return { v: round(t * 100, 1), u: '%' };
  };

  // The unit a layer's stops mostly use, so new and moved stops match.
  const stopUnit = (layer, axis) => {
    const unit = layer.stops.find((stop) => stop.pos && stop.pos.u !== 'raw' && stop.pos.u !== '')?.pos.u;
    if (axis.type === 'conic') return unit === 'deg' ? 'deg' : '%';
    return unit === 'px' ? 'px' : '%';
  };

  const colorAt = (layer, t, axis) => {
    const ts = effectiveTs(layer, axis);
    const colors = layer.stops.map((stop) => parseColor(stop.color));
    if (t <= ts[0]) return layer.stops[0].color;
    if (t >= ts[ts.length - 1]) return layer.stops[ts.length - 1].color;

    for (let index = 1; index < ts.length; index += 1) {
      if (t > ts[index]) continue;
      const left = colors[index - 1];
      const right = colors[index];
      if (!left || !right) return layer.stops[t - ts[index - 1] < ts[index] - t ? index - 1 : index].color;
      const span = ts[index] - ts[index - 1] || 1;
      return formatColor(mixColors(left, right, (t - ts[index - 1]) / span));
    }
    return layer.stops[0].color;
  };

  /* ------------------------------------------------------------------ *
   * Editing (each returns what changed; layers are edited in place)
   * ------------------------------------------------------------------ */

  // Keeps stops in order of position; returns the new index of the stop at `index`.
  const sortStops = (layer, axis, index) => {
    const ts = effectiveTs(layer, axis, false);
    const order = ts.map((t, position) => ({ t, position })).sort((a, b) => a.t - b.t || a.position - b.position);
    if (order.every((entry, position) => entry.position === position)) return index;
    const stops = order.map((entry) => layer.stops[entry.position]);
    stops.forEach((stop) => {
      stop.hint = null;
    });
    layer.stops = stops;
    return order.findIndex((entry) => entry.position === index);
  };

  const moveStop = (layer, index, t, axis) => {
    const stop = layer.stops[index];
    const unit = stop.pos && stop.pos.u !== 'raw' && stop.pos.u !== '' ? stop.pos.u : stopUnit(layer, axis);
    const width = stop.pos2 ? (posToT(stop.pos2, axis) ?? t) - (posToT(stop.pos, axis) ?? t) : 0;
    stop.pos = posFromT(t, unit, axis);
    if (stop.pos2) stop.pos2 = posFromT(t + width, unit, axis);
    return sortStops(layer, axis, index);
  };

  const addStop = (layer, t, axis) => {
    const ts = effectiveTs(layer, axis);
    const stop = { color: colorAt(layer, t, axis), pos: posFromT(t, stopUnit(layer, axis), axis), pos2: null, hint: null };
    let index = ts.findIndex((value) => value > t);
    if (index === -1) index = layer.stops.length;
    layer.stops.splice(index, 0, stop);
    return index;
  };

  const removeStop = (layer, index) => {
    if (layer.stops.length <= 2) return false;
    layer.stops.splice(index, 1);
    if (layer.stops[0]) layer.stops[0].hint = null;
    return true;
  };

  // Moving every point at once keeps their spacing (the shape). Take a snapshot when the
  // drag starts and shift from it, so the result never drifts. Positions of bands and
  // midpoints go along with their stops; the shift stops where the first or last point
  // would leave 0% to 100%.
  const snapshotStops = (layer, axis) => ({
    ts: effectiveTs(layer, axis),
    ts2: layer.stops.map((stop) => (stop.pos2 ? posToT(stop.pos2, axis) : null)),
    hints: layer.stops.map((stop) => (stop.hint ? posToT(stop.hint, axis) : null)),
  });

  const shiftStops = (layer, snapshot, delta, axis) => {
    const highs = snapshot.ts.map((t, index) => snapshot.ts2[index] ?? t);
    const shift = Math.min(Math.max(delta, -Math.min(...snapshot.ts)), 1 - Math.max(...highs));
    const unit = stopUnit(layer, axis);

    layer.stops.forEach((stop, index) => {
      stop.pos = posFromT(snapshot.ts[index] + shift, unit, axis);
      if (snapshot.ts2[index] !== null) stop.pos2 = posFromT(snapshot.ts2[index] + shift, unit, axis);
      if (snapshot.hints[index] !== null) stop.hint = posFromT(snapshot.hints[index] + shift, unit, axis);
    });
    return shift;
  };

  const reverseStops = (layer, axis) => {
    const ts = effectiveTs(layer, axis);
    const last = layer.stops.length - 1;
    const reversed = [];
    for (let index = last; index >= 0; index -= 1) {
      const stop = layer.stops[index];
      const high = stop.pos2 ? (posToT(stop.pos2, axis) ?? ts[index]) : ts[index];
      reversed.push({
        color: stop.color,
        pos: posFromT(1 - high, '%', axis),
        pos2: stop.pos2 ? posFromT(1 - ts[index], '%', axis) : null,
        hint: null,
      });
    }
    // A hint sat before stop `index`; it now sits before the stop that follows it in the new order.
    layer.stops.forEach((stop, index) => {
      const hintT = stop.hint ? posToT(stop.hint, axis) : null;
      if (hintT !== null && index > 0) reversed[last - index + 1].hint = posFromT(1 - hintT, '%', axis);
    });
    layer.stops = reversed;
  };

  const distributeStops = (layer) => {
    const count = layer.stops.length;
    layer.stops.forEach((stop, index) => {
      stop.pos = { v: round((index / (count - 1)) * 100, 1), u: '%' };
      stop.pos2 = null;
      stop.hint = null;
    });
  };

  const toggleHint = (layer, index, axis) => {
    const stop = layer.stops[index];
    if (index === 0) return;
    if (stop.hint) {
      stop.hint = null;
      return;
    }
    const ts = effectiveTs(layer, axis);
    stop.hint = posFromT((ts[index - 1] + ts[index]) / 2, stopUnit(layer, axis), axis);
  };

  const toggleBand = (layer, index, axis) => {
    const stop = layer.stops[index];
    if (stop.pos2) {
      stop.pos2 = null;
      return;
    }
    const ts = effectiveTs(layer, axis);
    const unit = stopUnit(layer, axis);
    stop.pos = stop.pos && stop.pos.u !== 'raw' ? stop.pos : posFromT(ts[index], unit, axis);
    stop.pos2 = posFromT(Math.min(ts[index] + 0.1, 1), unit, axis);
  };

  // Switching type keeps the stops (px positions cannot be used around a ring) and
  // carries the rotation across: a linear angle and a conic "from" are the same turn.
  const setType = (layer, type, axis) => {
    if (layer.type === type) return;

    if (type === 'conic') {
      const ts = effectiveTs(layer, axis);
      layer.stops.forEach((stop, index) => {
        if (stop.pos && stop.pos.u !== '%' && stop.pos.u !== 'deg') stop.pos = posFromT(ts[index], '%', axis);
        if (stop.pos2 && stop.pos2.u !== '%' && stop.pos2.u !== 'deg') stop.pos2 = null;
      });
    }

    const rotation = layer.type === 'linear' ? layer.angle : layer.type === 'conic' ? layer.from : null;
    const center = layer.at ?? null;
    Object.assign(layer, { type, angle: null, to: '', shape: '', size: null, at: null, from: null });
    if (type === 'linear') layer.angle = rotation;
    if (type === 'conic') layer.from = rotation;
    if (type !== 'linear') layer.at = center;
  };

  const newLayer = (type, stops, options = {}) => ({
    kind: 'gradient',
    type,
    repeating: false,
    interp: '',
    extra: '',
    angle: null,
    to: '',
    shape: '',
    size: null,
    at: null,
    from: null,
    ...options,
    stops: stops.map(([color, pos]) => ({ color, pos: pos === null ? null : { v: pos, u: '%' }, pos2: null, hint: null })),
  });

  const PRESETS = [
    { name: 'Cubolt', layer: () => newLayer('linear', [['#ff6a00', 0], ['#4f8cff', 100]], { angle: 135 }) },
    { name: 'Sunset', layer: () => newLayer('linear', [['#ff9a44', 0], ['#fc6076', 100]], { angle: 135 }) },
    { name: 'Ocean', layer: () => newLayer('linear', [['#2e3192', 0], ['#1bffff', 100]], { angle: 160 }) },
    { name: 'Mint', layer: () => newLayer('linear', [['#00b09b', 0], ['#96c93d', 100]], { angle: 120 }) },
    { name: 'Aurora', layer: () => newLayer('linear', [['#00c6ff', 0], ['#7f00ff', 55], ['#e100ff', 100]], { angle: 90 }) },
    {
      name: 'Spotlight',
      layer: () => newLayer('radial', [['#ffffff', 0], ['#0b0e14', 100]], { shape: 'circle', at: { x: { v: 50, u: '%' }, y: { v: 30, u: '%' } } }),
    },
    {
      name: 'Spectrum',
      layer: () =>
        newLayer('conic', [['#ff0040', 0], ['#ffd000', 17], ['#2bff88', 34], ['#00c8ff', 50], ['#7a5cff', 67], ['#ff00d4', 84], ['#ff0040', 100]], {
          from: 0,
        }),
    },
  ];

  const model = {
    parseColor,
    formatColor,
    mixColors,
    parsePos,
    fmtPos,
    parseGradient,
    parseBackground,
    serializeBackground,
    gradientCss,
    layerCss,
    normalizeAngle,
    linearAngle,
    angleThrough,
    makeAxis,
    effectiveTs,
    posToT,
    posFromT,
    colorAt,
    moveStop,
    addStop,
    removeStop,
    snapshotStops,
    shiftStops,
    reverseStops,
    distributeStops,
    toggleHint,
    toggleBand,
    setType,
    newLayer,
    sortStops,
    PRESETS,
  };

  globalThis.CuboltGradientModel = model;
  if (typeof module !== 'undefined') module.exports = model;
})();

export {};