// @vitest-environment node
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ensureProjectExtension,
  readProjectFile,
  sanitizeFileName,
  writeProjectFile,
} from '../electron/projects';
import type { ProjectDocument } from '../electron/shared';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cubolt-desktop-'));
  tempDirs.push(dir);
  return dir;
}

function sampleProject(): ProjectDocument {
  return {
    format: 'cubolt-project',
    version: 1,
    savedAt: '2026-11-25T00:00:00.000Z',
    project: { pages: [{ name: 'Home' }], styles: [] },
  };
}

describe('project files', () => {
  it('round-trips a project document', async () => {
    const dir = await tempDir();
    const filePath = path.join(dir, 'site.cubolt');
    const project = sampleProject();

    await writeProjectFile(filePath, project);

    await expect(readProjectFile(filePath)).resolves.toEqual(project);
  });

  it('rejects invalid JSON', async () => {
    const dir = await tempDir();
    const filePath = path.join(dir, 'broken.cubolt');
    await writeFile(filePath, '{ nope', 'utf8');

    await expect(readProjectFile(filePath)).rejects.toThrow(/not valid JSON/i);
  });

  it('rejects JSON that is not a Cubolt project', async () => {
    const dir = await tempDir();
    const filePath = path.join(dir, 'other.cubolt');
    await writeFile(filePath, JSON.stringify({ hello: 'world' }), 'utf8');

    await expect(readProjectFile(filePath)).rejects.toThrow(/not a Cubolt project/i);
  });

  it('rejects a project written by a newer format', async () => {
    const dir = await tempDir();
    const filePath = path.join(dir, 'future.cubolt');
    await writeFile(
      filePath,
      JSON.stringify({ ...sampleProject(), version: 99 }),
      'utf8',
    );

    await expect(readProjectFile(filePath)).rejects.toThrow(/newer version/i);
  });

  it('sanitises Windows-invalid file names', () => {
    expect(sanitizeFileName('  My <Site>: "one"  ')).toBe('My Site one');
    expect(sanitizeFileName('...')).toBe('Untitled');
  });

  it('adds the project extension only when missing', () => {
    expect(ensureProjectExtension('C:/sites/home')).toBe('C:/sites/home.cubolt');
    expect(ensureProjectExtension('C:/sites/home.CUBOLT')).toBe('C:/sites/home.CUBOLT');
  });
});
