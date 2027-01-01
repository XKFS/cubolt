/**
 * Mirror of the preload bridge contract in `apps/desktop/electron/shared.ts`.
 *
 * The renderer is also built for the plain web (Vite dev server, static deploy),
 * so every use of this API is optional and must degrade to browser behaviour.
 */
export {};

declare global {
  interface CuboltProjectDocument {
    format: 'cubolt-project';
    version: number;
    savedAt: string;
    project: unknown;
    /** Active page and other site-level state. */
    site?: unknown;
    /** Captured document metadata (head, base, language) for clean export. */
    source?: unknown;
  }

  interface CuboltDocumentState {
    filePath: string | null;
    displayName: string;
    dirty: boolean;
    payload: CuboltProjectDocument | null;
    fileDirtyNames?: string[];
  }

  interface CuboltOpenProjectResult {
    filePath: string;
    name: string;
    payload: CuboltProjectDocument;
  }

  interface CuboltSaveProjectResult {
    filePath: string;
    name: string;
  }

  interface CuboltSaveProjectRequest {
    payload: CuboltProjectDocument;
    filePath?: string | null;
    suggestedName?: string;
  }

  interface CuboltExportFile {
    /** Bundle-relative path, for example `about/index.html`. */
    path: string;
    content: string;
  }

  interface CuboltExportSiteRequest {
    html?: string;
    /** Files for a multi-page export. Takes precedence over `html`. */
    files?: CuboltExportFile[];
    suggestedName?: string;
    filePath?: string | null;
  }

  interface CuboltExportSiteResult {
    filePath: string;
    /** Number of files written for a bundle export. */
    files?: number;
  }

  /* Folder workspace ------------------------------------------------- */

  type CuboltFsEntryType = 'file' | 'directory';

  interface CuboltFileNode {
    name: string;
    path: string;
    type: CuboltFsEntryType;
    children?: CuboltFileNode[];
  }

  interface CuboltFolderSnapshot {
    rootPath: string;
    name: string;
    tree: CuboltFileNode;
  }

  type CuboltFileLanguage = 'html' | 'css' | 'javascript' | 'json' | 'markdown' | 'text' | 'image';
  type CuboltFileKind = 'text' | 'image' | 'binary';

  interface CuboltReadFileResult {
    path: string;
    name: string;
    kind: CuboltFileKind;
    language: CuboltFileLanguage;
    content: string;
    size: number;
    mtimeMs: number;
    mime?: string;
  }

  interface CuboltWriteFileRequest {
    path: string;
    content: string;
  }

  interface CuboltWriteFileResult {
    path: string;
    size: number;
    mtimeMs: number;
  }

  interface CuboltCreateEntryRequest {
    parentPath: string;
    name: string;
    type: CuboltFsEntryType;
  }

  interface CuboltRenameEntryRequest {
    path: string;
    name: string;
  }

  interface CuboltTransferEntryRequest {
    path: string;
    parentPath: string;
    copy?: boolean;
  }

  interface CuboltTransferEntryResult {
    from: string;
    to: string;
  }

  interface CuboltConfirmRequest {
    title?: string;
    message: string;
    detail?: string;
    confirmLabel?: string;
    destructive?: boolean;
  }

  interface CuboltAppRuntimeVersions {
    electron: string;
    chrome: string;
    node: string;
  }

  interface CuboltAppInfo {
    recentProjects: string[];
    folderPath: string | null;
    version: string;
    platform: string;
    versions?: CuboltAppRuntimeVersions;
  }

  type CuboltMenuCommand = 'new' | 'open' | 'save' | 'save-as' | 'export';
  type CuboltDiscardChoice = 'save' | 'discard' | 'cancel';

  type CuboltRecentItemKind = 'project' | 'page' | 'folder';

  interface CuboltRecentItem {
    kind: CuboltRecentItemKind;
    id: string;
    label: string;
    detail: string;
    filePath?: string;
    exists: boolean;
    mtimeMs?: number;
    size?: number;
  }

  interface CuboltRecentNote {
    kind: 'page';
    filePath?: string;
    label?: string;
  }

  interface CuboltRemoteText {
    requestedUrl: string;
    finalUrl: string;
    contentType: string;
    content: string;
    truncated: boolean;
  }

  interface CuboltCaptureViewport {
    width: number;
    height: number;
  }

  interface CuboltCaptureRequest {
    url: string;
    viewport?: CuboltCaptureViewport;
    settleMs?: number;
  }

  interface CuboltCaptureStats {
    title: string;
    framework: string[];
    sheets: number;
    rawSheets: number;
    cssomSheets: number;
    rules: number;
    inaccessibleSheets: number;
    constructedSheets: number;
    shadowRoots: number;
    removedEmbeds: number;
    removedInjected: number;
    canvases: number;
    domNodes: number;
    cssBytes: number;
    htmlBytes: number;
  }

  interface CuboltCaptureBundle {
    requestedUrl: string;
    finalUrl: string;
    title: string;
    framework: string[];
    html: string;
    css: string;
    stats: CuboltCaptureStats;
    externalStylesheets: string[];
  }

  interface CuboltCaptureProgress {
    url: string;
    message: string;
  }

  /* Source control --------------------------------------------------- */

  type CuboltGitCode = 'M' | 'A' | 'D' | 'R' | 'C' | 'T' | 'U' | '!' | string;

  interface CuboltGitFileChange {
    path: string;
    origPath?: string;
    status: string;
    code: CuboltGitCode;
    staged: boolean;
    unstaged: boolean;
    untracked: boolean;
    conflict: boolean;
  }

  interface CuboltGitCommit {
    hash: string;
    author: string;
    date: string;
    subject: string;
  }

  interface CuboltGitStatus {
    isRepo: boolean;
    rootPath: string;
    repoRoot: string | null;
    branch: string | null;
    detached: boolean;
    unborn: boolean;
    upstream: string | null;
    ahead: number;
    behind: number;
    staged: CuboltGitFileChange[];
    unstaged: CuboltGitFileChange[];
    conflicted: CuboltGitFileChange[];
    remotes: string[];
    commits: CuboltGitCommit[];
  }

  interface CuboltGitDiffResult {
    path: string;
    staged: boolean;
    diff: string;
    binary: boolean;
  }

  interface CuboltGitCloneResult {
    path: string;
    name: string;
  }

  /* Publishing ------------------------------------------------------- */

  type CuboltPublishAdapterId =
    | 'github-pr'
    | 'netlify'
    | 'vercel'
    | 'cloudflare-pages'
    | 'http';

  interface CuboltPublishAdapterState {
    values: Record<string, string>;
    hasToken: boolean;
    tokenPersisted: boolean;
  }

  interface CuboltPublishConfig {
    adapter: CuboltPublishAdapterId;
    adapters: Record<string, CuboltPublishAdapterState>;
    encryptionAvailable: boolean;
  }

  interface CuboltPublishConfigInput {
    adapter?: CuboltPublishAdapterId;
    values?: Record<string, string>;
    /** Applies to the selected adapter. Empty string clears the stored token. */
    token?: string;
  }

  interface CuboltPublishRequest {
    adapter: CuboltPublishAdapterId;
    /** Single-page HTML document. */
    html?: string;
    /** Multi-page bundle. Takes precedence over `html`. */
    files?: CuboltExportFile[];
    title?: string;
    values?: Record<string, string>;
  }

  interface CuboltPublishResultLink {
    label: string;
    href: string;
  }

  interface CuboltPublishResult {
    adapter: CuboltPublishAdapterId;
    url: string;
    label: string;
    message: string;
    links: CuboltPublishResultLink[];
    meta: Record<string, string | number>;
  }

  interface CuboltPublishProgress {
    message: string;
  }

  interface CuboltDesktopApi {
    readonly isDesktop: true;
    readonly platform: string;
    openProject(): Promise<CuboltOpenProjectResult | null>;
    readProject(filePath: string): Promise<CuboltOpenProjectResult>;
    saveProject(request: CuboltSaveProjectRequest): Promise<CuboltSaveProjectResult | null>;
    saveProjectAs(request: CuboltSaveProjectRequest): Promise<CuboltSaveProjectResult | null>;
    exportSite(request: CuboltExportSiteRequest): Promise<CuboltExportSiteResult | null>;
    confirmDiscard(displayName: string): Promise<CuboltDiscardChoice>;
    confirm(request: CuboltConfirmRequest): Promise<boolean>;
    showError(message: string, detail?: string): Promise<void>;
    openFolder(): Promise<CuboltFolderSnapshot | null>;
    readFolder(rootPath: string): Promise<CuboltFolderSnapshot>;
    closeFolder(): Promise<void>;
    readFile(filePath: string): Promise<CuboltReadFileResult>;
    writeFile(request: CuboltWriteFileRequest): Promise<CuboltWriteFileResult>;
    createEntry(request: CuboltCreateEntryRequest): Promise<CuboltFileNode>;
    renameEntry(request: CuboltRenameEntryRequest): Promise<CuboltFileNode>;
    transferEntry(request: CuboltTransferEntryRequest): Promise<CuboltTransferEntryResult>;
    deleteEntry(filePath: string): Promise<void>;
    revealPath(filePath: string): Promise<void>;
    getInfo(): Promise<CuboltAppInfo>;
    openHtmlFile(): Promise<string | null>;
    fetchRemote(url: string): Promise<CuboltRemoteText>;
    captureUrl(request: CuboltCaptureRequest): Promise<CuboltCaptureBundle>;
    onCaptureProgress(callback: (progress: CuboltCaptureProgress) => void): () => void;
    getGitStatus(): Promise<CuboltGitStatus>;
    initGitRepo(): Promise<CuboltGitStatus>;
    stageGit(paths?: string[]): Promise<CuboltGitStatus>;
    unstageGit(paths?: string[]): Promise<CuboltGitStatus>;
    commitGit(message: string): Promise<CuboltGitStatus>;
    readGitDiff(filePath: string, staged: boolean): Promise<CuboltGitDiffResult>;
    cloneGitRepo(url: string): Promise<CuboltGitCloneResult | null>;
    pushGit(): Promise<CuboltGitStatus>;
    pullGit(): Promise<CuboltGitStatus>;
    getPublishConfig(): Promise<CuboltPublishConfig>;
    savePublishConfig(input: CuboltPublishConfigInput): Promise<CuboltPublishConfig>;
    publish(request: CuboltPublishRequest): Promise<CuboltPublishResult>;
    onPublishProgress(callback: (progress: CuboltPublishProgress) => void): () => void;
    getRecentItems(): Promise<CuboltRecentItem[]>;
    noteRecent(note: CuboltRecentNote): Promise<CuboltRecentItem[]>;
    removeRecent(kind: CuboltRecentItemKind, id: string): Promise<CuboltRecentItem[]>;
    clearRecents(kind?: 'all' | 'project'): Promise<boolean>;
    clearRecentProjects(): Promise<string[]>;
    showAbout(): Promise<void>;
    quit(): void;
    updateDocument(documentState: CuboltDocumentState): void;
    onShowAbout(callback: () => void): () => void;
    onMenuCommand(callback: (command: CuboltMenuCommand) => void): () => void;
    onOpenPath(callback: (filePath: string) => void): () => void;
    onRecentProjects(callback: (filePaths: string[]) => void): () => void;
    onRecentItems(callback: (items: CuboltRecentItem[]) => void): () => void;
    onFolderChanged(callback: (rootPath: string) => void): () => void;
    onBeforeClose(
      handler: () => CuboltDocumentState | Promise<CuboltDocumentState>,
    ): () => void;
  }

  interface Window {
    cuboltDesktop?: CuboltDesktopApi;
  }
}
