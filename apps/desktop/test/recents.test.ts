// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { listRecentItems } from '../electron/recents';
import type { RecentStatFn } from '../electron/recents';

const STATE = {
  recentProjects: ['C:\\sites\\home.cubolt'],
  recentPages: ['C:\\sites\\about.html'],
  recentFolders: ['C:\\sites'],
};

function statAt(times: Record<string, number | null>): RecentStatFn {
  return async (filePath) => {
    const mtimeMs = times[filePath];
    if (mtimeMs === null || mtimeMs === undefined) throw new Error('missing');
    const isDirectory = filePath === 'C:\\sites';
    return {
      mtimeMs,
      size: isDirectory ? 0 : 1200,
      isDirectory: () => isDirectory,
      isFile: () => !isDirectory,
    };
  };
}

describe('listRecentItems', () => {
  it('merges sources, labels them and sorts newest first', async () => {
    const items = await listRecentItems(
      STATE,
      statAt({
        'C:\\sites\\home.cubolt': 300,
        'C:\\sites\\about.html': 500,
        'C:\\sites': 200,
      }),
    );

    expect(items.map((item) => item.label)).toEqual(['about.html', 'home', 'sites']);
    expect(items[0].kind).toBe('page');
    expect(items[1].kind).toBe('project');
    expect(items[1].detail).toBe('C:\\sites');
    expect(items).toHaveLength(3);
  });

  it('keeps missing files visible but marked', async () => {
    const items = await listRecentItems(
      STATE,
      statAt({
        'C:\\sites\\home.cubolt': null,
        'C:\\sites\\about.html': 500,
        'C:\\sites': 200,
      }),
    );

    const project = items.find((item) => item.kind === 'project');
    expect(project?.exists).toBe(false);
    expect(project?.label).toBe('home');
  });
});
