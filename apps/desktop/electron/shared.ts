/**
 * Contract between the Electron main process, the sandboxed preload script and
 * the renderer. Keep it dependency-free: it is bundled into both processes.
 *
 * The renderer has a mirror of the exposed API in
 * `apps/studio/src/types/desktop.d.ts`, because it must not import from
 * `apps/desktop` at runtime.
 */

export const PROJECT_FORMAT = 'cubolt-project';
export const PROJECT_VERSION = 1;
export const PROJECT_EXTENSION = 'cubolt';

/** On-disk project envelope. `project` is GrapesJS' own project data. */
export interface ProjectDocument {
  format: typeof PROJECT_FORMAT;
  version: number;
  savedAt: string;
  project: unknown;
  /** Active page and other site-level state owned by the studio. */
  site?: unknown;
  /** Captured document metadata (head, base, language) for clean export. */
  source?: unknown;
}

/** Current document identity, mirrored into the native window title. */
export interface DocumentState {
  filePath: string | null;
  displayName: string;
  dirty: boolean;
  /** Last known project snapshot, used by Save-on-close. */
  payload: ProjectDocument | null;
  /** Unsaved file tabs, used to warn before closing the window. */
  fileDirtyNames?: string[];
}

export interface SaveProjectRequest {
  payload: ProjectDocument;
  filePath?: string | null;
  suggestedName?: string;
}

export interface OpenProjectResult {
  filePath: string;
  name: string;
  payload: ProjectDocument;
}

export interface SaveProjectResult {
  filePath: string;
  name: string;
}

/** One generated file in an exported multi-page bundle. */
export interface ExportSiteFile {
  /** Bundle-relative path, for example `about/index.html`. */
  path: string;
  content: string;
}

export interface ExportSiteRequest {
  /** Full HTML document for a single-page export. */
  html?: string;
  /** Files for a multi-page export. Takes precedence over `html`. */
  files?: ExportSiteFile[];
  suggestedName?: string;
  filePath?: string | null;
}

export interface ExportSiteResult {
  filePath: string;
  /** Number of files written for a bundle export. */
  files?: number;
}

export type MenuCommand = 'new' | 'open' | 'save' | 'save-as' | 'export';

export type DiscardChoice = 'save' | 'discard' | 'cancel';

/* ------------------------------------------------------------------ */
/* Project manager                                                     */
/* ------------------------------------------------------------------ */

export type RecentItemKind = 'project' | 'page' | 'folder';

/**
 * A single row in the project manager. File-backed rows are checked against the
 * disk each time the list is read, so moved or deleted files stay visible but
 * are clearly marked as missing instead of silently disappearing.
 */
export interface RecentItem {
  kind: RecentItemKind;
  /** Absolute file path. */
  id: string;
  label: string;
  /** Parent directory. */
  detail: string;
  filePath?: string;
  exists: boolean;
  mtimeMs?: number;
  size?: number;
}

export interface RecentNote {
  kind: 'page';
  filePath?: string;
  label?: string;
}

/** Raw text fetched over HTTP(S) by the main process. */
export interface RemoteText {
  requestedUrl: string;
  finalUrl: string;
  contentType: string;
  content: string;
  truncated: boolean;
}

/* ------------------------------------------------------------------ */
/* Rendered capture                                                    */
/* ------------------------------------------------------------------ */

export interface CaptureViewport {
  width: number;
  height: number;
}

export interface CaptureRequest {
  url: string;
  viewport?: CaptureViewport;
  /** Extra time to let hydration settle before scrolling. */
  settleMs?: number;
}

export interface CaptureStats {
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

/** The self-contained document produced by a rendered capture. */
export interface CaptureBundle {
  requestedUrl: string;
  finalUrl: string;
  title: string;
  framework: string[];
  /** Full HTML document, including head metadata and an absolute <base>. */
  html: string;
  /** All accessible CSS, already inlined by the capture. */
  css: string;
  stats: CaptureStats;
  /** Stylesheets that could not be read (cross-origin, opaque, etc.). */
  externalStylesheets: string[];
}

export interface CaptureProgress {
  url: string;
  message: string;
}

/* ------------------------------------------------------------------ */
/* Source control                                                      */
/* ------------------------------------------------------------------ */

export interface GitFileChange {
  /** Repository-relative path with forward slashes. */
  path: string;
  /** Previous path for renames/copies. */
  origPath?: string;
  /** Two-character porcelain status, for example ` M`, `A `, `??`. */
  status: string;
  /** Single-letter badge for the UI. */
  code: string;
  staged: boolean;
  unstaged: boolean;
  untracked: boolean;
  conflict: boolean;
}

export interface GitCommit {
  hash: string;
  author: string;
  date: string;
  subject: string;
}

export interface GitStatus {
  isRepo: boolean;
  /** The opened folder. */
  rootPath: string;
  /** Repository top-level directory (may be a parent of the opened folder). */
  repoRoot: string | null;
  branch: string | null;
  detached: boolean;
  unborn: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
  staged: GitFileChange[];
  unstaged: GitFileChange[];
  conflicted: GitFileChange[];
  remotes: string[];
  commits: GitCommit[];
}

export interface GitDiffResult {
  path: string;
  staged: boolean;
  diff: string;
  binary: boolean;
}

export interface GitCloneResult {
  path: string;
  name: string;
}

/* ------------------------------------------------------------------ */
/* Publishing                                                          */
/* ------------------------------------------------------------------ */

export type {
  PublishAdapterId,
  PublishConfigInput,
  PublishConfigView,
  PublishFile,
  PublishRequest,
  PublishResult,
  PublishResultLink,
} from '@cubolt/publish';

export interface PublishProgressEvent {
  message: string;
}

export type PublishProgress = (message: string) => void;

/* ------------------------------------------------------------------ */
/* Folder workspace                                                    */
/* ------------------------------------------------------------------ */

export type FsEntryType = 'file' | 'directory';

export interface FileNode {
  name: string;
  path: string;
  type: FsEntryType;
  children?: FileNode[];
}

export interface FolderSnapshot {
  rootPath: string;
  name: string;
  tree: FileNode;
}

export type FileLanguage = 'html' | 'css' | 'javascript' | 'json' | 'markdown' | 'text' | 'image';

export type FileKind = 'text' | 'image' | 'binary';

export interface ReadFileResult {
  path: string;
  name: string;
  kind: FileKind;
  language: FileLanguage;
  /** UTF-8 text, or a data URL for images. Empty for binary files. */
  content: string;
  size: number;
  mtimeMs: number;
  mime?: string;
}

export interface WriteFileRequest {
  path: string;
  content: string;
}

export interface WriteFileResult {
  path: string;
  size: number;
  mtimeMs: number;
}

export interface CreateEntryRequest {
  parentPath: string;
  name: string;
  type: FsEntryType;
}

export interface RenameEntryRequest {
  path: string;
  name: string;
}

/**
 * Move or copy one entry into a folder. `copy` is false for a move.
 * A copy that would collide gets a unique "copy" name; a move that would
 * collide is rejected so nothing is silently overwritten.
 */
export interface TransferEntryRequest {
  path: string;
  parentPath: string;
  copy?: boolean;
}

export interface TransferEntryResult {
  from: string;
  to: string;
}

export interface ConfirmRequest {
  title?: string;
  message: string;
  detail?: string;
  confirmLabel?: string;
  destructive?: boolean;
}

export interface AppRuntimeVersions {
  electron: string;
  chrome: string;
  node: string;
}

export interface AppInfo {
  recentProjects: string[];
  folderPath: string | null;
  version: string;
  platform: string;
  versions: AppRuntimeVersions;
}
