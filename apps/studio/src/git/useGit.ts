import { useCallback, useEffect, useRef, useState } from 'react';
import { messageFromError } from '../desktop/ipc-error';

export interface UseGitOptions {
  rootPath: string | null;
  notify: (message: string) => void;
  openFolderPath: (folderPath: string) => Promise<boolean>;
}

export interface GitController {
  available: boolean;
  status: CuboltGitStatus | null;
  loading: boolean;
  busy: string | null;
  error: string | null;
  clearError: () => void;
  refresh: () => Promise<void>;
  init: () => Promise<void>;
  stage: (paths?: string[]) => Promise<void>;
  unstage: (paths?: string[]) => Promise<void>;
  commit: (message: string) => Promise<boolean>;
  readDiff: (filePath: string, staged: boolean) => Promise<CuboltGitDiffResult | null>;
  clone: (url: string) => Promise<boolean>;
  push: () => Promise<void>;
  pull: () => Promise<void>;
}

export function useGit(options: UseGitOptions): GitController {
  const api = typeof window === 'undefined' ? undefined : window.cuboltDesktop;
  const { rootPath, notify, openFolderPath } = options;

  const [status, setStatus] = useState<CuboltGitStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rootRef = useRef(rootPath);
  rootRef.current = rootPath;
  const statusRef = useRef(status);
  statusRef.current = status;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const openFolderRef = useRef(openFolderPath);
  openFolderRef.current = openFolderPath;
  const requestId = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    const target = rootRef.current;
    if (!api || !target) {
      setStatus(null);
      setLoading(false);
      return;
    }
    const id = ++requestId.current;
    setLoading(true);
    try {
      const next = await api.getGitStatus();
      if (!mounted.current || id !== requestId.current || rootRef.current !== target) return;
      setStatus(next);
      setError(null);
    } catch (cause) {
      if (!mounted.current || id !== requestId.current || rootRef.current !== target) return;
      setStatus(null);
      setError(messageFromError(cause));
    } finally {
      if (mounted.current && id === requestId.current) setLoading(false);
    }
  }, [api]);

  // Reset and load whenever the open folder changes.
  useEffect(() => {
    requestId.current += 1;
    setStatus(null);
    setError(null);
    setLoading(Boolean(api && rootPath));
    if (api && rootPath) void refresh();
    else setLoading(false);
  }, [api, rootPath, refresh]);

  // Reflect outside edits and git operations run in another terminal.
  useEffect(() => {
    if (!api || !rootPath) return;
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!busyRef.current) void refresh();
      }, 300);
    };
    const offFolder = api.onFolderChanged((changed) => {
      if (changed === rootRef.current) schedule();
    });
    const onFocus = () => schedule();
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => {
      if (!document.hidden && !busyRef.current) void refresh();
    }, 6000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      offFolder();
    };
  }, [api, rootPath, refresh]);

  const run = useCallback(
    async (
      label: string,
      action: () => Promise<CuboltGitStatus>,
      successMessage?: (next: CuboltGitStatus) => string | null,
    ): Promise<CuboltGitStatus | null> => {
      if (!api) return null;
      requestId.current += 1;
      setLoading(false);
      setBusy(label);
      setError(null);
      try {
        const next = await action();
        if (mounted.current) setStatus(next);
        const message = successMessage?.(next);
        if (message) notifyRef.current(message);
        return next;
      } catch (cause) {
        if (mounted.current) setError(messageFromError(cause));
        return null;
      } finally {
        if (mounted.current) setBusy(null);
      }
    },
    [api],
  );

  const init = useCallback(async (): Promise<void> => {
    await run('init', () => api!.initGitRepo(), () => 'Initialized Git repository');
  }, [api, run]);

  const stage = useCallback(
    async (paths?: string[]): Promise<void> => {
      await run('stage', () => api!.stageGit(paths));
    },
    [api, run],
  );

  const unstage = useCallback(
    async (paths?: string[]): Promise<void> => {
      await run('unstage', () => api!.unstageGit(paths));
    },
    [api, run],
  );

  const commit = useCallback(
    async (message: string): Promise<boolean> => {
      if (!message.trim()) return false;
      const next = await run(
        'commit',
        () => api!.commitGit(message),
        (result) => (result.commits[0] ? `Committed ${result.commits[0].hash}` : 'Committed changes'),
      );
      return next !== null;
    },
    [api, run],
  );

  const readDiff = useCallback(
    async (filePath: string, staged: boolean): Promise<CuboltGitDiffResult | null> => {
      if (!api) return null;
      try {
        return await api.readGitDiff(filePath, staged);
      } catch (cause) {
        setError(messageFromError(cause));
        return null;
      }
    },
    [api],
  );

  const clone = useCallback(
    async (url: string): Promise<boolean> => {
      if (!api) return false;
      setBusy('clone');
      setError(null);
      try {
        const result = await api.cloneGitRepo(url);
        if (!result) return false;
        const opened = await openFolderRef.current(result.path);
        if (opened) notifyRef.current(`Cloned ${result.name}`);
        return opened;
      } catch (cause) {
        if (mounted.current) setError(messageFromError(cause));
        return false;
      } finally {
        if (mounted.current) setBusy(null);
      }
    },
    [api],
  );

  const push = useCallback(async (): Promise<void> => {
    await run('push', () => api!.pushGit(), () => 'Pushed branch');
  }, [api, run]);

  const pull = useCallback(async (): Promise<void> => {
    await run('pull', () => api!.pullGit(), (next) =>
      next.upstream ? 'Pulled changes' : 'Up to date',
    );
  }, [api, run]);

  const clearError = useCallback(() => setError(null), []);

  return {
    available: Boolean(api),
    status,
    loading,
    busy,
    error,
    clearError,
    refresh,
    init,
    stage,
    unstage,
    commit,
    readDiff,
    clone,
    push,
    pull,
  };
}
