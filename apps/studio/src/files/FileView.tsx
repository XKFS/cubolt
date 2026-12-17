import { useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import { createCodeView } from '../code/cm';
import type { CodeLanguage } from '../code/cm';
import type { FileTab } from './useFileWorkspace';
import { RevealInFileManagerIcon } from '../chrome/icons';
import { showInFileManagerLabel } from '../chrome/platform';

interface FileViewProps {
  tab: FileTab;
  platform?: string;
  visible: boolean;
  onChange: (tabId: string, content: string) => void;
  onReveal: (filePath: string) => void;
}

export function FileView({ tab, platform, visible, onChange, onReveal }: FileViewProps) {
  if (tab.kind === 'image') return <ImageViewer tab={tab} />;
  if (tab.kind === 'binary') return <BinaryView tab={tab} platform={platform} onReveal={onReveal} />;

  return <TextFileView tab={tab} visible={visible} onChange={onChange} />;
}

interface TextFileViewProps {
  tab: FileTab;
  visible: boolean;
  onChange: (tabId: string, content: string) => void;
}

function TextFileView({ tab, visible, onChange }: TextFileViewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const view = createCodeView(host, tab.content, codeLanguage(tab.language), (value) => {
      onChangeRef.current(tab.id, value);
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // The document is seeded once per tab; later edits stay inside CodeMirror.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, tab.language]);

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      viewRef.current?.requestMeasure();
      viewRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  return <div className="file-editor-host" ref={hostRef} />;
}

function ImageViewer({ tab }: { tab: FileTab }) {
  const [fit, setFit] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [natural, setNatural] = useState({ width: 0, height: 0 });

  const applyZoom = (next: number) => {
    setFit(false);
    setZoom(Math.min(8, Math.max(0.1, next)));
  };

  return (
    <div className="media-viewer">
      <div className="media-toolbar">
        <span className="media-meta">
          {natural.width > 0 ? `${natural.width} × ${natural.height}` : 'Loading…'} · {formatBytes(tab.size)}
        </span>
        <div className="media-zoom">
          <button onClick={() => applyZoom(zoom - 0.25)} title="Zoom out" aria-label="Zoom out">
            −
          </button>
          <button className={fit ? 'active' : ''} onClick={() => setFit(true)} title="Fit to window">
            Fit
          </button>
          <button className={!fit && zoom === 1 ? 'active' : ''} onClick={() => applyZoom(1)} title="Actual size">
            1:1
          </button>
          <button onClick={() => applyZoom(zoom + 0.25)} title="Zoom in" aria-label="Zoom in">
            +
          </button>
          <span className="media-zoom-value">{fit ? 'Fit' : `${Math.round(zoom * 100)}%`}</span>
        </div>
      </div>

      <div className="media-canvas">
        <img
          src={tab.content}
          alt={tab.name}
          onLoad={(event) => {
            const image = event.currentTarget;
            setNatural({ width: image.naturalWidth, height: image.naturalHeight });
          }}
          style={
            fit
              ? { maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto' }
              : {
                  width: natural.width > 0 ? natural.width * zoom : undefined,
                  height: natural.height > 0 ? natural.height * zoom : undefined,
                  maxWidth: 'none',
                  maxHeight: 'none',
                }
          }
        />
      </div>
    </div>
  );
}

function BinaryView({
  tab,
  platform,
  onReveal,
}: {
  tab: FileTab;
  platform?: string;
  onReveal: (filePath: string) => void;
}) {
  return (
    <div className="binary-view">
      <div className="binary-card">
        <h3>No preview available</h3>
        <p>
          {tab.name} is a binary file ({formatBytes(tab.size)}). Cubolt keeps it in the folder but cannot edit it
          here.
        </p>
        <button className="ghost with-icon" onClick={() => onReveal(tab.path)}>
          <RevealInFileManagerIcon platform={platform} /> {showInFileManagerLabel(platform)}
        </button>
      </div>
    </div>
  );
}

function codeLanguage(language: CuboltFileLanguage): CodeLanguage {
  if (language === 'html' || language === 'css' || language === 'javascript' || language === 'json') {
    return language;
  }
  return 'text';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
