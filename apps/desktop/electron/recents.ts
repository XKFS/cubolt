import { stat } from 'node:fs/promises';
import path from 'node:path';
import type { RecentItem } from './shared';
import type { DesktopState } from './state';

/**
 * Turn the persisted recent lists into one display-ready list. Every file and
 * folder is stat'ed so the project manager can show real modified times and
 * mark entries that have since been moved or deleted.
 */

export interface RecentStat {
  mtimeMs: number;
  size: number;
  isDirectory(): boolean;
  isFile(): boolean;
}

export type RecentStatFn = (filePath: string) => Promise<RecentStat>;

interface DatedItem extends RecentItem {
  sortAt: number;
  order: number;
}

export async function listRecentItems(
  state: Pick<DesktopState, 'recentProjects' | 'recentPages' | 'recentFolders'>,
  statFile: RecentStatFn = (filePath) => stat(filePath),
): Promise<RecentItem[]> {
  let order = 0;
  const items: DatedItem[] = [];

  const fromPath = async (kind: 'project' | 'page' | 'folder', filePath: string) => {
    const label =
      kind === 'project'
        ? path.basename(filePath, path.extname(filePath))
        : path.basename(filePath) || filePath;
    const base = {
      kind,
      id: filePath,
      label,
      detail: path.dirname(filePath),
      filePath,
    };

    try {
      const info = await statFile(filePath);
      const valid =
        kind === 'folder' ? info.isDirectory() : info.isFile();
      items.push({
        ...base,
        exists: valid,
        mtimeMs: info.mtimeMs,
        size: kind === 'folder' ? undefined : info.size,
        sortAt: valid ? info.mtimeMs : 0,
        order: order++,
      });
    } catch {
      items.push({ ...base, exists: false, sortAt: 0, order: order++ });
    }
  };

  for (const filePath of state.recentProjects) await fromPath('project', filePath);
  for (const filePath of state.recentPages) await fromPath('page', filePath);
  for (const filePath of state.recentFolders) await fromPath('folder', filePath);

  items.sort((a, b) => {
    if (a.sortAt !== b.sortAt) return b.sortAt - a.sortAt;
    if (a.exists !== b.exists) return a.exists ? -1 : 1;
    return a.order - b.order;
  });

  return items.map(({ sortAt: _sortAt, order: _order, ...item }) => item);
}
