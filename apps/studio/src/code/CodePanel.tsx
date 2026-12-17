import { useEffect, useRef, useState } from 'react';
import type { Editor } from 'grapesjs';
import type { EditorView } from '@codemirror/view';
import { exportSite, normalizeInlineStyles } from '@cubolt/engine';
import type { Diagnostic, GjsEditor } from '@cubolt/engine';
import { applyExternalChange, createCodeView } from './cm';

const RELEVANT_EVENT =
  /^(component:(add|remove|update)|css:(add|remove|update)|styleable:|page:|undo|redo|canvas:frame|load$)/;

interface Props {
  editor: Editor;
  /** The code pane is laid out and visible. */
  visible: boolean;
  /** Move keyboard focus into the editor when the pane is shown. */
  focusOnShow: boolean;
  /** Changes whenever the pane geometry changes (view mode, split). */
  layoutKey: string;
}

export function CodePanel({ editor, visible, focusOnShow, layoutKey }: Props) {
  const htmlHost = useRef<HTMLDivElement>(null);
  const cssHost = useRef<HTMLDivElement>(null);
  const htmlView = useRef<EditorView | null>(null);
  const cssView = useRef<EditorView | null>(null);

  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);

  useEffect(() => {
    const htmlEl = htmlHost.current;
    const cssEl = cssHost.current;
    if (!htmlEl || !cssEl) return;

    const engineEditor = editor as unknown as GjsEditor;
    const initial = exportSite(engineEditor);
    let applyingUntil = 0;
    let applyTimer: number | undefined;
    let raf = 0;

    const refresh = () => {
      if (Date.now() < applyingUntil) return;
      const result = exportSite(engineEditor);
      if (htmlView.current) applyExternalChange(htmlView.current, result.html);
      if (cssView.current) applyExternalChange(cssView.current, result.css);
      setDiagnostics(result.diagnostics);
    };

    const queueRefresh = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        refresh();
      });
    };

    const applyCode = (kind: 'html' | 'css', value: string) => {
      // Canvas events triggered by this apply must not overwrite what the user
      // just typed. Keep the window open long enough to swallow re-renders.
      applyingUntil = Date.now() + 350;

      try {
        if (kind === 'html') {
          const cssText = cssView.current?.state.doc.toString() ?? '';
          const normalized = normalizeInlineStyles(value, cssText);

          if (normalized.migrated > 0) {
            if (htmlView.current) applyExternalChange(htmlView.current, normalized.html);
            if (cssView.current) applyExternalChange(cssView.current, normalized.css);
          }

          editor.setComponents(normalized.html);
          if (normalized.migrated > 0) editor.setStyle(normalized.css);
        } else {
          editor.setStyle(value);
        }
      } catch (error) {
        console.error('[cubolt] could not apply code to the canvas', error);
      }
    };

    const queueApply = (kind: 'html' | 'css', value: string) => {
      window.clearTimeout(applyTimer);
      applyTimer = window.setTimeout(() => applyCode(kind, value), 280);
    };

    htmlView.current = createCodeView(htmlEl, initial.html, 'html', (value) => queueApply('html', value));
    cssView.current = createCodeView(cssEl, initial.css, 'css', (value) => queueApply('css', value));
    setDiagnostics(initial.diagnostics);

    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__cuboltCode = {
        html: () => htmlView.current?.state.doc.toString() ?? '',
        css: () => cssView.current?.state.doc.toString() ?? '',
        focus: (kind: 'html' | 'css') => (kind === 'html' ? htmlView.current : cssView.current)?.focus(),
      };
    }

    const onAll = (event: string) => {
      if (RELEVANT_EVENT.test(event)) queueRefresh();
    };
    (editor as any).on('all', onAll);

    // `styleable:change` covers style manager and trait writes, but rules can
    // also be added/removed without touching a component (setStyle from the
    // code panel, undo/redo, plugins). Those only show up on the CSS composer's
    // collection, so listen there too.
    const cssRules = (editor as any).Css?.all;
    cssRules?.on?.('add remove change reset', queueRefresh);

    return () => {
      (editor as any).off('all', onAll);
      cssRules?.off?.('add remove change reset', queueRefresh);
      window.clearTimeout(applyTimer);
      if (raf) cancelAnimationFrame(raf);
      htmlView.current?.destroy();
      cssView.current?.destroy();
      htmlView.current = null;
      cssView.current = null;
    };
  }, [editor]);

  useEffect(() => {
    if (!visible) return;
    // The pane may have just been revealed or resized by a layout change.
    const raf = requestAnimationFrame(() => {
      htmlView.current?.requestMeasure();
      cssView.current?.requestMeasure();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, layoutKey]);

  useEffect(() => {
    if (!visible || !focusOnShow) return;
    // Both editors are visible; keep the existing behaviour of moving focus
    // into the code pane and pick the first one.
    const raf = requestAnimationFrame(() => {
      const view = htmlView.current;
      view?.requestMeasure();
      view?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, focusOnShow]);

  const copy = async (kind: 'html' | 'css') => {
    const view = kind === 'html' ? htmlView.current : cssView.current;
    if (!view) return;
    try {
      await navigator.clipboard.writeText(view.state.doc.toString());
    } catch (error) {
      console.error('[cubolt] clipboard write failed', error);
    }
  };

  return (
    <div className="code-panel">
      <div className="code-editors">
        <section className="code-editor">
          <div className="code-editor-head">
            <span>HTML</span>
            <button className="ghost" onClick={() => void copy('html')}>
              Copy
            </button>
          </div>
          <div ref={htmlHost} className="code-host" />
        </section>
        <section className="code-editor">
          <div className="code-editor-head">
            <span>CSS</span>
            <button className="ghost" onClick={() => void copy('css')}>
              Copy
            </button>
          </div>
          <div ref={cssHost} className="code-host" />
        </section>
      </div>

      <details className="code-notes">
        <summary>{diagnostics.length} clean-up notes</summary>
        <ul>
          {diagnostics.length === 0 && <li className="muted">Output already matches the policy.</li>}
          {diagnostics.map((item, index) => (
            <li key={`${item.code}-${index}`} className={`note ${item.severity}`}>
              <span className="note-code">{item.code}</span>
              <span>{item.message}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
