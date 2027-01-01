import { Annotation, EditorState } from '@codemirror/state';
import {
  EditorView,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  bracketMatching,
  foldGutter,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
  HighlightStyle,
} from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { autocompletion, completionKeymap } from '@codemirror/autocomplete';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';

export type CodeLanguage = 'html' | 'css' | 'javascript' | 'json' | 'text';

/** Marks programmatic updates so the change listener can ignore them. */
export const externalUpdate = Annotation.define<boolean>();

const theme = EditorView.theme(
  {
    '&': {
      height: '100%',
      fontSize: '12.5px',
      backgroundColor: '#212121',
      color: '#dfdfdf',
    },
    '.cm-content': {
      fontFamily: "'JetBrains Mono', 'Cascadia Code', ui-monospace, SFMono-Regular, Menlo, monospace",
      padding: '8px 0',
      caretColor: '#ffffff',
    },
    '.cm-scroller': { lineHeight: '1.6' },
    '.cm-gutters': {
      backgroundColor: 'transparent',
      color: '#ffffff4f',
      border: 'none',
    },
    '.cm-activeLine': { backgroundColor: '#ffffff0f' },
    '.cm-activeLineGutter': { backgroundColor: '#ffffff0f', color: '#ffffff' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: '#212121',
    },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#ffffff' },
    '.cm-panels': { backgroundColor: 'transparent', color: '#ffffff'},
    '.cm-panel.cm-search label': {  display: 'inline-flex', alignItems: 'center'},
  },
  { dark: true },
);

/** Dark-optimized syntax highlight style for HTML/CSS on dark backgrounds. */
const darkHighlightStyle = HighlightStyle.define([
  { tag: t.meta, color: '#8b949e' },
  { tag: t.link, textDecoration: 'underline' },
  { tag: t.heading, textDecoration: 'underline', fontWeight: 'bold' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strong, fontWeight: 'bold' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.keyword, color: '#ff7b72' },
  { tag: [t.atom, t.bool, t.url, t.contentSeparator, t.labelName], color: '#79c0ff' },
  { tag: [t.literal, t.inserted], color: '#a5d6ff' },
  { tag: [t.string, t.deleted], color: '#ffa198' },
  { tag: [t.regexp, t.escape, t.special(t.string)], color: '#d2a8ff' },
  { tag: t.definition(t.variableName), color: '#ff7b72' },
  { tag: t.local(t.variableName), color: '#79c0ff' },
  { tag: [t.typeName, t.namespace], color: '#79c0ff' },
  { tag: t.className, color: '#ffa198' },
  { tag: [t.special(t.variableName), t.macroName], color: '#d2a8ff' },
  { tag: t.definition(t.propertyName), color: '#79c0ff' },
  { tag: t.comment, color: '#8b949e', fontStyle: 'italic' },
  { tag: t.invalid, color: '#f97583' },
]);

export interface CodeViewOptions {
  readOnly?: boolean;
}

export function createCodeView(
  parent: HTMLElement,
  doc: string,
  language: CodeLanguage,
  onChange: (value: string) => void,
  options: CodeViewOptions = {},
): EditorView {
  const languageExtension =
    language === 'html'
      ? html()
      : language === 'css'
        ? css()
        : language === 'javascript' || language === 'json'
          ? javascript()
          : [];

  const state = EditorState.create({
    doc,
    extensions: [
      lineNumbers(),
      highlightActiveLineGutter(),
      history(),
      foldGutter(),
      drawSelection(),
      dropCursor(),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      autocompletion(),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      syntaxHighlighting(darkHighlightStyle, { fallback: true }),
      indentUnit.of('  '),
      EditorState.tabSize.of(2),
      EditorView.lineWrapping,
      ...(options.readOnly
        ? [EditorState.readOnly.of(true), EditorView.editable.of(false)]
        : []),
      languageExtension,
      keymap.of([
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...completionKeymap,
        indentWithTab,
      ]),
      theme,
      EditorView.updateListener.of((update) => {
        if (!update.docChanged) return;
        if (update.transactions.some((tr) => tr.annotation(externalUpdate))) return;
        onChange(update.state.doc.toString());
      }),
    ],
  });

  return new EditorView({ state, parent });
}

/**
 * Replace the document with the smallest possible edit.
 *
 * Replacing the whole document would reset the cursor and scroll position every
 * time the canvas changes. Keeping the common prefix and suffix means a change
 * in one rule leaves the cursor untouched while the user is looking elsewhere.
 */
export function applyExternalChange(view: EditorView, next: string): void {
  const current = view.state.doc.toString();
  if (current === next) return;

  let start = 0;
  const max = Math.min(current.length, next.length);
  while (start < max && current[start] === next[start]) start++;

  let endCurrent = current.length;
  let endNext = next.length;
  while (endCurrent > start && endNext > start && current[endCurrent - 1] === next[endNext - 1]) {
    endCurrent--;
    endNext--;
  }

  view.dispatch({
    changes: { from: start, to: endCurrent, insert: next.slice(start, endNext) },
    annotations: externalUpdate.of(true),
  });
}
