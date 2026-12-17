/**
 * CSS gradient parsing and serialisation.
 *
 * The Style Manager keeps gradients as a single `background-image` value. This
 * module turns that declaration into a small data model the visual editor can
 * manipulate, and turns the model back into CSS without touching any other
 * background layers (an image URL, for example) that may share the property.
 *
 * The shape follows what `grapesjs-style-gradient` does (BSD-3-Clause,
 * https://github.com/GrapesJS/style-gradient), but it is independent of the
 * picker so it can be unit tested without a DOM.
 */

export const GRADIENT_TYPES = [
  'linear',
  'radial',
  'repeating-linear',
  'repeating-radial',
] as const;

export type GradientType = (typeof GRADIENT_TYPES)[number];

export interface GradientStop {
  color: string;
  /** Position in percent, 0-100. */
  position: number;
}

export interface GradientData {
  type: GradientType;
  /** Whatever sits before the first colour stop, eg. `to right` or `circle at center`. */
  prelude: string;
  stops: GradientStop[];
}

export interface ParsedGradient extends GradientData {
  /** Index of the gradient inside a comma separated background-image value. */
  index: number;
}

export interface LinearDirection {
  id: string;
  label: string;
  prelude: string;
  angle: number;
}

export interface RadialPosition {
  id: string;
  label: string;
  /** The value after `at`, eg. `top left` or `center`. */
  position: string;
}

const GRADIENT_LAYER_RE =
  /^(?:-[a-z]+-)?(repeating-linear|repeating-radial|linear|radial)-gradient\(([\s\S]*)\)$/i;

const POSITION_RE =
  /^[+-]?(?:\d+\.?\d*|\.\d+)(?:%|px|em|rem|vw|vh|vmin|vmax|ch|ex|cm|mm|in|pt|pc|q)?$/i;
const ANGLE_RE = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|grad|rad|turn)$/i;

const COLOR_FUNCTION_RE =
  /^(?:#|(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|var|calc|color-mix)\(|currentcolor$|transparent$)/i;

const PRELUDE_WORDS = new Set([
  'to',
  'at',
  'from',
  'circle',
  'ellipse',
  'closest-side',
  'closest-corner',
  'farthest-side',
  'farthest-corner',
  'center',
  'top',
  'right',
  'bottom',
  'left',
]);

export const LINEAR_DIRECTIONS: LinearDirection[] = [
  { id: 'top-left', label: 'Top left', prelude: 'to top left', angle: 315 },
  { id: 'top', label: 'Top', prelude: 'to top', angle: 0 },
  { id: 'top-right', label: 'Top right', prelude: 'to top right', angle: 45 },
  { id: 'right', label: 'Right', prelude: 'to right', angle: 90 },
  { id: 'bottom-right', label: 'Bottom right', prelude: 'to bottom right', angle: 135 },
  { id: 'bottom', label: 'Bottom', prelude: 'to bottom', angle: 180 },
  { id: 'bottom-left', label: 'Bottom left', prelude: 'to bottom left', angle: 225 },
  { id: 'left', label: 'Left', prelude: 'to left', angle: 270 },
];

export const RADIAL_POSITIONS: RadialPosition[] = [
  { id: 'top-left', label: 'Top left', position: 'top left' },
  { id: 'top', label: 'Top', position: 'top' },
  { id: 'top-right', label: 'Top right', position: 'top right' },
  { id: 'left', label: 'Left', position: 'left' },
  { id: 'center', label: 'Center', position: 'center' },
  { id: 'right', label: 'Right', position: 'right' },
  { id: 'bottom-left', label: 'Bottom left', position: 'bottom left' },
  { id: 'bottom', label: 'Bottom', position: 'bottom' },
  { id: 'bottom-right', label: 'Bottom right', position: 'bottom right' },
];

export const DEFAULT_GRADIENT_STOPS: GradientStop[] = [
  { color: '#ff6a00', position: 0 },
  { color: '#006afe', position: 100 },
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Split a value on `separator`, ignoring separators inside functions. */
function splitTopLevel(value: string, separator: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;

  for (const char of value) {
    if (char === '(') depth += 1;
    else if (char === ')') depth = Math.max(0, depth - 1);

    if (char === separator && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  parts.push(current.trim());
  return parts;
}

/** Split on whitespace, keeping function arguments such as `rgb(0 0 0 / 50%)` together. */
function splitWords(value: string): string[] {
  const words: string[] = [];
  let current = '';
  let depth = 0;

  for (const char of value) {
    if (char === '(') depth += 1;
    else if (char === ')') depth = Math.max(0, depth - 1);

    if (/\s/.test(char) && depth === 0) {
      if (current) {
        words.push(current);
        current = '';
      }
    } else {
      current += char;
    }
  }

  if (current) words.push(current);
  return words;
}

const isGradientLayer = (layer: string) => GRADIENT_LAYER_RE.test(layer.trim());

const round = (value: number) => String(Math.round(value * 100) / 100);

const normalizeAngle = (angle: number) => {
  const wrapped = angle % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
};

/** A prelude is anything before the colour stops; `red 0%` is a stop. */
function looksLikeStop(segment: string): boolean {
  const words = splitWords(segment);
  if (!words.length) return false;

  const first = words[0];
  const last = words[words.length - 1];

  if (POSITION_RE.test(last) || POSITION_RE.test(first)) return true;
  if (COLOR_FUNCTION_RE.test(segment.trim())) return true;
  if (words.length > 1) return false;

  const lower = first.toLowerCase();
  if (PRELUDE_WORDS.has(lower)) return false;
  if (ANGLE_RE.test(lower)) return false;

  // A lone identifier is a named colour (`rebeccapurple`, `tan`, ...). This is
  // deliberately permissive; the preludes above are the only identifiers that
  // legitimately appear before the stops.
  return true;
}

interface RawStop {
  color: string;
  position: number | null;
}

function parseStop(segment: string): RawStop | null {
  const words = splitWords(segment);
  if (!words.length) return null;

  let position: number | null = null;
  let colorWords = words;

  if (words.length > 1 && POSITION_RE.test(words[words.length - 1])) {
    position = Number.parseFloat(words[words.length - 1]);
    colorWords = words.slice(0, -1);
  } else if (words.length > 1 && POSITION_RE.test(words[0])) {
    position = Number.parseFloat(words[0]);
    colorWords = words.slice(1);
  }

  const color = colorWords.join(' ').trim();
  if (!color) return null;

  return { color, position: position == null ? null : clamp(position, 0, 100) };
}

function parseGradientFunction(layer: string): GradientData | null {
  const match = GRADIENT_LAYER_RE.exec(layer.trim());
  if (!match) return null;

  const type = match[1].toLowerCase() as GradientType;
  const content = match[2].trim();
  const segments = content ? splitTopLevel(content, ',').filter(Boolean) : [];
  const stops: RawStop[] = [];
  let prelude = '';

  segments.forEach((segment, index) => {
    if (index === 0 && !looksLikeStop(segment)) {
      prelude = segment;
      return;
    }

    const stop = parseStop(segment);
    if (stop) stops.push(stop);
  });

  if (!stops.length) return null;

  const total = stops.length;
  const resolved: GradientStop[] = stops.map((stop, index) => ({
    color: stop.color,
    position: stop.position ?? (total === 1 ? 0 : (index / (total - 1)) * 100),
  }));

  return {
    type,
    prelude: prelude || defaultPrelude(type),
    stops: resolved,
  };
}

/** Split a `background-image` declaration into layers. */
export function splitBackgroundLayers(value: string): string[] {
  if (!value || !value.trim()) return [];
  return splitTopLevel(value, ',').filter(Boolean);
}

/** Parse the first gradient layer in a background-image declaration. */
export function parseBackgroundGradient(value: string): ParsedGradient | null {
  const layers = splitBackgroundLayers(value);

  for (let index = 0; index < layers.length; index += 1) {
    const gradient = parseGradientFunction(layers[index]);
    if (gradient) return { ...gradient, index };
  }

  return null;
}

/** True when the layer is any supported gradient function. */
export function isGradient(value: string): boolean {
  return isGradientLayer(value);
}

export function defaultPrelude(type: GradientType): string {
  return isLinear(type) ? 'to bottom' : 'circle at center';
}

export function isLinear(type: GradientType): boolean {
  return type === 'linear' || type === 'repeating-linear';
}

export function isRadial(type: GradientType): boolean {
  return type === 'radial' || type === 'repeating-radial';
}

/** CSS length of the type label, used by the Style Manager select. */
export function gradientTypeLabel(type: GradientType): string {
  return type
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatGradient(gradient: GradientData): string {
  if (!gradient.stops.length) return '';

  const prelude = gradient.prelude.trim() || defaultPrelude(gradient.type);
  const stops = [...gradient.stops]
    .sort((left, right) => left.position - right.position)
    .map((stop) => `${stop.color} ${round(clamp(stop.position, 0, 100))}%`);

  return `${gradient.type}-gradient(${prelude}, ${stops.join(', ')})`;
}

/**
 * Replace the gradient layer in `background-image`, keeping unrelated layers.
 *
 * A new gradient goes on top so it is visible over an existing image; removing
 * it only drops gradient layers and leaves the image in place.
 */
export function applyGradientToBackground(value: string, gradient: GradientData | null): string {
  const layers = splitBackgroundLayers(value).filter((layer) => layer.toLowerCase() !== 'none');

  if (!gradient || !gradient.stops.length) {
    return layers.filter((layer) => !isGradientLayer(layer)).join(', ');
  }

  const css = formatGradient(gradient);
  const index = layers.findIndex((layer) => isGradientLayer(layer));

  if (index >= 0) {
    layers[index] = css;
  } else {
    layers.unshift(css);
  }

  return layers.join(', ');
}

function angleFromKeyword(value: string): number | null {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, ' ');
  const keyword = normalized.startsWith('to ') ? normalized.slice(3) : normalized;
  const direction = LINEAR_DIRECTIONS.find((item) => item.id === keyword.replace(/\s+/g, '-'));

  return direction ? direction.angle : null;
}

/** Read an angle in degrees from any linear-gradient prelude. */
export function angleFromPrelude(prelude: string): number | null {
  const value = prelude.trim();
  if (!value) return null;

  const angle = ANGLE_RE.exec(value);
  if (angle) {
    const amount = Number.parseFloat(angle[1]);
    const unit = angle[2].toLowerCase();
    const degrees =
      unit === 'turn'
        ? amount * 360
        : unit === 'rad'
          ? (amount * 180) / Math.PI
          : unit === 'grad'
            ? amount * 0.9
            : amount;

    return normalizeAngle(degrees);
  }

  return angleFromKeyword(value);
}

/** CSS value for the angle field. */
export function anglePrelude(value: string): string {
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(?:[a-z%]*)$/i.exec(value.trim());
  if (!match) return defaultPrelude('linear');

  return `${round(clamp(Number.parseFloat(match[1]), 0, 360))}deg`;
}

/** The direction chip that matches a prelude, or null for a custom angle. */
export function directionFromPrelude(prelude: string): string | null {
  const value = prelude.trim();
  const keyword = value.toLowerCase().replace(/\s+/g, '-');
  const normalized = keyword.startsWith('to-') ? keyword.slice(3) : keyword;
  const direct = LINEAR_DIRECTIONS.find((item) => item.id === normalized);
  if (direct) return direct.id;

  const angle = angleFromPrelude(value);
  if (angle == null) return null;

  const exact = LINEAR_DIRECTIONS.find((item) => Math.abs(item.angle - angle) < 0.5);
  return exact ? exact.id : null;
}

export function linearPrelude(direction: string): string {
  return (
    LINEAR_DIRECTIONS.find((item) => item.id === direction)?.prelude ?? defaultPrelude('linear')
  );
}

export function radialShape(prelude: string): 'circle' | 'ellipse' {
  const value = prelude.trim().toLowerCase();
  if (value.startsWith('ellipse')) return 'ellipse';
  return 'circle';
}

/** The position part of a radial prelude, normalised to a RADIAL_POSITIONS id. */
export function radialPositionFromPrelude(prelude: string): string | null {
  const value = prelude.trim().toLowerCase().replace(/\s+/g, ' ');
  const at = value.includes(' at ') ? value.slice(value.indexOf(' at ') + 4) : value;
  const normalized = at.replace(/\s+/g, '-');

  return RADIAL_POSITIONS.find((item) => item.id === normalized)?.id ?? null;
}

export function radialPrelude(position: string, shape: 'circle' | 'ellipse' = 'circle'): string {
  const target = RADIAL_POSITIONS.find((item) => item.id === position)?.position ?? 'center';
  return `${shape} at ${target}`;
}

/** Keep a prelude that still makes sense after a type change. */
export function normalizePrelude(type: GradientType, prelude: string): string {
  const value = prelude.trim();
  if (!value) return defaultPrelude(type);

  if (isLinear(type)) {
    return angleFromKeyword(value) != null || ANGLE_RE.test(value) ? value : defaultPrelude(type);
  }

  const lower = value.toLowerCase();
  return lower.includes(' at ') || /^(?:circle|ellipse)\b/.test(lower)
    ? value
    : defaultPrelude(type);
}
