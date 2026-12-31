// @ts-nocheck
/*
 * Feature: UI-kit Layout section.
 *
 * Replaces the General, Flex and Flex item sectors with one "Layout" card,
 * built from the monochrome UI kit (.cb-* groups, 80px label column, 28px
 * fields, 24px small tabs and viz diagrams):
 *
 *   Layout           preview, display tabs, flex container controls (direction,
 *                    wrap, justify, align items, gap, content) or grid controls
 *                    (presets, column/row tracks, gap, auto flow, auto cols/rows,
 *                    items)
 *   Flex child       grow / shrink / basis / order / align self
 *   Areas            grid-template-areas cell editor (grid display only)
 *   Grid child       column / row start-end, area name, self alignment (grid only)
 *   Position         type tabs, inset cross, z-index, float, clear, isolation
 *   Overflow & flow  visibility and vertical-align (overflow lives in Size)
 *   Advanced         raw inputs for the rarer properties
 *
 * Every control still reads the rule the way the browser would: own longhand,
 * then a shorthand that sets it (flex-flow, place-items, gap, flex, inset...),
 * then the computed style. Editing a longhand splits shorthands so the two
 * never fight. Loaded by installRightPaneFeatures(); see features/api.ts.
 */
(() => {
  const api = window.CuboltProto;
  const shared = window.CuboltShared;
  if (!api || !api.replaceSectors || !shared) return;

  const panel = document.querySelector('.design-panel');
  const { esc, isNumber, splitTokens, createStyleReader, unitField: sharedUnitField } = shared;

  // "safe center" and "first baseline" are one value, not two.
  const alignTokens = (value) => {
    const tokens = splitTokens(value);
    const merged = [];
    for (let i = 0; i < tokens.length; i += 1) {
      if (/^(safe|unsafe|first|last)$/.test(tokens[i]) && tokens[i + 1]) {
        merged.push(`${tokens[i]} ${tokens[i + 1]}`);
        i += 1;
      } else {
        merged.push(tokens[i]);
      }
    }
    return merged;
  };

  /* ------------------------------------------------------------------ *
   * Shorthands: split them, read them, and keep them from fighting
   * ------------------------------------------------------------------ */

  const DIRECTION_VALUES = ['row', 'row-reverse', 'column', 'column-reverse'];
  const WRAP_VALUES = ['nowrap', 'wrap', 'wrap-reverse'];

  const SHORTHANDS = {
    'flex-flow': ['flex-direction', 'flex-wrap'],
    'place-items': ['align-items', 'justify-items'],
    'place-content': ['align-content', 'justify-content'],
    'place-self': ['align-self', 'justify-self'],
    gap: ['row-gap', 'column-gap'],
    flex: ['flex-grow', 'flex-shrink', 'flex-basis'],
    inset: ['top', 'right', 'bottom', 'left'],
    'grid-column': ['grid-column-start', 'grid-column-end'],
    'grid-row': ['grid-row-start', 'grid-row-end'],
  };

  const parseFlex = (value) => {
    const text = String(value).trim().toLowerCase();
    if (text === 'none') return { grow: '0', shrink: '0', basis: 'auto' };
    if (text === 'auto') return { grow: '1', shrink: '1', basis: 'auto' };
    if (text === 'initial') return { grow: '0', shrink: '1', basis: 'auto' };

    const [a, b, c] = splitTokens(text);
    const count = splitTokens(text).length;
    if (count === 1) {
      if (isNumber(a)) return { grow: a, shrink: '1', basis: '0%' };
      if (/^(inherit|unset|revert|revert-layer)$/.test(a)) return null;
      return { grow: '1', shrink: '1', basis: a };
    }
    if (count === 2 && isNumber(a)) {
      return isNumber(b)
        ? { grow: a, shrink: b, basis: '0%' }
        : { grow: a, shrink: '1', basis: b };
    }
    if (count === 3 && isNumber(a) && isNumber(b)) return { grow: a, shrink: b, basis: c };
    return null;
  };

  // Returns { longhand: value } for a shorthand, or null when it cannot be split.
  const expandShorthand = (name, value) => {
    const tokens = splitTokens(value);
    if (!tokens.length) return null;

    if (name === 'flex-flow') {
      const out = {};
      tokens.forEach((token) => {
        if (DIRECTION_VALUES.includes(token)) out['flex-direction'] = token;
        if (WRAP_VALUES.includes(token)) out['flex-wrap'] = token;
      });
      return Object.keys(out).length ? out : null;
    }

    if (name.startsWith('place-')) {
      const [first, second = first] = alignTokens(value);
      const [alignProp, justifyProp] = SHORTHANDS[name];
      return { [alignProp]: first, [justifyProp]: second };
    }

    if (name === 'gap') return { 'row-gap': tokens[0], 'column-gap': tokens[1] ?? tokens[0] };

    if (name === 'flex') {
      const flex = parseFlex(value);
      return flex && { 'flex-grow': flex.grow, 'flex-shrink': flex.shrink, 'flex-basis': flex.basis };
    }

    if (name === 'inset') {
      return {
        top: tokens[0],
        right: tokens[1] ?? tokens[0],
        bottom: tokens[2] ?? tokens[0],
        left: tokens[3] ?? tokens[1] ?? tokens[0],
      };
    }

    if (name === 'grid-column' || name === 'grid-row') {
      const parts = String(value)
        .split('/')
        .map((part) => part.trim());
      return {
        [`${name}-start`]: parts[0] || 'auto',
        [`${name}-end`]: parts[1] || 'auto',
      };
    }

    return null;
  };

  /* ------------------------------------------------------------------ *
   * Reading values: set -> shorthand -> computed
   * ------------------------------------------------------------------ */

  const DEFAULTS = {
    display: 'block',
    position: 'static',
    float: 'none',
    clear: 'none',
    isolation: 'auto',
    visibility: 'visible',
    'vertical-align': 'baseline',
    'flex-direction': 'row',
    'flex-wrap': 'nowrap',
    'justify-content': 'normal',
    'align-items': 'normal',
    'align-content': 'normal',
    'justify-items': 'normal',
    'align-self': 'auto',
    'justify-self': 'auto',
    order: '0',
    'flex-grow': '0',
    'flex-shrink': '1',
    'flex-basis': 'auto',
    'z-index': 'auto',
    'grid-template-columns': 'none',
    'grid-template-rows': 'none',
    'grid-auto-flow': 'row',
    'grid-auto-columns': 'auto',
    'grid-auto-rows': 'auto',
    'grid-template-areas': 'none',
    'grid-column-start': 'auto',
    'grid-column-end': 'auto',
    'grid-row-start': 'auto',
    'grid-row-end': 'auto',
    'grid-area': 'auto',
  };

  const { read, fieldValue, withShorthands } = createStyleReader({
    shorthands: SHORTHANDS,
    expand: expandShorthand,
    defaults: DEFAULTS,
  });

  const ALIGN_PROPS = ['justify-content', 'align-items', 'align-content', 'justify-items', 'align-self', 'justify-self'];

  // Two spellings of the same value compare equal: start == flex-start, etc.
  const canon = (prop, raw) => {
    let value = String(raw ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s*,\s*/g, ', ')
      .replace(/\s+/g, ' ');
    if (!ALIGN_PROPS.includes(prop)) return value;
    if (value === 'start') value = 'flex-start';
    if (value === 'end') value = 'flex-end';
    if (value === 'first baseline') value = 'baseline';
    if (value === 'normal') {
      if (prop === 'align-self' || prop === 'justify-self') return 'auto';
      return prop === 'justify-content' ? 'flex-start' : 'stretch';
    }
    return value;
  };

  /* ------------------------------------------------------------------ *
   * Icons: kit chevron/refresh/x/plus and the 24x16 viz diagrams
   * ------------------------------------------------------------------ */

  const kitIcon = (body, cls = 'lay-icon') =>
    `<svg class="${cls}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  const CHEVRON = kitIcon('<path d="M6 4l4 4-4 4"/>');
  const REFRESH = kitIcon('<path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3"/>');
  const X_ICON = kitIcon('<path d="M4 4l8 8M12 4l-8 8"/>');
  const PLUS = kitIcon('<path d="M8 3v10M3 8h10"/>');
  const BOX_ICON = kitIcon('<path d="M8 2l5.5 3v6L8 14l-5.5-3V5zM2.5 5L8 8l5.5-3M8 8v6"/>');
  const FLEX_ROW_ICON = kitIcon('<path d="M3 3h3v10H3zM10 3h3v10h-3z" fill="currentColor" stroke="none"/>');
  const FLEX_COL_ICON = kitIcon('<path d="M3 3h10v3H3zM3 10h10v3H3z" fill="currentColor" stroke="none"/>');
  const COLUMNS_ICON = kitIcon('<path d="M2.5 3h11v10h-11zM6.2 3v10M9.8 3v10"/>');
  const SPIN_UP = '<svg viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M1.4 5.2 4 2.6l2.6 2.6"/></svg>';
  const SPIN_DOWN = '<svg viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M1.4 2.8 4 5.4l2.6-2.6"/></svg>';

  const viz = (body) =>
    `<svg class="cb-viz" viewBox="0 0 24 16" aria-hidden="true">${body}</svg>`;

  const VIZ = {
    displayBlock:
      '<rect class="f" x="3" y="2.5" width="18" height="3" rx="1"/><rect class="f" x="3" y="6.5" width="18" height="3" rx="1"/><rect class="f" x="3" y="10.5" width="18" height="3" rx="1"/>',
    displayFlex:
      '<rect x="2.5" y="3" width="5" height="10" rx="1"/><rect x="9.5" y="3" width="5" height="10" rx="1"/><rect x="16.5" y="3" width="5" height="10" rx="1"/>',
    displayGrid:
      '<rect x="3" y="2.5" width="8" height="5" rx="1"/><rect x="13" y="2.5" width="8" height="5" rx="1"/><rect x="3" y="9" width="8" height="5" rx="1"/><rect x="13" y="9" width="8" height="5" rx="1"/>',
    displayInline:
      '<rect class="f" x="2" y="6" width="6" height="4" rx="1"/><rect class="f" x="9.5" y="6" width="4" height="4" rx="1"/><rect class="f" x="15" y="6" width="7" height="4" rx="1"/>',
    displayInlineBlock:
      '<rect x="2" y="5" width="9" height="6" rx="1"/><rect class="f" x="13" y="6.5" width="9" height="3" rx="1"/>',
    displayNone:
      '<circle cx="12" cy="8" r="5"/><line x1="8.5" y1="11.5" x2="15.5" y2="4.5"/>',
    displayContents:
      '<rect class="d" x="2" y="2.5" width="20" height="11" rx="2" stroke-dasharray="2 2"/><rect class="f" x="7" y="6" width="3" height="4" rx="1"/><rect class="f" x="14" y="6" width="3" height="4" rx="1"/>',
    dirRow:
      '<rect class="f" x="3" y="2.5" width="5" height="6" rx="1"/><rect class="f" x="9.5" y="2.5" width="5" height="6" rx="1"/><rect class="f" x="16" y="2.5" width="5" height="6" rx="1"/><line x1="3" y1="13.2" x2="21" y2="13.2"/><path d="M19.4 11.7 21 13.2 19.4 14.7"/>',
    dirColumn:
      '<rect class="f" x="2.5" y="2.5" width="15" height="3" rx="1"/><rect class="f" x="2.5" y="6.5" width="15" height="3" rx="1"/><rect class="f" x="2.5" y="10.5" width="15" height="3" rx="1"/><line x1="21.5" y1="2.5" x2="21.5" y2="13.5"/><path d="M20 11.9 21.5 13.5 23 11.9"/>',
    dirRowReverse:
      '<rect class="f" x="3" y="2.5" width="5" height="6" rx="1"/><rect class="f" x="9.5" y="2.5" width="5" height="6" rx="1"/><rect class="f" x="16" y="2.5" width="5" height="6" rx="1"/><line x1="21" y1="13.2" x2="3" y2="13.2"/><path d="M4.6 11.7 3 13.2 4.6 14.7"/>',
    dirColumnReverse:
      '<rect class="f" x="2.5" y="2.5" width="15" height="3" rx="1"/><rect class="f" x="2.5" y="6.5" width="15" height="3" rx="1"/><rect class="f" x="2.5" y="10.5" width="15" height="3" rx="1"/><line x1="21.5" y1="13.5" x2="21.5" y2="2.5"/><path d="M20 4.1 21.5 2.5 23 4.1"/>',
    wrapNowrap:
      '<rect class="f" x="2.5" y="5.5" width="4.5" height="5" rx="1"/><rect class="f" x="9.5" y="5.5" width="4.5" height="5" rx="1"/><rect class="f" x="16.5" y="5.5" width="4.5" height="5" rx="1"/>',
    wrap:
      '<rect class="f" x="2.5" y="3" width="5" height="4" rx="1"/><rect class="f" x="9.5" y="3" width="5" height="4" rx="1"/><rect class="f" x="16.5" y="3" width="5" height="4" rx="1"/><rect class="f" x="2.5" y="9" width="5" height="4" rx="1"/><rect class="f" x="9.5" y="9" width="5" height="4" rx="1"/>',
    wrapReverse:
      '<rect class="f" x="2.5" y="9" width="5" height="4" rx="1"/><rect class="f" x="9.5" y="9" width="5" height="4" rx="1"/><rect class="f" x="16.5" y="9" width="5" height="4" rx="1"/><rect class="f" x="2.5" y="3" width="5" height="4" rx="1"/><rect class="f" x="9.5" y="3" width="5" height="4" rx="1"/>',
    justifyStart:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="3.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="7.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="11.5" y="4.5" width="3" height="7" rx="0.6"/>',
    justifyCenter:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="6.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="10.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="14.5" y="4.5" width="3" height="7" rx="0.6"/>',
    justifyEnd:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="9.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="13.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="17.5" y="4.5" width="3" height="7" rx="0.6"/>',
    justifyBetween:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="3.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="10.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="17.5" y="4.5" width="3" height="7" rx="0.6"/>',
    justifyAround:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="4.3" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="10.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="16.7" y="4.5" width="3" height="7" rx="0.6"/>',
    justifyEvenly:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="10.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="16" y="4.5" width="3" height="7" rx="0.6"/>',
    alignStart:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="5" y="3.5" width="3" height="4" rx="0.6"/><rect class="f" x="10.5" y="3.5" width="3" height="7" rx="0.6"/><rect class="f" x="16" y="3.5" width="3" height="5" rx="0.6"/>',
    alignCenter:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="5" y="6" width="3" height="4" rx="0.6"/><rect class="f" x="10.5" y="4.5" width="3" height="7" rx="0.6"/><rect class="f" x="16" y="5.5" width="3" height="5" rx="0.6"/>',
    alignEnd:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="5" y="8.5" width="3" height="4" rx="0.6"/><rect class="f" x="10.5" y="5.5" width="3" height="7" rx="0.6"/><rect class="f" x="16" y="7.5" width="3" height="5" rx="0.6"/>',
    alignStretch:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="5" y="3.5" width="3" height="9" rx="0.6"/><rect class="f" x="10.5" y="3.5" width="3" height="9" rx="0.6"/><rect class="f" x="16" y="3.5" width="3" height="9" rx="0.6"/>',
    alignBaseline:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="5" y="5.5" width="3" height="4" rx="0.6"/><rect class="f" x="10.5" y="3.5" width="3" height="7" rx="0.6"/><rect class="f" x="16" y="4.5" width="3" height="5" rx="0.6"/><line class="d" x1="3" y1="7" x2="21" y2="7" stroke-dasharray="1.5 1.5"/>',
    grid1:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/>',
    grid2:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><line class="d" x1="12" y1="2" x2="12" y2="14"/>',
    grid3:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><line class="d" x1="8.5" y1="2" x2="8.5" y2="14"/><line class="d" x1="15.5" y1="2" x2="15.5" y2="14"/>',
    grid2x2:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><line class="d" x1="12" y1="2" x2="12" y2="14"/><line class="d" x1="1.5" y1="8" x2="22.5" y2="8"/>',
    grid12:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><line class="d" x1="4" y1="2" x2="4" y2="14"/><line class="d" x1="7" y1="2" x2="7" y2="14"/><line class="d" x1="9.5" y1="2" x2="9.5" y2="14"/><line class="d" x1="12" y1="2" x2="12" y2="14"/><line class="d" x1="14.5" y1="2" x2="14.5" y2="14"/><line class="d" x1="17" y1="2" x2="17" y2="14"/><line class="d" x1="20" y1="2" x2="20" y2="14"/>',
    posStatic:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="4" y="4" width="16" height="2" rx="0.5"/><rect x="4" y="7.5" width="9" height="3.5" rx="1"/><rect x="4" y="12" width="0.1" height="0.1" rx="1"/>',
    posRelative:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="d" x="4" y="4" width="8" height="5" rx="1" stroke-dasharray="1.5 1.5"/><rect class="f" x="9" y="6.5" width="8" height="5" rx="1"/><line class="d" x1="6.5" y1="6" x2="9.5" y2="8.5"/>',
    posAbsolute:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="13" y="4" width="7" height="5" rx="1"/><line class="d" x1="13" y1="6.5" x2="22.5" y2="6.5" stroke-dasharray="1 1.5"/><line class="d" x1="16.5" y1="2" x2="16.5" y2="4"/>',
    posFixed:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="14" y="8" width="7" height="4.5" rx="1"/><path d="M21.5 14.5v-3M21.5 14.5h-3" stroke-width="1.8"/>',
    posSticky:
      '<rect class="fr" x="1.5" y="2" width="21" height="12" rx="2"/><rect class="f" x="5" y="3.5" width="14" height="3" rx="1"/><line class="d" x1="4" y1="9.5" x2="20" y2="9.5" stroke-dasharray="1.5 1.5"/><path d="M12 11l-2 2m2-2l2 2"/>',
    floatNone:
      '<rect class="f" x="3" y="3" width="18" height="2.5" rx="1"/><rect class="f" x="3" y="7" width="18" height="2.5" rx="1"/><rect class="f" x="3" y="11" width="11" height="2.5" rx="1"/>',
    floatLeft:
      '<rect class="f" x="3" y="3" width="7" height="6" rx="1"/><rect class="f" x="12" y="3" width="9" height="2" rx="1"/><rect class="f" x="12" y="6.5" width="9" height="2" rx="1"/><rect class="f" x="3" y="11" width="18" height="2.5" rx="1"/>',
    floatRight:
      '<rect class="f" x="14" y="3" width="7" height="6" rx="1"/><rect class="f" x="3" y="3" width="9" height="2" rx="1"/><rect class="f" x="3" y="6.5" width="9" height="2" rx="1"/><rect class="f" x="3" y="11" width="18" height="2.5" rx="1"/>',
    overflowVisible:
      '<rect class="fr" x="3" y="3" width="13" height="10" rx="1.5"/><rect class="f d" x="9" y="6" width="13" height="4" rx="0.6"/>',
    overflowHidden:
      '<rect class="fr" x="3" y="3" width="18" height="10" rx="1.5"/><rect class="f" x="9" y="6" width="12" height="4" rx="0.6"/><line x1="21" y1="3" x2="21" y2="13" stroke-width="0.1"/>',
    overflowScroll:
      '<rect class="fr" x="3" y="3" width="18" height="10" rx="1.5"/><rect class="f" x="5" y="6" width="9" height="4" rx="0.6"/><line class="d" x1="18" y1="4.5" x2="18" y2="11.5" stroke-width="2.4"/><rect class="f" x="17.2" y="5" width="1.6" height="4" rx="0.8"/>',
    overflowAuto:
      '<rect class="fr" x="3" y="3" width="18" height="10" rx="1.5"/><rect class="f" x="5" y="6" width="9" height="4" rx="0.6"/><rect class="f" x="17.2" y="5" width="1.6" height="3" rx="0.8"/>',
    overflowClip:
      '<path class="fr" d="M5 3h16v10H3V5z"/><rect class="f" x="9" y="6" width="12" height="4" rx="0.6"/>',
  };

  const iconItems = (pairs) => pairs.map(([value, label, body]) => ({ value, label, icon: viz(body) }));

  const DISPLAY_ITEMS = [
    { value: 'block', label: 'Block', icon: viz(VIZ.displayBlock) },
    { value: 'flex', label: 'Flex', icon: viz(VIZ.displayFlex) },
    { value: 'grid', label: 'Grid', icon: viz(VIZ.displayGrid) },
    { value: 'inline', label: 'Inline', icon: viz(VIZ.displayInline) },
    { value: 'inline-block', label: 'Inline block', icon: viz(VIZ.displayInlineBlock) },
    { value: 'none', label: 'None', icon: viz(VIZ.displayNone) },
    { value: 'contents', label: 'Contents', icon: viz(VIZ.displayContents) },
  ];

  const DIRECTION_ITEMS = [
    { value: 'row', label: 'Row', icon: viz(VIZ.dirRow) },
    { value: 'column', label: 'Column', icon: viz(VIZ.dirColumn) },
    { value: 'row-reverse', label: 'Row reverse', icon: viz(VIZ.dirRowReverse) },
    { value: 'column-reverse', label: 'Column reverse', icon: viz(VIZ.dirColumnReverse) },
  ];

  const WRAP_ITEMS = [
    { value: 'nowrap', label: 'No wrap', icon: viz(VIZ.wrapNowrap) },
    { value: 'wrap', label: 'Wrap', icon: viz(VIZ.wrap) },
    { value: 'wrap-reverse', label: 'Wrap reverse', icon: viz(VIZ.wrapReverse) },
  ];

  const JUSTIFY_ITEMS = [
    { value: 'flex-start', label: 'Start', icon: viz(VIZ.justifyStart) },
    { value: 'center', label: 'Center', icon: viz(VIZ.justifyCenter) },
    { value: 'flex-end', label: 'End', icon: viz(VIZ.justifyEnd) },
    { value: 'space-between', label: 'Space between', icon: viz(VIZ.justifyBetween) },
    { value: 'space-around', label: 'Space around', icon: viz(VIZ.justifyAround) },
    { value: 'space-evenly', label: 'Space evenly', icon: viz(VIZ.justifyEvenly) },
  ];

  const ALIGN_ITEMS = [
    { value: 'flex-start', label: 'Start', icon: viz(VIZ.alignStart) },
    { value: 'center', label: 'Center', icon: viz(VIZ.alignCenter) },
    { value: 'flex-end', label: 'End', icon: viz(VIZ.alignEnd) },
    { value: 'stretch', label: 'Stretch', icon: viz(VIZ.alignStretch) },
    { value: 'baseline', label: 'Baseline', icon: viz(VIZ.alignBaseline) },
  ];

  const GRID_ALIGN_ITEMS = [
    { value: 'flex-start', write: 'start', label: 'Start', icon: viz(VIZ.alignStart) },
    { value: 'center', label: 'Center', icon: viz(VIZ.alignCenter) },
    { value: 'flex-end', write: 'end', label: 'End', icon: viz(VIZ.alignEnd) },
    { value: 'stretch', label: 'Stretch', icon: viz(VIZ.alignStretch) },
  ];

  const GRID_PRESETS = [
    { id: '1', label: '1 column', icon: viz(VIZ.grid1), columns: '1fr' },
    { id: '2', label: '2 columns', icon: viz(VIZ.grid2), columns: 'repeat(2, 1fr)' },
    { id: '3', label: '3 columns', icon: viz(VIZ.grid3), columns: 'repeat(3, 1fr)' },
    { id: '2x2', label: '2 × 2', icon: viz(VIZ.grid2x2), columns: 'repeat(2, 1fr)', rows: 'repeat(2, 1fr)' },
    { id: '12', label: '12 columns', icon: viz(VIZ.grid12), columns: 'repeat(12, 1fr)' },
  ];

  const POSITION_ITEMS = iconItems([
    ['static', 'Static', VIZ.posStatic],
    ['relative', 'Relative', VIZ.posRelative],
    ['absolute', 'Absolute', VIZ.posAbsolute],
    ['fixed', 'Fixed', VIZ.posFixed],
    ['sticky', 'Sticky', VIZ.posSticky],
  ]);

  const FLOAT_ITEMS = iconItems([
    ['none', 'None', VIZ.floatNone],
    ['left', 'Left', VIZ.floatLeft],
    ['right', 'Right', VIZ.floatRight],
  ]);

  const OVERFLOW_ITEMS = iconItems([
    ['visible', 'Visible', VIZ.overflowVisible],
    ['hidden', 'Hidden', VIZ.overflowHidden],
    ['scroll', 'Scroll', VIZ.overflowScroll],
    ['auto', 'Auto', VIZ.overflowAuto],
    ['clip', 'Clip', VIZ.overflowClip],
  ]);

  const CLEAR_VALUES = ['none', 'left', 'right', 'both'];
  const ISOLATION_VALUES = ['auto', 'isolate'];
  const VISIBILITY_VALUES = ['visible', 'hidden', 'collapse'];
  const VERTICAL_ALIGN_VALUES = ['baseline', 'top', 'middle', 'bottom', 'text-top', 'text-bottom', 'sub', 'super'];
  const POSITION_VALUES = ['static', 'relative', 'absolute', 'fixed', 'sticky'];
  const CONTENT_VALUES = ['normal', 'start', 'center', 'end', 'space-between', 'stretch'];

  // Rarer properties: a raw input each, covering everything the controls skip.
  const ADVANCED_PROPS = [
    ['display', 'grid'],
    ['flex-flow', 'row wrap'],
    ['flex', '1 1 0%'],
    ['gap', '10px 20px'],
    ['inset', '0 auto'],
    ['inset-block', '1rem auto'],
    ['inset-inline', 'auto 2rem'],
    ['place-items', 'center stretch'],
    ['place-content', 'center space-between'],
    ['place-self', 'center end'],
    ['justify-items', 'center'],
    ['justify-self', 'center'],
    ['grid-auto-flow', 'row dense'],
    ['grid-auto-rows', 'minmax(100px, auto)'],
    ['grid-auto-columns', '1fr'],
    ['grid-template-areas', '"a b" "c d"'],
    ['contain', 'layout paint'],
    ['content-visibility', 'auto'],
    ['will-change', 'transform'],
    ['writing-mode', 'vertical-rl'],
    ['direction', 'rtl'],
  ];

  /* ------------------------------------------------------------------ *
   * Property groups (for resets)
   * ------------------------------------------------------------------ */

  const CONTAINER_PROPS = [
    'display',
    'flex-direction',
    'flex-wrap',
    'justify-content',
    'align-items',
    'align-content',
    'row-gap',
    'column-gap',
    'gap',
    'grid-template-columns',
    'grid-template-rows',
    'grid-auto-flow',
    'grid-auto-columns',
    'grid-auto-rows',
    'grid-template-areas',
    'justify-items',
  ];
  const CHILD_PROPS = ['flex-grow', 'flex-shrink', 'flex-basis', 'order', 'align-self', 'flex'];
  const GRID_CHILD_PROPS = [
    'grid-column',
    'grid-column-start',
    'grid-column-end',
    'grid-row',
    'grid-row-start',
    'grid-row-end',
    'grid-area',
    'justify-self',
    'align-self',
  ];
  const POSITION_PROPS = [
    'position',
    'top',
    'right',
    'bottom',
    'left',
    'inset',
    'z-index',
    'float',
    'clear',
    'isolation',
  ];
  const FLOW_PROPS = ['visibility', 'vertical-align'];
  const ADVANCED_PROPS_LIST = ADVANCED_PROPS.map(([prop]) => prop);
  const ALL_LAYOUT_PROPS = [
    ...new Set([
      ...CONTAINER_PROPS,
      ...CHILD_PROPS,
      ...GRID_CHILD_PROPS,
      ...POSITION_PROPS,
      ...FLOW_PROPS,
      ...ADVANCED_PROPS_LIST,
    ]),
  ];

  /* ------------------------------------------------------------------ *
   * View state (survives re-renders)
   * ------------------------------------------------------------------ */

  const openGroups = new Set(['layout']);
  let areaFocus = null;

  /* ------------------------------------------------------------------ *
   * Small markup helpers
   * ------------------------------------------------------------------ */

  const unitField = (prop, units, placeholder = '0') =>
    sharedUnitField(prop, units, { placeholder, shown: fieldValue(prop) });

  // A number field with the kit stepper but no unit select.
  const stepOnlyField = (prop, { placeholder = '0', shown = fieldValue(prop), inputmode = 'decimal' } = {}) =>
    `<div class="gjs-field cubolt-field">
      <input data-style-input="${esc(prop)}" value="${esc(shown)}" placeholder="${esc(
        placeholder,
      )}" inputmode="${esc(inputmode)}" spellcheck="false" aria-label="${esc(prop)}" />
      <span class="cubolt-field__spin" aria-hidden="true">
        <button type="button" tabindex="-1" data-step-prop="${esc(prop)}" data-step="1" data-min="-9999" data-max="9999" title="Increase">${SPIN_UP}</button>
        <button type="button" tabindex="-1" data-step-prop="${esc(prop)}" data-step="-1" data-min="-9999" data-max="9999" title="Decrease">${SPIN_DOWN}</button>
      </span>
    </div>`;

  const selectField = (prop, values) => {
    const state = read(prop);
    const items = values.includes(state.value) ? values : [state.value, ...values].filter(Boolean);
    const options = items
      .map(
        (item) =>
          `<option value="${esc(item)}"${item === state.value ? ' selected' : ''}>${esc(item)}</option>`,
      )
      .join('');
    return `<select class="cb-select" data-style-input="${esc(
      prop,
    )}" aria-label="${esc(prop)}">${options}</select>`;
  };

  const tabIcon = (item, active) =>
    `<button type="button" role="tab" class="cb-tab cb-tab--viz${active ? ' is-active' : ''}" data-lay-set="${esc(
      item.prop || '',
    )}" data-value="${esc(item.value)}" data-write="${esc(item.write || item.value)}"${
      item.pair ? ` data-lay-pair="${esc(item.pair)}"` : ''
    } title="${esc(item.label)}" aria-label="${esc(item.label)}" aria-selected="${active}">${item.icon}</button>`;

  const vizTabs = (items, { prop, pair = '' } = {}) => {
    const state = prop && !pair ? read(prop) : null;
    const buttons = items
      .map((item) => {
        let active;
        if (pair) {
          const props = pair.split(',');
          active = props.every((name) => canon(name, read(name).value) === canon(name, item.write || item.value));
        } else {
          active = canon(prop, state.value) === canon(prop, item.write || item.value);
        }
        return tabIcon({ ...item, prop, pair }, active);
      })
      .join('');
    return `<div class="cb-tabs cb-tabs--fill" role="tablist">${buttons}</div>`;
  };

  const textTabs = (items, { prop, pair = '' } = {}) => {
    const buttons = items
      .map((item) => {
        let active;
        if (pair) {
          const props = pair.split(',');
          active = props.every((name) => canon(name, read(name).value) === canon(name, item.value));
        } else {
          active = canon(prop, read(prop).value) === canon(prop, item.value);
        }
        return `<button type="button" role="tab" class="cb-tab cb-tab--sm${active ? ' is-active' : ''}" data-lay-set="${esc(
          prop,
        )}" data-value="${esc(item.value)}"${pair ? ` data-lay-pair="${esc(pair)}"` : ''} aria-selected="${active}">${esc(
          item.label,
        )}</button>`;
      })
      .join('');
    return `<div class="cb-tabs cb-tabs--fill" role="tablist">${buttons}</div>`;
  };

  const row = (label, props, control, { stack = false, top = false, active = null } = {}) => {
    const covered = withShorthands(props);
    const isSet = active === null ? covered.some((prop) => api.hasValue(prop)) : active;
    return `<div class="cb-row${stack ? ' cb-row--stack' : ''}${top ? ' cb-row--top' : ''}${
      isSet ? ' is-set' : ''
    }" data-prop-row="${esc(covered.join(','))}">
      <span class="cb-label">${esc(label)}</span>
      <div class="cb-stack">${control}</div>
    </div>`;
  };

  const group = (id, title, body, resetProps) => {
    const open = openGroups.has(id);
    return `<section class="cb-group lay-group${open ? ' is-open' : ''}">
      <div class="cb-group__head">
        <button type="button" class="cb-group__toggle" data-lay-group="${id}" aria-expanded="${open}">
          ${CHEVRON}${esc(title)}
        </button>
        <div class="cb-group__tools">
          <button type="button" class="cb-iconbtn" data-lay-reset="${esc(resetProps.join(','))}" title="Reset ${esc(
            title,
          )}" aria-label="Reset ${esc(title)}">${REFRESH}</button>
        </div>
      </div>
      <div class="cb-group__body">${body}</div>
    </section>`;
  };

  const selectOptions = (values, labels = null) =>
    values
      .map(
        (value, index) =>
          `<option value="${esc(value)}">${esc(labels ? labels[index] : value)}</option>`,
      )
      .join('');

  /* ------------------------------------------------------------------ *
   * Preview
   * ------------------------------------------------------------------ */

  const FLEX_DIRECTIONS = new Set(['row', 'row-reverse', 'column', 'column-reverse']);
  const FLEX_WRAPS = new Set(['nowrap', 'wrap', 'wrap-reverse']);
  const JUSTIFY_VALUES = new Set(['flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly', 'stretch']);
  const ALIGN_VALUES = new Set(['stretch', 'flex-start', 'flex-end', 'center', 'baseline']);
  const ALIGN_CONTENT_VALUES = new Set(['stretch', 'flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly']);

  const parseTracks = (value) => {
    const tokens = splitTokens(value);
    const out = [];
    tokens.forEach((token) => {
      const repeat = token.match(/^repeat\(\s*(\d+)\s*,\s*([\s\S]+)\)$/);
      if (repeat) {
        const count = Math.min(Number(repeat[1]), 12);
        for (let i = 0; i < count; i += 1) out.push(repeat[2].trim());
      } else if (token && token !== 'none') {
        out.push(token);
      }
    });
    return out;
  };

  const gridCounts = () => {
    const cols = parseTracks(api.hasValue('grid-template-columns') ? api.getValue('grid-template-columns', '') : '').length;
    const rows = parseTracks(api.hasValue('grid-template-rows') ? api.getValue('grid-template-rows', '') : '').length;
    return { cols, rows };
  };

  const keyword = (raw, fallback) => String(raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ') || fallback;

  const alignKeyword = (raw, fallback) => {
    let value = keyword(raw, fallback).replace(/^(safe|unsafe) /, '');
    if (value === 'normal') value = fallback;
    if (value === 'start' || value === 'left') value = 'flex-start';
    if (value === 'end' || value === 'right') value = 'flex-end';
    if (value === 'first baseline' || value === 'last baseline') value = 'baseline';
    return value;
  };

  // A short, visual gap for the preview stage (the real value stays in the field).
  // Null means the value is not a plain length (e.g. `normal`), so the preview
  // falls back to its sample spacing.
  const gapPx = (prop) => {
    const raw = String(read(prop).value ?? '').trim();
    if (!raw || raw === 'normal') return null;
    const match = raw.match(/^(-?(?:\d+\.?\d*|\.\d+))\s*(px|%|em|rem|vw|vh)?$/i);
    if (!match) return null;
    const number = Number.parseFloat(match[1]);
    if (!Number.isFinite(number)) return null;
    const value = Math.max(0, number);
    const unit = (match[2] || 'px').toLowerCase();
    const scale = { px: 1, '%': 1.2, em: 8, rem: 8, vw: 2, vh: 2 }[unit] ?? 1;
    return Math.round(Math.min(12, value * scale));
  };

  const flexPreview = () => {
    const directionRaw = keyword(read('flex-direction').value, 'row');
    const direction = FLEX_DIRECTIONS.has(directionRaw) ? directionRaw : 'row';
    const column = direction.startsWith('column');
    const wrapRaw = keyword(read('flex-wrap').value, 'nowrap');
    const wrap = FLEX_WRAPS.has(wrapRaw) ? wrapRaw : 'nowrap';
    const wraps = wrap !== 'nowrap';
    let justify = alignKeyword(read('justify-content').value, 'flex-start');
    if (!JUSTIFY_VALUES.has(justify) || justify === 'stretch') justify = 'flex-start';
    let align = alignKeyword(read('align-items').value, 'stretch');
    if (!ALIGN_VALUES.has(align)) align = 'stretch';
    const alignContent = alignKeyword(read('align-content').value, 'stretch');
    const rowGap = gapPx('row-gap');
    const columnGap = gapPx('column-gap');
    const style = [
      `flex-direction:${direction}`,
      `flex-wrap:${wrap}`,
      `justify-content:${justify}`,
      `align-items:${align}`,
      `align-content:${ALIGN_CONTENT_VALUES.has(alignContent) ? alignContent : 'stretch'}`,
      `row-gap:${rowGap ?? 8}px`,
      `column-gap:${columnGap ?? 8}px`,
    ].join(';');
    const count = column ? 4 : 5;
    const cells = Array.from({ length: count }, () => '<i></i>').join('');
    return `<div class="cb-prev"><div class="cb-flexprev${column ? ' is-col' : ''}${
      wraps ? ' is-wrap' : ''
    } is-align-${align}" data-lay-prev="flex" style="${style}">${cells}</div></div>`;
  };

  const isGridDisplay = (display) => /^(inline-)?grid$/.test(display);
  const isFlexDisplay = (display) => /^(inline-)?flex$/.test(display);

  const gridPreview = () => {
    const { cols: explicitCols, rows: explicitRows } = gridCounts();
    const c = Math.max(1, Math.min(explicitCols || 2, 6));
    const r = Math.max(1, Math.min(explicitRows || 2, 4));
    const rowGap = gapPx('row-gap') ?? 4;
    const columnGap = gapPx('column-gap') ?? 4;
    const style = `grid-template-columns:repeat(${c},minmax(0,1fr));grid-template-rows:repeat(${r},minmax(0,1fr));gap:${rowGap}px ${columnGap}px`;
    const cells = Array.from(
      { length: Math.min(c * r, 24) },
      (_, index) => `<i${index === 0 ? ' class="is-on"' : ''}></i>`,
    ).join('');
    return `<div class="cb-gridprev" data-lay-prev="grid" style="${style}">${cells}</div>`;
  };

  const blockPreview = (display) => {
    const inline = display === 'inline' || display === 'inline-block';
    const hidden = display === 'none';
    const contents = display === 'contents';
    const classes = [
      'cb-blockprev',
      inline ? (display === 'inline' ? 'is-inline' : 'is-inline-block') : '',
      hidden ? 'is-none' : '',
      contents ? 'is-contents' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return `<div class="cb-prev"><div class="${classes}" data-lay-prev="block"><i></i><i></i><i></i></div></div>`;
  };

  const previewBlock = () => {
    const display = keyword(read('display').value, 'block');
    if (isGridDisplay(display)) return gridPreview();
    if (isFlexDisplay(display)) return flexPreview();
    return blockPreview(display);
  };

  const syncPreview = () => {
    const slot = panel?.querySelector('[data-lay-prev-slot]');
    if (!slot) return;
    const markup = previewBlock();
    if (slot.__layPrev === markup) return;
    slot.__layPrev = markup;
    slot.innerHTML = markup;
  };

  /* ------------------------------------------------------------------ *
   * Display + flex container
   * ------------------------------------------------------------------ */

  const displayBlock = () => {
    const state = read('display');
    const current = canon('display', state.value);
    const matched = DISPLAY_ITEMS.some((item) => item.value === current);
    const buttons = vizTabs(DISPLAY_ITEMS, { prop: 'display' });
    const chip = !matched && state.value
      ? `<button type="button" class="lay-custom" data-lay-clear="display" title="Custom value. Click to clear."><span>${esc(
          state.value,
        )}</span><span aria-hidden="true">&times;</span></button>`
      : '';
    return row('Display', ['display'], buttons + chip, { stack: true });
  };

  const GAP_UNITS = ['px', '%', 'em', 'rem', 'vw', 'vh'];

  // Stored values look like "24px": show the number in the field and the unit
  // in the adjoining select instead of repeating both next to each other.
  const splitGapValue = (raw) => {
    const text = String(raw ?? '').trim();
    const match = text.match(/^(-?(?:\d+\.?\d*|\.\d+))([a-z%]+)$/i);
    if (match && GAP_UNITS.includes(match[2].toLowerCase())) {
      return { number: match[1], unit: match[2].toLowerCase() };
    }
    return { number: text, unit: 'px' };
  };

  const gapField = (prop, icon, label, raw) => {
    const { number, unit } = splitGapValue(raw);
    const options = GAP_UNITS.map(
      (item) => `<option value="${item}"${item === unit ? ' selected' : ''}>${item}</option>`,
    ).join('');
    return `<div class="gjs-field cubolt-field lay-gap-field">
      <span class="lay-affix lay-affix--pre" title="${esc(label)}">${icon}</span>
      <input data-style-input="${esc(prop)}" value="${esc(number)}" placeholder="0" inputmode="decimal" spellcheck="false" aria-label="${esc(
        prop,
      )}" />
      <select class="cubolt-field__unit" data-unit-for="${esc(prop)}" aria-label="${esc(prop)} unit">${options}</select>
    </div>`;
  };

  const gapRow = () => {
    const rowGap = fieldValue('row-gap');
    const columnGap = fieldValue('column-gap');
    return row(
      'Gap',
      ['row-gap', 'column-gap'],
      `<div class="cb-cols-2">
        ${gapField('column-gap', FLEX_ROW_ICON, 'Column gap', columnGap)}
        ${gapField('row-gap', FLEX_COL_ICON, 'Row gap', rowGap)}
      </div>`,
      { active: withShorthands(['row-gap', 'column-gap']).some((prop) => api.hasValue(prop)) },
    );
  };

  const flexRows = () =>
    [
      row('Direction', ['flex-direction'], vizTabs(DIRECTION_ITEMS, { prop: 'flex-direction' }), { stack: true }),
      row('Wrap', ['flex-wrap'], vizTabs(WRAP_ITEMS, { prop: 'flex-wrap' }), { stack: true }),
      row('Justify', ['justify-content'], vizTabs(JUSTIFY_ITEMS, { prop: 'justify-content' }), { stack: true }),
      row('Align items', ['align-items'], vizTabs(ALIGN_ITEMS, { prop: 'align-items' }), { stack: true }),
      gapRow(),
      row(
        'Content',
        ['align-content'],
        selectField('align-content', CONTENT_VALUES),
        { active: api.hasValue('align-content') },
      ),
    ].join('');

  /* ------------------------------------------------------------------ *
   * Grid container
   * ------------------------------------------------------------------ */

  const trackRow = (type) => {
    const prop = `grid-template-${type}`;
    const tracks = parseTracks(api.hasValue(prop) ? api.getValue(prop, '') : '');
    const chips = tracks
      .map(
        (track, index) =>
          `<span class="cb-track"><input class="lay-track__input" data-lay-track="${type}" data-index="${index}" value="${esc(
            track,
          )}" style="width:${Math.max(2, String(track).length)}ch" spellcheck="false" aria-label="${
            type === 'columns' ? 'Column' : 'Row'
          } track ${index + 1}" /><button type="button" class="cb-iconbtn" data-lay-track-remove="${type}" data-index="${index}" title="Remove" aria-label="Remove">${X_ICON}</button></span>`,
      )
      .join('');
    const addLabel = type === 'columns' ? 'Add column' : 'Add row';
    return row(
      type === 'columns' ? 'Columns' : 'Rows',
      [prop],
      `<div class="cb-tracks">${chips}<button type="button" class="cb-track cb-track--add" data-lay-track-add="${type}" title="${addLabel}" aria-label="${addLabel}">${PLUS}</button></div>`,
      { top: true },
    );
  };

  const activeGridPreset = () => {
    const { cols, rows } = gridCounts();
    if (cols === 0 && rows === 0) return '2x2';
    if (cols === 2 && rows === 2) return '2x2';
    if (cols === 1) return '1';
    if (cols === 2) return '2';
    if (cols === 3) return '3';
    if (cols === 12) return '12';
    return '';
  };

  const gridRows = () => {
    const preset = activeGridPreset();
    const presets = GRID_PRESETS.map((item) => {
      const active = item.id === preset;
      const label = item.label;
      return `<button type="button" role="tab" class="cb-tab cb-tab--viz${active ? ' is-active' : ''}" data-lay-grid-preset="${
        item.id
      }" title="${esc(label)}" aria-label="${esc(label)}" aria-selected="${active}">${item.icon}</button>`;
    }).join('');

    const flow = read('grid-auto-flow').value.trim().toLowerCase();
    const flowItems = [
      { value: 'row', label: 'Row', active: !flow.includes('column') && !flow.includes('dense') },
      { value: 'column', label: 'Column', active: flow.includes('column') && !flow.includes('dense') },
      { value: 'dense', label: 'Dense', active: flow.includes('dense') },
    ]
      .map(
        (item) =>
          `<button type="button" role="tab" class="cb-tab cb-tab--sm${item.active ? ' is-active' : ''}" data-lay-set="grid-auto-flow" data-value="${item.value}" aria-selected="${item.active}">${item.label}</button>`,
      )
      .join('');

    const itemsActive = GRID_ALIGN_ITEMS.find((item) => {
      const want = canon('align-items', item.write || item.value);
      return (
        canon('align-items', read('align-items').value) === want &&
        canon('justify-items', read('justify-items').value) === want
      );
    });
    const itemButtons = GRID_ALIGN_ITEMS.map((item) => {
      const active = itemsActive === item;
      return `<button type="button" role="tab" class="cb-tab cb-tab--viz${active ? ' is-active' : ''}" data-lay-set="align-items" data-write="${esc(
        item.write || item.value,
      )}" data-lay-pair="align-items,justify-items" title="${esc(item.label)}" aria-label="${esc(
        item.label,
      )}" aria-selected="${active}">${item.icon}</button>`;
    }).join('');

    return [
      `<div class="cb-row cb-row--stack"><span class="cb-label">Presets</span><div class="cb-stack"><div class="cb-tabs cb-tabs--fill" role="tablist">${presets}</div></div></div>`,
      trackRow('columns'),
      trackRow('rows'),
      gapRow(),
      `<div class="cb-row"><span class="cb-label">Auto flow</span><div class="cb-stack"><div class="cb-tabs cb-tabs--fill" role="tablist">${flowItems}</div></div></div>`,
      row(
        'Auto cols',
        ['grid-auto-columns'],
        `<div class="gjs-field cubolt-field"><input class="lay-mono" data-style-input="grid-auto-columns" value="${esc(
          fieldValue('grid-auto-columns'),
        )}" placeholder="auto" spellcheck="false" aria-label="grid-auto-columns" /></div>`,
      ),
      row(
        'Auto rows',
        ['grid-auto-rows'],
        `<div class="gjs-field cubolt-field"><input class="lay-mono" data-style-input="grid-auto-rows" value="${esc(
          fieldValue('grid-auto-rows'),
        )}" placeholder="minmax(80px, auto)" spellcheck="false" aria-label="grid-auto-rows" /></div>`,
      ),
      row(
        'Items',
        ['align-items', 'justify-items'],
        `<div class="cb-tabs cb-tabs--fill" role="tablist">${itemButtons}</div>`,
        { stack: true },
      ),
    ].join('');
  };

  /* ------------------------------------------------------------------ *
   * Flex child
   * ------------------------------------------------------------------ */

  const childBody = () =>
    [
      row(
        'Grow',
        ['flex-grow'],
        stepOnlyField('flex-grow', { placeholder: '0', shown: fieldValue('flex-grow') }),
      ),
      row(
        'Shrink',
        ['flex-shrink'],
        stepOnlyField('flex-shrink', { placeholder: '1', shown: fieldValue('flex-shrink') }),
      ),
      row(
        'Basis',
        ['flex-basis'],
        unitField('flex-basis', ['px', '%', 'em', 'rem', 'vw', 'vh', 'auto'], 'auto'),
      ),
      row(
        'Order',
        ['order'],
        stepOnlyField('order', { placeholder: '0', shown: fieldValue('order'), inputmode: 'numeric' }),
      ),
      row('Align self', ['align-self'], vizTabs(ALIGN_ITEMS, { prop: 'align-self' }), { stack: true }),
    ].join('');

  /* ------------------------------------------------------------------ *
   * Grid areas + grid child
   * ------------------------------------------------------------------ */

  const parseAreas = (value) => {
    const rows = [];
    const re = /["']([^"']*)["']/g;
    let match;
    while ((match = re.exec(String(value || '')))) {
      rows.push(
        match[1]
          .trim()
          .split(/\s+/)
          .filter(Boolean),
      );
    }
    return rows;
  };

  const areaGrid = () => {
    let rows = parseAreas(api.getValue('grid-template-areas', ''));
    if (!rows.length) rows = [['', '', ''], ['', '', '']];
    const cols = Math.min(6, Math.max(3, ...rows.map((row) => row.length)));
    rows = rows.slice(0, 6).map((row) => {
      const next = row.slice(0, cols);
      while (next.length < cols) next.push('');
      return next;
    });
    return rows;
  };

  const writeAreas = (rows) => {
    const text = rows
      .filter((row) => row.some((cell) => cell))
      .map((row) => `"${row.map((cell) => cell || '.').join(' ')}"`)
      .join(' ');
    api.setStyle('grid-template-areas', text);
  };

  const areasBody = () => {
    const rows = areaGrid();
    const inputs = rows
      .flatMap((row, r) =>
        row.map((cell, c) => {
          const dot = cell === '.' ? '' : cell;
          return `<input class="${dot ? '' : 'is-empty'}" data-lay-area data-row="${r}" data-col="${c}" value="${esc(
            dot,
          )}" placeholder="." aria-label="Area row ${r + 1} column ${c + 1}" spellcheck="false" />`;
        }),
      )
      .join('');
    return `<div class="cb-areas" style="grid-template-columns:repeat(${rows[0].length},minmax(0,1fr))">${inputs}</div>
      <div class="cb-inline">
        <button type="button" class="cb-btn cb-btn--sm" data-lay-areas="row">${PLUS}Row</button>
        <button type="button" class="cb-btn cb-btn--sm" data-lay-areas="column">${PLUS}Column</button>
        <button type="button" class="cb-btn cb-btn--sm" data-lay-areas="merge">${COLUMNS_ICON}Merge</button>
      </div>
      <p class="cb-hint">Name cells, then set a child's <code>grid-area</code> to the same name.</p>`;
  };

  const gridLineField = (label, prop, icon) => `
    <div class="cb-row">
      <span class="cb-label">${esc(label)}</span>
      <div class="cb-stack">
        <div class="cb-cols-2">
          <div class="gjs-field cubolt-field lay-affix-field">
            <span class="lay-affix lay-affix--pre">${icon}</span>
            <input data-style-input="${esc(prop)}-start" value="${esc(fieldValue(`${prop}-start`))}" placeholder="auto" inputmode="decimal" spellcheck="false" aria-label="${esc(
              prop,
            )}-start" />
          </div>
          <div class="gjs-field cubolt-field">
            <input data-style-input="${esc(prop)}-end" value="${esc(fieldValue(`${prop}-end`))}" placeholder="auto" inputmode="decimal" spellcheck="false" aria-label="${esc(
              prop,
            )}-end" />
          </div>
        </div>
      </div>
    </div>`;

  const gridSelf = () => {
    const activeItem = GRID_ALIGN_ITEMS.find((item) => {
      const want = canon('align-self', item.write || item.value);
      return (
        canon('align-self', read('align-self').value) === want &&
        canon('justify-self', read('justify-self').value) === want
      );
    });
    const buttons = GRID_ALIGN_ITEMS.map((item) => {
      const active = activeItem === item;
      return `<button type="button" role="tab" class="cb-tab cb-tab--viz${active ? ' is-active' : ''}" data-lay-set="align-self" data-write="${esc(
        item.write || item.value,
      )}" data-lay-pair="align-self,justify-self" title="${esc(item.label)}" aria-label="${esc(
        item.label,
      )}" aria-selected="${active}">${item.icon}</button>`;
    }).join('');
    return row(
      'Self',
      ['align-self', 'justify-self'],
      `<div class="cb-tabs cb-tabs--fill" role="tablist">${buttons}</div>`,
      { stack: true },
    );
  };

  const gridChildBody = () =>
    [
      gridLineField('Column', 'grid-column', FLEX_ROW_ICON),
      gridLineField('Row', 'grid-row', FLEX_COL_ICON),
      row(
        'Area',
        ['grid-area'],
        `<div class="gjs-field cubolt-field"><input class="lay-mono" data-style-input="grid-area" value="${esc(
          fieldValue('grid-area'),
        )}" placeholder="auto" spellcheck="false" aria-label="grid-area" /></div>`,
      ),
      gridSelf(),
    ].join('');

  /* ------------------------------------------------------------------ *
   * Position
   * ------------------------------------------------------------------ */

  const POSITION_UNITS = ['px', '%', 'em', 'rem', 'vw', 'vh', 'auto'];

  const positionBody = () =>
    [
      `<div class="cb-prev"><div class="cb-posprev"><i></i></div></div>`,
      row('Type', ['position'], vizTabs(POSITION_ITEMS, { prop: 'position' }), { stack: true }),
      `<div class="cb-cross">
        <div class="t">${unitField('top', POSITION_UNITS, 'auto')}</div>
        <div class="l">${unitField('left', POSITION_UNITS, 'auto')}</div>
        <div class="cb-cross__c">${BOX_ICON}</div>
        <div class="r">${unitField('right', POSITION_UNITS, 'auto')}</div>
        <div class="b">${unitField('bottom', POSITION_UNITS, 'auto')}</div>
      </div>`,
      row(
        'Z-index',
        ['z-index'],
        stepOnlyField('z-index', {
          placeholder: 'auto',
          shown: api.getValue('z-index', ''),
          inputmode: 'numeric',
        }),
      ),
      row('Float', ['float'], vizTabs(FLOAT_ITEMS, { prop: 'float' }), { stack: true }),
      row(
        'Clear',
        ['clear'],
        selectField('clear', CLEAR_VALUES),
        { active: api.hasValue('clear') },
      ),
      row(
        'Isolation',
        ['isolation'],
        textTabs(
          ISOLATION_VALUES.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) })),
          { prop: 'isolation' },
        ),
        { active: api.hasValue('isolation') },
      ),
    ].join('');

  /* ------------------------------------------------------------------ *
   * Flow + advanced
   * ------------------------------------------------------------------ */

  const flowBody = () =>
    [
      row(
        'Visibility',
        ['visibility'],
        textTabs(
          VISIBILITY_VALUES.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) })),
          { prop: 'visibility' },
        ),
        { stack: true },
      ),
      row(
        'V-align',
        ['vertical-align'],
        selectField('vertical-align', VERTICAL_ALIGN_VALUES),
        { active: api.hasValue('vertical-align') },
      ),
    ].join('');

  const advancedBody = () =>
    `<div class="lay-adv">${ADVANCED_PROPS.map(
      ([prop, placeholder]) => `<div class="cb-row">
        <span class="cb-label" title="${esc(prop)}">${esc(prop)}</span>
        <div class="cb-stack">
          <div class="gjs-field cubolt-field"><input data-style-input="${esc(prop)}" value="${esc(
            api.getValue(prop, ''),
          )}" placeholder="${esc(placeholder)}" spellcheck="false" aria-label="${esc(prop)}" /></div>
        </div>
      </div>`,
    ).join('')}</div>`;

  /* ------------------------------------------------------------------ *
   * Sector
   * ------------------------------------------------------------------ */

  const renderLayout = () => {
    const open = openGroups.has('layout');
    const display = read('display').value;
    const isGrid = isGridDisplay(display);
    const isFlex = isFlexDisplay(display);

    const main = [
      `<div class="lay-prev-slot" data-lay-prev-slot>${previewBlock()}</div>`,
      displayBlock(),
      isFlex ? flexRows() : isGrid ? gridRows() : '',
      isGrid ? '' : '',
    ]
      .filter(Boolean)
      .join('');

    return `<div class="cubolt-layout lay">
      <section class="cb-group lay-group lay-group--root${open ? ' is-open' : ''}">
        <div class="cb-group__head">
          <button type="button" class="cb-group__toggle" data-lay-group="layout" aria-expanded="${open}">
            ${CHEVRON}Layout
          </button>
          <div class="cb-group__tools">
            <button type="button" class="cb-iconbtn" data-lay-reset="${esc(ALL_LAYOUT_PROPS.join(','))}" title="Reset Layout" aria-label="Reset Layout">${REFRESH}</button>
          </div>
        </div>
        <div class="cb-group__body">
          <div class="lay-main">${main}</div>
          <div class="lay-subs">
            ${group('child', 'Flex child', childBody(), CHILD_PROPS)}
            ${isGrid ? group('areas', 'Areas', areasBody(), ['grid-template-areas']) : ''}
            ${isGrid ? group('grid-child', 'Grid child', gridChildBody(), GRID_CHILD_PROPS) : ''}
            ${group('position', 'Position', positionBody(), POSITION_PROPS)}
            ${group('flow', 'Overflow & flow', flowBody(), FLOW_PROPS)}
            ${group('advanced', 'Advanced', advancedBody(), ADVANCED_PROPS_LIST)}
          </div>
        </div>
      </section>
    </div>`;
  };

  api.replaceSectors(['layout', 'general', 'flex', 'flex-item'], {
    id: 'layout',
    label: 'Layout',
    render: renderLayout,
  });

  /* ------------------------------------------------------------------ *
   * Events (delegated on the persistent panel)
   * ------------------------------------------------------------------ */

  const clearProps = (props) => props.forEach((prop) => api.setStyle(prop, ''));

  const setOrToggle = (prop, value) => {
    const current = read(prop);
    const same =
      current.source !== 'computed' && canon(prop, current.value) === canon(prop, value);
    if (prop === 'grid-auto-flow') {
      const active = canonicalFlow(current.value) === canonicalFlow(value);
      api.setStyle(prop, active ? '' : value);
      return;
    }
    api.setStyle(prop, same ? '' : value);
  };

  const canonicalFlow = (value) => {
    const text = String(value || 'row').trim().toLowerCase();
    if (text.includes('dense')) return 'dense';
    if (text.includes('column')) return 'column';
    return 'row';
  };

  const writeTracks = (type, tracks) => {
    const prop = `grid-template-${type}`;
    const clean = tracks.map((item) => item.trim()).filter(Boolean);
    api.setStyle(prop, clean.length ? clean.join(' ') : '');
  };

  const addTrack = (type) => {
    const prop = `grid-template-${type}`;
    const existing = parseTracks(api.hasValue(prop) ? api.getValue(prop, '') : '');
    // With no explicit tracks the preview shows the default 2 x 2 sample, so
    // start from that rather than collapsing it to a single track.
    const tracks = existing.length
      ? existing
      : type === 'columns'
        ? ['1fr', '1fr']
        : ['auto', 'auto'];
    tracks.push(type === 'columns' ? '1fr' : 'auto');
    writeTracks(type, tracks);
  };

  const removeTrack = (type, index) => {
    const prop = `grid-template-${type}`;
    const tracks = parseTracks(api.hasValue(prop) ? api.getValue(prop, '') : '');
    tracks.splice(index, 1);
    writeTracks(type, tracks);
  };

  const applyGridPreset = (id) => {
    const preset = GRID_PRESETS.find((item) => item.id === id);
    if (!preset) return;
    api.setStyle('grid-template-columns', preset.columns);
    if (preset.rows) api.setStyle('grid-template-rows', preset.rows);
  };

  const commitTrackInput = (input) => {
    const type = input.dataset.layTrack;
    const nodes = [...(panel?.querySelectorAll(`.cubolt-layout [data-lay-track="${type}"]`) || [])];
    const values = nodes.map((node) => node.value);
    writeTracks(type, values);
    syncPreview();
    const remaining = values.map((value) => value.trim()).filter(Boolean).length;
    if (remaining !== nodes.length) {
      // A cleared track drops its chip; blur first so the repaint does not
      // replace a focused input mid-change.
      input.blur?.();
      api.refresh();
      return;
    }
    nodes.forEach((node) => {
      node.style.width = `${Math.max(2, node.value.trim().length)}ch`;
    });
  };

  const applyAreasAction = (action) => {
    const rows = areaGrid();
    if (action === 'row') {
      rows.push(Array(rows[0].length).fill(''));
    } else if (action === 'column') {
      if (rows[0].length < 6) rows.forEach((row) => row.push(''));
    } else if (action === 'merge') {
      let target = areaFocus;
      if (!target) {
        rows.some((row, r) =>
          row.some((cell, c) => {
            if (!cell) return false;
            target = { row: r, col: c };
            return true;
          }),
        );
      }
      if (!target) {
        api.toast?.('Select a named area cell to merge');
        return;
      }
      const source = rows[target.row]?.[target.col] || '';
      const nextCol = target.col + 1;
      if (!source || nextCol >= (rows[target.row]?.length || 0)) {
        api.toast?.('No adjacent cell to merge');
        return;
      }
      rows[target.row][nextCol] = source;
    }
    writeAreas(rows);
    areaFocus = null;
    api.refresh();
  };

  panel?.addEventListener('focusin', (event) => {
    const area = event.target.closest?.('[data-lay-area]');
    if (area) areaFocus = { row: Number(area.dataset.row), col: Number(area.dataset.col) };
  });

  panel?.addEventListener('click', (event) => {
    const target = event.target;

    const groupHead = target.closest('[data-lay-group]');
    if (groupHead) {
      const id = groupHead.dataset.layGroup;
      if (openGroups.has(id)) openGroups.delete(id);
      else openGroups.add(id);
      api.refresh();
      return;
    }

    const reset = target.closest('[data-lay-reset]');
    if (reset) {
      clearProps((reset.dataset.layReset || '').split(',').filter(Boolean));
      api.refresh();
      return;
    }

    const clear = target.closest('[data-lay-clear]');
    if (clear) {
      clearProps((clear.dataset.layClear || '').split(',').filter(Boolean));
      api.refresh();
      return;
    }

    const setBtn = target.closest('[data-lay-set]');
    if (setBtn) {
      const prop = setBtn.dataset.laySet;
      const value = setBtn.dataset.write || setBtn.dataset.value;
      if (setBtn.dataset.layPair) {
        const active = setBtn.getAttribute('aria-selected') === 'true';
        setBtn.dataset.layPair
          .split(',')
          .filter(Boolean)
          .forEach((name) => api.setStyle(name, active ? '' : value));
      } else {
        setOrToggle(prop, value);
      }
      api.refresh();
      return;
    }

    const preset = target.closest('[data-lay-grid-preset]');
    if (preset) {
      applyGridPreset(preset.dataset.layGridPreset);
      api.refresh();
      return;
    }

    const trackAdd = target.closest('[data-lay-track-add]');
    if (trackAdd) {
      addTrack(trackAdd.dataset.layTrackAdd);
      api.refresh();
      return;
    }

    const trackRemove = target.closest('[data-lay-track-remove]');
    if (trackRemove) {
      removeTrack(trackRemove.dataset.layTrackRemove, Number(trackRemove.dataset.index));
      api.refresh();
      return;
    }

    const areasBtn = target.closest('[data-lay-areas]');
    if (areasBtn) {
      applyAreasAction(areasBtn.dataset.layAreas);
      return;
    }

    // Steppers are committed by the core handler; keep the preview in step.
    if (target.closest('[data-step-prop]')) syncPreview();
  });

  // Capture so the preview follows every committed edit, even when a property
  // view stops the change event before it bubbles. The core interaction handler
  // is bound earlier on the same node, so the rule already has the new value.
  panel?.addEventListener('input', (event) => {
    const target = event.target;
    if (target?.closest?.('.lay')) syncPreview();
  });

  panel?.addEventListener('change', (event) => {
    const target = event.target;

    const area = target.closest?.('[data-lay-area]');
    if (area) {
      const rows = areaGrid();
      const r = Number(area.dataset.row);
      const c = Number(area.dataset.col);
      if (rows[r] && rows[r][c] !== undefined) rows[r][c] = area.value.trim().replace(/\s+/g, '');
      writeAreas(rows);
      api.refresh();
      return;
    }

    const track = target.closest?.('[data-lay-track]');
    if (track) {
      commitTrackInput(track);
      return;
    }

    // Unit selects and plain fields are committed by the core handler.
    if (target.closest?.('.lay')) syncPreview();
  }, true);

  panel?.addEventListener('keydown', (event) => {
    const track = event.target.closest?.('[data-lay-track]');
    if (track && event.key === 'Enter') {
      event.preventDefault();
      track.blur();
    }
  });
})();

export {};
