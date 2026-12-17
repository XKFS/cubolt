import { cp, mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  CreateEntryRequest,
  FileKind,
  FileLanguage,
  FileNode,
  FolderSnapshot,
  ReadFileResult,
  RenameEntryRequest,
  TransferEntryRequest,
  TransferEntryResult,
  WriteFileResult,
} from './shared';

/**
 * Folders that would bury a real site under generated noise. They stay on disk;
 * the explorer just does not walk them.
 */
const IGNORED_DIRECTORIES = new Set([
  '.git',
  '.hg',
  '.svn',
  '.idea',
  '.vscode',
  '.cache',
  '.next',
  '.nuxt',
  '.turbo',
  '.parcel-cache',
  'node_modules',
  'dist',
  'build',
  'coverage',
]);

const MAX_TREE_ENTRIES = 8000;
const MAX_TREE_DEPTH = 16;
const MAX_TEXT_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BYTES = 24 * 1024 * 1024;

const IMAGE_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
};

const LANGUAGE_BY_EXTENSION: Record<string, FileLanguage> = {
  '.html': 'html',
  '.htm': 'html',
  '.xhtml': 'html',
  '.svg': 'html',
  '.vue': 'html',
  '.css': 'css',
  '.scss': 'css',
  '.sass': 'css',
  '.less': 'css',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.jsx': 'javascript',
  '.ts': 'javascript',
  '.tsx': 'javascript',
  '.json': 'json',
  '.jsonc': 'json',
  '.md': 'markdown',
  '.markdown': 'markdown',
  '.mdx': 'markdown',
  '.txt': 'text',
  '.yml': 'text',
  '.yaml': 'text',
  '.toml': 'text',
  '.xml': 'text',
  '.env': 'text',
};

const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

export function isPathInside(rootPath: string, targetPath: string): boolean {
  const root = path.resolve(rootPath);
  const target = path.resolve(targetPath);
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

export function languageForFile(filePath: string): FileLanguage {
  return LANGUAGE_BY_EXTENSION[path.extname(filePath).toLowerCase()] ?? 'text';
}

export function imageMimeForFile(filePath: string): string | null {
  return IMAGE_MIME[path.extname(filePath).toLowerCase()] ?? null;
}

/**
 * File names are user input that ends up in a path. Reject separators, traversal
 * and Windows-reserved names rather than letting the OS invent an error.
 */
export function normalizeEntryName(value: string): string {
  const name = value.trim();
  if (!name) throw new Error('Enter a name.');
  if (name === '.' || name === '..') throw new Error('That name is not allowed.');
  if (/[<>:"/\\|?*\u0000-\u001f]/.test(name)) {
    throw new Error('Names cannot contain < > : " / \\ | ? *');
  }
  if (/[. ]$/.test(name)) throw new Error('Names cannot end with a dot or a space.');
  if (WINDOWS_RESERVED_NAMES.test(name)) throw new Error(`"${name}" is a reserved name on Windows.`);
  return name;
}

export async function readFolderSnapshot(rootPath: string): Promise<FolderSnapshot> {
  const resolved = path.resolve(rootPath);
  const info = await stat(resolved);
  if (!info.isDirectory()) throw new Error('That path is not a folder.');

  let visited = 0;

  const walk = async (directory: string, depth: number): Promise<FileNode[]> => {
    if (depth >= MAX_TREE_DEPTH) return [];

    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      // Permission denied or a vanished folder: show it as empty rather than
      // failing the whole tree.
      return [];
    }

    entries.sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });

    const nodes: FileNode[] = [];

    for (const entry of entries) {
      if (visited >= MAX_TREE_ENTRIES) break;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory() && IGNORED_DIRECTORIES.has(entry.name)) continue;
      if (entry.name === '.DS_Store' || entry.name === 'Thumbs.db') continue;

      visited++;
      const entryPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        nodes.push({
          name: entry.name,
          path: entryPath,
          type: 'directory',
          children: await walk(entryPath, depth + 1),
        });
      } else if (entry.isFile()) {
        nodes.push({ name: entry.name, path: entryPath, type: 'file' });
      }
    }

    return nodes;
  };

  return {
    rootPath: resolved,
    name: path.basename(resolved) || resolved,
    tree: {
      name: path.basename(resolved) || resolved,
      path: resolved,
      type: 'directory',
      children: await walk(resolved, 0),
    },
  };
}

export async function readFileEntry(filePath: string): Promise<ReadFileResult> {
  const resolved = path.resolve(filePath);
  const info = await stat(resolved);
  if (!info.isFile()) throw new Error('That path is not a file.');

  const name = path.basename(resolved);
  const mime = imageMimeForFile(resolved);

  if (mime) {
    if (info.size > MAX_IMAGE_BYTES) {
      throw new Error(`${name} is too large to preview (limit ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)} MB).`);
    }
    const buffer = await readFile(resolved);
    return {
      path: resolved,
      name,
      kind: 'image',
      language: 'image',
      content: `data:${mime};base64,${buffer.toString('base64')}`,
      size: info.size,
      mtimeMs: info.mtimeMs,
      mime,
    };
  }

  if (info.size > MAX_TEXT_BYTES) {
    throw new Error(`${name} is too large to open (limit ${Math.round(MAX_TEXT_BYTES / 1024 / 1024)} MB).`);
  }

  const buffer = await readFile(resolved);
  const kind: FileKind = looksBinary(buffer) ? 'binary' : 'text';

  return {
    path: resolved,
    name,
    kind,
    language: kind === 'binary' ? 'text' : languageForFile(resolved),
    content: kind === 'binary' ? '' : buffer.toString('utf8').replace(/^\uFEFF/, ''),
    size: info.size,
    mtimeMs: info.mtimeMs,
  };
}

export async function writeFileEntry(filePath: string, content: string): Promise<WriteFileResult> {
  const resolved = path.resolve(filePath);
  const info = await stat(resolved);
  if (!info.isFile()) throw new Error('That path is not a file.');

  await writeFile(resolved, content, 'utf8');
  const next = await stat(resolved);
  return { path: resolved, size: next.size, mtimeMs: next.mtimeMs };
}

export async function createEntry(request: CreateEntryRequest): Promise<FileNode> {
  const name = normalizeEntryName(request.name);
  const parent = path.resolve(request.parentPath);
  const parentInfo = await stat(parent);
  if (!parentInfo.isDirectory()) throw new Error('Files can only be created inside a folder.');

  const target = path.join(parent, name);

  if (request.type === 'directory') {
    await mkdir(target);
  } else {
    // `wx` fails when the file already exists, which is the behaviour we want.
    await writeFile(target, '', { encoding: 'utf8', flag: 'wx' });
  }

  return { name, path: target, type: request.type, ...(request.type === 'directory' ? { children: [] } : {}) };
}

export async function renameEntry(request: RenameEntryRequest): Promise<FileNode> {
  const name = normalizeEntryName(request.name);
  const source = path.resolve(request.path);
  const info = await stat(source);
  const target = path.join(path.dirname(source), name);

  if (path.resolve(target) !== source) {
    await rename(source, target);
  }

  return { name, path: target, type: info.isDirectory() ? 'directory' : 'file' };
}

async function exists(target: string): Promise<boolean> {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

/** `notes.html` -> `notes copy.html`, `notes copy 2.html`, ... */
async function uniqueCopyTarget(source: string, parent: string, isDirectory: boolean): Promise<string> {
  const name = path.basename(source);
  const extension = isDirectory ? '' : path.extname(name);
  const stem = extension ? name.slice(0, -extension.length) : name;

  for (let attempt = 1; attempt < 1000; attempt++) {
    const suffix = attempt === 1 ? ' copy' : ` copy ${attempt}`;
    const candidate = path.join(parent, `${stem}${suffix}${extension}`);
    if (!(await exists(candidate))) return candidate;
  }

  throw new Error('Could not find a free name for the copy.');
}

/**
 * Move or copy an entry into another folder. Copies never overwrite existing
 * entries; moves fail rather than merge with a folder of the same name.
 */
export async function transferEntry(request: TransferEntryRequest): Promise<TransferEntryResult> {
  const source = path.resolve(request.path);
  const parent = path.resolve(request.parentPath);
  const info = await stat(source);
  const parentInfo = await stat(parent);
  if (!parentInfo.isDirectory()) throw new Error('Files can only be moved into a folder.');

  if (info.isDirectory() && isPathInside(source, parent)) {
    throw new Error('A folder cannot be moved or copied inside itself.');
  }

  const copy = request.copy === true;
  let target = path.join(parent, path.basename(source));

  if (copy) {
    if (source === target || (await exists(target))) {
      target = await uniqueCopyTarget(source, parent, info.isDirectory());
    }
    await cp(source, target, { recursive: true, errorOnExist: true, force: false });
  } else {
    if (source === target) return { from: source, to: target };
    if (await exists(target)) {
      throw new Error(`"${path.basename(target)}" already exists in that folder.`);
    }
    await rename(source, target);
  }

  return { from: source, to: target };
}

function looksBinary(buffer: Buffer): boolean {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8000));
  for (const byte of sample) {
    if (byte === 0) return true;
  }
  return false;
}
