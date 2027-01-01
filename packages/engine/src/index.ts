// @cubolt/engine
//
// Framework-free layer that turns the GrapesJS document model into clean,
// human-grade HTML/CSS. The rules are covered by the engine test suite.
//
// Nothing in this package may depend on React or the browser UI. It may depend
// on the browser DOM (DOMParser/CSSOM) because the studio and the future native
// shell both provide one.

export { exportSite } from './export';
export { normalizeInlineStyles } from './normalize';
export { collectCssRules, collectUsage, normalizeDeclarations, serializeCss } from './css';
export { buildHtmlTree, formatHtml } from './html';
export {
  INLINE_TAGS,
  PRESERVE_WHITESPACE_TAGS,
  VOID_TAGS,
  collapseWhitespace,
  escapeAttr,
  escapeText,
  isArtifactAttribute,
  isArtifactClass,
  slugify,
  suggestClassName,
} from './naming';
export type {
  AttrMap,
  CssDeclaration,
  CssMode,
  CssRule,
  Diagnostic,
  ElementNode,
  ExportOptions,
  ExportResult,
  GjsComponent,
  GjsEditor,
  HtmlNode,
  TextNode,
} from './types';
