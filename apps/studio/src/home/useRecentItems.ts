import { useEffect, useMemo, useRef, useState } from 'react';
import { messageFromError } from '../desktop/ipc-error';

const PINS_KEY = 'cubolt:home:pins:v1';

function pinKey(kind: string, id: string): string {
  return `${kind}:${id}`;
}

/** Older builds could persist cloned-site rows; keep them out of recent work. */
function withoutSites(items: CuboltRecentItem[]): CuboltRecentItem[] {
  return items.filter((item) => (item.kind as string) !== 'site');
}

function loadPins(): Set<string> {
  try {
    const raw = localStorage.getItem(PINS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

function savePins(pins: Set<string>): void {
  try {
    localStorage.setItem(PINS_KEY, JSON.stringify([...pins]));
  } catch {
    // Storage can be unavailable in private windows; pins are a convenience.
  }
}

export interface RecentItemsState {
  available: boolean;
  items: CuboltRecentItem[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  remove: (item: CuboltRecentItem) => Promise<void>;
  clear: () => Promise<void>;
  togglePin: (item: CuboltRecentItem) => void;
  isPinned: (item: CuboltRecentItem) => boolean;
  pinnedCount: number;
}

export function useRecentItems(notify: (message: string) => void): RecentItemsState {
  const api = typeof window === 'undefined' ? undefined : window.cuboltDesktop;
  const [items, setItems] = useState<CuboltRecentItem[]>([]);
  const [loading, setLoading] = useState(Boolean(api));
  const [error, setError] = useState<string | null>(null);
  const [pins, setPins] = useState<Set<string>>(() => loadPins());

  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const refresh = useMemo(
    () => async (): Promise<void> => {
      if (!api) {
        setLoading(false);
        return;
      }
      try {
        const next = await api.getRecentItems();
        setItems(withoutSites(next));
        setError(null);
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        setLoading(false);
      }
    },
    [api],
  );

  useEffect(() => {
    if (!api) {
      setLoading(false);
      return;
    }
    let cancelled = false;

    api
      .getRecentItems()
      .then((next) => {
        if (!cancelled) {
          setItems(withoutSites(next));
          setError(null);
        }
      })
      .catch((cause) => {
        if (!cancelled) setError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const unsubscribe = api.onRecentItems((next) => {
      setItems(withoutSites(next));
      setError(null);
      setLoading(false);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [api]);

  const remove = useMemo(
    () => async (item: CuboltRecentItem): Promise<void> => {
      if (!api) return;
      try {
        const next = await api.removeRecent(item.kind, item.id);
        setItems(withoutSites(next));
        setPins((previous) => {
          const key = pinKey(item.kind, item.id);
          if (!previous.has(key)) return previous;
          const updated = new Set(previous);
          updated.delete(key);
          savePins(updated);
          return updated;
        });
        notifyRef.current('Removed from recents');
      } catch (cause) {
        notifyRef.current(errorMessage(cause));
      }
    },
    [api],
  );

  const clear = useMemo(
    () => async (): Promise<void> => {
      if (!api) return;
      try {
        const confirmed = await api.confirm({
          title: 'Clear recent work',
          message: 'Remove every project, page and folder from the recent list?',
          detail: 'The files themselves stay on disk. Pins are cleared too.',
          confirmLabel: 'Clear history',
          destructive: true,
        });
        if (!confirmed) return;

        await api.clearRecents('all');
        setItems([]);
        setPins(new Set());
        savePins(new Set());
        notifyRef.current('Cleared recent work');
      } catch (cause) {
        notifyRef.current(errorMessage(cause));
      }
    },
    [api],
  );

  const togglePin = useMemo(
    () => (item: CuboltRecentItem): void => {
      setPins((previous) => {
        const key = pinKey(item.kind, item.id);
        const updated = new Set(previous);
        if (updated.has(key)) updated.delete(key);
        else updated.add(key);
        savePins(updated);
        return updated;
      });
    },
    [],
  );

  const isPinned = useMemo(
    () => (item: CuboltRecentItem): boolean => pins.has(pinKey(item.kind, item.id)),
    [pins],
  );

  return {
    available: Boolean(api),
    items,
    loading,
    error,
    refresh,
    remove,
    clear,
    togglePin,
    isPinned,
    pinnedCount: pins.size,
  };
}

function errorMessage(error: unknown): string {
  return messageFromError(error);
}
