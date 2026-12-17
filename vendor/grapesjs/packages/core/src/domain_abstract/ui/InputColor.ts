import { isUndefined } from 'underscore';
import { ComponentsEvents } from '../../dom_components/types';
import ColorPicker from '../../utils/ColorPicker';
import $ from '../../utils/cash-dom';
import Input from './Input';

$ && ColorPicker($);

const getColor = (color: any) => {
  const name = color.getFormat() === 'name' && color.toName();
  const cl = color.getAlpha() == 1 ? color.toHexString() : color.toRgbString();
  return name || cl.replace(/ /g, '');
};

/** Convert the external picker's value object into a style string. */
const getPickerColor = (color: any) => {
  if (!color) return '';
  if (color.a >= 0.995) return String(color.hex || '').toLowerCase();
  return String(color.rgba || '').replace(/\s/g, '');
};

/**
 * Shorthand colour properties serialize to several colours (`border-color` can
 * be `rgb(…) rgb(…) rgb(…) rgb(…)`), which cannot paint a single swatch. Their
 * first longhand is used for the preview instead.
 */
const COLOR_LONGHAND: Record<string, string> = {
  border: 'border-top-color',
  'border-color': 'border-top-color',
  'border-block-color': 'border-block-start-color',
  'border-inline-color': 'border-inline-start-color',
};

export default class InputColor extends Input {
  colorEl?: any;
  movedColor?: string;
  noneColor?: boolean;
  model!: any;

  template() {
    const ppfx = this.ppfx;
    return `
      <div class="${this.holderClass()}"></div>
      <div class="${ppfx}field-colorp">
        <div class="${ppfx}field-colorp-c" data-colorp-c>
          <div class="${ppfx}checker-bg"></div>
        </div>
      </div>
    `;
  }

  inputClass() {
    const ppfx = this.ppfx;
    return `${ppfx}field ${ppfx}field-color`;
  }

  holderClass() {
    return `${this.ppfx}input-holder`;
  }

  remove() {
    if (this.__getExternalPicker()) {
      this.__getExternalPicker().close();
    } else {
      this.colorEl?.spectrum?.('destroy');
    }
    super.remove();
    return this;
  }

  handleChange(e: any) {
    e.stopPropagation();
    const { value } = e.target;
    if (isUndefined(value)) return;
    this.__onInputChange(value);
  }

  __onInputChange(val: string) {
    const { model, opts } = this;
    const { onChange } = opts;
    let value = val;
    const colorEl = this.getColorEl();
    // Cubolt patch: a token such as `var(--brand)` is not a colour the picker
    // can parse; keep it verbatim instead of replacing it with black.
    const isToken = /(?:var\(|currentcolor)/i.test(value);

    // Check the color by using the ColorPicker's parser
    if (colorEl && !isToken && !this.__getExternalPicker()) {
      colorEl.spectrum('set', value);
      const tc = colorEl.spectrum('get');
      const color = value && getColor(tc);
      color && (value = color);
    }

    onChange ? onChange(value) : model.set({ value }, { fromInput: 1 });
  }

  __getExternalPicker(): any {
    return (this.em as any)?.getConfig?.()?.colorPicker?.external;
  }

  /**
   * Cubolt patch: resolve a tokenised colour (`var(--brand)`, `currentColor`)
   * to the value the selected element actually renders.
   *
   * The swatch is painted inside the editor document, where the page's custom
   * properties are not defined, so `background-color: var(--brand)` computes to
   * transparent and the preview stays empty. Only the preview is resolved; the
   * text field keeps the authored token so the declaration stays editable.
   * Returns the original value when the style target does not match the
   * selected element, mirroring the computed-style fallback in the Style
   * Manager.
   */
  __getPreviewColor(value: string): string {
    if (!value || !/(?:var\(|currentcolor)/i.test(value)) return value;

    const sm =
      (this.em as any)?.Styles ?? (this.em as any)?.get?.('StyleManager');
    const component = sm?.model?.get?.('component');
    const el = component?.getEl?.() as HTMLElement | undefined;
    const view = el?.ownerDocument?.defaultView;
    if (!el || !view) return value;

    const selectors = sm?.getSelected?.()?.getSelectorsString?.();
    if (selectors) {
      try {
        if (!el.matches(selectors)) return value;
      } catch {
        return value;
      }
    }

    // Only Style Manager properties map to a CSS property. Trait colour inputs
    // reuse this class with an attribute name, where the canvas computed style
    // would be meaningless.
    const property = this.model?.get?.('property');
    if (!property || typeof property !== 'string') return value;

    const computed = view.getComputedStyle(el);
    const canPaint = (color: string) => {
      if (!color) return false;
      try {
        return view.CSS.supports('background-color', color);
      } catch {
        return true;
      }
    };

    // Cubolt patch: selecting a component with the mouse leaves it `:hover`ed,
    // so the property's computed value can describe the transient state instead
    // of the style being edited (a transparent button that turns blue on hover
    // could paint that blue in its swatch). Resolve a single `var(--token)`
    // from the element's custom properties first (they usually keep their
    // resting value) and never paint a computed value the live state changed.
    const activeStateProps = sm?.__getActiveStateStyleProps?.(el, ['hover', 'active']) as
      | Set<string>
      | undefined;
    const longhand = COLOR_LONGHAND[property];
    const stateAffected =
      !!activeStateProps && (activeStateProps.has(property) || (!!longhand && activeStateProps.has(longhand)));
    const token = /^var\(\s*(--[\w-]+)\s*(?:,[\s\S]*)?\)$/.exec(value.trim());

    if (token) {
      if (activeStateProps?.has(token[1])) return value;
      const tokenValue = computed.getPropertyValue(token[1]).trim();
      return canPaint(tokenValue) ? tokenValue : value;
    }

    if (stateAffected || (/currentcolor/i.test(value) && activeStateProps?.has('color'))) {
      return value;
    }

    let resolved = computed.getPropertyValue(property).trim();
    if (!canPaint(resolved)) {
      if (longhand) resolved = computed.getPropertyValue(longhand).trim();
    }

    return canPaint(resolved) ? resolved : value;
  }

  /**
   * Set value to the model
   * @param {string} val
   * @param {Object} opts
   */
  setValue(val: string, opts: any = {}) {
    const { model } = this;
    const def = !isUndefined(opts.def) ? opts.def : model.get('defaults');
    const value = !isUndefined(val) ? val : !isUndefined(def) ? def : '';
    const inputEl = this.getInputEl();
    const colorEl = this.getColorEl();
    const valueClr = value != 'none' ? value : '';
    const preview = this.__getPreviewColor(valueClr);
    inputEl.value = value;
    colorEl.get(0).style.backgroundColor = preview;

    // This prevents from adding multiple thumbs in spectrum
    if (opts.fromTarget || (opts.fromInput && !opts.avoidStore)) {
      if (!this.__getExternalPicker()) colorEl.spectrum('set', preview);
      this.noneColor = value == 'none';
      this.movedColor = valueClr;
    }
  }

  /**
   * Get the color input element
   * @return {HTMLElement}
   */
  getColorEl() {
    if (!this.colorEl) {
      const { em, model, opts } = this;
      const ppfx = this.ppfx;
      const { onChange } = opts;
      const externalPicker = this.__getExternalPicker();

      const colorEl = $(`<div class="${this.ppfx}field-color-picker"></div>`);
      const cpStyle = colorEl.get(0)!.style;
      const colorPickerConfig = (em && em.getConfig && em.getConfig().colorPicker) || {};

      this.movedColor = '';
      let changed = false;
      let previousColor: string;
      this.$el.find('[data-colorp-c]').append(colorEl);

      const handleChange = (value: string, complete = true) => {
        if (onChange) {
          onChange(value, !complete);
        } else {
          complete && model.setValueFromInput(0, false); // for UndoManager
          model.setValueFromInput(value, complete);
        }
      };

      if (externalPicker) {
        const el = colorEl.get(0)!;
        let picked = '';

        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('aria-label', 'Color picker');

        const open = () => {
          const current = model.getValue() || '';
          const preview = current === 'none' ? '' : this.__getPreviewColor(current);
          previousColor = onChange ? model.getValue({ noDefault: true }) : current;
          changed = false;
          picked = '';

          externalPicker.open({
            anchor: el,
            color: preview || '#000000',
            onChange: (color: any) => {
              const cl = getPickerColor(color);
              changed = true;
              picked = cl;
              this.movedColor = cl;
              cpStyle.backgroundColor = cl;
              handleChange(cl, false);
              this.noneColor = false;
            },
            onClose: () => {
              if (!changed) {
                if (previousColor || onChange) {
                  if (this.noneColor) {
                    previousColor = '';
                  }
                  // Cubolt patch: keep the resolved preview for token values.
                  cpStyle.backgroundColor = this.__getPreviewColor(previousColor);
                  handleChange(previousColor, false);
                }
                return;
              }
              picked && handleChange(picked, true);
            },
          });
        };

        el.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          open();
        });

        el.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          event.stopPropagation();
          open();
        });
      } else {
        // @ts-ignore
        colorEl.spectrum({
          color: this.__getPreviewColor(model.getValue() || '') || false,
          containerClassName: `${ppfx}one-bg ${ppfx}two-color ${ppfx}editor-sp`,
          maxSelectionSize: 8,
          showPalette: true,
          showAlpha: true,
          chooseText: 'Ok',
          cancelText: '⨯',
          palette: [],

          // config expanded here so that the functions below are not overridden
          ...colorPickerConfig,
          ...(model.get('colorPicker') || {}),

          move: (color: any) => {
            const cl = getColor(color);
            this.movedColor = cl;
            cpStyle.backgroundColor = cl;
            handleChange(cl, false);
          },
          change: (color: any) => {
            changed = true;
            const cl = getColor(color);
            cpStyle.backgroundColor = cl;
            handleChange(cl);
            this.noneColor = false;
          },
          show: (color: any) => {
            changed = false;
            this.movedColor = '';
            previousColor = onChange ? model.getValue({ noDefault: true }) : getColor(color);
          },
          hide: () => {
            if (!changed && (previousColor || onChange)) {
              if (this.noneColor) {
                previousColor = '';
              }
              // Cubolt patch: keep the resolved preview for token values.
              cpStyle.backgroundColor = this.__getPreviewColor(previousColor);
              // @ts-ignore
              colorEl.spectrum('set', this.__getPreviewColor(previousColor));
              handleChange(previousColor, false);
            }
          },
        });
      }

      if (em && em.on!) {
        this.listenTo(em, ComponentsEvents.selected, () => {
          if (externalPicker) {
            changed = true;
            this.movedColor = '';
            externalPicker.close();
            return;
          }
          this.movedColor && handleChange(this.movedColor);
          changed = true;
          this.movedColor = '';
          // @ts-ignore
          colorEl.spectrum('hide');
        });
      }

      this.colorEl = colorEl;
    }
    return this.colorEl;
  }

  render() {
    Input.prototype.render.call(this);
    // This will make the color input available on render
    this.getColorEl();
    return this;
  }
}
