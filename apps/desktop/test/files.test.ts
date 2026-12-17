// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createEntry,
  imageMimeForFile,
  isPathInside,
  languageForFile,
  normalizeEntryName,
  readFileEntry,
  readFolderSnapshot,
  renameEntry,
  transferEntry,
  writeFileEntry,
} from '../electron/files';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cubolt-files-'));
  tempDirs.push(dir);
  return dir;
}

describe('file helpers', () => {
  it('maps extensions to editor languages', () => {
    expect(languageForFile('index.html')).toBe('html');
    expect(languageForFile('site.CSS')).toBe('css');
    expect(languageForFile('app.tsx')).toBe('javascript');
    expect(languageForFile('data.json')).toBe('json');
    expect(languageForFile('README.md')).toBe('markdown');
    expect(languageForFile('notes.unknown')).toBe('text');
  });

  it('detects image mime types', () => {
    expect(imageMimeForFile('logo.PNG')).toBe('image/png');
    expect(imageMimeForFile('photo.jpeg')).toBe('image/jpeg');
    expect(imageMimeForFile('index.html')).toBeNull();
  });

  it('rejects unsafe names', () => {
    expect(normalizeEntryName('  about.html ')).toBe('about.html');
    expect(() => normalizeEntryName('')).toThrow();
    expect(() => normalizeEntryName('..')).toThrow();
    expect(() => normalizeEntryName('a/b.html')).toThrow();
    expect(() => normalizeEntryName('bad?.html')).toThrow();
    expect(() => normalizeEntryName('name.')).toThrow();
    expect(() => normalizeEntryName('CON')).toThrow();
  });

  it('keeps paths inside the folder', () => {
    const root = path.resolve('C:/sites/demo');
    expect(isPathInside(root, path.join(root, 'index.html'))).toBe(true);
    expect(isPathInside(root, path.join(root, 'css', 'site.css'))).toBe(true);
    expect(isPathInside(root, path.resolve('C:/sites/other/index.html'))).toBe(false);
  });
});

describe('folder snapshots', () => {
  it('sorts folders first and skips generated directories', async () => {
    const dir = await tempDir();
    await mkdir(path.join(dir, 'assets'));
    await mkdir(path.join(dir, 'node_modules'));
    await writeFile(path.join(dir, 'index.html'), '<h1>Hi</h1>', 'utf8');
    await writeFile(path.join(dir, 'about.html'), '<h1>About</h1>', 'utf8');

    const snapshot = await readFolderSnapshot(dir);

    expect(snapshot.rootPath).toBe(path.resolve(dir));
    expect(snapshot.tree.children?.map((node) => node.name)).toEqual([
      'assets',
      'about.html',
      'index.html',
    ]);
  });

  it('creates, renames and writes entries on disk', async () => {
    const dir = await tempDir();

    const created = await createEntry({ parentPath: dir, name: 'styles.css', type: 'file' });
    expect(created.type).toBe('file');
    await expect(readFile(path.join(dir, 'styles.css'), 'utf8')).resolves.toBe('');

    await writeFileEntry(created.path, 'body { color: red; }');
    await expect(readFile(created.path, 'utf8')).resolves.toBe('body { color: red; }');

    const renamed = await renameEntry({ path: created.path, name: 'main.css' });
    expect(renamed.path).toBe(path.join(path.resolve(dir), 'main.css'));
    await expect(readFile(renamed.path, 'utf8')).resolves.toBe('body { color: red; }');

    const folder = await createEntry({ parentPath: dir, name: 'pages', type: 'directory' });
    expect(folder.type).toBe('directory');
  });

  it('moves entries and refuses to overwrite', async () => {
    const dir = await tempDir();
    const from = path.join(dir, 'from');
    const to = path.join(dir, 'to');
    await mkdir(from);
    await mkdir(to);
    const filePath = path.join(from, 'index.html');
    await writeFile(filePath, '<h1>Hi</h1>', 'utf8');

    const result = await transferEntry({ path: filePath, parentPath: to });
    expect(result.to).toBe(path.join(path.resolve(to), 'index.html'));
    await expect(readFile(result.to, 'utf8')).resolves.toBe('<h1>Hi</h1>');

    await writeFile(path.join(from, 'index.html'), 'second', 'utf8');
    await expect(transferEntry({ path: path.join(from, 'index.html'), parentPath: to })).rejects.toThrow(
      /already exists/,
    );
  });

  it('copies entries under a free name and copies folders recursively', async () => {
    const dir = await tempDir();
    const source = path.join(dir, 'site');
    await mkdir(path.join(source, 'css'), { recursive: true });
    await writeFile(path.join(source, 'index.html'), 'home', 'utf8');
    await writeFile(path.join(source, 'css', 'site.css'), 'body{}', 'utf8');

    const first = await transferEntry({ path: source, parentPath: dir, copy: true });
    expect(first.to).toBe(path.join(path.resolve(dir), 'site copy'));
    await expect(readFile(path.join(first.to, 'css', 'site.css'), 'utf8')).resolves.toBe('body{}');

    const second = await transferEntry({ path: source, parentPath: dir, copy: true });
    expect(second.to).toBe(path.join(path.resolve(dir), 'site copy 2'));
  });

  it('rejects moving a folder inside itself', async () => {
    const dir = await tempDir();
    const folder = path.join(dir, 'site');
    await mkdir(path.join(folder, 'nested'), { recursive: true });
    await expect(transferEntry({ path: folder, parentPath: path.join(folder, 'nested') })).rejects.toThrow();
  });
});

describe('file reading', () => {
  it('reads text files and strips a BOM', async () => {
    const dir = await tempDir();
    const filePath = path.join(dir, 'index.html');
    await writeFile(filePath, '\uFEFF<h1>Hello</h1>', 'utf8');

    const result = await readFileEntry(filePath);
    expect(result.kind).toBe('text');
    expect(result.language).toBe('html');
    expect(result.content).toBe('<h1>Hello</h1>');
  });

  it('returns image files as data URLs', async () => {
    const dir = await tempDir();
    const filePath = path.join(dir, 'pixel.png');
    await writeFile(filePath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    const result = await readFileEntry(filePath);
    expect(result.kind).toBe('image');
    expect(result.mime).toBe('image/png');
    expect(result.content.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('marks files with null bytes as binary', async () => {
    const dir = await tempDir();
    const filePath = path.join(dir, 'archive.bin');
    await writeFile(filePath, Buffer.from([0x00, 0x01, 0x02, 0x03]));

    const result = await readFileEntry(filePath);
    expect(result.kind).toBe('binary');
    expect(result.content).toBe('');
  });
});
