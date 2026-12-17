export interface ColorPickerValue {
  /** `#RRGGBB`, or `#RRGGBBAA` when the colour is translucent. */
  hex: string;
  /** `rgba(r, g, b, a)` with spaces. */
  rgba: string;
  r: number;
  g: number;
  b: number;
  /** 0 - 1 */
  a: number;
}

export interface ColorPickerOptions {
  /** Open the popup below this element (centred on screen when omitted). */
  anchor?: Element;
  /** Any CSS colour: hex, rgb(), hsl() or a colour name. */
  color?: string;
  /** Called continuously while the colour is being picked. */
  onChange?: (color: ColorPickerValue) => void;
  /** Called after the popup closes. */
  onClose?: () => void;
}

export interface ColorPickerApi {
  open(options?: ColorPickerOptions): void;
  /** Opens, or closes when already open on the same anchor. */
  toggle(options?: ColorPickerOptions): void;
  close(): void;
  isOpen(): boolean;
}

export declare const ColorPickerPopup: ColorPickerApi;
