import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CodePanel } from './code/CodePanel';
import { useDesktopProject } from './desktop/useDesktopProject';
import { useEditor } from './editor/useEditor';
import { InspectorSearch } from './editor/InspectorSearch';
import { isHtmlPage } from './editor/site-import';
import { FileExplorer } from './files/FileExplorer';
import { FrameworkFileExplorer } from './files/FrameworkFileExplorer';
import { FileView } from './files/FileView';
import { preferredFrameworkFile } from './editor/framework-project';
import { PROJECT_TAB_ID, useFileWorkspace } from './files/useFileWorkspace';
import { PagesPanel } from './pages/PagesPanel';
import { readComponentLink, readPageEntries } from './pages/page-model';
import { AboutDialog } from './about/AboutDialog';
import { AppMenu } from './chrome/AppMenu';
import { AboutMenu } from './chrome/AboutMenu';
import { FileMenu } from './chrome/FileMenu';
import { Sidebar } from './chrome/Sidebar';
import type { SidebarHandle, SidebarSectionId } from './chrome/Sidebar';
import { TabStrip } from './chrome/TabStrip';
import {
  EditorIcon,
  PlayIcon,
  ProjectManagerIcon,
  RedoIcon,
  RefreshIcon,
  RevealInFileManagerIcon,
  UndoIcon,
} from './chrome/icons';
import { openInFileManagerLabel } from './chrome/platform';
import { HomeScreen } from './home/HomeScreen';
import { useRecentItems } from './home/useRecentItems';
import { ExportDialog } from './desktop/ExportDialog';
import { PublishDialog } from './desktop/PublishDialog';
import { GitPanel } from './git/GitPanel';

type ViewMode = 'design' | 'code' | 'dual';
type DualLayout = 'side' | 'stack';
type InspectorTab = 'style' | 'settings';

const SIDE_MIN_WIDTH = 300;
const SIDE_MAX_WIDTH = 1100;

const INSPECTOR_TABS: { id: InspectorTab; label: string }[] = [
  { id: 'style', label: 'Style' },
  { id: 'settings', label: 'Settings' },
];

const DEVICES = [
  { id: 'desktop', label: 'Desktop' },
  { id: 'tablet', label: 'Tablet' },
  { id: 'mobile', label: 'Mobile' },
];

const iconProps = {
  viewBox: '0 0 16 16',
  width: 14,
  height: 14,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.4,
  'aria-hidden': true,
} as const;

const IconSide = () => (
  <svg {...iconProps}>
    <rect x="1.5" y="2.5" width="5" height="11" rx="1" />
    <rect x="9.5" y="2.5" width="5" height="11" rx="1" />
  </svg>
);

const IconStack = () => (
  <svg {...iconProps}>
    <rect x="2.5" y="1.5" width="11" height="5" rx="1" />
    <rect x="2.5" y="9.5" width="11" height="5" rx="1" />
  </svg>
);

export function App() {
  const { editor, canvasHost, blocksHost, layersHost, stylesHost, traitsHost, selectorsHost } = useEditor();

  const [view, setView] = useState<ViewMode>('design');
  const [dualLayout, setDualLayout] = useState<DualLayout>('side');
  const [device, setDevice] = useState('desktop');
  const [preview, setPreview] = useState(false);
  const [toast, setToast] = useState('');
  const [sideWidth, setSideWidth] = useState(SIDE_MIN_WIDTH);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('style');
  const [stackHeight, setStackHeight] = useState(360);
  const [openMenu, setOpenMenu] = useState<'app' | 'file' | 'about' | null>(null);
  const [managerOpen, setManagerOpen] = useState(true);
  const [managerActive, setManagerActive] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [frameworkFile, setFrameworkFile] = useState<string | null>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const designPanelRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<SidebarHandle>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 1600);
  }, []);

  const files = useFileWorkspace(notify);

  /** The editor is the default surface; the project manager is a tab in it. */
  const showEditor = useCallback(() => setManagerActive(false), []);
  const openManager = useCallback(() => {
    setManagerOpen(true);
    setManagerActive(true);
  }, []);
  const closeManager = useCallback(() => {
    setManagerActive(false);
    setManagerOpen(false);
  }, []);

  const revealLeft = useCallback(
    (id: SidebarSectionId) => {
      if (id !== 'files' && id !== 'git' && files.activeTabId !== PROJECT_TAB_ID) files.activateProject();
      sidebarRef.current?.reveal(id);
      showEditor();
    },
    [files, showEditor],
  );
  const recent = useRecentItems(notify);
  const dirtyFileNamesKey = files.tabs
    .filter((tab) => tab.kind === 'text' && tab.content !== tab.savedContent)
    .map((tab) => tab.name)
    .join('\u0000');
  const dirtyFileNames = useMemo(
    () => (dirtyFileNamesKey ? dirtyFileNamesKey.split('\u0000') : []),
    [dirtyFileNamesKey],
  );

  const handleLoaded = useCallback(() => {
    setFrameworkFile(null);
    files.activateProject();
    setHasSession(true);
    showEditor();
  }, [files, showEditor]);
  const openExport = useCallback(() => setExportOpen(true), []);
  const openAbout = useCallback(() => setAboutOpen(true), []);
  const handleAboutRequested = useCallback(() => openAbout(), [openAbout]);

  const desktop = useDesktopProject(editor, notify, dirtyFileNames, {
    onLoaded: handleLoaded,
    onExportRequested: openExport,
    onAboutRequested: handleAboutRequested,
  });

  const projectActive = !managerActive && files.activeTabId === PROJECT_TAB_ID;
  const activeFile = managerActive ? null : files.activeTab;
  const noTabs = files.tabs.length === 0 && !files.projectOpen;
  const frameworkProject = desktop.frameworkProject;
  const activeFrameworkFile = frameworkProject
    ? frameworkFile && frameworkProject.files.some((file) => file.path === frameworkFile)
      ? frameworkFile
      : preferredFrameworkFile(frameworkProject)
    : null;
  const openFrameworkFile = useCallback(
    (filePath: string) => {
      setFrameworkFile(filePath);
      files.activateProject();
      showEditor();
      setView('code');
    },
    [files, showEditor],
  );

  const openInDesigner = useCallback(
    async (filePath: string, html?: string) => {
      if (!(await desktop.importSite(filePath, html))) return;
      // Keep the user's current view. Opening a second page in Code should not
      // throw them back to Design (and vice versa).
      files.activateProject();
      showEditor();
      setHasSession(true);
    },
    [desktop, files, showEditor],
  );

  const openFolderFromHome = useCallback(async () => {
    if (!(await files.openFolder())) return;
    revealLeft('files');
    setHasSession(true);
  }, [files, revealLeft]);

  const newTextFile = useCallback(async () => {
    if (await files.newTextFile()) showEditor();
  }, [files, showEditor]);

  const openRecentItem = useCallback(
    async (item: CuboltRecentItem) => {
      if (item.kind === 'project') {
        if (await desktop.openPath(item.id)) {
          showEditor();
          setHasSession(true);
        }
      } else if (item.kind === 'page') {
        await openInDesigner(item.id);
      } else if (item.kind === 'folder') {
        if (await files.openFolderPath(item.id)) {
          revealLeft('files');
          setHasSession(true);
        }
      }
    },
    [desktop, files, openInDesigner, revealLeft, showEditor],
  );

  const startNewProject = useCallback(async () => {
    if (await desktop.newProject()) {
      showEditor();
      setHasSession(true);
    }
  }, [desktop, showEditor]);

  const openProject = useCallback(async () => {
    if (await desktop.open()) {
      showEditor();
      setHasSession(true);
    }
  }, [desktop, showEditor]);

  const importHtml = useCallback(async () => {
    if (await desktop.openHtmlDialog()) {
      showEditor();
      setHasSession(true);
    }
  }, [desktop, showEditor]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Feature panels (Layout, Typography, Spacing, Gradient) report clipboard and
  // preset messages through a DOM event rather than reaching into React.
  useEffect(() => {
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string } | string>).detail;
      const message = typeof detail === 'string' ? detail : detail?.message;
      if (message) notify(message);
    };
    window.addEventListener('cubolt:toast', onToast);
    return () => window.removeEventListener('cubolt:toast', onToast);
  }, [notify]);

  // Selecting a link or button is the entry point to the destination picker.
  useEffect(() => {
    if (!editor) return;
    const onSelected = () => {
      const link = readComponentLink(editor.getSelected?.());
      if (link) revealLeft('pages');
    };
    editor.on('component:selected', onSelected);
    return () => editor.off('component:selected', onSelected);
  }, [editor, revealLeft]);

  // Keep the topbar device switcher in step when the Selector card's
  // breakpoint tabs (or any other editor surface) change the device.
  useEffect(() => {
    if (!editor) return;
    const api = editor as unknown as { getDevice?: () => unknown };
    const onDevice = (next?: { id?: string; get?: (key: string) => unknown }) => {
      const id =
        next?.id ||
        (next?.get?.('id') as string) ||
        (api.getDevice?.() as string) ||
        'desktop';
      setDevice(id);
    };
    editor.on('device:select', onDevice as never);
    const current = api.getDevice?.();
    if (typeof current === 'string' && current) setDevice(current);
    return () => editor.off('device:select', onDevice as never);
  }, [editor]);

  // The canvas host stays mounted in every view so GrapesJS keeps its DOM.
  // Coming back from a hidden stage or the project manager needs a re-measure.
  useEffect(() => {
    if (!editor || !projectActive || view === 'code') return;
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => editor.refresh());
    });
    return () => cancelAnimationFrame(raf);
  }, [editor, projectActive, view, dualLayout]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod || event.altKey) return;

      const key = event.key.toLowerCase();

      if (key === 'h' && event.shiftKey) {
        event.preventDefault();
        openManager();
        return;
      }

      if (key === 's') {
        event.preventDefault();
        if (projectActive || managerActive) void desktop.save(event.shiftKey);
        else void files.saveActive();
        return;
      }

      if (key === 'o' && event.shiftKey) {
        event.preventDefault();
        void openFolderFromHome();
        return;
      }

      if (key === 'o') {
        event.preventDefault();
        void openProject();
        return;
      }

      if (key === 'n' && !event.shiftKey) {
        event.preventDefault();
        void startNewProject();
        return;
      }

      if (key === 'e' && !event.shiftKey) {
        event.preventDefault();
        openExport();
        return;
      }

      if (key === 'w' && !event.shiftKey) {
        event.preventDefault();
        if (managerActive) closeManager();
        else void files.closeActiveTab();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    closeManager,
    desktop,
    files,
    managerActive,
    openExport,
    openFolderFromHome,
    openManager,
    openProject,
    projectActive,
    startNewProject,
  ]);

  const selectDevice = (id: string) => {
    setDevice(id);
    showEditor();
    editor?.setDevice(id);
  };

  const chooseView = (next: ViewMode) => {
    setView(next);
    showEditor();
  };

  const chooseDualLayout = (next: DualLayout) => {
    setDualLayout(next);
    showEditor();
  };

  const togglePreview = () => {
    if (!editor) return;
    if (preview) {
      editor.stopCommand('core:preview');
    } else {
      editor.runCommand('core:preview');
    }
    setPreview(!preview);
  };

  const startSideResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = sideWidth;

    const onMove = (move: PointerEvent) => {
      const next = startWidth - (move.clientX - startX);
      setSideWidth(Math.max(SIDE_MIN_WIDTH, Math.min(SIDE_MAX_WIDTH, next)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.classList.remove('resizing');
    };

    document.body.classList.add('resizing');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startStackResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = stackHeight;
    const frameHeight = workspaceRef.current?.getBoundingClientRect().height ?? 640;

    const onMove = (move: PointerEvent) => {
      // The code pane is below the splitter: dragging up makes it taller.
      const next = startHeight - (move.clientY - startY);
      setStackHeight(Math.max(180, Math.min(frameHeight - 220, next)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.classList.remove('resizing-row');
    };

    document.body.classList.add('resizing-row');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Opening a file from the sidebar while the manager is showing must reveal
  // the file, not leave the user staring at the project manager.
  const explorerWorkspace = {
    ...files,
    openFile: (filePath: string, options?: Parameters<typeof files.openFile>[1]) => {
      showEditor();
      return files.openFile(filePath, options);
    },
  };

  const stageStyle =
    view === 'code'
      ? { gridTemplateColumns: 'minmax(0, 1fr)', gridTemplateRows: 'minmax(0, 1fr)' }
      : view === 'dual' && dualLayout === 'stack'
        ? {
            gridTemplateColumns: 'minmax(0, 1fr)',
            gridTemplateRows: `minmax(0, 1fr) 6px ${stackHeight}px`,
          }
        : {
            gridTemplateColumns: `minmax(0, 1fr) 6px ${sideWidth}px`,
            gridTemplateRows: 'minmax(0, 1fr)',
          };

  return (
    <div className={`app ${desktop.isDesktop && desktop.platform === 'win32' ? 'has-window-controls' : ''}`}>
      <header className="topbar">
        <AppMenu
          open={openMenu === 'app'}
          onToggle={() => setOpenMenu((menu) => (menu === 'app' ? null : 'app'))}
          onClose={() => setOpenMenu(null)}
          isDesktop={desktop.isDesktop}
          platform={desktop.platform}
          projectPath={desktop.filePath}
          projectDirty={desktop.dirty}
          folderName={files.rootName}
          onHome={openManager}
          onNewProject={() => void startNewProject()}
          onOpenProject={() => void openProject()}
          onOpenFolder={() => void openFolderFromHome()}
          onCloseFolder={() => void files.closeFolder()}
          onSave={() => void desktop.save(false)}
          onSaveAs={() => void desktop.save(true)}
          onExport={openExport}
          onPublish={() => setPublishOpen(true)}
          onRevealProject={() => {
            if (desktop.filePath) void window.cuboltDesktop?.revealPath(desktop.filePath);
          }}
          onAbout={openAbout}
          onQuit={desktop.quit}
        />

        <FileMenu
          open={openMenu === 'file'}
          onToggle={() => setOpenMenu((menu) => (menu === 'file' ? null : 'file'))}
          onClose={() => setOpenMenu(null)}
          isDesktop={desktop.isDesktop}
          projectDirty={desktop.dirty}
          folderName={files.rootName}
          onNewProject={() => void startNewProject()}
          onOpenProject={() => void openProject()}
          onOpenFolder={() => void openFolderFromHome()}
          onCloseFolder={() => void files.closeFolder()}
          onSave={() => void desktop.save(false)}
          onSaveAs={() => void desktop.save(true)}
          onExport={openExport}
          onPublish={() => setPublishOpen(true)}
        />

        <AboutMenu
          open={openMenu === 'about'}
          onToggle={() => setOpenMenu((menu) => (menu === 'about' ? null : 'about'))}
          onClose={() => setOpenMenu(null)}
          onAbout={openAbout}
        />

        <div className="topbar-actions">
          {projectActive ? (
            <>
              <div className="segmented view-modes" role="tablist" aria-label="View">
                <button
                  role="tab"
                  aria-selected={view === 'design'}
                  className={view === 'design' ? 'active' : ''}
                  onClick={() => chooseView('design')}
                >
                  Design
                </button>
                <button
                  role="tab"
                  aria-selected={view === 'code'}
                  className={view === 'code' ? 'active' : ''}
                  onClick={() => chooseView('code')}
                >
                  Code
                </button>
                <button
                  role="tab"
                  aria-selected={view === 'dual'}
                  className={view === 'dual' ? 'active' : ''}
                  onClick={() => chooseView('dual')}
                >
                  Dual
                </button>
              </div>

              {view === 'dual' && (
                <div className="segmented layout-toggle" aria-label="Dual layout">
                  <button
                    className={dualLayout === 'side' ? 'active' : ''}
                    onClick={() => chooseDualLayout('side')}
                    title="Side by side"
                    aria-label="Side by side"
                  >
                    <IconSide />
                    Side
                  </button>
                  <button
                    className={dualLayout === 'stack' ? 'active' : ''}
                    onClick={() => chooseDualLayout('stack')}
                    title="Bottom up"
                    aria-label="Bottom up"
                  >
                    <IconStack />
                    Stack
                  </button>
                </div>
              )}

              <div className="devices">
                {DEVICES.map((item) => (
                  <button
                    key={item.id}
                    data-device={item.id}
                    className={device === item.id ? 'active' : ''}
                    onClick={() => selectDevice(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                className="icon-button"
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                onClick={() => editor?.UndoManager.undo()}
                disabled={!editor}
              >
                <UndoIcon />
              </button>
              <button
                className="icon-button"
                title="Redo (Ctrl+Shift+Z)"
                aria-label="Redo"
                onClick={() => editor?.UndoManager.redo()}
                disabled={!editor}
              >
                <RedoIcon />
              </button>
              <button
                className={`icon-button ${preview ? 'active' : ''}`}
                title="Preview"
                aria-label="Preview"
                onClick={togglePreview}
                disabled={!editor}
              >
                <PlayIcon />
              </button>
              <button className="ghost" onClick={openExport} disabled={!editor}>
                Export
              </button>
              <button
                className="primary"
                onClick={() => setPublishOpen(true)}
                disabled={!editor || !desktop.isDesktop}
              >
                Publish
              </button>
            </>
          ) : activeFile ? (
            <>
              <button
                className="ghost with-icon"
                title={openInFileManagerLabel(desktop.platform)}
                onClick={() => files.revealEntry(activeFile.path)}
              >
                <RevealInFileManagerIcon platform={desktop.platform} /> Open
              </button>
              {isHtmlPage(activeFile.name) && (
                <button
                  className="ghost"
                  title="Load this page and its local stylesheets into the visual editor"
                  onClick={() => void openInDesigner(activeFile.path, activeFile.content)}
                >
                  Edit in Designer
                </button>
              )}
              {activeFile.kind === 'text' && (
                <button
                  className="primary"
                  disabled={activeFile.content === activeFile.savedContent}
                  onClick={() => void files.saveTab(activeFile.id)}
                >
                  Save
                </button>
              )}
            </>
          ) : null}
        </div>
      </header>

      <div ref={workspaceRef} className="workspace">
        <Sidebar
          ref={sidebarRef}
          onNotify={notify}
          sections={[
            {
              id: 'pages',
              title: 'Pages',
              content: (
                <PagesPanel
                  editor={editor}
                  visible
                  onNotify={notify}
                  importActions={
                    desktop.isDesktop
                      ? {
                          addFromFile: desktop.addPageFromFile,
                          importFolder: desktop.importPageFolder,
                          addFromUrl: desktop.addPageFromUrl,
                        }
                      : undefined
                  }
                />
              ),
            },
            {
              id: 'files',
              title: 'Files',
              content: frameworkProject ? (
                <FrameworkFileExplorer
                  framework={frameworkProject}
                  activePath={activeFrameworkFile}
                  onOpenFile={openFrameworkFile}
                />
              ) : (
                <FileExplorer
                  workspace={explorerWorkspace}
                  platform={desktop.platform}
                  onOpenInDesigner={(filePath) => void openInDesigner(filePath)}
                  onNotify={notify}
                />
              ),
            },
            {
              id: 'git',
              title: 'Source Control',
              content: (
                <GitPanel
                  rootPath={files.rootPath}
                  rootName={files.rootName}
                  openFolder={() => files.openFolder()}
                  openFolderPath={(folderPath) => files.openFolderPath(folderPath)}
                  notify={notify}
                />
              ),
            },
            {
              id: 'blocks',
              title: 'Blocks',
              content: <div className="sidebar-manager-host" ref={blocksHost} />,
            },
            {
              id: 'layers',
              title: 'Layers',
              content: <div className="sidebar-manager-host" ref={layersHost} />,
            },
          ]}
        />

        <div className="workspace-main">
          <div className="workspace-doc-tabs">
            <TabStrip
              platform={desktop.platform}
              projectName={desktop.displayName}
              projectPath={desktop.filePath}
              projectDirty={desktop.dirty}
              projectActive={projectActive}
              projectOpen={files.projectOpen}
              managerOpen={managerOpen}
              managerActive={managerActive}
              tabs={files.tabs}
              activeTabId={files.activeTabId}
              onSelectManager={openManager}
              onCloseManager={closeManager}
              onSelectProject={() => {
                files.activateProject();
                showEditor();
              }}
              onSelectTab={(tabId) => {
                files.activateTab(tabId);
                showEditor();
              }}
              onCloseTab={(tabId) => void files.closeTab(tabId)}
              onMoveTab={files.moveTab}
              onCloseProject={files.closeProjectTab}
              onShowProject={() => {
                files.activateProject();
                showEditor();
              }}
              onCloseOthers={(tabId) => void files.closeOtherTabs(tabId)}
              onCloseTabsToRight={(tabId) => void files.closeTabsToRight(tabId)}
              onCloseAll={() => void files.closeAllTabs()}
              onCloseSaved={() => void files.closeSavedTabs()}
              onNewFile={() => void newTextFile()}
              onCopyPath={files.copyPath}
              onRevealPath={files.revealEntry}
            />
          </div>

          <div
            className={`stage ${projectActive ? `view-${view} layout-${dualLayout}` : 'is-file'}`}
            style={projectActive ? stageStyle : undefined}
          >
          <main className="pane-canvas">
            <div className="canvas-host" ref={canvasHost} />
          </main>

          <div className="splitter splitter-v" onPointerDown={startSideResize} />
          <div className="splitter splitter-h" onPointerDown={startStackResize} />

          <section className="pane-right">
            <div className={`cb-inspector ${view === 'design' ? '' : 'is-hidden'}`}>
              <div className="cb-inspector__tabs">
                <div className="cb-tabs cb-tabs--fill" role="tablist" aria-label="Inspector">
                  {INSPECTOR_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      className="cb-tab"
                      aria-selected={inspectorTab === tab.id}
                      onClick={() => setInspectorTab(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <InspectorSearch panelRef={designPanelRef} onSelectTab={setInspectorTab} />

              <div className="design-panel cb-inspector__scroll" ref={designPanelRef}>
                <div className="cb-inspector__pane" data-inspector-pane="style" hidden={inspectorTab !== 'style'}>
                  <section className="cb-group is-open cb-inspector__selector">
                    <div className="cb-group__head">
                      <span className="cb-group__toggle">Selector</span>
                      <div className="cb-group__tools">
                        <button
                          type="button"
                          className="cb-iconbtn"
                          data-selector-reset
                          title="Reset state"
                          aria-label="Reset state"
                        >
                          <RefreshIcon />
                        </button>
                      </div>
                    </div>
                    <div className="cb-group__body">
                      <div ref={selectorsHost} />
                      <div data-selector-state-host />
                    </div>
                  </section>
                  <div className="cb-inspector__styles" ref={stylesHost} />
                </div>

                <div className="cb-inspector__pane" data-inspector-pane="settings" hidden={inspectorTab !== 'settings'}>
                  <section className="cb-group is-open cb-inspector__attributes">
                    <div className="cb-group__head">
                      <span className="cb-group__toggle">Attributes</span>
                    </div>
                    <div className="cb-group__body">
                      <div ref={traitsHost} />
                    </div>
                  </section>
                </div>
              </div>
            </div>

            <div className={`code-panel-host ${view === 'design' ? 'is-hidden' : ''}`}>
              {editor && (
                <CodePanel
                  editor={editor}
                  visible={view !== 'design'}
                  focusOnShow={view === 'code'}
                  layoutKey={`${view}-${dualLayout}`}
                  framework={frameworkProject}
                  frameworkFile={activeFrameworkFile}
                  onFrameworkEdit={desktop.editFrameworkFile}
                />
              )}
            </div>
          </section>

          <div className="file-stage">
            {managerOpen && (
              <section className={`file-pane ${managerActive ? '' : 'is-hidden'}`}>
                <HomeScreen
                  isDesktop={desktop.isDesktop}
                  folderName={files.rootName}
                  hasProject={hasSession}
                  projectName={desktop.displayName}
                  projectDirty={desktop.dirty}
                  recent={recent}
                  onResumeProject={() => {
                    files.activateProject();
                    showEditor();
                  }}
                  onNewProject={() => void startNewProject()}
                  onOpenProject={() => void openProject()}
                  onOpenFolder={() => void openFolderFromHome()}
                  onImportHtml={() => void importHtml()}
                  onOpenRecent={(item) => void openRecentItem(item)}
                  onCaptureSite={(url, onProgress, options) =>
                    desktop.captureSite(url, onProgress, options)
                  }
                  onCreateTemplate={(template, format) =>
                    desktop.createFromTemplate(template, format)
                  }
                />
              </section>
            )}
            {noTabs ? (
              <div className={`cubolt-empty ${managerActive ? 'is-hidden' : ''}`} aria-label="No open tabs" />
            ) : (
              files.tabs.map((tab) => (
                <section
                  key={tab.id}
                  className={`file-pane ${!managerActive && tab.id === files.activeTabId ? '' : 'is-hidden'}`}
                >
                  <div className="file-content">
                    <FileView
                      tab={tab}
                      platform={desktop.platform}
                      visible={!managerActive && tab.id === files.activeTabId}
                      onChange={files.updateTabContent}
                      onReveal={files.revealEntry}
                    />
                  </div>
                </section>
              ))
            )}
          </div>
        </div>
        </div>
      </div>

      <ExportDialog
        open={exportOpen}
        pages={readPageEntries(editor).map((page) => ({
          path: page.path,
          title: page.title || page.name,
        }))}
        suggestedName={desktop.displayName}
        defaultFormat={desktop.defaultExportFormat}
        onClose={() => setExportOpen(false)}
        exportSite={desktop.exportProject}
      />

      <PublishDialog
        open={publishOpen}
        pageCount={readPageEntries(editor).length}
        onClose={() => setPublishOpen(false)}
        getConfig={desktop.getPublishConfig}
        saveConfig={desktop.savePublishConfig}
        publish={desktop.publishProject}
      />

      <AboutDialog
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        appVersion={desktop.appVersion}
        isDesktop={desktop.isDesktop}
        platform={desktop.platform}
        runtimeVersions={desktop.runtimeVersions}
      />

      <nav className="workspace-nav" aria-label="Workspace">
        <div className="workspace-nav-group" role="tablist" aria-label="Workspace">
          <button
            type="button"
            role="tab"
            aria-selected={managerActive}
            className={`status-nav-btn ${managerActive ? 'active' : ''}`}
            title="Project Manager (Ctrl+Shift+H)"
            onClick={openManager}
          >
            <ProjectManagerIcon />
            <span>Project Manager</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!managerActive}
            className={`status-nav-btn ${managerActive ? '' : 'active'}`}
            title="Editor"
            onClick={showEditor}
          >
            <EditorIcon />
            <span>Editor</span>
          </button>
        </div>
      </nav>

      <footer className="statusbar">
        {managerActive ? (
          <>
            <span className="status-item">
              <span className="dot ok" /> project manager
            </span>
          </>
        ) : (
          <>
            <span className="status-item">
              <span className="dot ok" /> two-way sync
            </span>
            <span className="status-item">grapesjs 0.23.9 (source)</span>
          </>
        )}
        {files.rootPath && (
          <span className="status-item" title={files.rootPath}>
            {files.rootName}
          </span>
        )}
        {!managerActive && desktop.isDesktop && (
          <span className="status-item" title={desktop.filePath ?? 'Not saved yet'}>
            <span className={`dot ${desktop.dirty ? 'pending' : 'ok'}`} />
            {desktop.dirty ? 'unsaved changes' : desktop.filePath ? 'saved' : 'not saved'}
          </span>
        )}
        <span className="status-item muted statusbar-hint">
          {managerActive
            ? `${recent.items.length} recent item${recent.items.length === 1 ? '' : 's'}`
            : projectActive
              ? view === 'design'
                ? 'Drag on the canvas; open Code to edit the same document as text.'
                : 'Edited in code is parsed back into the canvas on pause.'
              : activeFile
                ? `${activeFile.language} · ${activeFile.kind === 'text' && activeFile.content !== activeFile.savedContent ? 'unsaved changes' : 'saved'}`
                : noTabs
                  ? 'No open tabs.'
                  : 'Open a folder to browse files.'}
        </span>
        {toast && <span className="toast">{toast}</span>}
      </footer>
    </div>
  );
}
