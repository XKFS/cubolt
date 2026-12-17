import './color-picker-popup.css';
import { ColorPickerPopup } from './color-picker-popup.js';
import type { ColorPickerValue } from './color-picker-popup.js';

export { ColorPickerPopup };
export type { ColorPickerOptions, ColorPickerValue } from './color-picker-popup.js';

/**
 * Turn the popup's value into the string stored on the style declaration.
 *
 * Spectrum used `#rrggbb` for opaque colours and a compact `rgba(...)` for
 * translucent ones; keep that convention so existing rules round-trip.
 */
export function pickerColorValue(color: ColorPickerValue): string {
  if (color.a >= 0.995) return color.hex.toLowerCase();
  return color.rgba.replace(/\s/g, '');
}
