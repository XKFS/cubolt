/**
 * Color picker popup.
 *
 *   ColorPickerPopup.open({
 *     anchor: element,            // optional: popup appears under it (centred if omitted)
 *     color: '#e63e35',           // optional: any CSS colour (hex, rgb(), hsl(), name)
 *     onChange: (c) => { ... },   // c = { hex, rgba, r, g, b, a }, called while picking
 *     onClose: () => { ... }      // optional
 *   });
 *   ColorPickerPopup.toggle(options);   // open, or close if already open on the same anchor
 *   ColorPickerPopup.close();
 *   ColorPickerPopup.isOpen();
 *
 * Needs color-picker-popup.css. The DOM is created on first open.
 */
const ColorPickerPopup = (() => {
  'use strict';

  const TEMPLATE = `
      <div class="studio-shell">
        <header class="top-bar">
          <div id="toolBar" class="tool-bar">
            <button
              type="button"
              id="eyedropperBtn"
              class="tool-btn"
              title="Pick a color from the screen"
              aria-label="Eyedropper"
            >
              <svg class="mode-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <g transform="rotate(45 10 10)">
                  <path d="M7.5 6.25V4a2.5 2.5 0 0 1 5 0v2.25" />
                  <line x1="6.6" y1="6.25" x2="13.4" y2="6.25" />
                  <path d="M8.5 6.25V14.5L10 18.5L11.5 14.5V6.25" />
                </g>
              </svg>
            </button>

            <button
              type="button"
              id="menuBtn"
              class="tool-btn"
              title="Picker modes"
              aria-label="Show picker modes"
              aria-expanded="false"
              aria-controls="modeBar"
            >
              <svg class="mode-icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <circle cx="3.5" cy="10" r="1.5" />
                <circle cx="10" cy="10" r="1.5" />
                <circle cx="16.5" cy="10" r="1.5" />
              </svg>
            </button>
          </div>
          <nav id="modeBar" aria-label="Color Picker Modes" class="mode-bar" hidden>
            <button
              type="button"
              data-mode="square"
              title="Square SV"
              aria-label="Square SV Color Picker"
              class="mode-btn active"
            >
              <svg class="mode-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="miter" aria-hidden="true">
                <rect x="3" y="3" width="14" height="14" />
              </svg>
            </button>
            <button
              type="button"
              data-mode="wheelBox"
              title="Wheel + Box"
              aria-label="Wheel and Box Color Picker"
              class="mode-btn"
            >
              <svg class="mode-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="10" cy="10" r="8.5" />
                <rect x="5.26" y="5.26" width="9.48" height="9.48" />
              </svg>
            </button>
            <button
              type="button"
              data-mode="wheelTriangle"
              title="Wheel + Triangle"
              aria-label="Wheel and Triangle Color Picker"
              class="mode-btn"
            >
              <svg class="mode-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="10" cy="10" r="8.5" stroke-width="1.8" />
                <polygon points="10,3.15 15.93,13.43 4.07,13.43" />
              </svg>
            </button>
            <button
              type="button"
              data-mode="polarDisc"
              title="Polar Disc"
              aria-label="Polar Disc Color Picker"
              class="mode-btn"
            >
              <svg class="mode-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <circle cx="10" cy="10" r="7.5" />
              </svg>
            </button>
            <button
              type="button"
              data-mode="sliders"
              title="Channel Sliders"
              aria-label="Channel Sliders Color Picker"
              class="mode-btn"
            >
              <svg class="mode-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                <line x1="3" y1="5" x2="17" y2="5" />
                <line x1="3" y1="10" x2="17" y2="10" />
                <line x1="3" y1="15" x2="17" y2="15" />
                <circle cx="7" cy="5" r="2" fill="currentColor" stroke="none" />
                <circle cx="13" cy="10" r="2" fill="currentColor" stroke="none" />
                <circle cx="9" cy="15" r="2" fill="currentColor" stroke="none" />
              </svg>
            </button>
          </nav>
        </header>
        <div class="stage-row">
        <main id="pickerStage">
          <section id="view-square" class="picker-view active">
            <div class="visual-zone">
              <canvas id="sq-canvas" class="interactive-canvas"></canvas>
            </div>
            <div class="track-stack">
              <div class="track-row">
                <div id="sq-hueTrack" class="cp-track hue-gradient">
                  <div id="sq-hueThumb" class="cp-thumb"></div>
                </div>
                <input id="sq-hueNum" class="num-box" type="number" min="0" max="360" step="1" inputmode="numeric" aria-label="Hue" />
              </div>
              <div class="track-row">
                <div id="sq-alphaTrack" class="cp-track checkerboard">
                  <div id="sq-alphaOverlay" class="track-overlay"></div>
                  <div id="sq-alphaThumb" class="cp-thumb"></div>
                </div>
                <input id="sq-alphaNum" class="num-box" type="number" min="0" max="100" step="1" inputmode="numeric" aria-label="Alpha" />
              </div>
            </div>
          </section>
          <section id="view-wheelBox" class="picker-view">
            <div class="visual-zone">
              <canvas id="wb-canvas" class="interactive-canvas"></canvas>
            </div>
            <div class="track-stack">
              <div class="track-row">
                <div id="wb-alphaTrack" class="cp-track checkerboard">
                  <div id="wb-alphaOverlay" class="track-overlay"></div>
                  <div id="wb-alphaThumb" class="cp-thumb"></div>
                </div>
                <input id="wb-alphaNum" class="num-box" type="number" min="0" max="100" step="1" inputmode="numeric" aria-label="Alpha" />
              </div>
            </div>
          </section>
          <section id="view-wheelTriangle" class="picker-view">
            <div class="visual-zone">
              <canvas id="wt-canvas" class="interactive-canvas"></canvas>
            </div>
            <div class="track-stack">
              <div class="track-row">
                <div id="wt-alphaTrack" class="cp-track checkerboard">
                  <div id="wt-alphaOverlay" class="track-overlay"></div>
                  <div id="wt-alphaThumb" class="cp-thumb"></div>
                </div>
                <input id="wt-alphaNum" class="num-box" type="number" min="0" max="100" step="1" inputmode="numeric" aria-label="Alpha" />
              </div>
            </div>
          </section>
          <section id="view-polarDisc" class="picker-view">
            <div class="visual-zone">
              <canvas id="pd-canvas" class="interactive-canvas"></canvas>
            </div>
            <div class="track-stack">
              <div class="track-row">
                <div id="pd-valTrack" class="cp-track">
                  <div id="pd-valThumb" class="cp-thumb"></div>
                </div>
                <input id="pd-valNum" class="num-box" type="number" min="0" max="100" step="1" inputmode="numeric" aria-label="Value" />
              </div>
              <div class="track-row">
                <div id="pd-alphaTrack" class="cp-track checkerboard">
                  <div id="pd-alphaOverlay" class="track-overlay"></div>
                  <div id="pd-alphaThumb" class="cp-thumb"></div>
                </div>
                <input id="pd-alphaNum" class="num-box" type="number" min="0" max="100" step="1" inputmode="numeric" aria-label="Alpha" />
              </div>
            </div>
          </section>
          <section id="view-sliders" class="picker-view">
            <div class="space-tabs">
              <button type="button" data-space="rgba" class="slider-space-btn active">RGB</button>
              <button type="button" data-space="hsla" class="slider-space-btn">HSL</button>
              <button type="button" data-space="cmyk" class="slider-space-btn">CMYK</button>
            </div>
            <div id="sliders-container"></div>
          </section>

        </main>
        <aside class="palette" aria-label="Recent colors">
          <div id="paletteGrid" class="palette-grid"></div>
        </aside>
        </div>
        <footer class="value-bar">
          <div class="checkerboard color-swatch" title="Current color">
            <div id="colorSwatchFill" class="color-swatch-fill"></div>
          </div>
          <label class="value-field value-field-hex">
            <span class="value-tag">HEX</span>
            <input id="hexInput" class="value-input font-mono-code" type="text" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="HEX color value" />
          </label>
          <label class="value-field value-field-rgb">
            <span class="value-tag">RGB</span>
            <input id="rgbInput" class="value-input font-mono-code" type="text" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="RGB color value" />
          </label>
          <label class="value-field value-field-hsl">
            <span class="value-tag">HSL</span>
            <input id="hslInput" class="value-input font-mono-code" type="text" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="HSL color value" />
          </label>
        </footer>
      </div>
      <div id="eyeOverlay" class="eye-overlay" hidden>
        <canvas id="eyeFrame" class="eye-frame"></canvas>
        <div id="eyeMark" class="eye-mark"></div>
        <div id="eyeLoupe" class="eye-loupe">
          <canvas id="eyeLoupeCanvas" class="eye-loupe-canvas"></canvas>
          <div class="eye-loupe-info font-mono-code">
            <div class="eye-loupe-row">
              <span id="eyeLoupeSwatch" class="eye-loupe-swatch"></span>
              <span id="eyeLoupeHex">#000000</span>
            </div>
            <div id="eyeLoupeMeta" class="eye-loupe-meta"></div>
          </div>
        </div>
        <div class="eye-hint">Scroll or +/&minus; to zoom &middot; Arrow keys move 1 px (Shift 10) &middot; Click or Enter to pick &middot; Esc to cancel</div>
      </div>
  `;

  // ---------------------------------------------------------------------------
  // Picker: unified HSVA state driving 5 picker modes
  // ---------------------------------------------------------------------------
  function createPicker(root) {
    const byId = (id) => root.querySelector('#' + id);
    // =========================================================================
    // 1. UNIFIED APPLICATION STATE
    // =========================================================================
    const state = {
      h: 3,         // Hue: 0 - 360
      s: 0.77,      // Saturation (HSV): 0 - 1
      v: 0.90,      // Value/Brightness (HSV): 0 - 1
      a: 1.0,       // Alpha: 0 - 1
      activeMode: 'square',
      sliderSpace: 'rgba'
    };

    // =========================================================================
    // 2. COLOR CONVERSION UTILITIES
    // =========================================================================
    function clamp(val, min, max) {
      return Math.min(Math.max(val, min), max);
    }

    function hsvToRgb(h, s, v) {
      h = ((h % 360) + 360) % 360;
      const c = v * s;
      const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
      const m = v - c;
      let r1 = 0, g1 = 0, b1 = 0;

      if (h < 60) { r1 = c; g1 = x; }
      else if (h < 120) { r1 = x; g1 = c; }
      else if (h < 180) { g1 = c; b1 = x; }
      else if (h < 240) { g1 = x; b1 = c; }
      else if (h < 300) { r1 = x; b1 = c; }
      else { r1 = c; b1 = x; }

      return {
        r: Math.round((r1 + m) * 255),
        g: Math.round((g1 + m) * 255),
        b: Math.round((b1 + m) * 255)
      };
    }

    function rgbToHsv(r, g, b) {
      r /= 255; g /= 255; b /= 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const d = max - min;
      let h = 0;

      if (d !== 0) {
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        else if (max === g) h = ((b - r) / d + 2) * 60;
        else h = ((r - g) / d + 4) * 60;
      }
      const s = max === 0 ? 0 : d / max;
      return { h, s, v: max };
    }

    // Apply an RGB colour to the HSV state. Hue is only overwritten when it is
    // actually defined (greys and black have no hue), so dragging a channel
    // through grey/black no longer snaps the hue back to red.
    function setFromRgb(r, g, b) {
      const next = rgbToHsv(r, g, b);
      if (next.s > 0) state.h = next.h;
      state.s = next.s;
      state.v = next.v;
    }

    function hsvToHsl(h, s, v) {
      const l = v * (1 - s / 2);
      const sl = (l === 0 || l === 1) ? 0 : (v - l) / Math.min(l, 1 - l);
      return {
        h: Math.round(h) % 360,
        s: Math.round(sl * 100),
        l: Math.round(l * 100)
      };
    }

    function hslToHsv(h, s, l) {
      s /= 100;
      l /= 100;
      const v = l + s * Math.min(l, 1 - l);
      const sv = v === 0 ? 0 : 2 * (1 - l / v);
      return { h: ((h % 360) + 360) % 360, s: sv, v };
    }

    function rgbToCmyk(r, g, b) {
      const r1 = r / 255, g1 = g / 255, b1 = b / 255;
      const k = 1 - Math.max(r1, g1, b1);
      if (k >= 0.9999) return { c: 0, m: 0, y: 0, k: 100 };
      const c = (1 - r1 - k) / (1 - k);
      const m = (1 - g1 - k) / (1 - k);
      const y = (1 - b1 - k) / (1 - k);
      return {
        c: Math.round(c * 100),
        m: Math.round(m * 100),
        y: Math.round(y * 100),
        k: Math.round(k * 100)
      };
    }

    function cmykToRgb(c, m, y, k) {
      c /= 100; m /= 100; y /= 100; k /= 100;
      return {
        r: Math.round(255 * (1 - c) * (1 - k)),
        g: Math.round(255 * (1 - m) * (1 - k)),
        b: Math.round(255 * (1 - y) * (1 - k))
      };
    }

    // =========================================================================
    // 3. SHARED GEOMETRY + CANVAS HELPERS
    // =========================================================================
    // All picker modes share the same 168px visual zone (see the blueprint).
    // Every canvas is BLEED px larger than the zone on each side so markers on
    // the edge are never clipped. Drawing code works in CSS px, with the top-left
    // corner of the zone at (BLEED, BLEED).
    const ZONE = 168;
    const BLEED = 6;
    const CANVAS = ZONE + BLEED * 2; // CSS size of every picker canvas
    const CENTER = CANVAS / 2;
    const TAU = Math.PI * 2;

    const RING_OUTER = 84;  // hue ring: 168 across outside, 136 across inside
    const RING_INNER = 68;
    const RING_MID = (RING_OUTER + RING_INNER) / 2;
    const BOX_HALF = 45;    // wheel + box: 90 x 90 SV square
    const TRIANGLE_R = 64;  // wheel + triangle: distance from centre to each corner
    const DISC_R = 84;      // polar disc: 168 across

    function bindPointerDrag(element, onDrag) {
      element.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (element.setPointerCapture) {
          try { element.setPointerCapture(e.pointerId); } catch (_) {}
        }
        onDrag(e, true);

        const onMove = (moveEvent) => onDrag(moveEvent, false);
        const onUp = (upEvent) => {
          if (element.hasPointerCapture && element.hasPointerCapture(upEvent.pointerId)) {
            try { element.releasePointerCapture(upEvent.pointerId); } catch (_) {}
          }
          element.removeEventListener('pointermove', onMove);
          element.removeEventListener('pointerup', onUp);
          element.removeEventListener('pointercancel', onUp);
        };

        element.addEventListener('pointermove', onMove);
        element.addEventListener('pointerup', onUp);
        element.addEventListener('pointercancel', onUp);
      });
    }

    // Sizes the canvas for the screen's pixel density and clears it. Afterwards
    // drawing happens in CSS px. Returns the pixel ratio that was used.
    function prepareCanvas(canvas, ctx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const px = Math.round(CANVAS * dpr);
      if (canvas.width !== px || canvas.height !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, CANVAS, CANVAS);
      return dpr;
    }

    // Pointer position in canvas CSS px (still correct if the page is zoomed)
    function canvasPoint(canvas, e) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return {
        x: ((e.clientX - rect.left) / rect.width) * CANVAS,
        y: ((e.clientY - rect.top) / rect.height) * CANVAS
      };
    }

    // Angle of a canvas point around the centre in degrees, 0 = right, clockwise
    function angleFromCenter(p) {
      const angle = Math.atan2(p.y - CENTER, p.x - CENTER) * (180 / Math.PI);
      return angle < 0 ? angle + 360 : angle;
    }

    // Drag on a slider track: 0 at the left end, 1 at the right end
    function bindTrack(track, applyRatio) {
      bindPointerDrag(track, (e) => {
        const rect = track.getBoundingClientRect();
        if (!rect.width) return;
        applyRatio(clamp((e.clientX - rect.left) / rect.width, 0, 1));
        renderAll();
      });
    }

    function cssRgb(c) {
      return `rgb(${c.r}, ${c.g}, ${c.b})`;
    }

    // Slider thumbs are solid circles filled with the colour they currently pick
    function setThumb(thumb, ratio, color) {
      thumb.style.left = `${ratio * 100}%`;
      thumb.style.backgroundColor = color;
    }

    // Alpha track shared by modes 1-4: transparent -> `color`
    function renderAlphaTrack(overlay, thumb, numBox, color) {
      overlay.style.background =
        `linear-gradient(to right, rgba(${color.r},${color.g},${color.b},0), rgba(${color.r},${color.g},${color.b},1))`;
      setThumb(thumb, state.a, cssRgb(color));
      setNumBox(numBox, Math.round(state.a * 100));
    }

    // Selection marker in the picker area: a 9px ring, with a dark outline so
    // it stays visible on light colours
    function drawMarker(ctx, x, y) {
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, TAU);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, TAU);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }

    // Hue-ring pointer: a 12px circle on the middle of the ring, filled with the pure hue
    function drawRingThumb(ctx) {
      const angle = (state.h * Math.PI) / 180;
      const x = CENTER + Math.cos(angle) * RING_MID;
      const y = CENTER + Math.sin(angle) * RING_MID;

      ctx.beginPath();
      ctx.arc(x, y, 6, 0, TAU);
      ctx.fillStyle = cssRgb(hsvToRgb(state.h, 1, 1));
      ctx.fill();

      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, TAU);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, TAU);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.stroke();
    }

    // Saturation (left to right) / value (bottom to top) square for the current hue
    function drawSvBox(ctx, x, y, size) {
      ctx.fillStyle = cssRgb(hsvToRgb(state.h, 1, 1));
      ctx.fillRect(x, y, size, size);

      const white = ctx.createLinearGradient(x, 0, x + size, 0);
      white.addColorStop(0, 'rgba(255, 255, 255, 1)');
      white.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = white;
      ctx.fillRect(x, y, size, size);

      const black = ctx.createLinearGradient(0, y, 0, y + size);
      black.addColorStop(0, 'rgba(0, 0, 0, 0)');
      black.addColorStop(1, 'rgba(0, 0, 0, 1)');
      ctx.fillStyle = black;
      ctx.fillRect(x, y, size, size);

      ctx.lineWidth = 1;
      ctx.strokeStyle = '#444444';
      ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
    }

    // The hue ring never changes, so it is drawn once per pixel density and
    // copied onto the canvas on every frame.
    const ringLayer = { canvas: null, px: 0 };

    function drawHueRing(ctx, dpr) {
      const px = Math.round(CANVAS * dpr);

      if (!ringLayer.canvas || ringLayer.px !== px) {
        const layer = document.createElement('canvas');
        layer.width = px;
        layer.height = px;
        const g = layer.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, 0, 0);

        g.lineWidth = RING_OUTER - RING_INNER;
        for (let deg = 0; deg < 360; deg++) {
          g.beginPath();
          g.arc(CENTER, CENTER, RING_MID, ((deg - 0.75) * Math.PI) / 180, ((deg + 0.75) * Math.PI) / 180);
          g.strokeStyle = `hsl(${deg}, 100%, 50%)`;
          g.stroke();
        }

        g.lineWidth = 1;
        g.strokeStyle = '#383838';
        g.beginPath();
        g.arc(CENTER, CENTER, RING_OUTER - 0.5, 0, TAU);
        g.stroke();
        g.beginPath();
        g.arc(CENTER, CENTER, RING_INNER + 0.5, 0, TAU);
        g.stroke();

        ringLayer.canvas = layer;
        ringLayer.px = px;
      }

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(ringLayer.canvas, 0, 0);
      ctx.restore();
    }

    // =========================================================================
    // 4. MODE 1: SQUARE SV (SV box + Hue track + Alpha track)
    // =========================================================================
    const sqCanvas = byId('sq-canvas');
    const sqCtx = sqCanvas.getContext('2d');
    const sqHueTrack = byId('sq-hueTrack');
    const sqHueThumb = byId('sq-hueThumb');
    const sqHueNum = byId('sq-hueNum');
    const sqAlphaTrack = byId('sq-alphaTrack');
    const sqAlphaOverlay = byId('sq-alphaOverlay');
    const sqAlphaThumb = byId('sq-alphaThumb');
    const sqAlphaNum = byId('sq-alphaNum');

    bindPointerDrag(sqCanvas, (e) => {
      const p = canvasPoint(sqCanvas, e);
      if (!p) return;
      state.s = clamp((p.x - BLEED) / ZONE, 0, 1);
      state.v = clamp(1 - (p.y - BLEED) / ZONE, 0, 1);
      renderAll();
    });
    bindTrack(sqHueTrack, (ratio) => { state.h = ratio * 360; });
    bindTrack(sqAlphaTrack, (ratio) => { state.a = ratio; });

    function renderSquareMode() {
      prepareCanvas(sqCanvas, sqCtx);
      drawSvBox(sqCtx, BLEED, BLEED, ZONE);
      drawMarker(sqCtx, BLEED + state.s * ZONE, BLEED + (1 - state.v) * ZONE);

      setThumb(sqHueThumb, state.h / 360, cssRgb(hsvToRgb(state.h, 1, 1)));
      setNumBox(sqHueNum, Math.round(state.h));
      renderAlphaTrack(sqAlphaOverlay, sqAlphaThumb, sqAlphaNum, hsvToRgb(state.h, state.s, state.v));
    }

    // =========================================================================
    // 5. MODE 2: WHEEL + BOX
    // =========================================================================
    const wbCanvas = byId('wb-canvas');
    const wbCtx = wbCanvas.getContext('2d');
    const wbAlphaTrack = byId('wb-alphaTrack');
    const wbAlphaOverlay = byId('wb-alphaOverlay');
    const wbAlphaThumb = byId('wb-alphaThumb');
    const wbAlphaNum = byId('wb-alphaNum');

    let wbDragTarget = null; // 'ring' | 'box', decided where the drag started

    bindPointerDrag(wbCanvas, (e, isStart) => {
      const p = canvasPoint(wbCanvas, e);
      if (!p) return;

      if (isStart) {
        const dist = Math.hypot(p.x - CENTER, p.y - CENTER);
        wbDragTarget = dist >= RING_INNER - 2 ? 'ring' : 'box';
      }

      if (wbDragTarget === 'ring') {
        state.h = angleFromCenter(p);
      } else {
        state.s = clamp((p.x - (CENTER - BOX_HALF)) / (BOX_HALF * 2), 0, 1);
        state.v = 1 - clamp((p.y - (CENTER - BOX_HALF)) / (BOX_HALF * 2), 0, 1);
      }
      renderAll();
    });
    bindTrack(wbAlphaTrack, (ratio) => { state.a = ratio; });

    function renderWheelBoxMode() {
      const dpr = prepareCanvas(wbCanvas, wbCtx);
      const boxX = CENTER - BOX_HALF;
      const boxSize = BOX_HALF * 2;

      drawHueRing(wbCtx, dpr);
      drawSvBox(wbCtx, boxX, boxX, boxSize);
      drawRingThumb(wbCtx);
      drawMarker(wbCtx, boxX + state.s * boxSize, boxX + (1 - state.v) * boxSize);

      renderAlphaTrack(wbAlphaOverlay, wbAlphaThumb, wbAlphaNum, hsvToRgb(state.h, state.s, state.v));
    }

    // =========================================================================
    // 6. MODE 3: WHEEL + TRIANGLE
    // =========================================================================
    const wtCanvas = byId('wt-canvas');
    const wtCtx = wtCanvas.getContext('2d');
    const wtAlphaTrack = byId('wt-alphaTrack');
    const wtAlphaOverlay = byId('wt-alphaOverlay');
    const wtAlphaThumb = byId('wt-alphaThumb');
    const wtAlphaNum = byId('wt-alphaNum');

    let wtDragTarget = null; // 'ring' | 'triangle', decided where the drag started

    // Offscreen buffer used to paint the triangle pixel by pixel
    const wtBufferCanvas = document.createElement('canvas');
    const wtBufferCtx = wtBufferCanvas.getContext('2d');

    function getTriangleVertices(cx, cy, radius, hueDeg) {
      const a0 = (hueDeg * Math.PI) / 180; // Pure Hue vertex
      const a1 = a0 + (2 * Math.PI) / 3;    // White vertex
      const a2 = a0 + (4 * Math.PI) / 3;    // Black vertex
      return {
        pHue: { x: cx + Math.cos(a0) * radius, y: cy + Math.sin(a0) * radius },
        pWhite: { x: cx + Math.cos(a1) * radius, y: cy + Math.sin(a1) * radius },
        pBlack: { x: cx + Math.cos(a2) * radius, y: cy + Math.sin(a2) * radius }
      };
    }

    bindPointerDrag(wtCanvas, (e, isStart) => {
      const p = canvasPoint(wtCanvas, e);
      if (!p) return;

      if (isStart) {
        const dist = Math.hypot(p.x - CENTER, p.y - CENTER);
        wtDragTarget = dist >= RING_INNER - 2 ? 'ring' : 'triangle';
      }

      if (wtDragTarget === 'ring') {
        state.h = angleFromCenter(p);
      } else {
        const { pHue, pWhite, pBlack } = getTriangleVertices(CENTER, CENTER, TRIANGLE_R, state.h);
        const det = (pWhite.y - pBlack.y) * (pHue.x - pBlack.x) + (pBlack.x - pWhite.x) * (pHue.y - pBlack.y);
        let wHue = ((pWhite.y - pBlack.y) * (p.x - pBlack.x) + (pBlack.x - pWhite.x) * (p.y - pBlack.y)) / det;
        let wWhite = ((pBlack.y - pHue.y) * (p.x - pBlack.x) + (pHue.x - pBlack.x) * (p.y - pBlack.y)) / det;
        let wBlack = 1 - wHue - wWhite;

        // Outside the triangle: snap to the nearest point on its edge
        wHue = Math.max(0, wHue);
        wWhite = Math.max(0, wWhite);
        wBlack = Math.max(0, wBlack);
        const sum = wHue + wWhite + wBlack || 1;
        wHue /= sum;
        wWhite /= sum;

        const v = clamp(wHue + wWhite, 0, 1);
        state.v = v;
        state.s = v > 0.0001 ? clamp(wHue / v, 0, 1) : 0;
      }
      renderAll();
    });
    bindTrack(wtAlphaTrack, (ratio) => { state.a = ratio; });

    // Fills the triangle per pixel with true barycentric weights so every point
    // shows exactly the colour the state (and the marker) represents.
    // Works in device pixels, because it writes raw pixel data.
    function drawTriangle(dpr) {
      const size = wtCanvas.width;
      const { pHue, pWhite, pBlack } = getTriangleVertices(CENTER * dpr, CENTER * dpr, TRIANGLE_R * dpr, state.h);
      const pure = hsvToRgb(state.h, 1, 1);

      const minX = Math.max(0, Math.floor(Math.min(pHue.x, pWhite.x, pBlack.x)) - 1);
      const maxX = Math.min(size, Math.ceil(Math.max(pHue.x, pWhite.x, pBlack.x)) + 1);
      const minY = Math.max(0, Math.floor(Math.min(pHue.y, pWhite.y, pBlack.y)) - 1);
      const maxY = Math.min(size, Math.ceil(Math.max(pHue.y, pWhite.y, pBlack.y)) + 1);
      const bw = maxX - minX;
      const bh = maxY - minY;

      if (wtBufferCanvas.width !== bw || wtBufferCanvas.height !== bh) {
        wtBufferCanvas.width = bw;
        wtBufferCanvas.height = bh;
      }
      const triImg = wtBufferCtx.createImageData(bw, bh);
      const td = triImg.data;
      const det = (pWhite.y - pBlack.y) * (pHue.x - pBlack.x) + (pBlack.x - pWhite.x) * (pHue.y - pBlack.y);

      for (let py = 0; py < bh; py++) {
        for (let px = 0; px < bw; px++) {
          const x = minX + px + 0.5;
          const y = minY + py + 0.5;
          let wH = ((pWhite.y - pBlack.y) * (x - pBlack.x) + (pBlack.x - pWhite.x) * (y - pBlack.y)) / det;
          let wW = ((pBlack.y - pHue.y) * (x - pBlack.x) + (pHue.x - pBlack.x) * (y - pBlack.y)) / det;
          wH = clamp(wH, 0, 1);
          wW = clamp(wW, 0, 1);
          const i = (py * bw + px) * 4;
          // colour = wHue * pure + wWhite * white (black contributes nothing)
          td[i]     = Math.round(wH * pure.r + wW * 255);
          td[i + 1] = Math.round(wH * pure.g + wW * 255);
          td[i + 2] = Math.round(wH * pure.b + wW * 255);
          td[i + 3] = 255;
        }
      }
      wtBufferCtx.putImageData(triImg, 0, 0);

      wtCtx.save();
      wtCtx.setTransform(1, 0, 0, 1, 0, 0);
      wtCtx.beginPath();
      wtCtx.moveTo(pHue.x, pHue.y);
      wtCtx.lineTo(pWhite.x, pWhite.y);
      wtCtx.lineTo(pBlack.x, pBlack.y);
      wtCtx.closePath();

      wtCtx.save();
      wtCtx.clip();
      wtCtx.drawImage(wtBufferCanvas, minX, minY);
      wtCtx.restore();

      wtCtx.lineWidth = dpr;
      wtCtx.strokeStyle = '#484848';
      wtCtx.stroke();
      wtCtx.restore();
    }

    function renderWheelTriangleMode() {
      const dpr = prepareCanvas(wtCanvas, wtCtx);

      drawHueRing(wtCtx, dpr);
      drawTriangle(dpr);
      drawRingThumb(wtCtx);

      // Marker: barycentric position of the current colour
      const { pHue, pWhite, pBlack } = getTriangleVertices(CENTER, CENTER, TRIANGLE_R, state.h);
      const wHue = state.s * state.v;
      const wWhite = state.v * (1 - state.s);
      const wBlack = 1 - state.v;
      drawMarker(
        wtCtx,
        wHue * pHue.x + wWhite * pWhite.x + wBlack * pBlack.x,
        wHue * pHue.y + wWhite * pWhite.y + wBlack * pBlack.y
      );

      renderAlphaTrack(wtAlphaOverlay, wtAlphaThumb, wtAlphaNum, hsvToRgb(state.h, state.s, state.v));
    }

    // =========================================================================
    // 7. MODE 4: POLAR DISC (Smooth Pixel-Buffer Polar-to-RGB + Anti-Aliasing)
    // =========================================================================
    const pdCanvas = byId('pd-canvas');
    const pdCtx = pdCanvas.getContext('2d');
    const pdValTrack = byId('pd-valTrack');
    const pdValThumb = byId('pd-valThumb');
    const pdValNum = byId('pd-valNum');
    const pdAlphaTrack = byId('pd-alphaTrack');
    const pdAlphaOverlay = byId('pd-alphaOverlay');
    const pdAlphaThumb = byId('pd-alphaThumb');
    const pdAlphaNum = byId('pd-alphaNum');

    // Offscreen buffer canvas for continuous polar-to-RGB pixel interpolation
    const pdBufferCanvas = document.createElement('canvas');
    const pdBufferCtx = pdBufferCanvas.getContext('2d');
    let pdCachedBufferVal = -1;
    let pdCachedBufferSize = 0;

    // Works in device pixels, because it writes raw pixel data
    function buildPolarDiscBuffer(size, dpr, val) {
      if (pdBufferCanvas.width !== size || pdBufferCanvas.height !== size) {
        pdBufferCanvas.width = size;
        pdBufferCanvas.height = size;
      }
      const imgData = pdBufferCtx.createImageData(size, size);
      const data = imgData.data;
      const center = size / 2;
      const radius = DISC_R * dpr;
      const aaEdge = 1.25; // Sub-pixel edge feathering to prevent aliasing

      for (let py = 0; py < size; py++) {
        const dy = py + 0.5 - center;
        for (let px = 0; px < size; px++) {
          const dx = px + 0.5 - center;
          const dist = Math.hypot(dx, dy);
          const idx = (py * size + px) * 4;

          if (dist > radius + aaEdge) {
            data[idx + 3] = 0;
            continue;
          }

          let angleDeg = Math.atan2(dy, dx) * (180 / Math.PI);
          if (angleDeg < 0) angleDeg += 360;

          const sat = clamp(dist / radius, 0, 1);
          const { r, g, b } = hsvToRgb(angleDeg, sat, val);

          // Smooth anti-aliased alpha near outer perimeter
          let alpha = 255;
          if (dist > radius - aaEdge) {
            alpha = Math.round(clamp((radius + aaEdge - dist) / (aaEdge * 2), 0, 1) * 255);
          }

          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = alpha;
        }
      }

      pdBufferCtx.putImageData(imgData, 0, 0);
      pdCachedBufferVal = val;
      pdCachedBufferSize = size;
    }

    bindPointerDrag(pdCanvas, (e) => {
      const p = canvasPoint(pdCanvas, e);
      if (!p) return;
      state.h = angleFromCenter(p);
      state.s = clamp(Math.hypot(p.x - CENTER, p.y - CENTER) / DISC_R, 0, 1);
      renderAll();
    });
    bindTrack(pdValTrack, (ratio) => { state.v = ratio; });
    bindTrack(pdAlphaTrack, (ratio) => { state.a = ratio; });

    function renderPolarDiscMode() {
      const dpr = prepareCanvas(pdCanvas, pdCtx);
      const size = pdCanvas.width;
      const quantizedVal = Math.round(state.v * 200) / 200;

      if (pdCachedBufferVal !== quantizedVal || pdCachedBufferSize !== size) {
        buildPolarDiscBuffer(size, dpr, quantizedVal);
      }

      pdCtx.save();
      pdCtx.setTransform(1, 0, 0, 1, 0, 0);
      pdCtx.drawImage(pdBufferCanvas, 0, 0);
      pdCtx.restore();

      pdCtx.beginPath();
      pdCtx.arc(CENTER, CENTER, DISC_R - 0.5, 0, TAU);
      pdCtx.lineWidth = 1;
      pdCtx.strokeStyle = '#444444';
      pdCtx.stroke();

      const rad = (state.h * Math.PI) / 180;
      drawMarker(pdCtx, CENTER + Math.cos(rad) * state.s * DISC_R, CENTER + Math.sin(rad) * state.s * DISC_R);

      // Value track: black -> the current hue/saturation at full brightness
      const curr = hsvToRgb(state.h, state.s, state.v);
      pdValTrack.style.background = `linear-gradient(to right, #000000, ${cssRgb(hsvToRgb(state.h, state.s, 1))})`;
      setThumb(pdValThumb, state.v, cssRgb(curr));
      setNumBox(pdValNum, Math.round(state.v * 100));

      renderAlphaTrack(pdAlphaOverlay, pdAlphaThumb, pdAlphaNum, curr);
    }

    // =========================================================================
    // 8. MODE 5: CHANNEL SLIDERS (RGBA / HSLA / CMYK - Persistent Smooth Drag)
    // =========================================================================
    const slidersContainer = byId('sliders-container');
    const spaceBtns = root.querySelectorAll('.slider-space-btn');

    spaceBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.sliderSpace = btn.dataset.space;
        spaceBtns.forEach((b) => {
          b.classList.toggle('active', b.dataset.space === state.sliderSpace);
        });
        renderSlidersMode();
      });
    });

    const sliderRowRefs = [];

    function buildSliderRowsIfNeeded() {
      if (sliderRowRefs.length === 4) return;
      slidersContainer.innerHTML = '';

      for (let i = 0; i < 4; i++) {
        const row = document.createElement('div');
        row.className = 'slider-row';

        const labelEl = document.createElement('span');
        labelEl.className = 'slider-label';

        const track = document.createElement('div');
        track.className = 'cp-track';

        const overlay = document.createElement('div');
        overlay.className = 'track-overlay';

        const thumb = document.createElement('div');
        thumb.className = 'cp-thumb';

        track.appendChild(overlay);
        track.appendChild(thumb);

        const numBox = document.createElement('input');
        numBox.type = 'number';
        numBox.className = 'num-box';

        const ref = { row, labelEl, track, overlay, thumb, numBox, min: 0, max: 100, applyValue: null };
        sliderRowRefs.push(ref);

        bindPointerDrag(track, (e) => {
          if (!ref.applyValue) return;
          const rect = track.getBoundingClientRect();
          if (!rect.width) return;
          const ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
          const raw = Math.round(ref.min + ratio * (ref.max - ref.min));
          ref.applyValue(raw);
          renderAll();
        });

        numBox.addEventListener('input', () => {
          if (!ref.applyValue || numBox.value.trim() === '') return;
          const n = Number(numBox.value);
          if (!Number.isFinite(n)) return;
          ref.applyValue(clamp(n, ref.min, ref.max));
          renderAll();
        });
        numBox.addEventListener('blur', () => renderAll());
        numBox.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === 'Escape') numBox.blur();
        });

        numBox.addEventListener('change', () => {
          if (!ref.applyValue) return;
          const parsed = clamp(Number(numBox.value) || 0, ref.min, ref.max);
          ref.applyValue(parsed);
          renderAll();
        });

        row.appendChild(labelEl);
        row.appendChild(track);
        row.appendChild(numBox);
        slidersContainer.appendChild(row);
      }
    }

    // HSV cannot store a saturation for black/white (HSL) or C/M/Y for pure
    // black (CMYK), so re-deriving the sliders from HSV on every frame made the
    // other sliders snap to 0 (e.g. L = 0 zeroed S). We remember the values the
    // person last set and only re-derive them when the colour changed elsewhere.
    const sliderMemory = {
      sig: null,
      hsl: { s: 0, l: 0 },
      cmyk: { c: 0, m: 0, y: 0, k: 0 }
    };

    function commitSliderMemory() {
      const rgb = hsvToRgb(state.h, state.s, state.v);
      sliderMemory.sig = `${rgb.r},${rgb.g},${rgb.b}`;
    }

    // Returns the current RGB; refreshes the memory only if the colour changed
    function syncSliderMemory() {
      const rgb = hsvToRgb(state.h, state.s, state.v);
      const sig = `${rgb.r},${rgb.g},${rgb.b}`;
      if (sliderMemory.sig === sig) return rgb;
      sliderMemory.sig = sig;

      // HSL: saturation is undefined at l = 0 and l = 1, so keep the last one
      const l = state.v * (1 - state.s / 2);
      sliderMemory.hsl.l = l * 100;
      if (l > 0.0001 && l < 0.9999) {
        sliderMemory.hsl.s = ((state.v - l) / Math.min(l, 1 - l)) * 100;
      }

      // CMYK: C/M/Y are undefined for pure black, so keep the last ones
      const cmyk = rgbToCmyk(rgb.r, rgb.g, rgb.b);
      sliderMemory.cmyk.k = cmyk.k;
      if (rgb.r || rgb.g || rgb.b) {
        sliderMemory.cmyk.c = cmyk.c;
        sliderMemory.cmyk.m = cmyk.m;
        sliderMemory.cmyk.y = cmyk.y;
      }
      return rgb;
    }

    function applyHslMemory() {
      const next = hslToHsv(state.h, sliderMemory.hsl.s, sliderMemory.hsl.l);
      state.h = next.h; state.s = next.s; state.v = next.v;
      commitSliderMemory();
    }

    function applyCmykMemory() {
      const m = sliderMemory.cmyk;
      const rgb = cmykToRgb(m.c, m.m, m.y, m.k);
      setFromRgb(rgb.r, rgb.g, rgb.b);
      commitSliderMemory();
    }

    function renderSlidersMode() {
      buildSliderRowsIfNeeded();

      const rgb = syncSliderMemory();
      const hue = Math.round(state.h);
      const hslS = Math.round(sliderMemory.hsl.s);
      const hslL = Math.round(sliderMemory.hsl.l);
      const cm = sliderMemory.cmyk;
      const alphaPct = Math.round(state.a * 100);

      const alphaChannel = {
        label: 'A', min: 0, max: 100, val: alphaPct, checker: true,
        bg: `linear-gradient(to right, rgba(${rgb.r},${rgb.g},${rgb.b},0), rgba(${rgb.r},${rgb.g},${rgb.b},1))`,
        applyValue: (val) => { state.a = val / 100; }
      };

      let channels = [];

      if (state.sliderSpace === 'rgba') {
        channels = [
          {
            label: 'R', color: '#ff5a5a', min: 0, max: 255, val: rgb.r, checker: false,
            bg: `linear-gradient(to right, rgb(0,${rgb.g},${rgb.b}), rgb(255,${rgb.g},${rgb.b}))`,
            applyValue: (val) => setFromRgb(val, rgb.g, rgb.b)
          },
          {
            label: 'G', color: '#4ade6b', min: 0, max: 255, val: rgb.g, checker: false,
            bg: `linear-gradient(to right, rgb(${rgb.r},0,${rgb.b}), rgb(${rgb.r},255,${rgb.b}))`,
            applyValue: (val) => setFromRgb(rgb.r, val, rgb.b)
          },
          {
            label: 'B', color: '#5a9bff', min: 0, max: 255, val: rgb.b, checker: false,
            bg: `linear-gradient(to right, rgb(${rgb.r},${rgb.g},0), rgb(${rgb.r},${rgb.g},255))`,
            applyValue: (val) => setFromRgb(rgb.r, rgb.g, val)
          },
          alphaChannel
        ];
      } else if (state.sliderSpace === 'hsla') {
        channels = [
          {
            label: 'H', min: 0, max: 360, val: hue, checker: false,
            thumbColor: cssRgb(hsvToRgb(state.h, 1, 1)),
            bg: 'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
            applyValue: (val) => { state.h = val; commitSliderMemory(); }
          },
          {
            label: 'S', min: 0, max: 100, val: hslS, checker: false,
            bg: `linear-gradient(to right, hsl(${hue}, 0%, ${hslL}%), hsl(${hue}, 100%, ${hslL}%))`,
            applyValue: (val) => { sliderMemory.hsl.s = val; applyHslMemory(); }
          },
          {
            label: 'L', min: 0, max: 100, val: hslL, checker: false,
            bg: `linear-gradient(to right, hsl(${hue}, ${hslS}%, 0%), hsl(${hue}, ${hslS}%, 50%), hsl(${hue}, ${hslS}%, 100%))`,
            applyValue: (val) => { sliderMemory.hsl.l = val; applyHslMemory(); }
          },
          alphaChannel
        ];
      } else {
        const c0 = cmykToRgb(0, cm.m, cm.y, cm.k);
        const c1 = cmykToRgb(100, cm.m, cm.y, cm.k);
        const m0 = cmykToRgb(cm.c, 0, cm.y, cm.k);
        const m1 = cmykToRgb(cm.c, 100, cm.y, cm.k);
        const y0 = cmykToRgb(cm.c, cm.m, 0, cm.k);
        const y1 = cmykToRgb(cm.c, cm.m, 100, cm.k);
        const k0 = cmykToRgb(cm.c, cm.m, cm.y, 0);

        channels = [
          {
            label: 'C', color: '#2dd4ee', min: 0, max: 100, val: cm.c, checker: false,
            bg: `linear-gradient(to right, rgb(${c0.r},${c0.g},${c0.b}), rgb(${c1.r},${c1.g},${c1.b}))`,
            applyValue: (val) => { sliderMemory.cmyk.c = val; applyCmykMemory(); }
          },
          {
            label: 'M', color: '#f45bd0', min: 0, max: 100, val: cm.m, checker: false,
            bg: `linear-gradient(to right, rgb(${m0.r},${m0.g},${m0.b}), rgb(${m1.r},${m1.g},${m1.b}))`,
            applyValue: (val) => { sliderMemory.cmyk.m = val; applyCmykMemory(); }
          },
          {
            label: 'Y', color: '#facc15', min: 0, max: 100, val: cm.y, checker: false,
            bg: `linear-gradient(to right, rgb(${y0.r},${y0.g},${y0.b}), rgb(${y1.r},${y1.g},${y1.b}))`,
            applyValue: (val) => { sliderMemory.cmyk.y = val; applyCmykMemory(); }
          },
          {
            label: 'K', min: 0, max: 100, val: cm.k, checker: false,
            bg: `linear-gradient(to right, rgb(${k0.r},${k0.g},${k0.b}), #000000)`,
            applyValue: (val) => { sliderMemory.cmyk.k = val; applyCmykMemory(); }
          }
        ];
      }

      channels.forEach((ch, idx) => {
        const ref = sliderRowRefs[idx];
        ref.min = ch.min;
        ref.max = ch.max;
        ref.applyValue = ch.applyValue;
        ref.labelEl.textContent = ch.label;
        ref.labelEl.style.color = ch.color || '';
        ref.track.className = ch.checker ? 'cp-track checkerboard' : 'cp-track';
        ref.overlay.style.background = ch.bg;

        const ratio = clamp((ch.val - ch.min) / (ch.max - ch.min), 0, 1);
        // R/G/B and C/M/Y thumbs use their channel colour, the others the colour they pick
        setThumb(ref.thumb, ratio, ch.thumbColor || ch.color || cssRgb(rgb));

        if (document.activeElement !== ref.numBox) {
          ref.numBox.min = ch.min;
          ref.numBox.max = ch.max;
          ref.numBox.value = ch.val;
        }
      });
    }

    // =========================================================================
    // 8b. NUMBER BOXES NEXT TO THE TRACKS (type a value instead of dragging)
    // =========================================================================
    function setNumBox(input, value) {
      if (document.activeElement !== input) input.value = value;
    }

    function bindNumberBox(input, min, max, applyValue) {
      const read = () => {
        if (input.value.trim() === '') return null;
        const n = Number(input.value);
        return Number.isFinite(n) ? clamp(n, min, max) : null;
      };
      input.addEventListener('input', () => {
        const n = read();
        if (n === null) return;
        applyValue(n);
        renderAll();
      });
      input.addEventListener('change', () => {
        const n = read();
        if (n === null) return;
        applyValue(n);
        renderAll();
      });
      // Snap the text back to the real (clamped) value when leaving the box
      input.addEventListener('blur', () => renderAll());
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === 'Escape') input.blur();
      });
    }

    bindNumberBox(sqHueNum, 0, 360, (n) => { state.h = n; });
    bindNumberBox(sqAlphaNum, 0, 100, (n) => { state.a = n / 100; });
    bindNumberBox(wbAlphaNum, 0, 100, (n) => { state.a = n / 100; });
    bindNumberBox(wtAlphaNum, 0, 100, (n) => { state.a = n / 100; });
    bindNumberBox(pdValNum, 0, 100, (n) => { state.v = n / 100; });
    bindNumberBox(pdAlphaNum, 0, 100, (n) => { state.a = n / 100; });

    // =========================================================================
    // 9b. COLOR VALUE BAR (preview swatch + format + editable value)
    // =========================================================================
    const swatchFill = byId('colorSwatchFill');
    const valueFields = {
      hex: byId('hexInput'),
      rgb: byId('rgbInput'),
      hsl: byId('hslInput')
    };
    const probeCtx = document.createElement('canvas').getContext('2d');

    function toHex2(n) {
      return n.toString(16).padStart(2, '0').toUpperCase();
    }

    function formatAlpha(a) {
      return String(Math.round(a * 100) / 100);
    }

    // Compact text for the three fields (the tag in each field names the format)
    function formatColor(fmt) {
      const rgb = hsvToRgb(state.h, state.s, state.v);
      const hasAlpha = state.a < 0.995;
      const alpha = hasAlpha ? `, ${formatAlpha(state.a)}` : '';

      if (fmt === 'rgb') return `${rgb.r}, ${rgb.g}, ${rgb.b}${alpha}`;
      if (fmt === 'hsl') {
        const hsl = hsvToHsl(state.h, state.s, state.v);
        return `${hsl.h}, ${hsl.s}%, ${hsl.l}%${alpha}`;
      }
      const hex = `#${toHex2(rgb.r)}${toHex2(rgb.g)}${toHex2(rgb.b)}`;
      return hasAlpha ? hex + toHex2(Math.round(state.a * 255)) : hex;
    }

    // Parse HEX (#rgb, #rgba, #rrggbb, #rrggbbaa), rgb()/rgba(), hsl()/hsla()
    // and CSS colour names. Returns null when the text is not a colour.
    function parseColor(input) {
      const str = String(input).trim().toLowerCase();
      if (!str) return null;

      const hexMatch = str.match(/^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
      if (hexMatch) {
        let h = hexMatch[1];
        if (h.length <= 4) h = h.split('').map((c) => c + c).join('');
        const n = parseInt(h.slice(0, 6), 16);
        return {
          type: 'rgb',
          r: (n >> 16) & 255,
          g: (n >> 8) & 255,
          b: n & 255,
          a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
        };
      }

      const fn = str.match(/^(rgba?|hsla?)\(\s*(.+?)\s*\)$/);
      if (fn) {
        const parts = fn[2].split(/[\s,\/]+/).filter(Boolean);
        if (parts.length < 3 || parts.length > 4) return null;

        const vals = parts.map((p) => {
          const n = Number(p.replace(/%$|deg$/, ''));
          return Number.isFinite(n) ? { n, pct: p.endsWith('%') } : null;
        });
        if (vals.some((v) => v === null)) return null;

        const a = vals[3] ? clamp(vals[3].pct ? vals[3].n / 100 : vals[3].n, 0, 1) : 1;

        if (fn[1].startsWith('rgb')) {
          const [r, g, b] = vals.slice(0, 3).map((v) =>
            clamp(Math.round(v.pct ? v.n * 2.55 : v.n), 0, 255)
          );
          return { type: 'rgb', r, g, b, a };
        }
        return {
          type: 'hsl',
          h: ((vals[0].n % 360) + 360) % 360,
          s: clamp(vals[1].n, 0, 100),
          l: clamp(vals[2].n, 0, 100),
          a
        };
      }

      if (/^[a-z]+$/.test(str)) {
        // Let the browser resolve named colours; two sentinels tell
        // "invalid name" apart from a legitimately black/white result.
        probeCtx.fillStyle = '#000000';
        probeCtx.fillStyle = str;
        const first = probeCtx.fillStyle;
        probeCtx.fillStyle = '#ffffff';
        probeCtx.fillStyle = str;
        if (first !== probeCtx.fillStyle || !/^(#|rgb)/.test(first)) return null;
        return parseColor(first);
      }
      return null;
    }

    function applyParsedColor(c) {
      if (c.type === 'hsl') {
        const next = hslToHsv(c.h, c.s, c.l);
        state.h = next.h; state.s = next.s; state.v = next.v;
      } else {
        setFromRgb(c.r, c.g, c.b);
      }
      state.a = c.a;
    }

    // Each field accepts its own bare form ("230, 62, 53") as well as full CSS
    // (rgb(...), hsl(...), #hex, colour names).
    function parseFieldValue(fmt, raw) {
      const text = raw.trim();
      if (fmt === 'hex' || text.startsWith('#') || /^(rgb|hsl)/i.test(text)) {
        return parseColor(text);
      }
      return parseColor(`${fmt}(${text})`);
    }

    function renderValueBar() {
      const rgb = hsvToRgb(state.h, state.s, state.v);
      swatchFill.style.background = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${state.a})`;
      // Never overwrite a field while the person is typing in it
      Object.entries(valueFields).forEach(([fmt, input]) => {
        if (document.activeElement === input) return;
        input.value = formatColor(fmt);
        input.closest('.value-field').classList.remove('invalid');
      });
    }

    Object.entries(valueFields).forEach(([fmt, input]) => {
      const field = input.closest('.value-field');

      input.addEventListener('input', () => {
        const parsed = parseFieldValue(fmt, input.value);
        field.classList.toggle('invalid', !parsed);
        if (!parsed) return;
        applyParsedColor(parsed);
        renderAll();
      });

      // Fires on Enter / leaving the field after an edit
      input.addEventListener('change', () => {
        parseFieldValue(fmt, input.value);
      });

      input.addEventListener('blur', () => {
        field.classList.remove('invalid');
        input.value = formatColor(fmt);
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === 'Escape') input.blur();
      });
    });

    // =========================================================================
    // 9c. RECENT COLORS PALETTE (3 columns x 8 rows, newest first)
    // =========================================================================
    const PALETTE_SLOTS = 24; // 3 columns x 8 rows, matches the fixed CSS grid
    const PALETTE_KEY = 'colorPicker.recentColors';
    // Shown until the person has picked colours of their own (set to [] for an empty start)
    const DEFAULT_SWATCHES = [
      '#e63e35', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899',
      '#f43f5e', '#14b8a6', '#ffffff', '#a3a3a3', '#525252', '#171717'
    ];
    const paletteGrid = byId('paletteGrid');
    const paletteSlots = [];
    let recentColors = loadRecentColors();

    function defaultRecentColors() {
      return DEFAULT_SWATCHES.map((hex) => {
        const { r, g, b, a } = parseColor(hex);
        return { r, g, b, a };
      });
    }

    function loadRecentColors() {
      try {
        const stored = localStorage.getItem(PALETTE_KEY);
        if (stored === null) return defaultRecentColors(); // first run
        const saved = JSON.parse(stored);
        if (!Array.isArray(saved)) return [];
        return saved
          .filter((c) => c && [c.r, c.g, c.b, c.a].every(Number.isFinite))
          .slice(0, PALETTE_SLOTS);
      } catch (_) {
        return defaultRecentColors(); // storage blocked or corrupt
      }
    }

    function saveRecentColors() {
      try { localStorage.setItem(PALETTE_KEY, JSON.stringify(recentColors)); } catch (_) {}
    }

    function currentEntry() {
      const rgb = hsvToRgb(state.h, state.s, state.v);
      return { r: rgb.r, g: rgb.g, b: rgb.b, a: Math.round(state.a * 100) / 100 };
    }

    function sameColor(x, y) {
      return x.r === y.r && x.g === y.g && x.b === y.b && x.a === y.a;
    }

    function entryToHex(c) {
      const hex = `#${toHex2(c.r)}${toHex2(c.g)}${toHex2(c.b)}`;
      return c.a < 0.995 ? hex + toHex2(Math.round(c.a * 255)) : hex;
    }

    // Adds a colour to the Recent palette. Called once per picker session, when
    // the popup closes (see rememberSessionColor) — not on every edit.
    function rememberColor() {
      const entry = currentEntry();
      if (recentColors[0] && sameColor(recentColors[0], entry)) return;
      recentColors = [entry, ...recentColors.filter((c) => !sameColor(c, entry))].slice(0, PALETTE_SLOTS);
      saveRecentColors();
      renderPalette();
    }

    for (let i = 0; i < PALETTE_SLOTS; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-swatch checkerboard empty';
      btn.disabled = true;
      const fill = document.createElement('span');
      fill.className = 'palette-swatch-fill';
      btn.appendChild(fill);

      btn.addEventListener('click', () => {
        const c = recentColors[i];
        if (!c) return;
        setFromRgb(c.r, c.g, c.b);
        state.a = c.a;
        renderAll();
      });

      paletteGrid.appendChild(btn);
      paletteSlots.push({ btn, fill });
    }

    function renderPalette() {
      const now = currentEntry();
      paletteSlots.forEach(({ btn, fill }, i) => {
        const c = recentColors[i];
        btn.disabled = !c;
        btn.classList.toggle('empty', !c);
        btn.classList.toggle('selected', !!c && sameColor(c, now));
        if (c) {
          fill.style.background = `rgba(${c.r}, ${c.g}, ${c.b}, ${c.a})`;
          btn.title = entryToHex(c);
          btn.setAttribute('aria-label', `Use ${entryToHex(c)}`);
        } else {
          fill.style.background = 'none';
          btn.removeAttribute('title');
          btn.setAttribute('aria-label', 'Empty slot');
        }
      });
    }

    // =========================================================================
    // 9. NAVIGATION TABS
    // =========================================================================
    const modeBtns = root.querySelectorAll('.mode-btn');
    const pickerViews = root.querySelectorAll('.picker-view');

    // --- Top bar: [eyedropper] [3 dots]  <->  the 5 mode buttons (stay open) --
    const toolBar = byId('toolBar');
    const modeBar = byId('modeBar');
    const menuBtn = byId('menuBtn');
    const eyedropperBtn = byId('eyedropperBtn');

    function setMenuOpen(open) {
      modeBar.hidden = !open;
      toolBar.hidden = open;
      menuBtn.setAttribute('aria-expanded', String(open));
    }

    menuBtn.addEventListener('click', () => setMenuOpen(true));

    // The menu stays open (also while switching modes) until the next press
    // anywhere outside the top bar.
    document.addEventListener('pointerdown', (e) => {
      if (!modeBar.hidden && !e.target.closest('.top-bar')) setMenuOpen(false);
    });

    // --- Eyedropper ------------------------------------------------------------
    // Precision mode: grab one frame of the screen (the browser asks which
    // screen / window to share), freeze it, and show a pixel loupe with
    // adjustable zoom. Falls back to the browser's built-in EyeDropper, which
    // is exact but has a fixed, tiny magnifier.
    const EYE_ZOOMS = [4, 6, 8, 12, 16, 24, 32]; // loupe pixels per screen pixel
    const EYE_LOUPE = 136;                         // loupe size in CSS px
    const eyeOverlay = byId('eyeOverlay');
    const eyeFrame = byId('eyeFrame');
    const eyeFrameCtx = eyeFrame.getContext('2d', { willReadFrequently: true });
    const eyeMark = byId('eyeMark');
    const eyeLoupe = byId('eyeLoupe');
    const eyeLoupeCanvas = byId('eyeLoupeCanvas');
    const eyeLoupeCtx = eyeLoupeCanvas.getContext('2d');
    const eyeLoupeSwatch = byId('eyeLoupeSwatch');
    const eyeLoupeHex = byId('eyeLoupeHex');
    const eyeLoupeMeta = byId('eyeLoupeMeta');

    let eyeZoomIdx = 3;
    let eyeBusy = false;
    const eyePick = { x: 0, y: 0 };
    let eyeView = { scale: 1, left: 0, top: 0, width: 0, height: 0 };

    const canCaptureScreen = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
    const hasNativeEyedropper = 'EyeDropper' in window;

    if (!canCaptureScreen && !hasNativeEyedropper) {
      eyedropperBtn.disabled = true;
      eyedropperBtn.title = "Eyedropper isn't supported in this browser";
    } else if (hasNativeEyedropper && canCaptureScreen) {
      eyedropperBtn.title = 'Pick a color from the screen (Shift+click: browser eyedropper)';
    }

    async function captureScreenFrame() {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'never' },
        audio: false
      });
      try {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        await video.play();

        const nextFrame = () => new Promise((resolve) => {
          const timer = setTimeout(resolve, 1000);
          if (video.requestVideoFrameCallback) {
            video.requestVideoFrameCallback(() => { clearTimeout(timer); resolve(); });
          } else {
            setTimeout(() => { clearTimeout(timer); resolve(); }, 150);
          }
        });
        await nextFrame();
        await nextFrame(); // the very first frame can still be blank

        eyeFrame.width = video.videoWidth;
        eyeFrame.height = video.videoHeight;
        eyeFrameCtx.drawImage(video, 0, 0);
      } finally {
        stream.getTracks().forEach((t) => t.stop());
      }
    }

    function layoutEyeFrame() {
      const box = eyeOverlay.getBoundingClientRect();
      const scale = Math.min(box.width / eyeFrame.width, box.height / eyeFrame.height);
      const w = eyeFrame.width * scale;
      const h = eyeFrame.height * scale;
      eyeView = { scale, left: (box.width - w) / 2, top: (box.height - h) / 2, width: box.width, height: box.height };
      eyeFrame.style.width = `${w}px`;
      eyeFrame.style.height = `${h}px`;
      eyeFrame.style.left = `${eyeView.left}px`;
      eyeFrame.style.top = `${eyeView.top}px`;
    }

    function pickFromPoint(clientX, clientY) {
      eyePick.x = clamp(Math.floor((clientX - eyeView.left) / eyeView.scale), 0, eyeFrame.width - 1);
      eyePick.y = clamp(Math.floor((clientY - eyeView.top) / eyeView.scale), 0, eyeFrame.height - 1);
    }

    function readEyePixel() {
      const d = eyeFrameCtx.getImageData(eyePick.x, eyePick.y, 1, 1).data;
      return { r: d[0], g: d[1], b: d[2] };
    }

    function updateEyeLoupe() {
      const z = EYE_ZOOMS[eyeZoomIdx];
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const px = Math.round(EYE_LOUPE * dpr);
      if (eyeLoupeCanvas.width !== px) {
        eyeLoupeCanvas.width = px;
        eyeLoupeCanvas.height = px;
      }
      const ctx = eyeLoupeCtx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#121212';
      ctx.fillRect(0, 0, EYE_LOUPE, EYE_LOUPE);

      // Magnified neighbourhood: every screen pixel becomes a z x z cell
      const half = EYE_LOUPE / 2;
      const k = Math.ceil(half / z) + 1;
      const n = k * 2 + 1;
      const origin = half - z / 2 - k * z;
      ctx.drawImage(eyeFrame, eyePick.x - k, eyePick.y - k, n, n, origin, origin, n * z, n * z);

      if (z >= 8) { // pixel grid
        ctx.strokeStyle = 'rgba(128, 128, 128, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const g = Math.round(origin + i * z) + 0.5;
          ctx.moveTo(g, 0); ctx.lineTo(g, EYE_LOUPE);
          ctx.moveTo(0, g); ctx.lineTo(EYE_LOUPE, g);
        }
        ctx.stroke();
      }

      // Centre cell (the pixel that will be picked), readable on any colour
      const c0 = half - z / 2;
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#000000';
      ctx.strokeRect(c0 - 0.5, c0 - 0.5, z + 1, z + 1);
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(c0 + 0.5, c0 + 0.5, z - 1, z - 1);

      const c = readEyePixel();
      eyeLoupeSwatch.style.background = `rgb(${c.r}, ${c.g}, ${c.b})`;
      eyeLoupeHex.textContent = `#${toHex2(c.r)}${toHex2(c.g)}${toHex2(c.b)}`;
      eyeLoupeMeta.textContent = `${eyePick.x}, ${eyePick.y} \u00b7 ${z}\u00d7`;

      // Marker on the frozen frame + loupe placed next to it (flips at the edges)
      const mx = eyeView.left + (eyePick.x + 0.5) * eyeView.scale;
      const my = eyeView.top + (eyePick.y + 0.5) * eyeView.scale;
      eyeMark.style.transform = `translate(${mx - 5}px, ${my - 5}px)`;

      const lw = eyeLoupe.offsetWidth;
      const lh = eyeLoupe.offsetHeight;
      let lx = mx + 22;
      let ly = my + 22;
      if (lx + lw > eyeView.width - 8) lx = mx - 22 - lw;
      if (ly + lh > eyeView.height - 8) ly = my - 22 - lh;
      lx = clamp(lx, 8, Math.max(8, eyeView.width - lw - 8));
      ly = clamp(ly, 8, Math.max(8, eyeView.height - lh - 8));
      eyeLoupe.style.transform = `translate(${lx}px, ${ly}px)`;
    }

    // Shows the frozen frame; resolves with {r,g,b} on pick or null on cancel
    function runEyeOverlay(startPoint) {
      return new Promise((resolve) => {
        let pointerSeen = !!startPoint;
        let wheelAcc = 0;

        eyeOverlay.hidden = false;
        layoutEyeFrame();
        if (startPoint) {
          pickFromPoint(startPoint.x, startPoint.y);
        } else {
          eyePick.x = Math.floor(eyeFrame.width / 2);
          eyePick.y = Math.floor(eyeFrame.height / 2);
        }
        updateEyeLoupe();

        const zoomBy = (dir) => {
          eyeZoomIdx = clamp(eyeZoomIdx + dir, 0, EYE_ZOOMS.length - 1);
          updateEyeLoupe();
        };
        const finish = (result) => {
          eyeOverlay.removeEventListener('pointermove', onMove);
          eyeOverlay.removeEventListener('click', onClick);
          eyeOverlay.removeEventListener('wheel', onWheel);
          window.removeEventListener('keydown', onKey, true);
          window.removeEventListener('resize', onResize);
          eyeOverlay.hidden = true;
          resolve(result);
        };
        const onMove = (e) => {
          pointerSeen = true;
          pickFromPoint(e.clientX, e.clientY);
          updateEyeLoupe();
        };
        const onClick = (e) => {
          // After nudging with the arrow keys a click keeps the nudged pixel
          if (!pointerSeen) pickFromPoint(e.clientX, e.clientY);
          finish(readEyePixel());
        };
        const onWheel = (e) => {
          e.preventDefault();
          wheelAcc += e.deltaY;
          if (Math.abs(wheelAcc) < 50) return;
          zoomBy(wheelAcc < 0 ? 1 : -1);
          wheelAcc = 0;
        };
        const onResize = () => { layoutEyeFrame(); updateEyeLoupe(); };
        const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const onKey = (e) => {
          if (e.key === 'Escape') {
            e.preventDefault(); e.stopPropagation();
            finish(null);
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault(); e.stopPropagation();
            finish(readEyePixel());
          } else if (arrows[e.key]) {
            e.preventDefault(); e.stopPropagation();
            const step = e.shiftKey ? 10 : 1;
            pointerSeen = true;
            eyePick.x = clamp(eyePick.x + arrows[e.key][0] * step, 0, eyeFrame.width - 1);
            eyePick.y = clamp(eyePick.y + arrows[e.key][1] * step, 0, eyeFrame.height - 1);
            updateEyeLoupe();
          } else if (e.key === '+' || e.key === '=') {
            e.preventDefault(); e.stopPropagation();
            zoomBy(1);
          } else if (e.key === '-' || e.key === '_') {
            e.preventDefault(); e.stopPropagation();
            zoomBy(-1);
          }
        };

        eyeOverlay.addEventListener('pointermove', onMove);
        eyeOverlay.addEventListener('click', onClick);
        eyeOverlay.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', onResize);
      });
    }

    function applyEyedropperColor(rgb) {
      const keepAlpha = state.a; // screen pixels are opaque: keep the current alpha
      setFromRgb(rgb.r, rgb.g, rgb.b);
      state.a = keepAlpha;
      renderAll();
    }

    async function pickWithNativeEyedropper() {
      const { sRGBHex } = await new window.EyeDropper().open();
      const picked = parseColor(sRGBHex);
      if (picked) applyEyedropperColor(picked);
    }

    eyedropperBtn.addEventListener('click', async (e) => {
      if (eyeBusy) return;
      eyeBusy = true;
      // Real mouse clicks give a position for the loupe to start at
      const startPoint = e.detail > 0 ? { x: e.clientX, y: e.clientY } : null;
      try {
        if (hasNativeEyedropper && (e.shiftKey || !canCaptureScreen)) {
          await pickWithNativeEyedropper();
        } else if (canCaptureScreen) {
          const started = performance.now();
          try {
            await captureScreenFrame();
          } catch (err) {
            const cancelled = err && (err.name === 'NotAllowedError' || err.name === 'AbortError');
            // A "denied" answer within a blink means blocked by policy (e.g. inside an
            // iframe), not a person pressing Cancel: use the built-in eyedropper then.
            const blockedAtOnce = performance.now() - started < 250;
            if (hasNativeEyedropper && (!cancelled || blockedAtOnce)) await pickWithNativeEyedropper();
            return;
          }
          const rgb = await runEyeOverlay(startPoint);
          if (rgb) applyEyedropperColor(rgb);
        }
      } catch (_) {
        // Cancelled: nothing to do
      } finally {
        eyeBusy = false;
      }
    });

    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetMode = btn.dataset.mode;
        state.activeMode = targetMode;

        modeBtns.forEach((b) => {
          b.classList.toggle('active', b.dataset.mode === targetMode);
        });

        pickerViews.forEach((view) => {
          view.classList.toggle('active', view.id === `view-${targetMode}`);
        });

        renderAll();
      });
    });

    // =========================================================================
    // 10. MASTER RENDER LOOP & RESIZE OBSERVER
    // =========================================================================
    function renderAll() {
      switch (state.activeMode) {
        case 'square':
          renderSquareMode();
          break;
        case 'wheelBox':
          renderWheelBoxMode();
          break;
        case 'wheelTriangle':
          renderWheelTriangleMode();
          break;
        case 'polarDisc':
          renderPolarDiscMode();
          break;
        case 'sliders':
          renderSlidersMode();
          break;
      }
      renderValueBar();
      renderPalette();
      emitChange();
    }

    const stageEl = byId('pickerStage');
    if (typeof ResizeObserver !== 'undefined' && stageEl) {
      const ro = new ResizeObserver(() => {
        renderAll();
      });
      ro.observe(stageEl);
    }

    // =========================================================================
    // 11. PUBLIC API (used by the popup)
    // =========================================================================
    let changeHandler = null;
    let lastEmittedKey = '';
    let sessionStart = null;

    function getColorValue() {
      const { r, g, b } = hsvToRgb(state.h, state.s, state.v);
      const a = Math.round(state.a * 100) / 100;
      return { hex: formatColor('hex'), rgba: `rgba(${r}, ${g}, ${b}, ${a})`, r, g, b, a };
    }

    // Calls the handler only when the picked colour really changed
    function emitChange() {
      const key = entryToHex(currentEntry());
      if (key === lastEmittedKey) return;
      lastEmittedKey = key;
      if (changeHandler) changeHandler(getColorValue());
    }

    // Starts a new session: shows `color` (any CSS colour string) and reports
    // later edits to `handler`. Loading a colour does not count as a change.
    function load(color, handler) {
      const parsed = color === undefined ? null : parseColor(color);
      if (parsed) applyParsedColor(parsed);
      lastEmittedKey = entryToHex(currentEntry());
      sessionStart = currentEntry();
      changeHandler = handler || null;
      setMenuOpen(false);
      renderAll();
    }

    // Saves the session's final colour to the Recent palette. Only colours the
    // person actually changed are kept; opening and closing is a no-op.
    function rememberSessionColor() {
      if (!sessionStart || sameColor(currentEntry(), sessionStart)) return;
      rememberColor();
    }

    renderAll();
    return { load, rememberSessionColor };
  }

  // ---------------------------------------------------------------------------
  // Popup: creation, positioning, open / close
  // ---------------------------------------------------------------------------
  const MARGIN = 8;   // minimum gap to the window edge
  const GAP = 6;      // gap between anchor and popup

  let popup = null;
  let picker = null;
  let currentAnchor = null;
  let currentOnClose = null;

  function isOpen() {
    return !!popup && !popup.hidden;
  }

  function ensurePopup() {
    if (popup) return;
    popup = document.createElement('div');
    popup.className = 'cp-popup';
    popup.hidden = true;
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-label', 'Color picker');
    popup.innerHTML = TEMPLATE;
    document.body.appendChild(popup);
    picker = createPicker(popup);
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function reposition() {
    const width = popup.offsetWidth;
    const height = popup.offsetHeight;
    let left;
    let top;

    if (currentAnchor) {
      const rect = currentAnchor.getBoundingClientRect();
      left = rect.left;
      top = rect.bottom + GAP;
      // Not enough room below: open above the anchor instead
      if (top + height > window.innerHeight - MARGIN) top = rect.top - GAP - height;
    } else {
      left = (window.innerWidth - width) / 2;
      top = (window.innerHeight - height) / 2;
    }

    popup.style.left = `${clamp(left, MARGIN, Math.max(MARGIN, window.innerWidth - width - MARGIN))}px`;
    popup.style.top = `${clamp(top, MARGIN, Math.max(MARGIN, window.innerHeight - height - MARGIN))}px`;
  }

  function onOutsidePointerDown(e) {
    if (popup.contains(e.target)) return;                         // includes the eyedropper overlay
    if (currentAnchor && currentAnchor.contains(e.target)) return; // lets toggle() handle the anchor
    hide(false);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') hide(true);
  }

  function hide(restoreFocus) {
    if (!isOpen()) return;
    picker.rememberSessionColor(); // save the final colour once the session ends
    popup.hidden = true;
    document.removeEventListener('pointerdown', onOutsidePointerDown, true);
    document.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', reposition);
    window.removeEventListener('scroll', reposition, true);

    const anchor = currentAnchor;
    const onClose = currentOnClose;
    currentAnchor = null;
    currentOnClose = null;

    if (restoreFocus && anchor && anchor.focus) anchor.focus();
    if (onClose) onClose();
  }

  function open(options = {}) {
    ensurePopup();
    if (isOpen()) hide(false);

    currentAnchor = options.anchor || null;
    currentOnClose = options.onClose || null;

    popup.hidden = false;                        // must be visible before it is measured
    picker.load(options.color, options.onChange);
    reposition();

    document.addEventListener('pointerdown', onOutsidePointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
  }

  function toggle(options = {}) {
    if (isOpen() && options.anchor && options.anchor === currentAnchor) hide(false);
    else open(options);
  }

  return { open, toggle, close: () => hide(false), isOpen };
})();

export { ColorPickerPopup };
