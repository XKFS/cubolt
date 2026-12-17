import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FileTransfer, FileWorkspace } from './useFileWorkspace';
import { isHtmlPage } from '../editor/site-import';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  CollapseIcon,
  CopyIcon,
  CutIcon,
  FileAddIcon,
  FileIcon,
  FolderAddIcon,
  FolderIcon,
  PasteIcon,
  PencilIcon,
  RefreshIcon,
  RevealInFileManagerIcon,
  SearchIcon,
  TrashIcon,
} from '../chrome/icons';
import { revealInFileManagerLabel } from '../chrome/platform';

interface Props {
  workspace: FileWorkspace;
  platform?: string;
  onOpenInDesigner?: (filePath: string) => void;
  onNotify?: (message: string) => void;
}

type Editing =
  | { kind: 'create'; parentPath: string; type: CuboltFsEntryType }
  | { kind: 'rename'; path: string; name: string; type: CuboltFsEntryType };

interface MenuState {
  x: number;
  y: number;
  node: CuboltFileNode | null;
}

interface Row {
  node: CuboltFileNode;
  depth: number;
  parent: CuboltFileNode | null;
}

interface ClipboardState {
  paths: string[];
  mode: 'copy' | 'cut';
}

const CLICK_DELAY = 180;

export function FileExplorer({ workspace, platform, onOpenInDesigner, onNotify }: Props) {
  const {
    isDesktop,
    rootPath,
    rootName,
    tree,
    loading,
    error,
    activeTab,
    openFolder,
    closeFolder,
    refreshTree,
    openFile,
    createEntry,
    renameEntry,
    deleteEntries,
    transferEntries,
    revealEntry,
  } = workspace;

  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [anchorPath, setAnchorPath] = useState<string | null>(null);
  const [focusedPath, setFocusedPath] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState('');
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null);
  const [dropPath, setDropPath] = useState<string | null>(null);

  const clickTimer = useRef<number | undefined>(undefined);
  const typeahead = useRef({ buffer: '', timer: 0 });
  const inputRef = useRef<HTMLInputElement | null>(null);
  const treeRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const filterRef = useRef<HTMLInputElement | null>(null);
  const dragPathsRef = useRef<string[]>([]);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  const dropExpand = useRef<{ path: string | null; timer: number | undefined }>({
    path: null,
    timer: undefined,
  });
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;

  const mod = platform === 'darwin' ? '⌘' : 'Ctrl';
  const rootKey = rootPath ?? '';

  useEffect(
    () => () => {
      window.clearTimeout(clickTimer.current);
      window.clearTimeout(dropExpand.current.timer);
    },
    [],
  );

  /* ---------------------------------------------------------------- */
  /* Tree lookups                                                      */
  /* ---------------------------------------------------------------- */

  const nodeByPath = useMemo(() => {
    const map = new Map<string, Row>();
    const walk = (node: CuboltFileNode, depth: number, parent: CuboltFileNode | null) => {
      for (const child of node.children ?? []) {
        map.set(child.path, { node: child, depth, parent });
        walk(child, depth + 1, child);
      }
    };
    if (tree) walk(tree, 0, null);
    return map;
  }, [tree]);

  const query = filterOpen ? filter.trim().toLowerCase() : '';

  const rows = useMemo(() => {
    const out: Row[] = [];
    const matches = (node: CuboltFileNode): boolean =>
      node.name.toLowerCase().includes(query) ||
      (node.children ?? []).some((child) => matches(child));
    const walk = (parent: CuboltFileNode, depth: number) => {
      for (const child of parent.children ?? []) {
        if (query && !matches(child)) continue;
        out.push({ node: child, depth, parent });
        if (child.type === 'directory' && (query || expanded.has(child.path))) walk(child, depth + 1);
      }
    };
    if (tree) walk(tree, 0);
    return out;
  }, [tree, expanded, query]);

  const rowIndex = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((row, index) => map.set(row.node.path, index));
    return map;
  }, [rows]);

  const isExpanded = useCallback(
    (path: string) => Boolean(query) || expanded.has(path),
    [expanded, query],
  );

  /* ---------------------------------------------------------------- */
  /* Effects                                                           */
  /* ---------------------------------------------------------------- */

  // The disk is the source of truth: forget selections for deleted paths.
  useEffect(() => {
    if (!tree) return;
    const live = new Set(nodeByPath.keys());
    setSelected((previous) => {
      const next = new Set([...previous].filter((path) => live.has(path)));
      return next.size === previous.size ? previous : next;
    });
    setFocusedPath((current) => (current && live.has(current) ? current : null));
  }, [nodeByPath, tree]);

  useEffect(() => {
    if (!menu) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest('.tree-context')) setMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null);
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menu]);

  // Keep a fixed context menu inside the window.
  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const left = Math.max(4, Math.min(menu.x, window.innerWidth - rect.width - 4));
    const top = Math.max(4, Math.min(menu.y, window.innerHeight - rect.height - 4));
    menuRef.current.style.left = `${left}px`;
    menuRef.current.style.top = `${top}px`;
  }, [menu]);

  useEffect(() => {
    if (!filterOpen) return;
    const input = filterRef.current;
    input?.focus();
    input?.select();
  }, [filterOpen]);

  useEffect(() => {
    if (!focusedPath || menu) return;
    const row = rowRefs.current.get(focusedPath);
    row?.scrollIntoView({ block: 'nearest' });
  }, [focusedPath, menu]);

  useEffect(() => {
    if (!editing) return;
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    if (editing.kind === 'rename' && editing.type === 'file') {
      const dot = editing.name.lastIndexOf('.');
      if (dot > 0) input.setSelectionRange(0, dot);
      else input.select();
    } else {
      input.select();
    }
  }, [editing]);

  useEffect(() => () => window.clearTimeout(typeahead.current.timer), []);

  /* ---------------------------------------------------------------- */
  /* Selection                                                         */
  /* ---------------------------------------------------------------- */

  const selectedPaths = useCallback((): string[] => {
    const unique = [...selected].filter((path) => nodeByPath.has(path));
    const top = unique.filter(
      (path) => !unique.some((other) => other !== path && isInside(other, path)),
    );
    return top.sort((a, b) => (rowIndex.get(a) ?? 0) - (rowIndex.get(b) ?? 0));
  }, [nodeByPath, rowIndex, selected]);

  const selectOnly = useCallback((path: string | null) => {
    setSelected(path ? new Set([path]) : new Set());
    setAnchorPath(path);
    setFocusedPath(path);
  }, []);

  const toggleSelected = useCallback((path: string) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
    setAnchorPath(path);
    setFocusedPath(path);
  }, []);

  const selectRange = useCallback(
    (path: string, additive: boolean) => {
      const toIndex = rowIndex.get(path);
      if (toIndex === undefined) return;

      let fromIndex = anchorPath ? rowIndex.get(anchorPath) : undefined;
      if (fromIndex === undefined) {
        fromIndex = toIndex;
        setAnchorPath(path);
      }

      const [lo, hi] = fromIndex < toIndex ? [fromIndex, toIndex] : [toIndex, fromIndex];
      setSelected((previous) => {
        const next = additive ? new Set(previous) : new Set<string>();
        for (let index = lo; index <= hi; index += 1) next.add(rows[index].node.path);
        return next;
      });
      setFocusedPath(path);
    },
    [anchorPath, rowIndex, rows],
  );

  /* ---------------------------------------------------------------- */
  /* Opening                                                           */
  /* ---------------------------------------------------------------- */

  const openTreeFile = useCallback(
    (node: CuboltFileNode, options?: { forceNew?: boolean; preview?: boolean }) => {
      if (onOpenInDesigner && isHtmlPage(node.name)) {
        onOpenInDesigner(node.path);
        return;
      }
      void openFile(node.path, options);
    },
    [onOpenInDesigner, openFile],
  );

  const toggleDirectory = useCallback((path: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const activateNode = useCallback(
    (node: CuboltFileNode, options?: { preview?: boolean; forceNew?: boolean }) => {
      if (node.type === 'directory') {
        toggleDirectory(node.path);
      } else {
        openTreeFile(node, options);
      }
    },
    [openTreeFile, toggleDirectory],
  );

  /* ---------------------------------------------------------------- */
  /* Filter                                                            */
  /* ---------------------------------------------------------------- */

  const openFilter = useCallback(() => {
    setFilterOpen(true);
    setMenu(null);
  }, []);

  const closeFilter = useCallback((refocus = true) => {
    setFilterOpen(false);
    setFilter('');
    if (refocus) window.setTimeout(() => treeRef.current?.focus(), 0);
  }, []);

  /* ---------------------------------------------------------------- */
  /* Inline create / rename                                            */
  /* ---------------------------------------------------------------- */

  const siblingsOf = useCallback(
    (parentPath: string): CuboltFileNode[] => {
      if (parentPath === rootKey) return tree?.children ?? [];
      return nodeByPath.get(parentPath)?.node.children ?? [];
    },
    [nodeByPath, rootKey, tree],
  );

  const startCreate = useCallback(
    (parentPath: string, type: CuboltFsEntryType) => {
      setExpanded((previous) => new Set(previous).add(parentPath));
      setEditing({ kind: 'create', parentPath, type });
      setDraft('');
      setDraftError('');
      setMenu(null);
      if (filterOpen) closeFilter(false);
    },
    [closeFilter, filterOpen],
  );

  const startRename = useCallback((node: CuboltFileNode) => {
    setEditing({ kind: 'rename', path: node.path, name: node.name, type: node.type });
    setDraft(node.name);
    setDraftError('');
    setMenu(null);
  }, []);

  const cancelEditing = useCallback(() => {
    setEditing(null);
    setDraft('');
    setDraftError('');
  }, []);

  const commitEditing = useCallback(async () => {
    if (!editing) return;
    const value = draft.trim();
    if (!value) {
      cancelEditing();
      return;
    }

    const parentPath =
      editing.kind === 'create'
        ? editing.parentPath
        : nodeByPath.get(editing.path)?.parent?.path ?? rootKey;
    const siblings = siblingsOf(parentPath);
    const renamePath = editing.kind === 'rename' ? editing.path : null;
    const duplicate = siblings.find(
      (sibling) =>
        sibling.path !== renamePath &&
        sibling.name.toLowerCase() === value.toLowerCase() &&
        !(editing.kind === 'rename' && sibling.name === editing.name),
    );
    if (duplicate) {
      setDraftError(`“${duplicate.name}” already exists here.`);
      inputRef.current?.focus();
      return;
    }

    if (editing.kind === 'create') {
      if (await createEntry(editing.parentPath, value, editing.type)) cancelEditing();
      return;
    }

    if (value === editing.name) {
      cancelEditing();
      return;
    }
    if (await renameEntry(editing.path, value)) cancelEditing();
  }, [cancelEditing, createEntry, draft, editing, nodeByPath, renameEntry, rootKey, siblingsOf]);

  /* ---------------------------------------------------------------- */
  /* Clipboard                                                         */
  /* ---------------------------------------------------------------- */

  const copySelection = useCallback(
    (mode: 'copy' | 'cut') => {
      const paths = selectedPaths();
      if (paths.length === 0) return;
      setClipboard({ paths, mode });
      setMenu(null);
      onNotify?.(`${mode === 'copy' ? 'Copied' : 'Cut'} ${paths.length === 1 ? nameOf(paths[0]) : `${paths.length} items`}`);
    },
    [onNotify, selectedPaths],
  );

  const pasteInto = useCallback(
    async (parentPath: string | null) => {
      if (!clipboard || !parentPath) return;
      setMenu(null);
      const transfers: FileTransfer[] | null = await transferEntries(
        clipboard.paths,
        parentPath,
        clipboard.mode === 'copy',
      );
      if (transfers && transfers.length > 0) {
        setExpanded((previous) => new Set(previous).add(parentPath));
        if (clipboard.mode === 'cut') setClipboard(null);
      }
    },
    [clipboard, transferEntries],
  );

  const removeSelection = useCallback(
    async (paths: string[]) => {
      window.clearTimeout(clickTimer.current);
      setMenu(null);
      if (paths.length === 0) return;
      if (await deleteEntries(paths)) {
        setSelected(new Set());
        setFocusedPath(null);
        setAnchorPath(null);
      }
    },
    [deleteEntries],
  );

  /* ---------------------------------------------------------------- */
  /* Drag and drop                                                     */
  /* ---------------------------------------------------------------- */

  const beginDrag = useCallback(
    (node: CuboltFileNode, event: React.DragEvent) => {
      window.clearTimeout(clickTimer.current);
      let paths: string[];
      if (selected.has(node.path)) {
        paths = selectedPaths();
      } else {
        paths = [node.path];
        selectOnly(node.path);
      }
      if (paths.length === 0) return;

      dragPathsRef.current = paths;
      event.dataTransfer.effectAllowed = 'copyMove';
      event.dataTransfer.setData('text/plain', paths.join('\n'));
    },
    [selectOnly, selected, selectedPaths],
  );

  const canDropInto = useCallback((targetPath: string) => {
    return !dragPathsRef.current.some(
      (path) => path === targetPath || isInside(path, targetPath),
    );
  }, []);

  const stopDropExpand = useCallback(() => {
    window.clearTimeout(dropExpand.current.timer);
    dropExpand.current = { path: null, timer: undefined };
  }, []);

  const overFolder = useCallback(
    (targetPath: string, event: React.DragEvent) => {
      if (dragPathsRef.current.length === 0) return;
      if (!canDropInto(targetPath)) return;
      event.preventDefault();
      event.stopPropagation();
      setDropPath(targetPath);
      event.dataTransfer.dropEffect = event.ctrlKey || event.altKey || event.metaKey ? 'copy' : 'move';

      // Hovering a collapsed folder for a moment opens it, like the prototype.
      if (dropExpand.current.path === targetPath) return;
      stopDropExpand();
      dropExpand.current.path = targetPath;
      if (!expandedRef.current.has(targetPath)) {
        dropExpand.current.timer = window.setTimeout(() => {
          dropExpand.current.timer = undefined;
          setExpanded((previous) => new Set(previous).add(targetPath));
          if (dragPathsRef.current.length > 0) setDropPath(targetPath);
        }, 650);
      }
    },
    [canDropInto, stopDropExpand],
  );

  const dropInto = useCallback(
    (targetPath: string, event: React.DragEvent) => {
      const paths = dragPathsRef.current;
      if (paths.length === 0) return;
      if (!canDropInto(targetPath)) return;
      event.preventDefault();
      event.stopPropagation();
      const copy = event.ctrlKey || event.altKey || event.metaKey;
      dragPathsRef.current = [];
      stopDropExpand();
      setDropPath(null);
      void transferEntries(paths, targetPath, copy).then((transfers) => {
        if (transfers && transfers.length > 0) {
          setExpanded((previous) => new Set(previous).add(targetPath));
        }
      });
    },
    [canDropInto, stopDropExpand, transferEntries],
  );

  const endDrag = useCallback(() => {
    dragPathsRef.current = [];
    stopDropExpand();
    setDropPath(null);
  }, [stopDropExpand]);

  /* ---------------------------------------------------------------- */
  /* Keyboard                                                          */
  /* ---------------------------------------------------------------- */

  const moveFocus = useCallback(
    (index: number, event: React.KeyboardEvent) => {
      if (rows.length === 0) return;
      const target = rows[Math.max(0, Math.min(rows.length - 1, index))];
      const path = target.node.path;
      const additive = event.ctrlKey || event.metaKey;
      if (event.shiftKey) selectRange(path, false);
      else if (!additive) {
        setSelected(new Set([path]));
        setAnchorPath(path);
      }
      setFocusedPath(path);
    },
    [rows, selectRange],
  );

  const onTreeKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if ((event.target as HTMLElement).closest('input, textarea')) return;
      if (editing) return;

      const key = event.key;
      const withMod = event.ctrlKey || event.metaKey;

      if (withMod && event.altKey && event.code === 'KeyN') {
        event.preventDefault();
        startCreate(rootKey, event.shiftKey ? 'directory' : 'file');
        return;
      }
      if (withMod && key.toLowerCase() === 'f') {
        event.preventDefault();
        openFilter();
        return;
      }
      if (withMod && key.toLowerCase() === 'a') {
        event.preventDefault();
        setSelected(new Set(rows.map((row) => row.node.path)));
        setAnchorPath(rows[0]?.node.path ?? null);
        setFocusedPath((current) => current ?? rows[0]?.node.path ?? null);
        return;
      }
      if (withMod && key.toLowerCase() === 'c') {
        event.preventDefault();
        copySelection('copy');
        return;
      }
      if (withMod && key.toLowerCase() === 'x') {
        event.preventDefault();
        copySelection('cut');
        return;
      }
      if (withMod && key.toLowerCase() === 'v') {
        event.preventDefault();
        const target = focusedPath ? nodeByPath.get(focusedPath) : null;
        const dir =
          target?.node.type === 'directory'
            ? target.node.path
            : target?.parent?.path ?? rootPath;
        void pasteInto(dir);
        return;
      }

      const current = focusedPath ? rowIndex.get(focusedPath) : undefined;
      const currentRow = current !== undefined ? rows[current] : undefined;

      if (key === 'ArrowDown') {
        event.preventDefault();
        moveFocus((current ?? -1) + 1, event);
        return;
      }
      if (key === 'ArrowUp') {
        event.preventDefault();
        moveFocus((current ?? rows.length) - 1, event);
        return;
      }
      if (key === 'Home') {
        event.preventDefault();
        moveFocus(0, event);
        return;
      }
      if (key === 'End') {
        event.preventDefault();
        moveFocus(rows.length - 1, event);
        return;
      }
      if (key === 'ArrowRight' && currentRow) {
        event.preventDefault();
        if (currentRow.node.type === 'directory' && !expanded.has(currentRow.node.path)) {
          toggleDirectory(currentRow.node.path);
        } else if (currentRow.node.type === 'directory') {
          moveFocus((current ?? 0) + 1, event);
        }
        return;
      }
      if (key === 'ArrowLeft' && currentRow) {
        event.preventDefault();
        if (currentRow.node.type === 'directory' && expanded.has(currentRow.node.path)) {
          toggleDirectory(currentRow.node.path);
        } else if (currentRow.parent && currentRow.parent.path !== rootKey) {
          setFocusedPath(currentRow.parent.path);
          setSelected(new Set([currentRow.parent.path]));
          setAnchorPath(currentRow.parent.path);
        }
        return;
      }
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        if (currentRow) activateNode(currentRow.node);
        return;
      }
      if (key === 'F2' && currentRow) {
        event.preventDefault();
        if (selectedPaths().length === 1) startRename(currentRow.node);
        return;
      }
      if (key === 'Delete') {
        event.preventDefault();
        void removeSelection(selectedPaths());
        return;
      }
      if (key === 'Escape') {
        event.preventDefault();
        if (filterOpen) closeFilter();
        else if (menu) setMenu(null);
        else if (editing) cancelEditing();
        else selectOnly(null);
        return;
      }

      if (!withMod && !event.altKey && key.length === 1) {
        const buffer = typeahead.current.buffer + key.toLowerCase();
        typeahead.current.buffer = buffer;
        window.clearTimeout(typeahead.current.timer);
        typeahead.current.timer = window.setTimeout(() => {
          typeahead.current.buffer = '';
        }, 650);

        const start = (current ?? -1) + 1;
        for (let offset = 0; offset < rows.length; offset += 1) {
          const row = rows[(start + offset) % rows.length];
          if (row.node.name.toLowerCase().startsWith(buffer)) {
            event.preventDefault();
            setSelected(new Set([row.node.path]));
            setAnchorPath(row.node.path);
            setFocusedPath(row.node.path);
            break;
          }
        }
      }
    },
    [
      activateNode,
      cancelEditing,
      closeFilter,
      copySelection,
      editing,
      expanded,
      filterOpen,
      focusedPath,
      menu,
      moveFocus,
      nodeByPath,
      openFilter,
      pasteInto,
      removeSelection,
      rootKey,
      rowIndex,
      rows,
      selectOnly,
      selectedPaths,
      startCreate,
      startRename,
      toggleDirectory,
    ],
  );

  /* ---------------------------------------------------------------- */
  /* Mouse                                                             */
  /* ---------------------------------------------------------------- */

  const onRowClick = useCallback(
    (row: Row, event: React.MouseEvent) => {
      if (editing) return;
      treeRef.current?.focus({ preventScroll: true });

      const path = row.node.path;
      if (event.ctrlKey || event.metaKey) {
        toggleSelected(path);
        return;
      }
      if (event.shiftKey) {
        selectRange(path, false);
        return;
      }

      selectOnly(path);
      if (event.detail > 1) return; // the double click handler below does the work

      window.clearTimeout(clickTimer.current);
      if (row.node.type === 'directory') {
        clickTimer.current = window.setTimeout(() => toggleDirectory(path), CLICK_DELAY);
      } else if (isHtmlPage(row.node.name) && onOpenInDesigner) {
        // Loading a page into the designer is too expensive for the first click
        // of a double click, so wait to see whether another click follows.
        clickTimer.current = window.setTimeout(() => openTreeFile(row.node), CLICK_DELAY);
      } else {
        openTreeFile(row.node, { preview: true });
      }
    },
    [editing, onOpenInDesigner, openTreeFile, selectOnly, selectRange, toggleDirectory, toggleSelected],
  );

  const onRowDoubleClick = useCallback(
    (row: Row) => {
      window.clearTimeout(clickTimer.current);
      if (row.node.type === 'directory') toggleDirectory(row.node.path);
      else openTreeFile(row.node);
    },
    [openTreeFile, toggleDirectory],
  );

  const openContextMenu = useCallback(
    (row: Row | null, event: React.MouseEvent) => {
      event.preventDefault();
      window.clearTimeout(clickTimer.current);
      const node = row?.node ?? null;
      if (!node) {
        setSelected(new Set());
        setFocusedPath(null);
        setAnchorPath(null);
      } else if (!selected.has(node.path)) {
        selectOnly(node.path);
      }
      setMenu({ x: event.clientX, y: event.clientY, node });
    },
    [selectOnly, selected],
  );

  /* ---------------------------------------------------------------- */
  /* Context menu                                                      */
  /* ---------------------------------------------------------------- */

  const parentDirFor = useCallback(
    (node: CuboltFileNode): string | null => {
      if (node.type === 'directory') return node.path;
      return nodeByPath.get(node.path)?.parent?.path ?? rootPath;
    },
    [nodeByPath, rootPath],
  );

  const menuShortcut = (key: string) => `${mod}+${key}`;

  const menuItems = () => {
    if (!menu) return null;

    const node = menu.node;
    const paths = selectedPaths();
    const single = paths.length === 1 ? nodeByPath.get(paths[0]) : undefined;
    const singleNode = single?.node ?? null;
    const targetDir = node ? parentDirFor(node) : rootPath;
    const canPaste = Boolean(clipboard && targetDir);

    if (!node) {
      return (
        <>
          <button className="tree-context-item" onClick={() => rootPath && startCreate(rootPath, 'file')}>
            <FileAddIcon />
            <span className="tree-context-label">New File</span>
            <span className="tree-context-kbd">{`${mod}+Alt+N`}</span>
          </button>
          <button className="tree-context-item" onClick={() => rootPath && startCreate(rootPath, 'directory')}>
            <FolderAddIcon />
            <span className="tree-context-label">New Folder</span>
            <span className="tree-context-kbd">{`${mod}+Alt+Shift+N`}</span>
          </button>
          {canPaste && (
            <button className="tree-context-item" onClick={() => void pasteInto(rootPath)}>
              <PasteIcon />
              <span className="tree-context-label">Paste</span>
              <span className="tree-context-kbd">{menuShortcut('V')}</span>
            </button>
          )}
          <div className="tree-context-sep" />
          <button
            className="tree-context-item"
            onClick={() => {
              setMenu(null);
              void refreshTree();
            }}
          >
            <RefreshIcon />
            <span className="tree-context-label">Refresh</span>
          </button>
          <button
            className="tree-context-item"
            onClick={() => {
              setMenu(null);
              void closeFolder();
            }}
          >
            <CloseIcon />
            <span className="tree-context-label">Close Folder</span>
          </button>
        </>
      );
    }

    const isDirectory = node.type === 'directory';
    const page = singleNode?.type === 'file' && isHtmlPage(singleNode.name);

    return (
      <>
        {singleNode?.type === 'file' && (
          <>
            {page && onOpenInDesigner && (
              <button
                className="tree-context-item"
                onClick={() => {
                  setMenu(null);
                  onOpenInDesigner(singleNode.path);
                }}
              >
                <FileIcon />
                <span className="tree-context-label">Open in Designer</span>
              </button>
            )}
            <button
              className="tree-context-item"
              onClick={() => {
                setMenu(null);
                void openFile(singleNode.path);
              }}
            >
              <FileIcon />
              <span className="tree-context-label">{page ? 'Open as Text' : 'Open'}</span>
            </button>
            <button
              className="tree-context-item"
              onClick={() => {
                setMenu(null);
                void openFile(singleNode.path, { forceNew: true });
              }}
            >
              <FileAddIcon />
              <span className="tree-context-label">{page ? 'Open as Text in New Tab' : 'Open in New Tab'}</span>
            </button>
            <div className="tree-context-sep" />
          </>
        )}

        {paths.length > 1 && !isDirectory && (
          <button
            className="tree-context-item"
            onClick={() => {
              setMenu(null);
              paths.forEach((path) => {
                const entry = nodeByPath.get(path)?.node;
                if (entry?.type === 'file') void openFile(entry.path, { preview: false });
              });
            }}
          >
            <FileIcon />
            <span className="tree-context-label">Open {paths.length} Files</span>
          </button>
        )}

        {isDirectory && (
          <>
            <button className="tree-context-item" onClick={() => startCreate(node.path, 'file')}>
              <FileAddIcon />
              <span className="tree-context-label">New File</span>
            </button>
            <button className="tree-context-item" onClick={() => startCreate(node.path, 'directory')}>
              <FolderAddIcon />
              <span className="tree-context-label">New Folder</span>
            </button>
            {canPaste && (
              <button className="tree-context-item" onClick={() => void pasteInto(node.path)}>
                <PasteIcon />
                <span className="tree-context-label">Paste</span>
                <span className="tree-context-kbd">{menuShortcut('V')}</span>
              </button>
            )}
            <div className="tree-context-sep" />
          </>
        )}

        <button className="tree-context-item" onClick={() => copySelection('copy')}>
          <CopyIcon />
          <span className="tree-context-label">Copy</span>
          <span className="tree-context-kbd">{menuShortcut('C')}</span>
        </button>
        <button className="tree-context-item" onClick={() => copySelection('cut')}>
          <CutIcon />
          <span className="tree-context-label">Cut</span>
          <span className="tree-context-kbd">{menuShortcut('X')}</span>
        </button>
        {canPaste && !isDirectory && (
          <button className="tree-context-item" onClick={() => void pasteInto(targetDir)}>
            <PasteIcon />
            <span className="tree-context-label">Paste</span>
            <span className="tree-context-kbd">{menuShortcut('V')}</span>
          </button>
        )}
        {singleNode && (
          <button className="tree-context-item" onClick={() => startRename(singleNode)}>
            <PencilIcon />
            <span className="tree-context-label">Rename</span>
            <span className="tree-context-kbd">F2</span>
          </button>
        )}
        {singleNode && (
          <button
            className="tree-context-item"
            onClick={() => {
              setMenu(null);
              revealEntry(singleNode.path);
            }}
          >
            <RevealInFileManagerIcon platform={platform} />
            <span className="tree-context-label">{revealInFileManagerLabel(platform)}</span>
          </button>
        )}
        <div className="tree-context-sep" />
        <button className="tree-context-item is-danger" onClick={() => void removeSelection(paths)}>
          <TrashIcon />
          <span className="tree-context-label">
            Delete{paths.length > 1 ? ` ${paths.length} Items` : ''}
          </span>
          <span className="tree-context-kbd">Del</span>
        </button>
      </>
    );
  };

  /* ---------------------------------------------------------------- */
  /* Rendering                                                         */
  /* ---------------------------------------------------------------- */

  const highlight = (name: string) => {
    if (!query) return name;
    const index = name.toLowerCase().indexOf(query);
    if (index < 0) return name;
    return (
      <>
        {name.slice(0, index)}
        <mark>{name.slice(index, index + query.length)}</mark>
        {name.slice(index + query.length)}
      </>
    );
  };

  const renderEditor = (depth: number, type: CuboltFsEntryType) => (
    <div className="tree-row tree-row--editing" style={{ paddingLeft: 6 + depth * 12 }}>
      <span className="twisty" />
      <span className="node-icon">{type === 'directory' ? <FolderIcon /> : <FileIcon />}</span>
      <input
        className={`tree-input ${draftError ? 'has-error' : ''}`}
        ref={(element) => {
          inputRef.current = element;
        }}
        value={draft}
        spellCheck={false}
        autoComplete="off"
        aria-label={type === 'directory' ? 'Folder name' : 'File name'}
        placeholder={type === 'directory' ? 'folder name' : 'file name'}
        onChange={(event) => {
          setDraft(event.target.value);
          setDraftError('');
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            void commitEditing();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            cancelEditing();
          }
        }}
        onBlur={() => {
          // Clicking elsewhere cancels; Enter is the explicit commit.
          if (editing) cancelEditing();
        }}
      />
      {draftError && <span className="tree-input-msg">{draftError}</span>}
    </div>
  );

  const activePath = activeTab?.path ?? null;
  const cutPaths = clipboard?.mode === 'cut' ? clipboard.paths : [];

  if (!isDesktop) {
    return (
      <div className="files-panel">
        <div className="files-empty">
          Folder browsing, tabs and file editing are available in the Cubolt desktop app. The browser build keeps
          the visual editor and code panel.
        </div>
      </div>
    );
  }

  if (!rootPath) {
    return (
      <div className="files-panel">
        <div className="files-empty">
          <p>
            Open a folder to browse its files. HTML, CSS, JavaScript and JSON open in tabs; images get a built-in
            viewer.
          </p>
          <button className="primary" onClick={() => void openFolder()}>
            Open Folder
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="files-panel">
      <div className="files-head">
        <span className="files-root" title={rootPath}>
          {rootName}
        </span>
        <div className="files-actions">
          <button
            className="icon-button"
            title={`New file (${mod}+Alt+N)`}
            aria-label="New file"
            onClick={() => startCreate(rootPath, 'file')}
          >
            <FileAddIcon />
          </button>
          <button
            className="icon-button"
            title={`New folder (${mod}+Alt+Shift+N)`}
            aria-label="New folder"
            onClick={() => startCreate(rootPath, 'directory')}
          >
            <FolderAddIcon />
          </button>
          <button
            className={`icon-button ${filterOpen ? 'active' : ''}`}
            title={`Filter files (${mod}+F)`}
            aria-label="Filter files"
            onClick={() => (filterOpen ? closeFilter() : openFilter())}
          >
            <SearchIcon />
          </button>
          <button
            className="icon-button"
            title="Collapse all"
            aria-label="Collapse all"
            onClick={() => setExpanded(new Set())}
          >
            <CollapseIcon />
          </button>
        </div>
      </div>

      {filterOpen && (
        <div className="files-filter">
          <input
            ref={filterRef}
            className="files-filter-input"
            type="text"
            value={filter}
            spellCheck={false}
            autoComplete="off"
            aria-label="Filter files"
            placeholder="Filter files…  (Esc to close)"
            onChange={(event) => setFilter(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                closeFilter();
              }
            }}
          />
        </div>
      )}

      {loading && <div className="files-empty">Loading…</div>}
      {error && <div className="files-empty is-error">{error}</div>}

      <div
        ref={treeRef}
        className={`tree ${dropPath === rootKey ? 'is-drop-root' : ''}`}
        role="tree"
        aria-label="Project files"
        aria-multiselectable="true"
        tabIndex={0}
        aria-activedescendant={
          focusedPath && rowIndex.get(focusedPath) !== undefined
            ? `ftr-${rowIndex.get(focusedPath)}`
            : undefined
        }
        onKeyDown={onTreeKeyDown}
        onContextMenu={(event) => {
          if ((event.target as HTMLElement).closest('.tree-row')) return;
          openContextMenu(null, event);
        }}
        onDragOver={(event) => {
          if (dragPathsRef.current.length === 0 || event.defaultPrevented) return;
          if ((event.target as HTMLElement).closest('.tree-row')) return;
          if (!canDropInto(rootKey)) return;
          event.preventDefault();
          setDropPath(rootKey);
        }}
        onDragLeave={(event) => {
          if ((event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) return;
          setDropPath(null);
        }}
        onDrop={(event) => {
          if (dragPathsRef.current.length === 0 || event.defaultPrevented) return;
          if ((event.target as HTMLElement).closest('.tree-row')) return;
          dropInto(rootKey, event);
        }}
      >
        {editing?.kind === 'create' && editing.parentPath === rootKey && renderEditor(0, editing.type)}

        {rows.map((row, index) => {
          const node = row.node;
          const isDirectory = node.type === 'directory';
          const isOpen = isExpanded(node.path);
          const isRenaming = editing?.kind === 'rename' && editing.path === node.path;
          const isSelected = selected.has(node.path);
          const isFocused = focusedPath === node.path;
          const isActive = activePath === node.path;
          const isCut = cutPaths.some((path) => node.path === path || isInside(path, node.path));
          const isDropTarget = isDirectory && dropPath === node.path;

          return (
            <Fragment key={node.path}>
              {isRenaming ? (
                renderEditor(row.depth, node.type)
              ) : (
                <div
                  id={`ftr-${index}`}
                  ref={(element) => {
                    if (element) rowRefs.current.set(node.path, element);
                    else rowRefs.current.delete(node.path);
                  }}
                  className={`tree-row ${isDirectory ? 'is-dir' : ''} ${
                    isSelected ? 'selected' : ''
                  } ${isFocused ? 'focused' : ''} ${isActive ? 'is-active' : ''} ${
                    isCut ? 'is-cut' : ''
                  } ${isDropTarget ? 'is-drop-target' : ''}`}
                  style={{ paddingLeft: 6 + row.depth * 12 }}
                  title={node.path}
                  role="treeitem"
                  aria-level={row.depth + 1}
                  aria-selected={isSelected}
                  aria-expanded={isDirectory ? isOpen : undefined}
                  draggable
                  onClick={(event) => onRowClick(row, event)}
                  onDoubleClick={() => onRowDoubleClick(row)}
                  onContextMenu={(event) => openContextMenu(row, event)}
                  onDragStart={(event) => beginDrag(node, event)}
                  onDragEnd={endDrag}
                  onDragOver={(event) => isDirectory && overFolder(node.path, event)}
                  onDragLeave={(event) => {
                    if ((event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) return;
                    if (dropPath === node.path) setDropPath(null);
                  }}
                  onDrop={(event) => isDirectory && dropInto(node.path, event)}
                >
                  <span className="twisty">
                    {isDirectory && (isOpen ? <ChevronDownIcon /> : <ChevronRightIcon />)}
                  </span>
                  <span className="node-icon">{isDirectory ? <FolderIcon /> : <FileIcon />}</span>
                  <span className="node-name">{highlight(node.name)}</span>
                </div>
              )}

              {isDirectory &&
                isOpen &&
                editing?.kind === 'create' &&
                editing.parentPath === node.path &&
                renderEditor(row.depth + 1, editing.type)}
            </Fragment>
          );
        })}

        {rows.length === 0 && (
          <div className="tree-empty">
            {query ? `No files match “${filter.trim()}”` : 'This folder is empty.'}
          </div>
        )}
      </div>

      {menu && (
        <div
          ref={menuRef}
          className="tree-context"
          style={{ left: menu.x, top: menu.y }}
          role="menu"
          onContextMenu={(event) => event.preventDefault()}
        >
          {menuItems()}
        </div>
      )}
    </div>
  );
}

function isInside(parentPath: string, childPath: string): boolean {
  return childPath.startsWith(`${parentPath}/`) || childPath.startsWith(`${parentPath}\\`);
}

function nameOf(filePath: string): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}
