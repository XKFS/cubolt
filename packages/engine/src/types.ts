/**
 * Structural types shared by the exporter and the formatters.
 *
 * The engine deliberately owns its own small document IR instead of leaning on
 * GrapesJS component types. That keeps the formatting policy testable without
 * an editor instance, and makes a future native shell able to reuse the very
 * same code path.
 */

export type AttrValue = string | boolean;

export type AttrMap = Record<string, AttrValue>;

export interface TextNode {
  kind: 'text';
  value: string;
}

export interface CommentNode {
  kind: 'comment';
  value: string;
}

export interface ElementNode {
  kind: 'element';
  /** Lowercase tag name. */
  tag: string;
  attrs: AttrMap;
  children: HtmlNode[];
  /** Void elements (img, br, input, ...) never get a closing tag. */
  void?: boolean;
  /** `pre` / `textarea` keep their contents byte for byte. */
  preserveWhitespace?: boolean;
}

export type HtmlNode = TextNode | CommentNode | ElementNode;

export interface CssDeclaration {
  property: string;
  value: string;
}

/** One style rule, normalised away from the GrapesJS model. */
export interface CssRule {
  selectors: string[];
  declarations: CssDeclaration[];
  /** e.g. `@media (max-width: 768px)` */
  atRule?: string;
  /** `@font-face`, `@keyframes`, ... (no selector list) */
  singleAtRule?: boolean;
  /** Creation order, used to keep cascade order stable. */
  order: number;
}

export interface Diagnostic {
  severity: 'info' | 'warning' | 'error';
  code: string;
  message: string;
  selector?: string;
}

/** How a full HTML document includes the exported stylesheet. */
export type CssMode = 'inline' | 'link' | 'none';

export interface ExportOptions {
  /** Wrap the fragment in a full document. */
  document?: boolean;
  title?: string;
  language?: string;
  /**
   * How a full document includes CSS. Defaults to `inline` (`<style>`).
   * `link` writes a `<link rel="stylesheet">` tag instead; `none` omits it.
   * Ignored for fragment exports.
   */
  cssMode?: CssMode;
  /** Stylesheet URL used when `cssMode` is `link`. Defaults to `styles.css`. */
  stylesheetHref?: string;
  indent?: string;
  /** Column budget before attributes are split across lines. */
  maxWidth?: number;
  /** Emit rules whose selectors match nothing in the tree. */
  keepUnusedCss?: boolean;
  /**
   * Inner HTML of the source <head>, preserved from a rendered capture.
   * `<base>`, `<style>`, `<title>` and scripts are replaced by the exporter.
   */
  headHtml?: string;
  /** Base URL for the exported document. Omit to keep no base tag. */
  baseHref?: string;
  /**
   * Export a specific page root instead of the selected page. Used by the
   * multi-page bundle exporter to walk every page without switching the canvas.
   */
  root?: GjsComponent;
  /**
   * Rewrite an anchor href during export. Return `undefined` to keep the
   * original value; the optional page marker comes from `data-cubolt-page`.
   * The marker itself is never written to the output.
   */
  linkMapper?: (link: { href: string; pageId?: string }) => string | undefined;
}

export interface ExportResult {
  html: string;
  css: string;
  diagnostics: Diagnostic[];
}

/* ------------------------------------------------------------------ */
/* Minimal structural views of the GrapesJS objects we touch.          */
/* These are intentionally loose: GrapesJS is consumed from source and */
/* its model types change between minor releases.                      */
/* ------------------------------------------------------------------ */

export interface GjsCollection<T> {
  length: number;
  forEach(cb: (model: T) => void): void;
  map<U>(cb: (model: T) => U): U[];
}

export interface GjsComponent {
  get(key: string): any;
  getId(): string;
  getClasses(): string[];
  getStyle(opts?: Record<string, unknown>): Record<string, string>;
  components(): GjsCollection<GjsComponent>;
}

export interface GjsSelector {
  getFullName(): string;
  isClass?(): boolean;
  isId?(): boolean;
  getName?(): string;
}

export interface GjsCssRule {
  selectorsToString(opts?: Record<string, unknown>): string;
  get(key: string): any;
  getStyle(): Record<string, string>;
  getAtRule?(): string;
  isNested?(): boolean;
}

export interface GjsEditor {
  getWrapper(): GjsComponent | undefined;
  Css: { getAll(): GjsCollection<GjsCssRule> };
  Selectors: { getAll(): GjsCollection<GjsSelector> };
  getConfig(key?: string): any;
}
