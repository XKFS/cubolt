import { app } from 'electron';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized?: boolean;
}

export interface DesktopState {
  recentProjects: string[];
  /** HTML pages opened in the designer. */
  recentPages: string[];
  /** Folders opened in the explorer. */
  recentFolders: string[];
  windowBounds: WindowBounds | null;
  /** Last folder opened in the explorer, restored on the next launch. */
  folderPath: string | null;
}

export const MAX_RECENT_PROJECTS = 12;
export const MAX_RECENT_PAGES = 16;
export const MAX_RECENT_FOLDERS = 10;

const DEFAULT_STATE: DesktopState = {
  recentProjects: [],
  recentPages: [],
  recentFolders: [],
  windowBounds: null,
  folderPath: null,
};

function stateFilePath(): string {
  return path.join(app.getPath('userData'), 'desktop-state.json');
}

export async function loadDesktopState(): Promise<DesktopState> {
  try {
    const text = await readFile(stateFilePath(), 'utf8');
    return normalizeState(JSON.parse(text));
  } catch {
    return { ...DEFAULT_STATE };
  }
}

/**
 * Writes are serialized and land through a temporary file, so a quit that
 * interrupts a write leaves the previous state intact instead of a truncated
 * JSON file. Callers that fire and forget still get the latest snapshot.
 */
let stateWriteQueue: Promise<void> = Promise.resolve();

export function saveDesktopState(state: DesktopState): Promise<void> {
  const filePath = stateFilePath();
  const payload = `${JSON.stringify(state, null, 2)}\n`;

  const write = async (): Promise<void> => {
    const directory = path.dirname(filePath);
    await mkdir(directory, { recursive: true });
    const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    try {
      await writeFile(tempPath, payload, 'utf8');
      await rename(tempPath, filePath);
    } catch (error) {
      await unlink(tempPath).catch(() => undefined);
      throw error;
    }
  };

  stateWriteQueue = stateWriteQueue.then(write, write);
  return stateWriteQueue;
}

/** Windows paths are case-insensitive; everything else is compared verbatim. */
export function pathKey(value: string): string {
  return process.platform === 'win32' ? value.toLowerCase() : value;
}

function pushFront(list: string[], value: string, limit: number): string[] {
  const key = pathKey(value);
  return [value, ...list.filter((item) => pathKey(item) !== key)].slice(0, limit);
}

export function addRecentProject(state: DesktopState, filePath: string): void {
  state.recentProjects = pushFront(state.recentProjects, filePath, MAX_RECENT_PROJECTS);
}

export function addRecentPage(state: DesktopState, filePath: string): void {
  state.recentPages = pushFront(state.recentPages, filePath, MAX_RECENT_PAGES);
}

export function addRecentFolder(state: DesktopState, folderPath: string): void {
  state.recentFolders = pushFront(state.recentFolders, folderPath, MAX_RECENT_FOLDERS);
}

export function removeRecentValue(state: DesktopState, value: string): void {
  const key = pathKey(value);
  state.recentProjects = state.recentProjects.filter((item) => pathKey(item) !== key);
  state.recentPages = state.recentPages.filter((item) => pathKey(item) !== key);
  state.recentFolders = state.recentFolders.filter((item) => pathKey(item) !== key);
}

export function clearRecentProjects(state: DesktopState): void {
  state.recentProjects = [];
}

export function clearAllRecents(state: DesktopState): void {
  state.recentProjects = [];
  state.recentPages = [];
  state.recentFolders = [];
}

function stringList(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const key = pathKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

function normalizeState(value: unknown): DesktopState {
  if (typeof value !== 'object' || value === null) return { ...DEFAULT_STATE };
  const record = value as Record<string, unknown>;

  return {
    recentProjects: stringList(record.recentProjects, MAX_RECENT_PROJECTS),
    recentPages: stringList(record.recentPages, MAX_RECENT_PAGES),
    recentFolders: stringList(record.recentFolders, MAX_RECENT_FOLDERS),
    windowBounds: isWindowBounds(record.windowBounds) ? record.windowBounds : null,
    folderPath: typeof record.folderPath === 'string' && record.folderPath.trim() ? record.folderPath : null,
  };
}

function isWindowBounds(value: unknown): value is WindowBounds {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    isFiniteNumber(record.width) &&
    isFiniteNumber(record.height) &&
    record.width > 0 &&
    record.height > 0 &&
    (record.x === undefined || isFiniteNumber(record.x)) &&
    (record.y === undefined || isFiniteNumber(record.y))
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
