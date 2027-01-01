import { useEffect, useRef, useState } from 'react';
import type { Editor } from 'grapesjs';
import type { EditorView } from '@codemirror/view';
import { exportSite, normalizeInlineStyles } from '@cubolt/engine';
import type { Diagnostic, GjsEditor } from '@cubolt/engine';
import { preferredFrameworkFile } from '../editor/framework-project';
import type { FrameworkProject } from '../editor/framework-project';
import { applyExternalChange, createCodeView } from './cm';
import type { CodeLanguage } from './cm';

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
  /** Generated source files when the open project uses a framework format. */
  framework?: FrameworkProject | null;
  /** Source file selected in the left Files section. */
  frameworkFile?: string | null;
  /** Apply edited framework source back to the canvas. */
  onFrameworkEdit?: (filePath: string, content: string) => void;
}

export function CodePanel({
  editor,
  visible,
  focusOnShow,
  layoutKey,
  framework,
  frameworkFile,
  onFrameworkEdit,
}: Props) {
  if (framework) {
    const activePath =
      frameworkFile && framework.files.some((file) => file.path === frameworkFile)
        ? frameworkFile
        : preferredFrameworkFile(framework);
    return (
      <FrameworkCodePanel
        framework={framework}
        activePath={activePath}
        visible={visible}
        focusOnShow={focusOnShow}
        layoutKey={layoutKey}
        onEdit={onFrameworkEdit}
      />
    );
  }
  return (
    <HtmlCssCodePanel
      editor={editor}
      visible={visible}
      focusOnShow={focusOnShow}
      layoutKey={layoutKey}
    />
  );
}

function HtmlCssCodePanel({ editor, visible, focusOnShow, layoutKey }: Omit<Props, 'framework'>) {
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

function FrameworkCodePanel({
  framework,
  activePath,
  visible,
  focusOnShow,
  layoutKey,
  onEdit,
}: {
  framework: FrameworkProject;
  activePath: string;
  visible: boolean;
  focusOnShow: boolean;
  layoutKey: string;
  onEdit?: (filePath: string, content: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;
  const activePathRef = useRef(activePath);
  activePathRef.current = activePath;

  const pendingEdit = useRef<{ path: string; value: string } | null>(null);
  const applyTimer = useRef<number | undefined>(undefined);
  const applyingUntil = useRef(0);

  // Rebuild the editor when the selected file changes.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const file = framework.files.find((entry) => entry.path === activePath);
    if (!file) return;

    const editorView = createCodeView(el, file.content, frameworkLanguage(activePath), (value) => {
      pendingEdit.current = { path: activePath, value };
      window.clearTimeout(applyTimer.current);
      applyTimer.current = window.setTimeout(() => {
        const pending = pendingEdit.current;
        if (!pending) return;
        pendingEdit.current = null;
        applyingUntil.current = Date.now() + 400;
        onEditRef.current?.(pending.path, pending.value);
      }, 280);
    });
    view.current = editorView;
    return () => {
      window.clearTimeout(applyTimer.current);
      const pending = pendingEdit.current;
      pendingEdit.current = null;
      if (pending) onEditRef.current?.(pending.path, pending.value);
      editorView.destroy();
      if (view.current === editorView) view.current = null;
    };
    // Content changes are applied in place by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePath, framework.format]);

  // Regenerated source replaces the document without recreating the editor,
  // unless the user is still typing (or just applied) that file.
  useEffect(() => {
    const current = view.current;
    const file = framework.files.find((entry) => entry.path === activePath);
    if (!current || !file) return;
    if (pendingEdit.current) return;
    if (Date.now() < applyingUntil.current) return;
    applyExternalChange(current, file.content);
  }, [framework, activePath]);

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      view.current?.requestMeasure();
      if (focusOnShow) view.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, focusOnShow, layoutKey, activePath]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__cuboltFramework = {
      files: () => framework.files,
      path: () => activePathRef.current,
      content: () => view.current?.state.doc.toString() ?? '',
      setContent: (value: string) => {
        const current = view.current;
        if (!current) return;
        current.dispatch({
          changes: { from: 0, to: current.state.doc.length, insert: value },
        });
      },
    };
  }, [framework, activePath]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    return () => {
      delete (window as unknown as Record<string, unknown>).__cuboltFramework;
    };
  }, []);

  const copy = async () => {
    const current = view.current;
    if (!current) return;
    try {
      await navigator.clipboard.writeText(current.state.doc.toString());
    } catch (error) {
      console.error('[cubolt] clipboard write failed', error);
    }
  };

  return (
    <div className="code-panel">
      <section className="code-editor framework-editor">
        <div className="code-editor-head">
          <span title={activePath}>{activePath}</span>
          <button className="ghost" onClick={() => void copy()}>
            Copy
          </button>
        </div>
        <div ref={host} className="code-host" />
      </section>
    </div>
  );
}

function frameworkLanguage(filePath: string): CodeLanguage {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'html') return 'html';
  if (ext === 'css') return 'css';
  if (ext === 'json') return 'json';
  if (ext === 'js' || ext === 'jsx' || ext === 'ts' || ext === 'tsx' || ext === 'vue' || ext === 'svelte') {
    return 'javascript';
  }
  return 'text';
}
