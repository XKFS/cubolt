import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { PROJECT_TAB_ID, isDirtyTab } from '../files/useFileWorkspace';
import type { FileTab } from '../files/useFileWorkspace';
import { TabMenu } from './TabMenu';
import type { TabMenuItem } from './TabMenu';
import { CloseIcon, CubeMark, FileIcon, ImageIcon, PlusIcon, RevealInFileManagerIcon } from './icons';
import { revealInFileManagerLabel } from './platform';

interface Props {
  platform?: string;
  projectName: string;
  projectPath: string | null;
  projectDirty: boolean;
  projectActive: boolean;
  projectOpen: boolean;
  managerOpen: boolean;
  managerActive: boolean;
  tabs: FileTab[];
  activeTabId: string;
  onSelectManager: () => void;
  onCloseManager: () => void;
  onSelectProject: () => void;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onMoveTab: (tabId: string, toIndex: number) => void;
  onCloseProject: () => void;
  onShowProject: () => void;
  onCloseOthers: (tabId: string) => void;
  onCloseTabsToRight: (tabId: string) => void;
  onCloseAll: () => void;
  onCloseSaved: () => void;
  onNewFile: () => void;
  onCopyPath: (filePath: string, relative?: boolean) => void;
  onRevealPath: (filePath: string) => void;
}

interface TabLayout {
  id: string;
  left: number;
  width: number;
}

/**
 * Share of the smaller tab that must be overlapped before the slots swap.
 * Measuring against the smaller tab keeps short and long tabs behaving the
 * same instead of making wide tabs travel further.
 */
const SWAP_OVERLAP = 0.7;

/** Pseudo-tab for the project manager; it is not a document on disk. */
const MANAGER_TAB_ID = 'project-manager';

const isPseudoTab = (id: string) => id === MANAGER_TAB_ID || id === PROJECT_TAB_ID;

interface DragSession {
  tabId: string;
  pointerId: number;
  startX: number;
  startY: number;
  grabOffsetX: number;
  started: boolean;
  rect: DOMRect;
  lastCenter?: number;
}

interface DragVisual {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function TabStrip({
  platform,
  projectName,
  projectPath,
  projectDirty,
  projectActive,
  projectOpen,
  managerOpen,
  managerActive,
  tabs,
  activeTabId,
  onSelectManager,
  onCloseManager,
  onSelectProject,
  onSelectTab,
  onCloseTab,
  onMoveTab,
  onCloseProject,
  onShowProject,
  onCloseOthers,
  onCloseTabsToRight,
  onCloseAll,
  onCloseSaved,
  onNewFile,
  onCopyPath,
  onRevealPath,
}: Props) {
  const stripRef = useRef<HTMLDivElement>(null);
  const floatingRef = useRef<HTMLDivElement>(null);
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [dragVisual, setDragVisual] = useState<DragVisual | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; tabId: string | null } | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const dragLeftRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const layoutRef = useRef<TabLayout[]>([]);
  const animationsRef = useRef(new Map<string, Animation>());
  const settleAnimationRef = useRef<Animation | null>(null);
  const settleTokenRef = useRef(0);

  // Project Manager, project and file tabs share one movable order. New tabs
  // join at the end; reordering keeps each tab where the user dropped it.
  const [customOrder, setCustomOrder] = useState<string[]>([]);
  const visibleIds = useMemo(() => {
    const ids: string[] = [];
    if (managerOpen) ids.push(MANAGER_TAB_ID);
    if (projectOpen) ids.push(PROJECT_TAB_ID);
    for (const tab of tabs) ids.push(tab.id);
    return ids;
  }, [managerOpen, projectOpen, tabs]);

  const stripOrder = useMemo(() => {
    const visible = new Set(visibleIds);
    const ordered = customOrder.filter((id) => visible.has(id));
    const seen = new Set(ordered);
    for (const id of visibleIds) {
      if (!seen.has(id)) ordered.push(id);
    }
    return ordered;
  }, [customOrder, visibleIds]);

  const draggedFile = dragTabId ? tabs.find((tab) => tab.id === dragTabId) : undefined;

  const captureLayout = () => {
    const strip = stripRef.current;
    if (!strip) return;

    layoutRef.current = Array.from(strip.querySelectorAll<HTMLElement>('[data-tab-id]')).map(
      (element) => ({
        id: element.dataset.tabId ?? '',
        left: element.offsetLeft,
        width: element.offsetWidth,
      }),
    );
  };

  // Slide the other tabs out of the way whenever the dragged tab takes a new
  // slot, so the reorder is previewed with motion instead of jumping.
  useLayoutEffect(() => {
    if (!dragTabId || layoutRef.current.length === 0) return;

    const previous = layoutRef.current;
    layoutRef.current = [];

    const strip = stripRef.current;
    if (!strip) return;

    for (const element of strip.querySelectorAll<HTMLElement>('[data-tab-id]')) {
      const id = element.dataset.tabId;
      if (!id || id === dragTabId) continue;

      const before = previous.find((item) => item.id === id);
      if (!before) continue;

      // offsetLeft ignores running animations, so repeated pointer moves keep
      // measuring real layout positions instead of animated ones.
      const delta = before.left - element.offsetLeft;
      if (Math.abs(delta) < 1) continue;

      animationsRef.current.get(id)?.cancel();
      const animation = element.animate(
        [{ transform: `translateX(${delta}px)` }, { transform: 'translateX(0)' }],
        { duration: 160, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
      );
      animationsRef.current.set(id, animation);
      animation.addEventListener('finish', () => {
        if (animationsRef.current.get(id) === animation) animationsRef.current.delete(id);
      });
    }
  }, [stripOrder, dragTabId]);

  useLayoutEffect(() => {
    const animations = animationsRef.current;
    const settle = settleAnimationRef;
    return () => {
      for (const animation of animations.values()) animation.cancel();
      animations.clear();
      settle.current?.cancel();
      settle.current = null;
    };
  }, []);

  const finishDrag = (event?: ReactPointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session) return;
    if (event && event.pointerId !== session.pointerId) return;

    dragSessionRef.current = null;

    if (!session.started) return;

    // The release also fires a click on whatever sits under the pointer. It
    // must not activate a different tab after a reorder. Clear the flag on the
    // next task in case no tab receives that click.
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);

    const strip = stripRef.current;
    const clone = floatingRef.current;
    const startLeft = dragLeftRef.current;
    const placeholder = strip
      ? Array.from(strip.querySelectorAll<HTMLElement>('[data-tab-id]')).find(
          (element) => element.dataset.tabId === session.tabId,
        )
      : null;
    const targetLeft = placeholder?.getBoundingClientRect().left;
    const delta = targetLeft !== undefined && startLeft !== null ? targetLeft - startLeft : 0;

    const settle = () => {
      setDragTabId(null);
      setDragVisual(null);
      dragLeftRef.current = null;
      layoutRef.current = [];
    };

    if (!clone || Math.abs(delta) < 1) {
      settle();
      return;
    }

    // Slide the floating tab into its slot with the same motion the other
    // tabs use, so the drop lands instead of snapping into place.
    const token = ++settleTokenRef.current;
    const animation = clone.animate(
      [{ transform: 'translateX(0)' }, { transform: `translateX(${delta}px)` }],
      { duration: 160, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'forwards' },
    );
    settleAnimationRef.current = animation;

    const complete = () => {
      if (settleTokenRef.current !== token) return;
      settleAnimationRef.current = null;
      settle();
    };

    animation.addEventListener('finish', complete);
    animation.addEventListener('cancel', complete);
  };

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
    tabId: string,
    select: () => void,
  ) => {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest('.tab-close')) return;
    if (settleAnimationRef.current) return;

    const strip = stripRef.current;
    if (!strip) return;

    suppressClickRef.current = false;

    const rect = event.currentTarget.getBoundingClientRect();
    dragSessionRef.current = {
      tabId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      grabOffsetX: event.clientX - rect.left,
      started: false,
      rect,
    };

    // Capture on the strip, not the tab: tabs are reordered (moved) while
    // dragging, which would drop the capture and interrupt the gesture.
    strip.setPointerCapture(event.pointerId);
    select();
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    const strip = stripRef.current;
    if (!session || !strip || session.pointerId !== event.pointerId) return;

    const stripRect = strip.getBoundingClientRect();

    if (!session.started) {
      if (Math.abs(event.clientX - session.startX) < 4 && Math.abs(event.clientY - session.startY) < 4) {
        return;
      }
      session.started = true;
      session.lastCenter =
        session.rect.left - stripRect.left + strip.scrollLeft + session.rect.width / 2;
      dragLeftRef.current = session.rect.left;
      setDragTabId(session.tabId);
      setDragVisual({
        left: session.rect.left,
        top: session.rect.top,
        width: session.rect.width,
        height: session.rect.height,
      });
    }

    // The drag is horizontal only: the tab follows the cursor left and right
    // but stays on the tab row, clamped to the visible strip.
    const maxLeft = Math.max(stripRect.left, stripRect.right - session.rect.width);
    const left = Math.min(
      Math.max(event.clientX - session.grabOffsetX, stripRect.left),
      maxLeft,
    );
    dragLeftRef.current = left;
    setDragVisual((previous) => (previous && previous.left !== left ? { ...previous, left } : previous));

    // Decide from where the dragged tab itself is, not where the cursor is.
    // Using the cursor made the swap depend on where inside the tab it was
    // grabbed; the tab's own geometry keeps it consistent.
    const dragLeft = left - stripRect.left + strip.scrollLeft;
    const dragRight = dragLeft + session.rect.width;
    const draggedCenter = dragLeft + session.rect.width / 2;

    const movement =
      session.lastCenter === undefined ? 0 : draggedCenter - session.lastCenter;
    session.lastCenter = draggedCenter;
    const direction = Math.abs(movement) < 0.5 ? 0 : Math.sign(movement);

    if (direction === 0) return;

    const elements = new Map<string, HTMLElement>();
    for (const element of strip.querySelectorAll<HTMLElement>('[data-tab-id]')) {
      const id = element.dataset.tabId;
      if (id) elements.set(id, element);
    }

    const others: TabLayout[] = [];
    for (const id of stripOrder) {
      if (id === session.tabId) continue;
      const element = elements.get(id);
      if (!element) continue;
      others.push({
        id,
        left: element.offsetLeft,
        width: element.offsetWidth,
      });
    }

    // A slot swap only needs the smaller of the two tabs to be mostly covered,
    // so a short tab does not have to travel under a long one (or vice versa).
    const covers = (other: TabLayout): boolean => {
      const right = other.left + other.width;
      const overlap = Math.min(dragRight, right) - Math.max(dragLeft, other.left);
      return overlap > 0 && overlap >= SWAP_OVERLAP * Math.min(session.rect.width, other.width);
    };

    const currentIndex = stripOrder.indexOf(session.tabId);
    if (currentIndex < 0) return;

    let targetIndex = currentIndex;

    if (direction > 0) {
      while (targetIndex < others.length && covers(others[targetIndex])) targetIndex += 1;
    } else {
      while (targetIndex > 0 && covers(others[targetIndex - 1])) targetIndex -= 1;
    }

    if (targetIndex === currentIndex) return;
    captureLayout();

    const nextOrder = [...stripOrder];
    const [moved] = nextOrder.splice(currentIndex, 1);
    nextOrder.splice(targetIndex, 0, moved);
    setCustomOrder(nextOrder);

    if (!isPseudoTab(session.tabId)) {
      const nextFileIndex = nextOrder.filter((id) => !isPseudoTab(id)).indexOf(session.tabId);
      const currentFileIndex = tabs.findIndex((tab) => tab.id === session.tabId);
      if (nextFileIndex >= 0 && nextFileIndex !== currentFileIndex) {
        onMoveTab(session.tabId, nextFileIndex);
      }
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    finishDrag(event);
  };

  const openMenu = (event: React.MouseEvent, tabId: string | null) => {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ x: event.clientX, y: event.clientY, tabId });
  };

  const swallowedDragClick = () => {
    if (!suppressClickRef.current) return false;
    suppressClickRef.current = false;
    return true;
  };

  const hasSavedTabs = tabs.some((tab) => !isDirtyTab(tab));

  /** Menu shown on the strip, on the project tab, or on a file tab. */
  const buildMenuItems = (tabId: string | null): TabMenuItem[] => {
    if (tabId === null) {
      return [
        ...(managerOpen
          ? []
          : [
              {
                label: 'Project Manager',
                shortcut: 'Ctrl+Shift+H',
                onSelect: onSelectManager,
              } as TabMenuItem,
            ]),
        ...(projectOpen
          ? []
          : [{ label: 'Show Project', onSelect: onShowProject } as TabMenuItem]),
        { label: 'Close All', onSelect: onCloseAll, disabled: tabs.length === 0 && !projectOpen },
        {
          label: 'Close Saved',
          onSelect: onCloseSaved,
          disabled: !hasSavedTabs,
        },
      ];
    }

    if (tabId === MANAGER_TAB_ID) {
      return [{ label: 'Close', shortcut: 'Ctrl+W', onSelect: onCloseManager }];
    }

    if (tabId === PROJECT_TAB_ID) {
      return [
        { label: 'Close', shortcut: 'Ctrl+W', onSelect: onCloseProject },
        { separator: true },
        {
          label: 'Copy Path',
          onSelect: () => onCopyPath(projectPath ?? ''),
          disabled: !projectPath,
        },
        {
          label: revealInFileManagerLabel(platform),
          icon: <RevealInFileManagerIcon platform={platform} />,
          onSelect: () => onRevealPath(projectPath ?? ''),
          disabled: !projectPath,
        },
        { separator: true },
        { label: 'Close All', onSelect: onCloseAll },
        { label: 'Close Saved', onSelect: onCloseSaved, disabled: !hasSavedTabs },
      ];
    }

    const index = tabs.findIndex((tab) => tab.id === tabId);
    if (index < 0) return [];

    return [
      { label: 'Close', shortcut: 'Ctrl+W', onSelect: () => onCloseTab(tabId) },
      { label: 'Close Others', onSelect: () => onCloseOthers(tabId) },
      {
        label: 'Close to the Right',
        onSelect: () => onCloseTabsToRight(tabId),
        disabled: index >= tabs.length - 1,
      },
      { separator: true },
      { label: 'Close All', onSelect: onCloseAll },
      { label: 'Close Saved', onSelect: onCloseSaved, disabled: !hasSavedTabs },
      { separator: true },
      { label: 'Copy Path', onSelect: () => onCopyPath(tabs[index].path) },
      { label: 'Copy Relative Path', onSelect: () => onCopyPath(tabs[index].path, true) },
      {
        label: revealInFileManagerLabel(platform),
        icon: <RevealInFileManagerIcon platform={platform} />,
        onSelect: () => onRevealPath(tabs[index].path),
      },
    ];
  };

  return (
    <>
      <div
        ref={stripRef}
        className={`tabstrip ${dragTabId ? 'is-dragging' : ''}`}
        role="tablist"
        aria-label="Open documents"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={finishDrag}
        onLostPointerCapture={(event) => {
          if (dragSessionRef.current?.pointerId === event.pointerId) finishDrag();
        }}
        onContextMenu={(event) => openMenu(event, null)}
      >
        {stripOrder.map((id) => {
          if (id === MANAGER_TAB_ID) {
            if (!managerOpen) return null;
            return (
              <div
                key={id}
                data-tab-id={id}
                role="tab"
                tabIndex={0}
                aria-selected={managerActive}
                className={`doc-tab doc-tab--manager ${managerActive ? 'active' : ''} ${
                  id === dragTabId ? 'is-drag-placeholder' : ''
                }`}
                title="Project Manager"
                onClick={() => {
                  if (swallowedDragClick()) return;
                  onSelectManager();
                }}
                onAuxClick={(event) => {
                  if (event.button === 1) {
                    event.preventDefault();
                    onCloseManager();
                  }
                }}
                onContextMenu={(event) => openMenu(event, MANAGER_TAB_ID)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectManager();
                  }
                }}
                onPointerDown={(event) => handlePointerDown(event, id, onSelectManager)}
              >
                <CubeMark size={13} />
                <span className="tab-name">Project Manager</span>
                <button
                  type="button"
                  className="tab-close"
                  title="Close"
                  aria-label="Close Project Manager"
                  onClick={(event) => {
                    event.stopPropagation();
                    onCloseManager();
                  }}
                >
                  <CloseIcon />
                </button>
              </div>
            );
          }

          if (id === PROJECT_TAB_ID) {
            if (!projectOpen) return null;
            return (
              <div
                key={id}
                data-tab-id={id}
                role="tab"
                tabIndex={0}
                aria-selected={projectActive}
                className={`doc-tab doc-tab--project ${projectActive ? 'active' : ''} ${
                  id === dragTabId ? 'is-drag-placeholder' : ''
                }`}
                title="Visual project"
                onClick={() => {
                  if (swallowedDragClick()) return;
                  onSelectProject();
                }}
                onContextMenu={(event) => openMenu(event, PROJECT_TAB_ID)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectProject();
                  }
                }}
                onPointerDown={(event) => handlePointerDown(event, id, onSelectProject)}
              >
                <span className="tab-name">{projectName}</span>
                {projectDirty && <span className="tab-dot" title="Unsaved changes" />}
                <button
                  type="button"
                  className="tab-close"
                  title="Close"
                  aria-label={`Close ${projectName}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onCloseProject();
                  }}
                >
                  <CloseIcon />
                </button>
              </div>
            );
          }

          const tab = tabs.find((item) => item.id === id);
          if (!tab) return null;
          return (
            <div
              key={tab.id}
              data-tab-id={tab.id}
              role="tab"
              tabIndex={0}
              aria-selected={tab.id === activeTabId}
              className={`doc-tab ${tab.id === activeTabId ? 'active' : ''} ${tab.preview ? 'is-preview' : ''} ${
                tab.id === dragTabId ? 'is-drag-placeholder' : ''
              }`}
              title={tab.path}
              onClick={() => {
                if (swallowedDragClick()) return;
                onSelectTab(tab.id);
              }}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelectTab(tab.id);
                }
              }}
              onContextMenu={(event) => openMenu(event, tab.id)}
              onPointerDown={(event) => handlePointerDown(event, tab.id, () => onSelectTab(tab.id))}
            >
              {tab.kind === 'image' ? <ImageIcon /> : <FileIcon />}
              <span className="tab-name">{tab.name}</span>
              {tab.kind === 'text' && tab.content !== tab.savedContent && (
                <span className="tab-dot" title="Unsaved changes" />
              )}
              <button
                type="button"
                className="tab-close"
                title="Close"
                aria-label={`Close ${tab.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onCloseTab(tab.id);
                }}
              >
                <CloseIcon />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          className="tab-add"
          title="New text file"
          aria-label="New text file"
          onClick={(event) => {
            event.stopPropagation();
            onNewFile();
          }}
          onContextMenu={(event) => event.stopPropagation()}
        >
          <PlusIcon />
        </button>
      </div>

      {dragTabId &&
        dragVisual &&
        createPortal(
          <div
            ref={floatingRef}
            className={`doc-tab doc-tab--floating ${draggedFile?.preview ? 'is-preview' : ''}`}
            style={{
              left: dragVisual.left,
              top: dragVisual.top,
              width: dragVisual.width,
              height: dragVisual.height,
            }}
            aria-hidden
          >
            {dragTabId === MANAGER_TAB_ID ? (
              <>
                <CubeMark size={13} />
                <span className="tab-name">Project Manager</span>
              </>
            ) : dragTabId === PROJECT_TAB_ID ? (
              <>
                <span className="tab-name">{projectName}</span>
                {projectDirty && <span className="tab-dot" />}
              </>
            ) : draggedFile ? (
              <>
                {draggedFile.kind === 'image' ? <ImageIcon /> : <FileIcon />}
                <span className="tab-name">{draggedFile.name}</span>
                {draggedFile.kind === 'text' && draggedFile.content !== draggedFile.savedContent && (
                  <span className="tab-dot" />
                )}
              </>
            ) : null}
            <span className="tab-close" aria-hidden>
              <CloseIcon />
            </span>
          </div>,
          document.body,
        )}

      {menu && (
        <TabMenu
          x={menu.x}
          y={menu.y}
          items={buildMenuItems(menu.tabId)}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  );
}
