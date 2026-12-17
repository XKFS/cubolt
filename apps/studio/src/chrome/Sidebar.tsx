import {
  forwardRef,
  Fragment,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';

export type SidebarSectionId = 'pages' | 'files' | 'git' | 'blocks' | 'layers';

export interface SidebarSection {
  id: SidebarSectionId;
  title: string;
  content: ReactNode;
}

export interface SidebarHandle {
  /** Open the sidebar and bring a section to the front. */
  reveal: (id: SidebarSectionId) => void;
}

interface SidebarProps {
  sections: SidebarSection[];
  onNotify?: (message: string) => void;
}

interface SidebarLayout {
  width: number;
  collapsed: boolean;
  active: SidebarSectionId;
  order: SidebarSectionId[];
}

const LAYOUT = {
  minWidth: 200,
  maxWidth: 720,
  defaultWidth: 256,
  step: 16,
  collapseAt: 150,
  expandAt: 190,
  railWidth: 48,
  storeKey: 'cubolt.sidebar.layout.v2',
};

const RAIL_SETTLE_MS = 170;
const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function maxSidebarWidth(): number {
  if (typeof window === 'undefined') return LAYOUT.maxWidth;
  return Math.max(LAYOUT.minWidth, Math.min(LAYOUT.maxWidth, Math.floor(window.innerWidth * 0.6)));
}

function loadLayout(sections: SidebarSection[]): SidebarLayout {
  const ids = sections.map((section) => section.id);
  const known = new Set<string>(ids);
  const fallback: SidebarLayout = {
    width: LAYOUT.defaultWidth,
    collapsed: false,
    active: ids[0],
    order: ids,
  };
  if (typeof window === 'undefined') return fallback;

  try {
    const raw = JSON.parse(window.localStorage.getItem(LAYOUT.storeKey) || 'null') as Partial<SidebarLayout> | null;
    if (!raw) return fallback;

    const rawOrder = Array.isArray(raw.order)
      ? raw.order.filter((id): id is SidebarSectionId => typeof id === 'string' && known.has(id))
      : [];
    if (!rawOrder.length || new Set(rawOrder).size !== rawOrder.length) return fallback;
    // Keep the saved order and append any sections added in a later version.
    const order = [...rawOrder, ...ids.filter((id) => !rawOrder.includes(id))];

    const active =
      typeof raw.active === 'string' && known.has(raw.active)
        ? (raw.active as SidebarSectionId)
        : order[0];

    return {
      width: Number.isFinite(raw.width)
        ? clamp(Math.round(raw.width as number), LAYOUT.minWidth, maxSidebarWidth())
        : fallback.width,
      collapsed: raw.collapsed === true,
      active,
      order,
    };
  } catch {
    return fallback;
  }
}

const railIcon = (body: string) => (
  <svg
    viewBox="0 0 16 16"
    width="22"
    height="22"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <g dangerouslySetInnerHTML={{ __html: body }} />
  </svg>
);

const railToggleIcon = (collapsed: boolean) => (
  <svg
    viewBox="0 0 16 16"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
    <path d="M6 2.5v11" />
    <path d={collapsed ? 'm9 6 2 2-2 2' : 'm11 6-2 2 2 2'} />
  </svg>
);

const RAIL_ICONS: Record<SidebarSectionId, ReactNode> = {
  pages: railIcon(
    '<rect x="5.5" y="2" width="5" height="3.5" rx="0.8"/><rect x="1.5" y="10.5" width="5" height="3.5" rx="0.8"/><rect x="9.5" y="10.5" width="5" height="3.5" rx="0.8"/><path d="M8 5.5V8M4 10.5V8h8v2.5"/>',
  ),
  files: railIcon(
    '<path d="M2.5 4.5a1 1 0 0 1 1-1h3L8 5h4.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z"/>',
  ),
  git: railIcon(
    '<circle cx="4.5" cy="3.5" r="1.5"/><circle cx="4.5" cy="12.5" r="1.5"/><circle cx="11.5" cy="6" r="1.5"/><path d="M4.5 5v6M11.5 7.5c0 2.4-2.2 3.1-5.2 3.3"/>',
  ),
  blocks: railIcon(
    '<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="9" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="9" width="4.5" height="4.5" rx="1"/><rect x="9" y="9" width="4.5" height="4.5" rx="1"/>',
  ),
  layers: railIcon(
    '<path d="m8 2.5 5.5 3L8 8.5 2.5 5.5z"/><path d="m2.5 8.2 5.5 3 5.5-3"/><path d="m2.5 10.9 5.5 3 5.5-3"/>',
  ),
};

const sectionClass = (id: SidebarSectionId) => {
  if (id === 'files') return 'pane-body files-panel-body';
  if (id === 'git') return 'pane-body git-panel-body';
  if (id === 'pages') return 'pane-body pages-panel-body';
  return 'pane-body sidebar-host-body';
};

export const Sidebar = forwardRef<SidebarHandle, SidebarProps>(function Sidebar(
  { sections, onNotify },
  ref,
) {
  const [layout, setLayout] = useState<SidebarLayout>(() => loadLayout(sections));
  const [animating, setAnimating] = useState(false);

  const paneRef = useRef<HTMLElement | null>(null);
  const suppressRailClick = useRef(false);
  const railBusy = useRef(false);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const notify = useCallback((message: string) => onNotify?.(message), [onNotify]);
  const sectionById = useMemo(
    () => new Map(sections.map((section) => [section.id, section])),
    [sections],
  );

  const updateLayout = useCallback((update: (previous: SidebarLayout) => SidebarLayout) => {
    setLayout((previous) => {
      const next = update(previous);
      next.width = clamp(Math.round(next.width), LAYOUT.minWidth, maxSidebarWidth());
      layoutRef.current = next;
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(LAYOUT.storeKey, JSON.stringify(layout));
    } catch {
      /* storage unavailable */
    }
  }, [layout]);

  useEffect(() => {
    const onResize = () => {
      updateLayout((previous) => ({ ...previous, width: previous.width }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [updateLayout]);

  const focusRail = useCallback((id: SidebarSectionId) => {
    window.setTimeout(() => {
      paneRef.current?.querySelector<HTMLElement>(`#rail-${id}`)?.focus();
    }, 0);
  }, []);

  const setCollapsed = useCallback(
    (collapsed: boolean, { animate = false } = {}) => {
      if (layoutRef.current.collapsed === collapsed) return;
      if (animate && !prefersReducedMotion()) {
        setAnimating(true);
        window.setTimeout(() => setAnimating(false), 220);
      }
      updateLayout((previous) => ({ ...previous, collapsed }));
    },
    [updateLayout],
  );

  const reveal = useCallback(
    (id: SidebarSectionId) => {
      const current = layoutRef.current;
      if (!current.order.includes(id)) return;

      if (current.collapsed && !prefersReducedMotion()) {
        setAnimating(true);
        window.setTimeout(() => setAnimating(false), 220);
      }
      updateLayout((previous) => ({ ...previous, active: id, collapsed: false }));
      focusRail(id);
    },
    [focusRail, updateLayout],
  );

  useImperativeHandle(ref, () => ({ reveal }), [reveal]);

  /* ---------------------------------------------------------------- */
  /* Rail                                                              */
  /* ---------------------------------------------------------------- */

  const moveRailTo = useCallback(
    (id: SidebarSectionId, index: number): boolean => {
      const current = layoutRef.current;
      const from = current.order.indexOf(id);
      if (from < 0) return false;

      const rest = current.order.filter((item) => item !== id);
      const target = clamp(index, 0, rest.length);
      if (target === from) return false;

      rest.splice(target, 0, id);
      updateLayout((previous) => ({ ...previous, order: rest }));
      return true;
    },
    [updateLayout],
  );

  /** Run `mutate` and slide the icons from where they were to where they are now. */
  const flipRail = useCallback((mutate: () => void) => {
    const rail = paneRef.current?.querySelector<HTMLElement>('.activity-rail');
    if (!rail) {
      mutate();
      return;
    }
    const before = new Map(
      [...rail.querySelectorAll<HTMLElement>('.rail-btn')].map((item) => [item.id, item.offsetTop]),
    );
    mutate();
    if (prefersReducedMotion()) return;
    const buttons = [...rail.querySelectorAll<HTMLElement>('.rail-btn')];
    buttons.forEach((item) => {
      const delta = (before.get(item.id) ?? item.offsetTop) - item.offsetTop;
      if (!delta) return;
      item.style.transition = 'none';
      item.style.transform = `translateY(${delta}px)`;
    });
    void rail.offsetHeight; // commit the starting positions
    buttons.forEach((item) => {
      item.style.transition = '';
      item.style.transform = '';
    });
  }, []);

  const onRailClick = useCallback(
    (id: SidebarSectionId) => {
      const current = layoutRef.current;
      if (current.collapsed) {
        reveal(id);
        return;
      }
      if (current.active === id) {
        setCollapsed(true, { animate: true });
        return;
      }
      updateLayout((previous) => ({ ...previous, active: id }));
    },
    [reveal, setCollapsed, updateLayout],
  );

  const startRailDrag = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>, id: SidebarSectionId) => {
      if (event.button !== 0 || railBusy.current) return;

      const button = event.currentTarget;
      const rail = button.parentElement;
      if (!rail) return;

      const buttons = [...rail.querySelectorAll<HTMLElement>('.rail-btn')];
      const from = buttons.indexOf(button);
      if (from < 0) return;
      const rest = buttons.filter((item) => item !== button);
      const step =
        buttons.length > 1 ? buttons[1].offsetTop - buttons[0].offsetTop : button.offsetHeight;
      const startY = event.clientY;
      const startCenter = button.offsetTop + button.offsetHeight / 2;
      // Untransformed layout positions: transforms leave offsetTop untouched.
      const restCenters = rest.map((item) => item.offsetTop + item.offsetHeight / 2);
      let index = from;
      let dragging = false;

      /** Slide the other icons aside so there is a gap at `at`. */
      const openGap = (at: number) => {
        rest.forEach((item, k) => {
          const final = k < at ? k : k + 1;
          const original = k < from ? k : k + 1;
          item.style.transform =
            final === original ? '' : `translateY(${(final - original) * step}px)`;
        });
      };

      const move = (moveEvent: PointerEvent) => {
        if (!dragging) {
          if (Math.abs(moveEvent.clientY - startY) < 5) return;
          dragging = true;
          button.classList.add('is-dragging');
          document.body.classList.add('is-rail-sorting');
        }
        const dy = moveEvent.clientY - startY;
        button.style.transform = `translateY(${dy}px)`;
        const center = startCenter + dy;
        const next = restCenters.filter((itemCenter) => itemCenter < center).length;
        if (next !== index) {
          index = next;
          openGap(index);
        }
      };

      const finish = (cancelled: boolean) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('keydown', onKey, true);

        if (!dragging) return;
        if (cancelled) index = from;

        document.body.classList.remove('is-rail-sorting');
        suppressRailClick.current = true;
        window.setTimeout(() => {
          suppressRailClick.current = false;
        }, 0);

        const commit = () => {
          railBusy.current = false;

          // Commit the new order, then strip the animation styles in the same
          // frame. React keeps the same nodes, so the icons stay put.
          let moved = false;
          flushSync(() => {
            moved = index !== from && moveRailTo(id, index);
          });
          buttons.forEach((item) => {
            item.style.transition = 'none';
            item.style.transform = '';
            item.classList.remove('is-settling');
          });
          void rail.getBoundingClientRect();
          buttons.forEach((item) => {
            item.style.transition = '';
          });

          if (moved) {
            const title = sectionById.get(id)?.title ?? id;
            notify(`Moved ${title}`);
            focusRail(id);
          }
        };

        railBusy.current = true;

        // Glide the dragged icon into its slot, then commit the new order.
        openGap(index);
        button.classList.remove('is-dragging');
        button.classList.add('is-settling');
        button.style.transform = index === from ? '' : `translateY(${(index - from) * step}px)`;

        if (prefersReducedMotion()) commit();
        else window.setTimeout(commit, RAIL_SETTLE_MS);
      };

      const onUp = () => finish(false);
      const onCancel = () => finish(true);
      const onKey = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key === 'Escape') {
          keyEvent.stopPropagation();
          index = from;
          finish(true);
        }
      };

      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('keydown', onKey, true);
    },
    [focusRail, moveRailTo, notify, sectionById],
  );

  const onRailKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, id: SidebarSectionId) => {
      if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
      event.preventDefault();
      if (railBusy.current) return;

      const current = layoutRef.current.order.indexOf(id);
      const next = current + (event.key === 'ArrowUp' ? -1 : 1);
      if (current < 0 || next < 0 || next >= layoutRef.current.order.length) return;

      let moved = false;
      flipRail(() => {
        flushSync(() => {
          moved = moveRailTo(id, next);
        });
      });
      if (moved) {
        const title = sectionById.get(id)?.title ?? id;
        notify(`Moved ${title} ${event.key === 'ArrowUp' ? 'up' : 'down'}`);
        focusRail(id);
      }
    },
    [flipRail, focusRail, moveRailTo, notify, sectionById],
  );

  /* ---------------------------------------------------------------- */
  /* Sidebar width resizer                                             */
  /* ---------------------------------------------------------------- */

  const startWidthResize = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      if (!paneRef.current) return;

      const move = (moveEvent: PointerEvent) => {
        const pane = paneRef.current;
        if (!pane) return;
        // `x` is the width of the section column, not the whole pane: the rail
        // keeps its own fixed width.
        const x = moveEvent.clientX - pane.getBoundingClientRect().left - LAYOUT.railWidth;

        if (layoutRef.current.collapsed) {
          if (x < LAYOUT.expandAt) return;
          updateLayout((previous) => ({ ...previous, collapsed: false, width: x }));
        } else if (x < LAYOUT.collapseAt) {
          updateLayout((previous) => ({ ...previous, collapsed: true }));
        } else {
          updateLayout((previous) => ({ ...previous, width: x }));
        }
      };
      const end = () => {
        document.body.classList.remove('is-resizing-col');
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
      };

      document.body.classList.add('is-resizing-col');
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    },
    [updateLayout],
  );

  const onResizerKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const current = layoutRef.current;
      if (current.collapsed) {
        if (event.key !== 'ArrowRight' && event.key !== 'Enter' && event.key !== 'End') return;
        event.preventDefault();
        setCollapsed(false, { animate: true });
        return;
      }

      const delta = (event.shiftKey ? 4 : 1) * LAYOUT.step;
      if (event.key === 'ArrowLeft' && current.width - delta < LAYOUT.minWidth) {
        event.preventDefault();
        setCollapsed(true, { animate: true });
        return;
      }

      let width = current.width;
      if (event.key === 'ArrowLeft') width -= delta;
      else if (event.key === 'ArrowRight') width += delta;
      else if (event.key === 'Home') width = LAYOUT.minWidth;
      else if (event.key === 'End') width = maxSidebarWidth();
      else return;

      event.preventDefault();
      updateLayout((previous) => ({ ...previous, width }));
    },
    [setCollapsed, updateLayout],
  );

  /* ---------------------------------------------------------------- */
  /* Render                                                            */
  /* ---------------------------------------------------------------- */

  return (
    <Fragment>
      <aside
        ref={paneRef}
        className={`pane-left ${layout.collapsed ? 'is-collapsed' : ''} ${animating ? 'is-animating' : ''}`}
        style={{ width: layout.collapsed ? LAYOUT.railWidth : layout.width + LAYOUT.railWidth }}
        aria-label="Editor left sidebar"
      >
        <nav className="activity-rail" aria-label="Sidebar sections">
          {layout.order.map((id) => {
            const active = layout.active === id;
            const title = sectionById.get(id)?.title ?? id;
            return (
              <button
                key={id}
                type="button"
                id={`rail-${id}`}
                className={`rail-btn ${active ? 'is-active' : ''}`}
                title={
                  active && !layout.collapsed
                    ? `${title} · click to collapse · drag to reorder`
                    : `${title} · drag to reorder`
                }
                aria-label={`Open ${title}`}
                aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                onClick={() => {
                  if (suppressRailClick.current) return;
                  onRailClick(id);
                }}
                onPointerDown={(event) => startRailDrag(event, id)}
                onKeyDown={(event) => onRailKeyDown(event, id)}
              >
                {RAIL_ICONS[id]}
              </button>
            );
          })}
          <button
            type="button"
            className="rail-toggle"
            title={layout.collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={layout.collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!layout.collapsed}
            onClick={() => setCollapsed(!layout.collapsed, { animate: true })}
          >
            {railToggleIcon(layout.collapsed)}
          </button>
        </nav>

        <div className="sections">
          {sections.map((section) => {
            const active = layout.active === section.id;
            return (
              <div
                key={section.id}
                id={`panel-${section.id}`}
                className={`${sectionClass(section.id)}${active ? '' : ' is-hidden'}`}
                role="region"
                aria-label={section.title}
                aria-hidden={!active}
              >
                {section.content}
              </div>
            );
          })}
        </div>
      </aside>

      <div
        className="sidebar-resizer"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar (drag, or use arrow keys; double-click to reset)"
        aria-valuemin={LAYOUT.railWidth}
        aria-valuemax={maxSidebarWidth() + LAYOUT.railWidth}
        aria-valuenow={layout.collapsed ? LAYOUT.railWidth : layout.width + LAYOUT.railWidth}
        tabIndex={0}
        onPointerDown={startWidthResize}
        onKeyDown={onResizerKeyDown}
        onDoubleClick={() => {
          if (layout.collapsed) setCollapsed(false, { animate: true });
          else updateLayout((previous) => ({ ...previous, width: LAYOUT.defaultWidth }));
        }}
      />
    </Fragment>
  );
});
