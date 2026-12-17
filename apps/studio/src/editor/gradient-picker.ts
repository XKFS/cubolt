/**
 * Gradient stop picker.
 *
 * Adapted from Grapick 0.1.13 by Artur Arseniev (MIT):
 * https://github.com/artf/grapick
 *
 * The interaction model is the same — click the bar to add a stop, drag a stop
 * to move it, click a stop's swatch to change its colour — but the internals
 * use pointer events and TypeScript so the widget can cooperate with the
 * GrapesJS Style Manager. The original `.grp-*` class names are kept so the
 * picker remains easy to compare with upstream Grapick CSS.
 */

export interface GradientHandler {
  readonly el: HTMLElement;
  getColor(): string;
  setColor(color: string, complete?: boolean): void;
  getPosition(): number;
  setPosition(position: number, complete?: boolean): void;
  isSelected(): boolean;
  select(options?: { keepSelect?: boolean }): void;
  deselect(): void;
  remove(options?: { silent?: boolean }): void;
}

export interface GradientPickerOptions {
  /** Element the picker is rendered into. */
  el: HTMLElement;
  /** Bar height. Defaults to `34px`. */
  height?: string;
  min?: number;
  max?: number;
  /** Colour used when clicking a fully transparent part of the bar. */
  emptyColor?: string;
  /** Custom colour picker factory. Return a cleanup function if needed. */
  colorPicker?: (handler: GradientHandler) => (() => void) | void;
  /** Fired after any user interaction. `complete` is false while dragging. */
  onChange?: (complete: boolean) => void;
}

const PFX = 'grp';
const DEFAULT_HEIGHT = '34px';
const DEFAULT_EMPTY_COLOR = '#000000';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 100) / 100;

class Handler implements GradientHandler {
  readonly el: HTMLElement;
  private dragEl: HTMLElement;
  private colorWrap: HTMLElement | null;
  private colorInput: HTMLInputElement | null;
  private cleanupColorPicker: (() => void) | undefined;

  constructor(
    private readonly gp: GradientPicker,
    private position: number,
    private color: string,
    select: boolean,
  ) {
    this.el = document.createElement('div');
    this.el.className = `${PFX}-handler`;
    this.el.style.left = `${position}%`;
    this.el.innerHTML = `
      <div class="${PFX}-handler-close-c">
        <div class="${PFX}-handler-close" data-toggle="handler-close" title="Remove stop">&times;</div>
      </div>
      <div class="${PFX}-handler-drag" data-toggle="handler-drag" tabindex="0" role="slider"
        aria-label="Gradient stop" aria-valuemin="0" aria-valuemax="100"></div>
      <div class="${PFX}-handler-cp-c" data-toggle="handler-color-c">
        <div class="${PFX}-handler-cp-wrap" data-toggle="handler-color-wrap"></div>
      </div>
    `;

    this.dragEl = this.el.querySelector<HTMLElement>('[data-toggle="handler-drag"]')!;
    this.colorWrap = this.el.querySelector<HTMLElement>('[data-toggle="handler-color-wrap"]');
    this.colorInput = null;

    gp.previewEl.appendChild(this.el);
    this.paint();
    this.bindEvents();

    if (gp.colorPicker) {
      this.cleanupColorPicker = gp.colorPicker(this) || undefined;
    } else if (this.colorWrap) {
      // Fallback for hosts that do not supply a colour picker.
      const input = document.createElement('input');
      input.type = 'color';
      input.dataset.toggle = 'handler-color';
      input.value = this.nativeColor();
      this.colorWrap.appendChild(input);
      this.colorInput = input;

      input.addEventListener('input', () => this.setColor(input.value, false));
      input.addEventListener('change', () => this.setColor(input.value, true));
    }

    if (select) this.select({ keepSelect: true });
    this.syncAria();
  }

  getColor(): string {
    return this.color;
  }

  setColor(color: string, complete = true): void {
    this.color = color;
    this.paint();
    this.gp.updatePreview();
    this.gp.notify(complete);
  }

  getPosition(): number {
    return round(this.position);
  }

  setPosition(position: number, complete = true): void {
    this.position = clamp(position, this.gp.min, this.gp.max);
    this.el.style.left = `${this.position}%`;
    this.syncAria();
    this.gp.updatePreview();
    this.gp.notify(complete);
  }

  isSelected(): boolean {
    return this.el.classList.contains(`${PFX}-handler-selected`);
  }

  select(options: { keepSelect?: boolean } = {}): void {
    if (!options.keepSelect) {
      this.gp.getHandlers().forEach((handler) => {
        if (handler !== this) handler.deselect();
      });
    }

    this.el.classList.add(`${PFX}-handler-selected`);
  }

  deselect(): void {
    this.el.classList.remove(`${PFX}-handler-selected`);
  }

  remove(options: { silent?: boolean } = {}): void {
    this.gp.removeHandler(this);

    this.cleanupColorPicker?.();
    this.cleanupColorPicker = undefined;
    this.el.remove();

    this.gp.updatePreview();
    if (!options.silent) this.gp.notify(true);
  }

  private paint(): void {
    if (this.colorWrap) this.colorWrap.style.backgroundColor = this.color;
    if (this.colorInput) this.colorInput.value = this.nativeColor();
    this.gp.updatePreview();
  }

  private nativeColor(): string {
    return /^#[0-9a-f]{6}$/i.test(this.color) ? this.color : '#000000';
  }

  private syncAria(): void {
    this.dragEl.setAttribute('aria-valuenow', String(Math.round(this.position)));
    this.dragEl.setAttribute('aria-valuetext', `${Math.round(this.position)}%`);
  }

  private bindEvents(): void {
    const close = this.el.querySelector<HTMLElement>('[data-toggle="handler-close"]');
    const colorContainer = this.el.querySelector<HTMLElement>('[data-toggle="handler-color-c"]');

    close?.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      this.remove();
    });

    colorContainer?.addEventListener('click', (event) => event.stopPropagation());

    // Drag with pointer events. Listening on the window keeps the stop under
    // the pointer when it leaves the narrow bar.
    let pointerId = -1;
    let startX = 0;
    let startPosition = 0;
    let width = 1;
    let moved = false;
    let lastPosition = this.position;

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;

      const delta = ((event.clientX - startX) / width) * 100;
      const next = clamp(startPosition + delta, this.gp.min, this.gp.max);
      if (next === lastPosition) return;

      moved = true;
      lastPosition = next;
      this.setPosition(next, false);
    };

    const stopDrag = (event: PointerEvent) => {
      if (pointerId !== -1 && event.pointerId !== pointerId) return;

      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
      pointerId = -1;

      if (!moved) return;
      moved = false;
      this.gp.markDragged();
      this.setPosition(lastPosition, true);
    };

    this.dragEl.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;

      event.preventDefault();
      event.stopPropagation();
      this.select();

      pointerId = event.pointerId;
      startX = event.clientX;
      startPosition = this.position;
      lastPosition = this.position;
      width = Math.max(1, this.gp.previewEl.clientWidth);
      moved = false;

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', stopDrag);
      window.addEventListener('pointercancel', stopDrag);
    });

    this.dragEl.addEventListener('click', (event) => event.stopPropagation());
    this.dragEl.addEventListener('focus', () => this.select());

    this.dragEl.addEventListener('keydown', (event) => {
      const step = event.shiftKey ? 10 : 1;
      let next: number | null = null;

      if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = this.position - step;
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = this.position + step;
      if (event.key === 'Home') next = this.gp.min;
      if (event.key === 'End') next = this.gp.max;
      if (next == null) return;

      event.preventDefault();
      this.setPosition(next, true);
    });
  }
}

export class GradientPicker {
  readonly el: HTMLElement;
  readonly previewEl: HTMLElement;
  readonly wrapperEl: HTMLElement;
  readonly min: number;
  readonly max: number;
  readonly emptyColor: string;
  readonly colorPicker?: GradientPickerOptions['colorPicker'];

  private readonly handlers: Handler[] = [];
  private readonly onChange?: GradientPickerOptions['onChange'];
  private draggedAt = 0;

  constructor(options: GradientPickerOptions) {
    this.el = options.el;
    this.min = options.min ?? 0;
    this.max = options.max ?? 100;
    this.emptyColor = options.emptyColor || DEFAULT_EMPTY_COLOR;
    this.colorPicker = options.colorPicker;
    this.onChange = options.onChange;

    this.el.innerHTML = `
      <div class="${PFX}-wrapper">
        <div class="${PFX}-preview"></div>
      </div>
    `;

    const wrapper = this.el.querySelector<HTMLElement>(`.${PFX}-wrapper`);
    const preview = this.el.querySelector<HTMLElement>(`.${PFX}-preview`);

    if (!wrapper || !preview) {
      throw new Error('Gradient picker markup failed to render');
    }

    wrapper.style.position = 'relative';
    wrapper.style.height = options.height ?? DEFAULT_HEIGHT;
    wrapper.style.width = '100%';

    this.wrapperEl = wrapper;
    this.previewEl = preview;
    this.previewEl.addEventListener('click', this.handlePreviewClick);
    this.updatePreview();
  }

  getHandlers(): readonly GradientHandler[] {
    return this.handlers;
  }

  getStops(): { color: string; position: number }[] {
    return this.handlers.map((handler) => ({
      color: handler.getColor(),
      position: handler.getPosition(),
    }));
  }

  addHandler(
    position: number,
    color: string,
    options: { select?: boolean; silent?: boolean } = {},
  ): GradientHandler {
    const handler = new Handler(this, clamp(position, this.min, this.max), color, options.select ?? true);
    this.handlers.push(handler);
    this.updatePreview();
    if (!options.silent) this.notify(true);
    return handler;
  }

  /** Replace every stop, without firing change events. */
  setHandlers(stops: { color: string; position: number }[]): void {
    this.clear({ silent: true });

    stops.forEach((stop) => {
      const handler = new Handler(this, clamp(stop.position, this.min, this.max), stop.color, false);
      this.handlers.push(handler);
    });

    this.updatePreview();

    const handlers = this.handlers;
    if (!handlers.length) return;

    const last = handlers[handlers.length - 1];
    handlers[0].select({ keepSelect: true });
    if (last !== handlers[0]) last.select({ keepSelect: true });
  }

  clear(options: { silent?: boolean } = {}): void {
    [...this.handlers].forEach((handler) => handler.remove({ silent: true }));
    this.updatePreview();
    if (!options.silent) this.notify(true);
  }

  /** Called by a handler when a pointer drag ends, so the click that follows
   * does not add a second stop. */
  markDragged(): void {
    this.draggedAt = Date.now();
  }

  notify(complete: boolean): void {
    this.onChange?.(complete);
  }

  updatePreview(): void {
    const stops = this.handlers
      .map((handler) => ({ color: handler.getColor(), position: handler.getPosition() }))
      .sort((left, right) => left.position - right.position);

    if (!stops.length) {
      this.previewEl.style.backgroundImage = 'none';
      return;
    }

    const color = stops.map((stop) => `${stop.color} ${round(stop.position)}%`).join(', ');
    this.previewEl.style.backgroundImage = `linear-gradient(90deg, ${color})`;
  }

  removeHandler(handler: GradientHandler): void {
    const index = this.handlers.indexOf(handler as Handler);
    if (index >= 0) this.handlers.splice(index, 1);
  }

  destroy(): void {
    this.clear({ silent: true });
    this.previewEl.removeEventListener('click', this.handlePreviewClick);
    this.wrapperEl.remove();
  }

  private handlePreviewClick = (event: MouseEvent): void => {
    if (Date.now() - this.draggedAt < 250) return;

    const rect = this.previewEl.getBoundingClientRect();
    if (rect.width <= 0) return;

    const x = clamp(event.clientX - rect.left, 0, rect.width);
    const position = clamp((x / rect.width) * 100, this.min, this.max);
    const color = this.handlers.length ? this.sampleColor(x, rect) : this.emptyColor;

    const handler = new Handler(this, position, color, true);
    this.handlers.push(handler);
    this.updatePreview();
    this.notify(true);
  };

  private sampleColor(x: number, rect: DOMRect): string {
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    if (!context) return this.emptyColor;

    try {
      const gradient = context.createLinearGradient(0, 0, width, 0);
      this.handlers.forEach((handler) => {
        gradient.addColorStop(clamp(handler.getPosition() / 100, 0, 1), handler.getColor());
      });
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);

      const data = context.getImageData(
        clamp(Math.round(x), 0, width - 1),
        Math.floor(height / 2),
        1,
        1,
      ).data;
      const alpha = data[3] / 255;
      if (alpha === 0) return this.emptyColor;

      return `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${round(alpha)})`;
    } catch {
      // Canvas rejects invalid stop colours (for example unresolved CSS
      // variables). Falling back keeps the click useful instead of throwing.
      return this.emptyColor;
    }
  }
}
