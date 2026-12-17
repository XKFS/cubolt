/** OS platform strings come from Electron (`process.platform`). */
export type DesktopPlatform = string | undefined;

export function isWindows(platform: DesktopPlatform): boolean {
  return platform === 'win32';
}

/**
 * Name of the file manager used in reveal actions. Windows calls it File
 * Explorer; the other platforms get the neutral File Manager label for now.
 */
export function fileManagerName(platform: DesktopPlatform): string {
  return isWindows(platform) ? 'File Explorer' : 'File Manager';
}

export function openInFileManagerLabel(platform: DesktopPlatform): string {
  return `Open in ${fileManagerName(platform)}`;
}

export function showInFileManagerLabel(platform: DesktopPlatform): string {
  return `Show in ${fileManagerName(platform)}`;
}

export function showProjectInFileManagerLabel(platform: DesktopPlatform): string {
  return `Show Project in ${fileManagerName(platform)}`;
}

export function revealInFileManagerLabel(platform: DesktopPlatform): string {
  return `Reveal in ${fileManagerName(platform)}`;
}
