import { contextBridge, ipcRenderer } from 'electron';
import type { IpcRendererEvent } from 'electron';
import type {
  AppInfo,
  CaptureBundle,
  CaptureProgress,
  CaptureRequest,
  ConfirmRequest,
  CreateEntryRequest,
  DiscardChoice,
  DocumentState,
  ExportSiteRequest,
  ExportSiteResult,
  FolderSnapshot,
  GitCloneResult,
  GitDiffResult,
  GitStatus,
  MenuCommand,
  OpenProjectResult,
  PublishConfigInput,
  PublishConfigView,
  PublishProgressEvent,
  PublishRequest,
  PublishResult,
  ReadFileResult,
  RecentItem,
  RecentItemKind,
  RecentNote,
  RemoteText,
  RenameEntryRequest,
  SaveProjectRequest,
  SaveProjectResult,
  TransferEntryRequest,
  WriteFileRequest,
  WriteFileResult,
} from './shared';

/**
 * The renderer gets exactly this surface. No Node.js, no filesystem, no
 * arbitrary IPC channel names.
 */
const api = {
  isDesktop: true as const,
  platform: process.platform,

  openProject: (): Promise<OpenProjectResult | null> => ipcRenderer.invoke('project:open'),

  readProject: (filePath: string): Promise<OpenProjectResult> =>
    ipcRenderer.invoke('project:read', filePath),

  saveProject: (request: SaveProjectRequest): Promise<SaveProjectResult | null> =>
    ipcRenderer.invoke('project:save', request),

  saveProjectAs: (request: SaveProjectRequest): Promise<SaveProjectResult | null> =>
    ipcRenderer.invoke('project:save-as', request),

  exportSite: (request: ExportSiteRequest): Promise<ExportSiteResult | null> =>
    ipcRenderer.invoke('site:export', request),

  confirmDiscard: (displayName: string): Promise<DiscardChoice> =>
    ipcRenderer.invoke('dialog:confirm-discard', displayName),

  confirm: (request: ConfirmRequest): Promise<boolean> =>
    ipcRenderer.invoke('dialog:confirm', request),

  showError: (message: string, detail?: string): Promise<void> =>
    ipcRenderer.invoke('dialog:error', { message, detail }),

  /* Folder explorer ------------------------------------------------- */

  openFolder: (): Promise<FolderSnapshot | null> => ipcRenderer.invoke('folder:open'),

  readFolder: (rootPath: string): Promise<FolderSnapshot> =>
    ipcRenderer.invoke('folder:read', rootPath),

  closeFolder: (): Promise<void> => ipcRenderer.invoke('folder:close'),

  readFile: (filePath: string): Promise<ReadFileResult> =>
    ipcRenderer.invoke('file:read', filePath),

  writeFile: (request: WriteFileRequest): Promise<WriteFileResult> =>
    ipcRenderer.invoke('file:write', request),

  createEntry: (request: CreateEntryRequest) => ipcRenderer.invoke('file:create', request),

  renameEntry: (request: RenameEntryRequest) => ipcRenderer.invoke('file:rename', request),

  transferEntry: (request: TransferEntryRequest) => ipcRenderer.invoke('file:transfer', request),

  deleteEntry: (filePath: string): Promise<void> => ipcRenderer.invoke('file:delete', filePath),

  revealPath: (filePath: string): Promise<void> => ipcRenderer.invoke('app:reveal-path', filePath),

  getInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:info'),

  openHtmlFile: (): Promise<string | null> => ipcRenderer.invoke('app:open-html'),

  fetchRemote: (url: string): Promise<RemoteText> => ipcRenderer.invoke('site:fetch', url),

  captureUrl: (request: CaptureRequest): Promise<CaptureBundle> =>
    ipcRenderer.invoke('site:capture', request),

  onCaptureProgress: (callback: (progress: CaptureProgress) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, progress: CaptureProgress) => callback(progress);
    ipcRenderer.on('capture:progress', listener);
    return () => ipcRenderer.removeListener('capture:progress', listener);
  },

  /* Source control -------------------------------------------------- */

  getGitStatus: (): Promise<GitStatus> => ipcRenderer.invoke('git:status'),

  initGitRepo: (): Promise<GitStatus> => ipcRenderer.invoke('git:init'),

  stageGit: (paths?: string[]): Promise<GitStatus> => ipcRenderer.invoke('git:stage', paths),

  unstageGit: (paths?: string[]): Promise<GitStatus> => ipcRenderer.invoke('git:unstage', paths),

  commitGit: (message: string): Promise<GitStatus> => ipcRenderer.invoke('git:commit', message),

  readGitDiff: (filePath: string, staged: boolean): Promise<GitDiffResult> =>
    ipcRenderer.invoke('git:diff', { path: filePath, staged }),

  cloneGitRepo: (url: string): Promise<GitCloneResult | null> =>
    ipcRenderer.invoke('git:clone', url),

  pushGit: (): Promise<GitStatus> => ipcRenderer.invoke('git:push'),

  pullGit: (): Promise<GitStatus> => ipcRenderer.invoke('git:pull'),

  /* Publishing ----------------------------------------------------- */

  getPublishConfig: (): Promise<PublishConfigView> => ipcRenderer.invoke('publish:config'),

  savePublishConfig: (input: PublishConfigInput): Promise<PublishConfigView> =>
    ipcRenderer.invoke('publish:save-config', input),

  publish: (request: PublishRequest): Promise<PublishResult> =>
    ipcRenderer.invoke('publish:run', request),

  onPublishProgress: (callback: (progress: PublishProgressEvent) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, progress: PublishProgressEvent) => callback(progress);
    ipcRenderer.on('publish:progress', listener);
    return () => ipcRenderer.removeListener('publish:progress', listener);
  },

  getRecentItems: (): Promise<RecentItem[]> => ipcRenderer.invoke('app:recent-list'),

  noteRecent: (note: RecentNote): Promise<RecentItem[]> =>
    ipcRenderer.invoke('app:recent-note', note),

  removeRecent: (kind: RecentItemKind, id: string): Promise<RecentItem[]> =>
    ipcRenderer.invoke('app:recent-remove', { kind, id }),

  clearRecents: (kind: 'all' | 'project' = 'all'): Promise<boolean> =>
    ipcRenderer.invoke('app:recent-clear', kind),

  clearRecentProjects: (): Promise<string[]> => ipcRenderer.invoke('app:clear-recent'),

  showAbout: (): Promise<void> => ipcRenderer.invoke('app:about'),

  quit: (): void => {
    ipcRenderer.send('app:quit');
  },

  onShowAbout: (callback: () => void): (() => void) => {
    const listener = () => callback();
    ipcRenderer.on('app:show-about', listener);
    return () => ipcRenderer.removeListener('app:show-about', listener);
  },

  /* Events ---------------------------------------------------------- */

  updateDocument: (documentState: DocumentState): void => {
    ipcRenderer.send('document:update', documentState);
  },

  onMenuCommand: (callback: (command: MenuCommand) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, command: MenuCommand) => callback(command);
    ipcRenderer.on('menu:command', listener);
    return () => ipcRenderer.removeListener('menu:command', listener);
  },

  onOpenPath: (callback: (filePath: string) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, filePath: string) => callback(filePath);
    ipcRenderer.on('project:open-path', listener);
    return () => ipcRenderer.removeListener('project:open-path', listener);
  },

  onRecentProjects: (callback: (filePaths: string[]) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, filePaths: string[]) => callback(filePaths);
    ipcRenderer.on('app:recent-changed', listener);
    return () => ipcRenderer.removeListener('app:recent-changed', listener);
  },

  onRecentItems: (callback: (items: RecentItem[]) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, items: RecentItem[]) => callback(items);
    ipcRenderer.on('app:recent-items-changed', listener);
    return () => ipcRenderer.removeListener('app:recent-items-changed', listener);
  },

  onFolderChanged: (callback: (rootPath: string) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, rootPath: string) => callback(rootPath);
    ipcRenderer.on('folder:changed', listener);
    return () => ipcRenderer.removeListener('folder:changed', listener);
  },

  /**
   * The main process asks for a fresh snapshot before showing the Save-on-close
   * prompt. This closes the gap between debounced snapshots and Ctrl+W.
   */
  onBeforeClose: (handler: () => DocumentState | Promise<DocumentState>): (() => void) => {
    const listener = async () => {
      let documentState: DocumentState | null = null;
      try {
        documentState = await handler();
      } catch (error) {
        console.error('[cubolt] could not collect the project before closing', error);
      }
      ipcRenderer.send('document:snapshot', documentState);
    };

    ipcRenderer.on('app:before-close', listener);
    return () => ipcRenderer.removeListener('app:before-close', listener);
  },
};

contextBridge.exposeInMainWorld('cuboltDesktop', api);
