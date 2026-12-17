import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export const PROJECT_TAB_ID = 'project';
/** No document is showing (every tab, including the project tab, is closed). */
export const NO_TAB_ID = '';

export interface FileTab {
  id: string;
  path: string;
  name: string;
  language: CuboltFileLanguage;
  kind: CuboltFileKind;
  /** Current text, or the data URL for images. */
  content: string;
  /** Last content written to disk. Images are never dirty. */
  savedContent: string;
  size: number;
  mime?: string;
  /** Opened by a single click and still replaceable. */
  preview: boolean;
}

export interface OpenFileOptions {
  forceNew?: boolean;
  preview?: boolean;
}

/** Where a moved or copied entry ended up. */
export interface FileTransfer {
  from: string;
  to: string;
}

export interface FileWorkspace {
  isDesktop: boolean;
  rootPath: string | null;
  rootName: string | null;
  tree: CuboltFileNode | null;
  loading: boolean;
  error: string | null;
  tabs: FileTab[];
  activeTabId: string;
  activeTab: FileTab | null;
  /** The project/designer tab is open in the strip. */
  projectOpen: boolean;
  isDirty: (tab: FileTab) => boolean;
  relativePath: (filePath: string) => string;
  openFolder: () => Promise<boolean>;
  openFolderPath: (folderPath: string) => Promise<boolean>;
  closeFolder: () => Promise<void>;
  refreshTree: () => Promise<void>;
  openFile: (filePath: string, options?: OpenFileOptions) => Promise<void>;
  moveTab: (tabId: string, toIndex: number) => void;
  activateTab: (tabId: string) => void;
  activateProject: () => void;
  closeTab: (tabId: string) => Promise<void>;
  closeActiveTab: () => Promise<void>;
  closeProjectTab: () => void;
  closeOtherTabs: (tabId: string) => Promise<void>;
  closeTabsToRight: (tabId: string) => Promise<void>;
  closeAllTabs: () => Promise<void>;
  closeSavedTabs: () => Promise<void>;
  copyPath: (filePath: string, relative?: boolean) => void;
  updateTabContent: (tabId: string, content: string) => void;
  saveTab: (tabId: string) => Promise<boolean>;
  saveActive: () => Promise<boolean>;
  createEntry: (parentPath: string, name: string, type: CuboltFsEntryType) => Promise<boolean>;
  newTextFile: () => Promise<boolean>;
  renameEntry: (filePath: string, name: string) => Promise<boolean>;
  deleteEntry: (filePath: string) => Promise<boolean>;
  deleteEntries: (filePaths: string[]) => Promise<boolean>;
  transferEntries: (filePaths: string[], parentPath: string, copy: boolean) => Promise<FileTransfer[] | null>;
  revealEntry: (filePath: string) => void;
}

export function useFileWorkspace(notify: (message: string) => void): FileWorkspace {
  const api = typeof window === 'undefined' ? undefined : window.cuboltDesktop;

  const [rootPath, setRootPath] = useState<string | null>(null);
  const [tree, setTree] = useState<CuboltFileNode | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tabs, setTabs] = useState<FileTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>(PROJECT_TAB_ID);
  const [projectOpen, setProjectOpen] = useState(true);

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeRef = useRef(activeTabId);
  activeRef.current = activeTabId;
  const projectOpenRef = useRef(projectOpen);
  projectOpenRef.current = projectOpen;
  const rootRef = useRef(rootPath);
  rootRef.current = rootPath;

  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const tabCounter = useRef(0);

  /**
   * Update the tab list and keep `tabsRef` in sync immediately. Several async
   * flows (opening files, saving) read the tab list right after an await, so a
   * render-late ref would let two racing opens create duplicate tabs.
   */
  const commitTabs = useCallback((update: (previous: FileTab[]) => FileTab[]): void => {
    const next = update(tabsRef.current);
    if (next === tabsRef.current) return;
    tabsRef.current = next;
    setTabs(next);
  }, []);

  const commitProjectOpen = useCallback((open: boolean) => {
    projectOpenRef.current = open;
    setProjectOpen(open);
  }, []);

  /** The tab to show once the active one goes away. */
  const fallbackTabId = useCallback((remaining: FileTab[]): string => {
    const last = remaining[remaining.length - 1];
    if (last) return last.id;
    return projectOpenRef.current ? PROJECT_TAB_ID : NO_TAB_ID;
  }, []);

  const refreshTree = useCallback(async (): Promise<void> => {
    const desktop = api;
    const root = rootRef.current;
    if (!desktop || !root) return;

    try {
      const snapshot = await desktop.readFolder(root);
      // Opening another folder while this read was in flight must not let the
      // old tree win the race.
      if (rootRef.current !== root) return;
      setTree(snapshot.tree);
      setError(null);
    } catch (cause) {
      if (rootRef.current === root) setError(errorMessage(cause));
    }
  }, [api]);

  // Restore the folder from the previous session.
  useEffect(() => {
    if (!api) return;
    let cancelled = false;

    void api
      .getInfo()
      .then(async (info) => {
        if (cancelled || !info.folderPath) return;
        try {
          const snapshot = await api.readFolder(info.folderPath);
          if (cancelled) return;
          // The user may have opened another folder while the previous one was
          // being restored. Their choice wins.
          if (rootRef.current && rootRef.current !== info.folderPath) return;
          rootRef.current = snapshot.rootPath;
          setRootPath(snapshot.rootPath);
          setTree(snapshot.tree);
        } catch {
          // The folder may have moved since the last session. Start empty.
        }
      })
      .catch((cause) => console.error('[cubolt] could not restore the folder', cause));

    return () => {
      cancelled = true;
    };
  }, [api]);

  // External changes (another editor, Explorer) refresh the tree.
  useEffect(() => {
    if (!api) return;
    return api.onFolderChanged((changedRoot) => {
      if (changedRoot === rootRef.current) void refreshTree();
    });
  }, [api, refreshTree]);

  const requestDiscard = useCallback(
    async (targets: FileTab[]): Promise<boolean> => {
      const dirty = targets.filter(isDirtyTab);
      if (dirty.length === 0) return true;

      const message =
        dirty.length === 1
          ? `Discard unsaved changes to ${dirty[0].name}?`
          : `Discard unsaved changes to ${dirty.length} files?`;
      const detail = dirty.map((tab) => tab.name).join(', ');

      if (api) {
        return api.confirm({ title: 'Unsaved changes', message, detail, confirmLabel: 'Discard', destructive: true });
      }
      return window.confirm(`${message}\n\n${detail}`);
    },
    [api],
  );

  const confirmDiscardTabs = useCallback(
    (): Promise<boolean> => requestDiscard(tabsRef.current),
    [requestDiscard],
  );

  const openFolder = useCallback(async (): Promise<boolean> => {
    if (!api) {
      notifyRef.current('Folder browsing is available in the desktop app.');
      return false;
    }
    if (!(await confirmDiscardTabs())) return false;

    setLoading(true);
    setError(null);

    try {
      const snapshot = await api.openFolder();
      if (!snapshot) return false;

      rootRef.current = snapshot.rootPath;
      setRootPath(snapshot.rootPath);
      setTree(snapshot.tree);
      commitTabs(() => []);
      commitProjectOpen(true);
      setActiveTabId(PROJECT_TAB_ID);
      notifyRef.current(`Opened ${snapshot.name}`);
      return true;
    } catch (cause) {
      setError(errorMessage(cause));
      notifyRef.current('Could not open the folder');
      return false;
    } finally {
      setLoading(false);
    }
  }, [api, commitProjectOpen, commitTabs, confirmDiscardTabs]);

  /** Open a known folder path, used by the project manager's recent list. */
  const openFolderPath = useCallback(
    async (folderPath: string): Promise<boolean> => {
      const desktop = api;
      if (!desktop) return false;
      if (!(await confirmDiscardTabs())) return false;

      setLoading(true);
      setError(null);

      try {
        const snapshot = await desktop.readFolder(folderPath);
        rootRef.current = snapshot.rootPath;
        setRootPath(snapshot.rootPath);
        setTree(snapshot.tree);
        commitTabs(() => []);
        commitProjectOpen(true);
        setActiveTabId(PROJECT_TAB_ID);
        notifyRef.current(`Opened ${snapshot.name}`);
        return true;
      } catch (cause) {
        setError(errorMessage(cause));
        notifyRef.current('Could not open that folder');
        return false;
      } finally {
        setLoading(false);
      }
    },
    [api, commitProjectOpen, commitTabs, confirmDiscardTabs],
  );

  const closeFolder = useCallback(async (): Promise<void> => {
    if (!api) return;
    if (!(await confirmDiscardTabs())) return;

    try {
      await api.closeFolder();
    } catch (cause) {
      console.error('[cubolt] could not close the folder', cause);
    }

    rootRef.current = null;
    setRootPath(null);
    setTree(null);
    commitTabs(() => []);
    commitProjectOpen(true);
    setActiveTabId(PROJECT_TAB_ID);
    setError(null);
  }, [api, commitProjectOpen, commitTabs, confirmDiscardTabs]);

  const openFile = useCallback(
    async (filePath: string, options: OpenFileOptions = {}): Promise<void> => {
      const desktop = api;
      if (!desktop) {
        notifyRef.current('File editing is available in the desktop app.');
        return;
      }

      // A plain open (or the second click of a double click) promotes a
      // preview tab to a permanent one instead of opening the file again.
      const activateExisting = (existing: FileTab): void => {
        if (!options.preview && existing.preview) {
          commitTabs((previous) =>
            previous.map((item) =>
              item.id === existing.id ? { ...item, preview: false } : item,
            ),
          );
        }
        setActiveTabId(existing.id);
      };

      const existingNow = tabsRef.current.find((tab) => tab.path === filePath);
      if (existingNow && !options.forceNew) {
        activateExisting(existingNow);
        return;
      }

      try {
        const result = await desktop.readFile(filePath);

        // The click that preceded a double click may have opened this file
        // while the read was in flight. Re-check the latest tabs so both opens
        // collapse into a single tab instead of leaving a duplicate.
        const existing = tabsRef.current.find((tab) => tab.path === result.path);
        if (existing && !options.forceNew) {
          activateExisting(existing);
          return;
        }

        const tab: FileTab = {
          id: `file-${++tabCounter.current}`,
          path: result.path,
          name: result.name,
          language: result.language,
          kind: result.kind,
          content: result.content,
          savedContent: result.content,
          size: result.size,
          mime: result.mime,
          preview: Boolean(options.preview),
        };

        commitTabs((previous) => {
          let next = previous;

          if (options.forceNew) {
            next = next.filter(
              (item) => !(item.path === result.path && item.preview && !isDirtyTab(item)),
            );
          } else if (options.preview) {
            // A single click reuses the current preview tab, like VS Code.
            next = next.filter((item) => !(item.preview && !isDirtyTab(item)));
          }

          return [...next, tab];
        });
        setActiveTabId(tab.id);
      } catch (cause) {
        notifyRef.current(errorMessage(cause));
      }
    },
    [api, commitTabs],
  );

  const activateTab = useCallback((tabId: string) => {
    setActiveTabId(tabId);
  }, []);

  const activateProject = useCallback(() => {
    commitProjectOpen(true);
    setActiveTabId(PROJECT_TAB_ID);
  }, [commitProjectOpen]);

  const closeProjectTab = useCallback(() => {
    if (!projectOpenRef.current) return;
    commitProjectOpen(false);
    if (activeRef.current === PROJECT_TAB_ID) {
      setActiveTabId(fallbackTabId(tabsRef.current));
    }
  }, [commitProjectOpen, fallbackTabId]);

  const closeTab = useCallback(
    async (tabId: string): Promise<void> => {
      if (tabId === PROJECT_TAB_ID) {
        closeProjectTab();
        return;
      }

      const current = tabsRef.current;
      const index = current.findIndex((tab) => tab.id === tabId);
      if (index < 0) return;

      const tab = current[index];
      if (!(await requestDiscard([tab]))) return;

      const remaining = current.filter((item) => item.id !== tabId);
      commitTabs(() => remaining);

      if (activeRef.current === tabId) {
        setActiveTabId(fallbackTabId(remaining));
      }
    },
    [closeProjectTab, commitTabs, fallbackTabId, requestDiscard],
  );

  /** Close a set of file tabs, asking once about any unsaved changes. */
  const closeFileTabs = useCallback(
    async (ids: Set<string>, includeProject = false): Promise<void> => {
      const current = tabsRef.current;
      const targets = current.filter((tab) => ids.has(tab.id));
      if (targets.length === 0 && !includeProject) return;
      if (!(await requestDiscard(targets))) return;

      const remaining = current.filter((tab) => !ids.has(tab.id));
      commitTabs(() => remaining);

      let stillHasProject = projectOpenRef.current;
      if (includeProject) {
        commitProjectOpen(false);
        stillHasProject = false;
      }

      const activeClosed =
        ids.has(activeRef.current) || (includeProject && activeRef.current === PROJECT_TAB_ID);
      if (activeClosed) {
        const last = remaining[remaining.length - 1];
        setActiveTabId(last?.id ?? (stillHasProject ? PROJECT_TAB_ID : NO_TAB_ID));
      }
    },
    [commitProjectOpen, commitTabs, requestDiscard],
  );

  const closeOtherTabs = useCallback(
    async (tabId: string): Promise<void> => {
      if (tabId === PROJECT_TAB_ID) {
        await closeFileTabs(new Set(tabsRef.current.map((tab) => tab.id)));
        return;
      }
      const ids = new Set(
        tabsRef.current.filter((tab) => tab.id !== tabId).map((tab) => tab.id),
      );
      await closeFileTabs(ids);
      setActiveTabId(tabId);
    },
    [closeFileTabs],
  );

  const closeTabsToRight = useCallback(
    async (tabId: string): Promise<void> => {
      const current = tabsRef.current;
      const index = current.findIndex((tab) => tab.id === tabId);
      if (index < 0) return;
      const ids = new Set(current.slice(index + 1).map((tab) => tab.id));
      await closeFileTabs(ids);
    },
    [closeFileTabs],
  );

  const closeAllTabs = useCallback(async (): Promise<void> => {
    await closeFileTabs(new Set(tabsRef.current.map((tab) => tab.id)), true);
  }, [closeFileTabs]);

  const closeSavedTabs = useCallback(async (): Promise<void> => {
    const ids = new Set(
      tabsRef.current.filter((tab) => !isDirtyTab(tab)).map((tab) => tab.id),
    );
    await closeFileTabs(ids);
  }, [closeFileTabs]);

  const closeActiveTab = useCallback(async (): Promise<void> => {
    if (activeRef.current === PROJECT_TAB_ID) {
      closeProjectTab();
      return;
    }
    if (activeRef.current !== NO_TAB_ID) await closeTab(activeRef.current);
  }, [closeProjectTab, closeTab]);

  const copyPath = useCallback((filePath: string, relative = false) => {
    if (!filePath) return;
    const text = relative ? relativeToRoot(rootRef.current, filePath) : filePath;
    const done = () => notifyRef.current(relative ? 'Copied relative path' : 'Copied path');
    const failed = () => notifyRef.current('Could not copy the path');

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(done, () => {
        // Electron can refuse the async clipboard; fall back to a selection.
        writeClipboardFallback(text) ? done() : failed();
      });
      return;
    }
    writeClipboardFallback(text) ? done() : failed();
  }, []);

  const updateTabContent = useCallback(
    (tabId: string, content: string) => {
      commitTabs((previous) =>
        previous.map((tab) =>
          tab.id === tabId && tab.content !== content ? { ...tab, content, preview: false } : tab,
        ),
      );
    },
    [commitTabs],
  );

  /** Move a file tab to a new position. The project tab stays pinned first. */
  const moveTab = useCallback(
    (tabId: string, toIndex: number) => {
      commitTabs((previous) => {
        const from = previous.findIndex((tab) => tab.id === tabId);
        if (from < 0) return previous;
        const target = Math.max(0, Math.min(toIndex, previous.length - 1));
        if (target === from) return previous;

        const next = [...previous];
        const [moved] = next.splice(from, 1);
        next.splice(target, 0, moved);
        return next;
      });
    },
    [commitTabs],
  );

  const saveTab = useCallback(
    async (tabId: string): Promise<boolean> => {
      const tab = tabsRef.current.find((item) => item.id === tabId);
      if (!tab || tab.kind !== 'text' || !api) return false;
      if (tab.content === tab.savedContent) return true;

      const content = tab.content;

      try {
        await api.writeFile({ path: tab.path, content });
        commitTabs((previous) =>
          previous.map((item) =>
            item.id === tabId && item.content === content ? { ...item, savedContent: content } : item,
          ),
        );
        notifyRef.current(`Saved ${tab.name}`);
        return true;
      } catch (cause) {
        notifyRef.current(errorMessage(cause));
        return false;
      }
    },
    [api, commitTabs],
  );

  const saveActive = useCallback(async (): Promise<boolean> => {
    if (activeRef.current === PROJECT_TAB_ID) return false;
    return saveTab(activeRef.current);
  }, [saveTab]);

  const createEntry = useCallback(
    async (parentPath: string, name: string, type: CuboltFsEntryType): Promise<boolean> => {
      if (!api) return false;

      try {
        const node = await api.createEntry({ parentPath, name, type });
        await refreshTree();
        if (type === 'file') await openFile(node.path);
        notifyRef.current(`Created ${node.name}`);
        return true;
      } catch (cause) {
        notifyRef.current(errorMessage(cause));
        return false;
      }
    },
    [api, openFile, refreshTree],
  );

  /** Create an empty text file in the folder root and open it in a tab. */
  const newTextFile = useCallback(async (): Promise<boolean> => {
    const root = rootRef.current;
    if (!root) {
      notifyRef.current('Open a folder to create a new file.');
      return false;
    }

    const taken = new Set((tree?.children ?? []).map((child) => child.name.toLowerCase()));
    let name = 'untitled.txt';
    for (let attempt = 2; taken.has(name); attempt += 1) name = `untitled-${attempt}.txt`;

    return createEntry(root, name, 'file');
  }, [createEntry, tree]);

  const renameEntry = useCallback(
    async (filePath: string, name: string): Promise<boolean> => {
      if (!api) return false;

      try {
        const node = await api.renameEntry({ path: filePath, name });
        await refreshTree();

        commitTabs((previous) =>
          previous.map((tab) => {
            if (tab.path === filePath) {
              return { ...tab, path: node.path, name: node.name };
            }
            if (isDescendant(filePath, tab.path)) {
              const nextPath = node.path + tab.path.slice(filePath.length);
              return { ...tab, path: nextPath };
            }
            return tab;
          }),
        );

        notifyRef.current(`Renamed to ${node.name}`);
        return true;
      } catch (cause) {
        notifyRef.current(errorMessage(cause));
        return false;
      }
    },
    [api, commitTabs, refreshTree],
  );

  const dropTabsForPaths = useCallback(
    (paths: string[]) => {
      if (paths.length === 0) return;
      const removed = tabsRef.current.filter((tab) =>
        paths.some((path) => tab.path === path || isDescendant(path, tab.path)),
      );
      if (removed.length === 0) return;

      const removedIds = new Set(removed.map((tab) => tab.id));
      const remaining = tabsRef.current.filter((tab) => !removedIds.has(tab.id));
      commitTabs(() => remaining);
      if (removedIds.has(activeRef.current)) {
        setActiveTabId(fallbackTabId(remaining));
      }
    },
    [commitTabs, fallbackTabId],
  );

  const applyTransfers = useCallback(
    (transfers: FileTransfer[]) => {
      if (transfers.length === 0) return;

      commitTabs((previous) =>
        previous.map((tab) => {
          for (const transfer of transfers) {
            if (tab.path === transfer.from) {
              return { ...tab, path: transfer.to, name: basename(transfer.to) };
            }
            if (isDescendant(transfer.from, tab.path)) {
              return { ...tab, path: transfer.to + tab.path.slice(transfer.from.length) };
            }
          }
          return tab;
        }),
      );
    },
    [commitTabs],
  );

  const deleteEntries = useCallback(
    async (filePaths: string[]): Promise<boolean> => {
      if (!api) return false;
      const targets = outermostPaths(filePaths);
      if (targets.length === 0) return false;

      const one = targets.length === 1;
      const label = one ? basename(targets[0]) : `${targets.length} items`;
      const confirmed = await api.confirm({
        title: 'Delete',
        message: one ? `Delete “${label}”?` : `Delete ${label}?`,
        detail: one ? 'It will be moved to the Recycle Bin.' : 'They will be moved to the Recycle Bin.',
        confirmLabel: 'Delete',
        destructive: true,
      });
      if (!confirmed) return false;

      const deleted: string[] = [];
      for (const target of targets) {
        try {
          await api.deleteEntry(target);
          deleted.push(target);
        } catch (cause) {
          notifyRef.current(errorMessage(cause));
        }
      }

      if (deleted.length > 0) {
        dropTabsForPaths(deleted);
        await refreshTree();
        notifyRef.current(`Deleted ${one ? label : `${deleted.length} items`}`);
      }
      return deleted.length > 0;
    },
    [api, dropTabsForPaths, refreshTree],
  );

  const deleteEntry = useCallback(
    async (filePath: string): Promise<boolean> => deleteEntries([filePath]),
    [deleteEntries],
  );

  const transferEntries = useCallback(
    async (filePaths: string[], parentPath: string, copy: boolean): Promise<FileTransfer[] | null> => {
      if (!api) return null;

      // Moving into the folder an entry already lives in is a no-op.
      const targets = outermostPaths(filePaths).filter(
        (path) => copy || dirname(path) !== trimTrailingSeparators(parentPath),
      );
      if (targets.length === 0) return [];

      const transfers: FileTransfer[] = [];
      for (const path of targets) {
        try {
          transfers.push(await api.transferEntry({ path, parentPath, copy }));
        } catch (cause) {
          notifyRef.current(errorMessage(cause));
          break;
        }
      }

      if (transfers.length > 0) {
        applyTransfers(transfers);
        await refreshTree();
        const label = transfers.length === 1 ? basename(transfers[0].to) : `${transfers.length} items`;
        notifyRef.current(`${copy ? 'Copied' : 'Moved'} ${label}`);
      }
      return transfers;
    },
    [api, applyTransfers, refreshTree],
  );

  const revealEntry = useCallback(
    (filePath: string) => {
      void api?.revealPath(filePath);
    },
    [api],
  );

  const relativePath = useCallback(
    (filePath: string) => relativeToRoot(rootPath, filePath),
    [rootPath],
  );

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) ?? null,
    [tabs, activeTabId],
  );

  const rootName = rootPath ? basename(rootPath) : null;

  return {
    isDesktop: Boolean(api),
    rootPath,
    rootName,
    tree,
    loading,
    error,
    tabs,
    activeTabId,
    activeTab,
    projectOpen,
    isDirty: isDirtyTab,
    relativePath,
    openFolder,
    openFolderPath,
    closeFolder,
    refreshTree,
    openFile,
    moveTab,
    activateTab,
    activateProject,
    closeTab,
    closeActiveTab,
    closeProjectTab,
    closeOtherTabs,
    closeTabsToRight,
    closeAllTabs,
    closeSavedTabs,
    copyPath,
    updateTabContent,
    saveTab,
    saveActive,
    createEntry,
    newTextFile,
    renameEntry,
    deleteEntry,
    deleteEntries,
    transferEntries,
    revealEntry,
  };
}

export function isDirtyTab(tab: FileTab): boolean {
  return tab.kind === 'text' && tab.content !== tab.savedContent;
}

export function relativeToRoot(rootPath: string | null, filePath: string): string {
  if (!rootPath) return filePath;
  const root = rootPath.replace(/[\\/]+$/, '');
  if (filePath === root) return basename(filePath);
  if (filePath.startsWith(`${root}/`) || filePath.startsWith(`${root}\\`)) {
    return filePath.slice(root.length + 1);
  }
  return filePath;
}

function isDescendant(parentPath: string, childPath: string): boolean {
  return childPath.startsWith(`${parentPath}/`) || childPath.startsWith(`${parentPath}\\`);
}

/** Drop entries that live inside another selected entry. */
function outermostPaths(paths: string[]): string[] {
  const unique = [...new Set(paths.filter(Boolean))];
  return unique.filter((path) => !unique.some((other) => other !== path && isDescendant(other, path)));
}

function trimTrailingSeparators(value: string): string {
  return value.length > 1 ? value.replace(/[\\/]+$/, '') : value;
}

function dirname(filePath: string): string {
  const trimmed = trimTrailingSeparators(filePath);
  const index = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  return index > 0 ? trimmed.slice(0, index) : trimmed;
}

function basename(filePath: string): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error ?? 'Unknown error');
}

/** Copy without the async Clipboard API (older renderers, denied permissions). */
function writeClipboardFallback(text: string): boolean {
  try {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    field.style.pointerEvents = 'none';
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    return ok;
  } catch {
    return false;
  }
}
