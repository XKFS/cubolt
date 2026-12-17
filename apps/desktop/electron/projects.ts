import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PROJECT_EXTENSION, PROJECT_FORMAT, PROJECT_VERSION } from './shared';
import type { ProjectDocument } from './shared';

/** Display name for a project path (no extension). */
export function projectName(filePath: string): string {
  return path.basename(filePath, path.extname(filePath));
}

/**
 * Windows rejects these characters in file names, and a leading dot / trailing
 * dot or space produces hidden or unusable files on every platform.
 */
export function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[. ]+|[. ]+$/g, '');
  return cleaned || 'Untitled';
}

/** Add the project extension when the user typed a bare name. */
export function ensureProjectExtension(filePath: string): string {
  return path.extname(filePath).toLowerCase() === `.${PROJECT_EXTENSION}`
    ? filePath
    : `${filePath}.${PROJECT_EXTENSION}`;
}

export async function readProjectFile(filePath: string): Promise<ProjectDocument> {
  const text = await readFile(filePath, 'utf8');
  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  if (!isProjectDocument(parsed)) {
    throw new Error('The selected file is not a Cubolt project.');
  }

  if (parsed.version > PROJECT_VERSION) {
    throw new Error(
      `This project was saved by a newer version of Cubolt (project format ${parsed.version}, this build supports ${PROJECT_VERSION}).`,
    );
  }

  return parsed;
}

export async function writeProjectFile(filePath: string, payload: ProjectDocument): Promise<void> {
  if (!isProjectDocument(payload)) {
    throw new Error('Refusing to write an invalid Cubolt project.');
  }

  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

export async function writeSiteFile(filePath: string, html: string): Promise<void> {
  await writeFile(filePath, html.endsWith('\n') ? html : `${html}\n`, 'utf8');
}

function isProjectDocument(value: unknown): value is ProjectDocument {
  if (!isRecord(value)) return false;
  return (
    value.format === PROJECT_FORMAT &&
    typeof value.version === 'number' &&
    Number.isFinite(value.version) &&
    isRecord(value.project)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
