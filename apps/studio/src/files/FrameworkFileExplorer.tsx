import { useEffect, useMemo, useState } from 'react';
import { getExportFormat } from '../editor/export-formats';
import type { FrameworkProject } from '../editor/framework-project';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CollapseIcon,
  FileIcon,
  FolderIcon,
} from '../chrome/icons';

interface Props {
  framework: FrameworkProject;
  activePath: string | null;
  onOpenFile: (filePath: string) => void;
}

interface SourceNode {
  path: string;
  name: string;
  type: 'file' | 'directory';
  children?: SourceNode[];
}

interface SourceRow {
  node: SourceNode;
  depth: number;
}

function buildSourceTree(files: Array<{ path: string }>): SourceNode {
  const root: SourceNode = { path: '', name: '', type: 'directory', children: [] };
  for (const file of files) {
    const parts = file.path.split('/').filter(Boolean);
    let directory = root;
    let prefix = '';
    parts.forEach((part, index) => {
      prefix = prefix ? `${prefix}/${part}` : part;
      const last = index === parts.length - 1;
      const type = last ? 'file' : 'directory';
      directory.children ??= [];
      let node = directory.children.find((child) => child.name === part && child.type === type);
      if (!node) {
        node = last
          ? { path: prefix, name: part, type: 'file' }
          : { path: prefix, name: part, type: 'directory', children: [] };
        directory.children.push(node);
      }
      if (!last) directory = node;
    });
  }
  return root;
}

export function FrameworkFileExplorer({ framework, activePath, onOpenFile }: Props) {
  const tree = useMemo(() => buildSourceTree(framework.files), [framework.files]);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setCollapsed(new Set());
  }, [framework.format]);

  const rows = useMemo(() => {
    const out: SourceRow[] = [];
    const walk = (parent: SourceNode, depth: number) => {
      for (const child of parent.children ?? []) {
        out.push({ node: child, depth });
        if (child.type === 'directory' && !collapsed.has(child.path)) {
          walk(child, depth + 1);
        }
      }
    };
    walk(tree, 0);
    return out;
  }, [tree, collapsed]);

  const toggleDirectory = (path: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  return (
    <div className="files-panel">
      <div className="files-head">
        <span className="files-root" title={getExportFormat(framework.format).label}>
          {getExportFormat(framework.format).shortLabel}
        </span>
        <div className="files-actions">
          <button
            className="icon-button"
            title="Collapse all"
            aria-label="Collapse all"
            onClick={() => setCollapsed(new Set(directoryPaths(tree)))}
          >
            <CollapseIcon />
          </button>
        </div>
      </div>

      <div className="tree" role="tree" aria-label="Project files">
        {rows.map(({ node, depth }) => {
          const isDirectory = node.type === 'directory';
          const isOpen = !collapsed.has(node.path);
          const isActive = !isDirectory && node.path === activePath;
          return (
            <button
              key={node.path}
              type="button"
              role="treeitem"
              aria-level={depth + 1}
              aria-selected={isActive}
              aria-expanded={isDirectory ? isOpen : undefined}
              className={`tree-row ${isDirectory ? 'is-dir' : ''} ${isActive ? 'is-active' : ''}`}
              style={{ paddingLeft: 6 + depth * 12 }}
              title={node.path}
              onClick={() => {
                if (isDirectory) toggleDirectory(node.path);
                else onOpenFile(node.path);
              }}
            >
              <span className="twisty">
                {isDirectory && (isOpen ? <ChevronDownIcon /> : <ChevronRightIcon />)}
              </span>
              <span className="node-icon">{isDirectory ? <FolderIcon /> : <FileIcon />}</span>
              <span className="node-name">{node.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function directoryPaths(node: SourceNode): string[] {
  const paths: string[] = [];
  for (const child of node.children ?? []) {
    if (child.type === 'directory') {
      paths.push(child.path);
      paths.push(...directoryPaths(child));
    }
  }
  return paths;
}
