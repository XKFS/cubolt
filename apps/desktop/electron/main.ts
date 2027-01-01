import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeTheme,
  screen,
  shell,
} from 'electron';
import type {
  BrowserWindowConstructorOptions,
  MessageBoxOptions,
  OpenDialogOptions,
  SaveDialogOptions,
} from 'electron';
import { watch } from 'node:fs';
import type { FSWatcher } from 'node:fs';
import { rm, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { installMenu } from './menu';
import {
  createEntry,
  isPathInside,
  readFileEntry,
  readFolderSnapshot,
  renameEntry,
  transferEntry,
  writeFileEntry,
} from './files';
import { projectName, readProjectFile, sanitizeFileName, writeProjectFile, writeSiteFile } from './projects';
import { listRecentItems } from './recents';
import { fetchRemoteText } from './remote';
import { captureUrl, isCaptureRequest } from './capture';
import { getPublishConfig, publishSnapshot, savePublishConfig } from './publish';
import {
  cloneGitRepo,
  commitGitChanges,
  initGitRepo,
  pullGitBranch,
  pushGitBranch,
  readGitDiff,
  readGitStatus,
  stageGitPaths,
  unstageGitPaths,
} from './git';
import type { GitCloneResult } from './shared';
import { isPublishAdapterId } from '@cubolt/publish';
import {
  addRecentFolder,
  addRecentPage,
  addRecentProject,
  clearAllRecents,
  clearRecentProjects,
  loadDesktopState,
  removeRecentValue,
  saveDesktopState,
} from './state';
import type { DesktopState, WindowBounds } from './state';
import { PROJECT_EXTENSION } from './shared';
import type {
  ConfirmRequest,
  CreateEntryRequest,
  DocumentState,
  ExportSiteFile,
  ExportSiteRequest,
  ExportSiteResult,
  FolderSnapshot,
  OpenProjectResult,
  ProjectDocument,
  PublishConfigInput,
  PublishRequest,
  RecentItemKind,
  RecentNote,
  RenameEntryRequest,
  SaveProjectRequest,
  SaveProjectResult,
  TransferEntryRequest,
  WriteFileRequest,
} from './shared';

app.setName('Cubolt');
if (process.platform === 'win32') {
  app.setAppUserModelId('dev.cubolt.studio');
}

const devServerUrl = process.env.CUBOLT_DEV_SERVER_URL?.trim() || null;

/**
 * Playwright launches Electron with `--inspect=0 --remote-debugging-port=0`.
 * Native dialogs are modal and cannot be dismissed from the page, so a probe
 * that forgets to stub one (or closes a dirty window) otherwise hangs until a
 * human clicks it. Treat those launches, and an explicit `CUBOLT_AUTOMATION=1`,
 * as automation: never show native UI.
 */
const automationMode =
  process.env.CUBOLT_AUTOMATION === '1' ||
  process.argv.includes('--inspect=0') ||
  process.argv.includes('--remote-debugging-port=0');

function installAutomationDialogs(): void {
  if (!automationMode) return;

  const target = dialog as unknown as {
    showOpenDialog: (...args: unknown[]) => Promise<{ canceled: boolean; filePaths: string[] }>;
    showSaveDialog: (...args: unknown[]) => Promise<{ canceled: boolean; filePath?: string }>;
    showMessageBox: (...args: unknown[]) => Promise<{ response: number; checkboxChecked: boolean }>;
    showErrorBox: (...args: unknown[]) => void;
  };

  // Return "canceled" rather than inventing a path. Probes that need a real
  // destination still replace these functions with a path of their own.
  target.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
  target.showSaveDialog = async () => ({ canceled: true });
  target.showMessageBox = async (...args) => {
    const options = args.find(
      (arg): arg is MessageBoxOptions =>
        typeof arg === 'object' &&
        arg !== null &&
        Array.isArray((arg as { buttons?: unknown }).buttons),
    );
    return { response: automationMessageBoxResponse(options), checkboxChecked: false };
  };
  target.showErrorBox = () => undefined;

  console.log('[cubolt] automation mode: native dialogs are disabled');
}

/** Prefer "Don't Save"/"Discard" so an automated run can always make progress. */
function automationMessageBoxResponse(options?: MessageBoxOptions): number {
  const buttons = options?.buttons ?? [];
  const discard = buttons.findIndex((label) => /don'?t save|discard/i.test(label));
  return discard >= 0 ? discard : options?.defaultId ?? 0;
}

installAutomationDialogs();

let state: DesktopState = {
  recentProjects: [],
  recentPages: [],
  recentFolders: [],
  windowBounds: null,
  folderPath: null,
};
let mainWindow: BrowserWindow | null = null;
let rendererReady = false;
let pendingOpenPath: string | null = findProjectArgument(process.argv);
let forceClose = false;
let closeInProgress = false;
let boundsTimer: NodeJS.Timeout | undefined;
let snapshotResolver: ((value: DocumentState | null) => void) | null = null;
let folderWatcher: FSWatcher | null = null;
let folderWatchTimer: NodeJS.Timeout | undefined;
let activeFolder: string | null = null;

let lastDocument: DocumentState = {
  filePath: null,
  displayName: 'Untitled',
  dirty: false,
  payload: null,
  fileDirtyNames: [],
};

const gotSingleInstanceLock = app.requestSingleInstanceLock({ file: pendingOpenPath });

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv, _workingDirectory, additionalData) => {
    const fileFromSecondInstance =
      (additionalData as { file?: string | null } | undefined)?.file ?? findProjectArgument(argv);

    if (!mainWindow) {
      if (fileFromSecondInstance) pendingOpenPath = fileFromSecondInstance;
      return;
    }

    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    if (fileFromSecondInstance) sendOpenPath(fileFromSecondInstance);
  });

  // macOS delivers Finder documents here. Registered now so a launch can queue
  // the path until the renderer has finished loading.
  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    sendOpenPath(filePath);
  });

  app.whenReady().then(bootstrap);

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

async function bootstrap(): Promise<void> {
  nativeTheme.themeSource = 'dark';
  state = await loadDesktopState();
  registerIpc();
  installMenu(showAbout);
  createWindow();
}

function createWindow(): void {
  const savedBounds = state.windowBounds && isBoundsOnScreen(state.windowBounds) ? state.windowBounds : null;
  const options: BrowserWindowConstructorOptions = {
    width: savedBounds?.width ?? 1440,
    height: savedBounds?.height ?? 900,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    title: 'Cubolt',
    backgroundColor: '#0b0e14',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  };

  if (savedBounds?.x !== undefined && savedBounds?.y !== undefined) {
    options.x = savedBounds.x;
    options.y = savedBounds.y;
  }

  // Windows: drop the native caption bar but keep the system min/max/close
  // buttons as an overlay. The renderer makes the top bar a drag region.
  if (process.platform === 'win32') {
    options.titleBarStyle = 'hidden';
    options.titleBarOverlay = {
      color: '#212121',
      symbolColor: '#dfdfdf',
      height: 46,
    };
  }

  const win = new BrowserWindow(options);
  mainWindow = win;
  rendererReady = false;

  win.once('ready-to-show', () => {
    if (savedBounds?.maximized) win.maximize();
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:)/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    const allowed = devServerUrl ? url.startsWith(devServerUrl) : url.startsWith('file://');
    if (!allowed) event.preventDefault();
  });

  // The native menu is gone, so development reload/DevTools need their own
  // shortcuts. They stay out of production builds.
  if (devServerUrl) {
    win.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      const key = input.key.toLowerCase();
      if (key === 'f12' || (input.control && input.shift && key === 'i')) {
        win.webContents.toggleDevTools();
        event.preventDefault();
      } else if (input.control && !input.shift && key === 'r') {
        win.webContents.reload();
        event.preventDefault();
      }
    });
  }

  win.webContents.on('did-finish-load', () => {
    rendererReady = true;
    const nextPath = pendingOpenPath;
    pendingOpenPath = null;
    if (nextPath) sendOpenPath(nextPath);
    updateWindowTitle();
  });

  win.on('resize', scheduleBoundsSave);
  win.on('move', scheduleBoundsSave);
  win.on('close', (event) => {
    void handleWindowClose(win, event);
  });
  win.on('closed', () => {
    if (boundsTimer) clearTimeout(boundsTimer);
    mainWindow = null;
    rendererReady = false;
  });

  if (devServerUrl) {
    void win.loadURL(devServerUrl).catch((error) => {
      console.error(`[cubolt] could not load ${devServerUrl}`, error);
    });
  } else {
    void win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html')).catch((error) => {
      console.error('[cubolt] could not load the packaged renderer', error);
    });
  }
}

function registerIpc(): void {
  ipcMain.on('document:update', (_event, documentState: unknown) => {
    if (!isDocumentState(documentState)) return;
    lastDocument = documentState;
    updateWindowTitle();
  });

  ipcMain.on('document:snapshot', (_event, documentState: unknown) => {
    const next = isDocumentState(documentState) ? documentState : null;
    if (next) {
      lastDocument = next;
      updateWindowTitle();
    }
    if (snapshotResolver) {
      const resolve = snapshotResolver;
      snapshotResolver = null;
      resolve(next);
    }
  });

  ipcMain.handle('project:open', async (): Promise<OpenProjectResult | null> => {
    const options: OpenDialogOptions = {
      title: 'Open Project',
      properties: ['openFile'],
      filters: [
        { name: 'Cubolt Project', extensions: [PROJECT_EXTENSION] },
        { name: 'All Files', extensions: ['*'] },
      ],
    };

    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);

    if (result.canceled || result.filePaths.length === 0) return null;
    return openProjectFromPath(result.filePaths[0]);
  });

  ipcMain.handle('project:read', async (_event, filePath: unknown): Promise<OpenProjectResult> => {
    if (typeof filePath !== 'string' || !filePath.trim()) {
      throw new Error('Invalid project path.');
    }
    return openProjectFromPath(filePath);
  });

  ipcMain.handle('project:save', async (_event, request: unknown): Promise<SaveProjectResult | null> => {
    if (!isSaveProjectRequest(request)) throw new Error('Invalid save request.');
    return saveDocument(request, false);
  });

  ipcMain.handle('project:save-as', async (_event, request: unknown): Promise<SaveProjectResult | null> => {
    if (!isSaveProjectRequest(request)) throw new Error('Invalid save request.');
    return saveDocument(request, true);
  });

  ipcMain.handle('site:export', async (_event, request: unknown): Promise<ExportSiteResult | null> => {
    if (!isExportSiteRequest(request)) throw new Error('Invalid export request.');
    return exportSite(request);
  });

  ipcMain.handle('dialog:confirm-discard', async (_event, displayName: unknown) => {
    const name = typeof displayName === 'string' && displayName.trim() ? displayName.trim() : 'this project';
    const result = await showMessageBox(mainWindow, {
      type: 'warning',
      title: 'Unsaved changes',
      message: `Save changes to “${name}” before continuing?`,
      detail: 'Your changes will be lost if you continue without saving.',
      buttons: ['Save', "Don't Save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });

    return result.response === 0 ? 'save' : result.response === 1 ? 'discard' : 'cancel';
  });

  ipcMain.handle('dialog:error', async (_event, request: unknown) => {
    const record = typeof request === 'object' && request !== null ? (request as Record<string, unknown>) : {};
    const message = typeof record.message === 'string' ? record.message : 'Something went wrong.';
    const detail = typeof record.detail === 'string' ? record.detail : undefined;
    await showMessageBox(mainWindow, { type: 'error', title: 'Cubolt', message, detail, buttons: ['OK'] });
  });

  /* Folder workspace ------------------------------------------------- */

  ipcMain.handle('folder:open', async (): Promise<FolderSnapshot | null> => {
    const options: OpenDialogOptions = {
      title: 'Open Folder',
      properties: ['openDirectory'],
    };

    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);

    if (result.canceled || result.filePaths.length === 0) return null;
    return activateFolder(result.filePaths[0]);
  });

  ipcMain.handle('folder:read', async (_event, rootPath: unknown): Promise<FolderSnapshot> => {
    if (typeof rootPath !== 'string' || !rootPath.trim()) throw new Error('Invalid folder path.');
    return activateFolder(rootPath);
  });

  ipcMain.handle('folder:close', async (): Promise<void> => {
    stopFolderWatcher();
    activeFolder = null;
    state.folderPath = null;
    await persistState();
  });

  ipcMain.handle('file:read', async (_event, filePath: unknown) => {
    const target = requireFolderEntry(filePath);
    return readFileEntry(target);
  });

  ipcMain.handle('file:write', async (_event, request: unknown) => {
    if (!isWriteFileRequest(request)) throw new Error('Invalid file write request.');
    return writeFileEntry(requireFolderEntry(request.path), request.content);
  });

  ipcMain.handle('file:create', async (_event, request: unknown) => {
    if (!isCreateEntryRequest(request)) throw new Error('Invalid create request.');
    return createEntry({ ...request, parentPath: requireFolderEntry(request.parentPath) });
  });

  ipcMain.handle('file:rename', async (_event, request: unknown) => {
    if (!isRenameEntryRequest(request)) throw new Error('Invalid rename request.');
    return renameEntry({ ...request, path: requireFolderEntry(request.path) });
  });

  ipcMain.handle('file:transfer', async (_event, request: unknown) => {
    if (!isTransferEntryRequest(request)) throw new Error('Invalid transfer request.');
    return transferEntry({
      path: requireFolderEntry(request.path),
      parentPath: requireFolderEntry(request.parentPath),
      copy: request.copy === true,
    });
  });

  ipcMain.handle('file:delete', async (_event, filePath: unknown): Promise<void> => {
    const target = requireFolderEntry(filePath);
    if (target === activeFolder) throw new Error('Close the folder instead of deleting it.');

    try {
      await shell.trashItem(target);
    } catch {
      await rm(target, { recursive: true, force: true });
    }
  });

  ipcMain.handle('app:reveal-path', async (_event, filePath: unknown): Promise<void> => {
    if (typeof filePath !== 'string' || !filePath.trim()) return;
    shell.showItemInFolder(path.resolve(filePath));
  });

  ipcMain.handle('app:info', async () => ({
    recentProjects: state.recentProjects,
    folderPath: state.folderPath,
    version: app.getVersion(),
    platform: process.platform,
    versions: {
      electron: process.versions.electron ?? '',
      chrome: process.versions.chrome ?? '',
      node: process.versions.node ?? '',
    },
  }));

  /* Project manager ------------------------------------------------- */

  ipcMain.handle('app:recent-list', async () => listRecentItems(state));

  ipcMain.handle('app:recent-note', async (_event, note: unknown) => {
    if (!isRecentNote(note)) throw new Error('Invalid recent item.');
    if (note.kind === 'page' && note.filePath) addRecentPage(state, note.filePath);
    await persistState();
    await broadcastRecentItems();
    return listRecentItems(state);
  });

  ipcMain.handle('app:recent-remove', async (_event, request: unknown) => {
    if (!isRecentRemoveRequest(request)) throw new Error('Invalid recent item.');
    removeRecentValue(state, request.id);
    await persistState();
    broadcastRecentProjects();
    await broadcastRecentItems();
    return listRecentItems(state);
  });

  ipcMain.handle('app:recent-clear', async (_event, kind: unknown): Promise<boolean> => {
    if (kind === 'all' || kind === undefined) {
      clearAllRecents(state);
    } else if (kind === 'project') {
      clearRecentProjects(state);
      state.recentPages = [];
      state.recentFolders = [];
    } else {
      throw new Error('Invalid recent kind.');
    }
    await persistState();
    broadcastRecentProjects();
    await broadcastRecentItems();
    return true;
  });

  ipcMain.handle('app:open-html', async (): Promise<string | null> => {
    const options: OpenDialogOptions = {
      title: 'Open HTML Page',
      properties: ['openFile'],
      filters: [
        { name: 'HTML Pages', extensions: ['html', 'htm', 'xhtml'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    };

    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);

    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
  });

  ipcMain.handle('site:fetch', async (_event, url: unknown) => {
    if (typeof url !== 'string' || !url.trim()) throw new Error('Enter a website address.');
    return fetchRemoteText(url);
  });

  ipcMain.handle('site:capture', async (event, request: unknown) => {
    if (!isCaptureRequest(request)) throw new Error('Enter a website address.');
    return captureUrl(request, (message) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('capture:progress', { url: request.url, message });
      }
    });
  });

  /* Source control -------------------------------------------------- */

  ipcMain.handle('git:status', async () => readGitStatus(requireActiveFolder()));

  ipcMain.handle('git:init', async () => initGitRepo(requireActiveFolder()));

  ipcMain.handle('git:stage', async (_event, paths: unknown) =>
    stageGitPaths(requireActiveFolder(), normalizeGitPathList(paths)),
  );

  ipcMain.handle('git:unstage', async (_event, paths: unknown) =>
    unstageGitPaths(requireActiveFolder(), normalizeGitPathList(paths)),
  );

  ipcMain.handle('git:commit', async (_event, message: unknown) => {
    if (typeof message !== 'string') throw new Error('Enter a commit message.');
    return commitGitChanges(requireActiveFolder(), message);
  });

  ipcMain.handle('git:diff', async (_event, request: unknown) => {
    const record =
      typeof request === 'object' && request !== null ? (request as Record<string, unknown>) : {};
    if (typeof record.path !== 'string') throw new Error('Invalid file path.');
    return readGitDiff(requireActiveFolder(), record.path, record.staged === true);
  });

  ipcMain.handle('git:push', async () => pushGitBranch(requireActiveFolder()));

  ipcMain.handle('git:pull', async () => pullGitBranch(requireActiveFolder()));

  ipcMain.handle('git:clone', async (_event, url: unknown): Promise<GitCloneResult | null> => {
    if (typeof url !== 'string' || !url.trim()) throw new Error('Enter a repository URL.');
    const options: OpenDialogOptions = {
      title: 'Choose where to clone the repository',
      properties: ['openDirectory', 'createDirectory'],
    };
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return null;
    return cloneGitRepo(url.trim(), result.filePaths[0]);
  });

  /* Publishing ------------------------------------------------------ */

  ipcMain.handle('publish:config', async () => getPublishConfig());

  ipcMain.handle('publish:save-config', async (_event, input: unknown) => {
    if (!isPublishConfigInput(input)) throw new Error('Invalid publish settings.');
    return savePublishConfig(input);
  });

  ipcMain.handle('publish:run', async (event, request: unknown) => {
    if (!isPublishRequest(request)) throw new Error('Invalid publish request.');
    return publishSnapshot(request, (message) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('publish:progress', { message });
      }
    });
  });

  ipcMain.handle('app:clear-recent', async (): Promise<string[]> => {
    clearRecentProjects(state);
    await persistState();
    broadcastRecentProjects();
    await broadcastRecentItems();
    return state.recentProjects;
  });

  ipcMain.handle('app:about', async (): Promise<void> => {
    showAbout();
  });

  ipcMain.on('app:quit', () => {
    app.quit();
  });

  ipcMain.handle('dialog:confirm', async (_event, request: unknown): Promise<boolean> => {
    if (!isConfirmRequest(request)) return false;

    const result = await showMessageBox(mainWindow, {
      type: request.destructive ? 'warning' : 'question',
      title: request.title || 'Cubolt',
      message: request.message,
      detail: request.detail,
      buttons: [request.confirmLabel || 'OK', 'Cancel'],
      defaultId: request.destructive ? 1 : 0,
      cancelId: 1,
      noLink: true,
    });

    return result.response === 0;
  });
}

async function activateFolder(rootPath: string): Promise<FolderSnapshot> {
  const snapshot = await readFolderSnapshot(rootPath);
  const sameFolder = activeFolder === snapshot.rootPath;

  activeFolder = snapshot.rootPath;

  if (!sameFolder) watchFolder(snapshot.rootPath);

  addRecentFolder(state, snapshot.rootPath);
  state.folderPath = snapshot.rootPath;
  await persistState();
  void broadcastRecentItems();

  return snapshot;
}

function requireFolderEntry(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Invalid path.');
  if (!activeFolder) throw new Error('Open a folder first.');

  const target = path.resolve(value);
  if (!isPathInside(activeFolder, target)) {
    throw new Error('That path is outside the open folder.');
  }
  return target;
}

function requireActiveFolder(): string {
  if (!activeFolder) throw new Error('Open a folder first.');
  return activeFolder;
}

function normalizeGitPathList(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string')) {
    throw new Error('Invalid file list.');
  }
  return value as string[];
}

function watchFolder(rootPath: string): void {
  stopFolderWatcher();

  try {
    folderWatcher = watch(rootPath, { recursive: true }, () => {
      clearTimeout(folderWatchTimer);
      folderWatchTimer = setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('folder:changed', rootPath);
        }
      }, 350);
    });
    folderWatcher.on('error', () => stopFolderWatcher());
  } catch (error) {
    // Recursive watching is not available on every platform/filesystem. The
    // explorer still works; it just will not auto-refresh on external edits.
    console.warn('[cubolt] folder watching is unavailable', error);
  }
}

function stopFolderWatcher(): void {
  clearTimeout(folderWatchTimer);
  folderWatchTimer = undefined;
  folderWatcher?.close();
  folderWatcher = null;
}

async function persistState(): Promise<void> {
  try {
    await saveDesktopState(state);
  } catch (error) {
    console.error('[cubolt] could not persist desktop state', error);
  }
}

async function openProjectFromPath(filePath: string): Promise<OpenProjectResult> {
  const payload = await readProjectFile(filePath);
  const name = projectName(filePath);

  // The renderer owns the live document. If loading the GrapesJS data fails,
  // the old document must stay dirty and unsaved; only the renderer knows that.
  await rememberProject(filePath);

  return { filePath, name, payload };
}

async function saveDocument(request: SaveProjectRequest, forceDialog: boolean): Promise<SaveProjectResult | null> {
  let target = forceDialog ? null : request.filePath || null;

  if (!target) {
    const defaultName = `${sanitizeFileName(request.suggestedName || 'Untitled')}.${PROJECT_EXTENSION}`;
    const defaultPath = request.filePath
      ? request.filePath
      : path.join(app.getPath('documents'), defaultName);

    const options: SaveDialogOptions = {
      title: forceDialog ? 'Save Project As' : 'Save Project',
      defaultPath,
      filters: [{ name: 'Cubolt Project', extensions: [PROJECT_EXTENSION] }],
    };

    const result = mainWindow
      ? await dialog.showSaveDialog(mainWindow, options)
      : await dialog.showSaveDialog(options);

    if (result.canceled || !result.filePath) return null;
    target = ensureExtension(result.filePath, PROJECT_EXTENSION);
  }

  await writeProjectFile(target, request.payload);
  const name = projectName(target);

  lastDocument = {
    filePath: target,
    displayName: name,
    dirty: false,
    payload: request.payload,
    fileDirtyNames: lastDocument.fileDirtyNames ?? [],
  };
  await rememberProject(target);
  updateWindowTitle();

  return { filePath: target, name };
}

async function exportSite(request: ExportSiteRequest): Promise<ExportSiteResult | null> {
  const files = Array.isArray(request.files) ? request.files : [];
  if (files.length) return exportSiteBundle(request, files);

  if (typeof request.html !== 'string') {
    throw new Error('There is nothing to export.');
  }

  const baseName = sanitizeFileName(request.suggestedName || 'index');
  const defaultPath = request.filePath
    ? path.join(path.dirname(request.filePath), `${baseName}.html`)
    : path.join(app.getPath('documents'), `${baseName}.html`);

  const options: SaveDialogOptions = {
    title: 'Export Site',
    defaultPath,
    filters: [{ name: 'HTML', extensions: ['html'] }],
  };

  const result = mainWindow
    ? await dialog.showSaveDialog(mainWindow, options)
    : await dialog.showSaveDialog(options);

  if (result.canceled || !result.filePath) return null;

  const filePath = ensureExtension(result.filePath, 'html');
  await writeSiteFile(filePath, request.html);
  return { filePath };
}

/**
 * A multi-page export is a folder. Every file is written relative to the chosen
 * folder; paths are validated so a generated bundle cannot escape it.
 */
async function exportSiteBundle(
  request: ExportSiteRequest,
  files: ExportSiteFile[],
): Promise<ExportSiteResult | null> {
  const options: OpenDialogOptions = {
    title: 'Export site to folder',
    defaultPath: request.filePath
      ? path.dirname(request.filePath)
      : app.getPath('documents'),
    properties: ['openDirectory', 'createDirectory'],
  };

  const result = mainWindow
    ? await dialog.showOpenDialog(mainWindow, options)
    : await dialog.showOpenDialog(options);

  if (result.canceled || result.filePaths.length === 0) return null;
  const root = result.filePaths[0];

  for (const file of files) {
    const relative = safeBundlePath(file.path);
    const target = path.join(root, ...relative.split('/'));
    if (!isPathInside(root, target)) {
      throw new Error(`Refusing to write outside the export folder: ${file.path}`);
    }
    await mkdir(path.dirname(target), { recursive: true });
    await writeSiteFile(target, file.content);
  }

  return { filePath: root, files: files.length };
}

function safeBundlePath(value: string): string {
  const clean = (value || '').replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!clean || clean.split('/').some((part) => part === '..' || part === '.')) {
    throw new Error(`Invalid bundle path: ${value}`);
  }
  return clean;
}

async function handleWindowClose(win: BrowserWindow, event: Electron.Event): Promise<void> {
  if (forceClose) {
    persistWindowState(win);
    return;
  }

  event.preventDefault();
  if (closeInProgress) return;
  closeInProgress = true;

  try {
    const fresh = await requestDocumentSnapshot(win);
    if (fresh) lastDocument = fresh;

    const dirtyFiles = lastDocument.fileDirtyNames ?? [];

    if (dirtyFiles.length > 0) {
      const choice = await showMessageBox(win, {
        type: 'warning',
        title: 'Unsaved file changes',
        message:
          dirtyFiles.length === 1
            ? `“${dirtyFiles[0]}” has unsaved changes.`
            : `${dirtyFiles.length} files have unsaved changes.`,
        detail: 'Save them from their tabs before closing. Closing now discards those changes.',
        buttons: ['Cancel', 'Discard Files'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });

      if (choice.response !== 1) return;
      lastDocument.fileDirtyNames = [];
    }

    if (!lastDocument.dirty) {
      forceClose = true;
      win.close();
      return;
    }

    const choice = await showMessageBox(win, {
      type: 'warning',
      title: 'Unsaved changes',
      message: `Save changes to “${lastDocument.displayName}” before closing?`,
      detail: 'Your changes will be lost if you close without saving.',
      buttons: ['Save', "Don't Save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });

    if (choice.response === 2) return;

    if (choice.response === 0) {
      if (!lastDocument.payload) {
        await showMessageBox(win, {
          type: 'error',
          title: 'Could not save',
          message: 'Cubolt did not receive the latest project data.',
          detail: 'The window was kept open. Try Save from the Cubolt menu.',
          buttons: ['OK'],
        });
        return;
      }

      const saved = await saveDocument(
        {
          payload: lastDocument.payload,
          filePath: lastDocument.filePath,
          suggestedName: lastDocument.displayName,
        },
        false,
      );

      if (!saved) return;
    }

    forceClose = true;
    win.close();
  } finally {
    closeInProgress = false;
  }
}

function requestDocumentSnapshot(win: BrowserWindow): Promise<DocumentState | null> {
  if (!rendererReady || win.isDestroyed()) return Promise.resolve(lastDocument);

  return new Promise((resolve) => {
    snapshotResolver = resolve;
    win.webContents.send('app:before-close');

    // The renderer normally answers immediately. If it is hung, fall back to the
    // last snapshot rather than leaving the window unclosable.
    setTimeout(() => {
      if (snapshotResolver === resolve) {
        snapshotResolver = null;
        resolve(lastDocument);
      }
    }, 1500);
  });
}

function sendOpenPath(filePath: string): void {
  if (!mainWindow || !rendererReady) {
    pendingOpenPath = filePath;
    return;
  }

  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
  mainWindow.webContents.send('project:open-path', filePath);
}

function scheduleBoundsSave(): void {
  if (boundsTimer) clearTimeout(boundsTimer);
  boundsTimer = setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) persistWindowState(mainWindow);
  }, 400);
}

function persistWindowState(win: BrowserWindow): void {
  if (win.isDestroyed()) return;

  const maximized = win.isMaximized();
  const bounds = maximized ? win.getNormalBounds() : win.getBounds();
  state.windowBounds = { ...bounds, maximized };
  void saveDesktopState(state).catch((error) => {
    console.error('[cubolt] could not persist window state', error);
  });
}

function updateWindowTitle(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  const mark = lastDocument.dirty ? '● ' : '';
  mainWindow.setTitle(`${mark}${lastDocument.displayName} — Cubolt`);

  // macOS document integration. Harmless elsewhere.
  if (process.platform === 'darwin') {
    mainWindow.setRepresentedFilename(lastDocument.filePath ?? '');
    mainWindow.setDocumentEdited(lastDocument.dirty);
  }
}

async function rememberProject(filePath: string): Promise<void> {
  addRecentProject(state, filePath);
  await persistState();
  broadcastRecentProjects();
  void broadcastRecentItems();
}

function broadcastRecentProjects(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('app:recent-changed', state.recentProjects);
}

async function broadcastRecentItems(): Promise<void> {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const items = await listRecentItems(state);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app:recent-items-changed', items);
    }
  } catch (error) {
    console.error('[cubolt] could not read the recent list', error);
  }
}

function showAbout(): void {
  // The renderer owns the About dialog (version, links, update check). The
  // macOS application menu routes here, so ask the window to open it.
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.webContents.send('app:show-about');
    return;
  }

  const options: MessageBoxOptions = {
    type: 'info',
    title: 'About Cubolt',
    message: `Cubolt ${app.getVersion()}`,
    detail: [
      'A developer-first website builder with clean HTML/CSS output.',
      '',
      `Electron ${process.versions.electron}`,
      `Chromium ${process.versions.chrome}`,
      `Node ${process.versions.node}`,
    ].join('\n'),
    buttons: ['OK'],
  };
  void dialog.showMessageBox(options);
}

function showMessageBox(win: BrowserWindow | null, options: MessageBoxOptions) {
  return win && !win.isDestroyed()
    ? dialog.showMessageBox(win, options)
    : dialog.showMessageBox(options);
}

function ensureExtension(filePath: string, extension: string): string {
  return path.extname(filePath).toLowerCase() === `.${extension}` ? filePath : `${filePath}.${extension}`;
}

function isBoundsOnScreen(bounds: WindowBounds): boolean {
  if (bounds.x === undefined || bounds.y === undefined) return true;

  return screen.getAllDisplays().some(({ workArea }) => {
    const overlapX = Math.max(
      0,
      Math.min(bounds.x! + bounds.width, workArea.x + workArea.width) - Math.max(bounds.x!, workArea.x),
    );
    const overlapY = Math.max(
      0,
      Math.min(bounds.y! + bounds.height, workArea.y + workArea.height) - Math.max(bounds.y!, workArea.y),
    );
    return overlapX >= 80 && overlapY >= 80;
  });
}

function findProjectArgument(argv: string[]): string | null {
  for (const argument of argv.slice(1)) {
    if (!argument || argument.startsWith('-')) continue;
    if (argument.toLowerCase().endsWith(`.${PROJECT_EXTENSION}`)) return argument;
  }
  return null;
}

function isDocumentState(value: unknown): value is DocumentState {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    (record.filePath === null || typeof record.filePath === 'string') &&
    typeof record.displayName === 'string' &&
    typeof record.dirty === 'boolean' &&
    (record.payload === null || isProjectPayload(record.payload)) &&
    (record.fileDirtyNames === undefined ||
      (Array.isArray(record.fileDirtyNames) &&
        record.fileDirtyNames.every((name) => typeof name === 'string')))
  );
}

function isSaveProjectRequest(value: unknown): value is SaveProjectRequest {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    isProjectPayload(record.payload) &&
    (record.filePath === undefined || record.filePath === null || typeof record.filePath === 'string') &&
    (record.suggestedName === undefined || typeof record.suggestedName === 'string')
  );
}

function isExportSiteRequest(value: unknown): value is ExportSiteRequest {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const hasFiles = Array.isArray(record.files) && record.files.length > 0;
  if (record.html !== undefined && typeof record.html !== 'string') return false;
  if (!hasFiles && typeof record.html !== 'string') return false;
  if (record.files !== undefined && !isExportFileArray(record.files)) return false;
  return (
    (record.suggestedName === undefined || typeof record.suggestedName === 'string') &&
    (record.filePath === undefined || record.filePath === null || typeof record.filePath === 'string')
  );
}

function isExportFileArray(value: unknown): value is ExportSiteFile[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (file) =>
      typeof file === 'object' &&
      file !== null &&
      typeof (file as ExportSiteFile).path === 'string' &&
      typeof (file as ExportSiteFile).content === 'string',
  );
}

function isProjectPayload(value: unknown): value is ProjectDocument {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    record.format === 'cubolt-project' &&
    typeof record.version === 'number' &&
    typeof record.savedAt === 'string' &&
    typeof record.project === 'object' &&
    record.project !== null
  );
}

function isWriteFileRequest(value: unknown): value is WriteFileRequest {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.path === 'string' && typeof record.content === 'string';
}

function isCreateEntryRequest(value: unknown): value is CreateEntryRequest {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.parentPath === 'string' &&
    typeof record.name === 'string' &&
    (record.type === 'file' || record.type === 'directory')
  );
}

function isRenameEntryRequest(value: unknown): value is RenameEntryRequest {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.path === 'string' && typeof record.name === 'string';
}

function isTransferEntryRequest(value: unknown): value is TransferEntryRequest {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.path === 'string' &&
    typeof record.parentPath === 'string' &&
    (record.copy === undefined || typeof record.copy === 'boolean')
  );
}

function isRecentNote(value: unknown): value is RecentNote {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    record.kind === 'page' &&
    typeof record.filePath === 'string' &&
    (record.label === undefined || typeof record.label === 'string')
  );
}

function isRecentRemoveRequest(value: unknown): value is { kind: RecentItemKind; id: string } {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    (record.kind === 'project' ||
      record.kind === 'page' ||
      record.kind === 'folder')
  );
}

function isConfirmRequest(value: unknown): value is ConfirmRequest {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.message === 'string' &&
    (record.title === undefined || typeof record.title === 'string') &&
    (record.detail === undefined || typeof record.detail === 'string') &&
    (record.confirmLabel === undefined || typeof record.confirmLabel === 'string') &&
    (record.destructive === undefined || typeof record.destructive === 'boolean')
  );
}

function isPublishConfigInput(value: unknown): value is PublishConfigInput {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    (record.adapter === undefined || isPublishAdapterId(record.adapter)) &&
    (record.token === undefined || typeof record.token === 'string') &&
    isStringRecordOrUndefined(record.values)
  );
}

function isPublishRequest(value: unknown): value is PublishRequest {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const hasFiles = Array.isArray(record.files) && record.files.length > 0;
  return (
    (hasFiles || typeof record.html === 'string') &&
    (record.files === undefined || isExportFileArray(record.files)) &&
    isPublishAdapterId(record.adapter) &&
    (record.title === undefined || typeof record.title === 'string') &&
    isStringRecordOrUndefined(record.values)
  );
}

function isStringRecordOrUndefined(value: unknown): boolean {
  if (value === undefined) return true;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return Object.values(value as Record<string, unknown>).every(
    (entry) => typeof entry === 'string',
  );
}
