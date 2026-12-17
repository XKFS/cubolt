/**
 * IPC failures arrive as `Error invoking remote method 'channel': Error: …`.
 * Only the human-readable tail is useful in the project manager.
 */
export function messageFromError(error: unknown): string {
  const raw = error instanceof Error && error.message ? error.message : String(error ?? 'Unknown error');
  return raw
    .replace(/^Error invoking remote method '[^']+':\s*/, '')
    .replace(/^Error:\s*/, '')
    .trim();
}
