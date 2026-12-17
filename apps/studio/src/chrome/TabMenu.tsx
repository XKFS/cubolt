import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface TabMenuEntry {
  label: string;
  shortcut?: string;
  icon?: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}

export type TabMenuItem = TabMenuEntry | { separator: true };

interface Props {
  x: number;
  y: number;
  items: TabMenuItem[];
  onClose: () => void;
}

/**
 * Small popup used for tab context menus. It is rendered in a portal so the
 * tab strip's horizontal overflow cannot clip it, and it flips back into the
 * window when opened near an edge.
 */
export function TabMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    const rect = element.getBoundingClientRect();
    const margin = 6;
    setPosition({
      left: Math.max(margin, Math.min(x, window.innerWidth - rect.width - margin)),
      top: Math.max(margin, Math.min(y, window.innerHeight - rect.height - margin)),
    });
  }, [x, y]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onClose);
    window.addEventListener('resize', onClose);
    window.addEventListener('scroll', onClose, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('scroll', onClose, true);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      className="tab-menu"
      role="menu"
      style={{ left: position.left, top: position.top }}
    >
      {items.map((item, index) =>
        'separator' in item ? (
          <div key={`sep-${index}`} className="tab-menu-sep" role="separator" />
        ) : (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            className="tab-menu-item"
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
          >
            <span className="tab-menu-label">
              {item.icon}
              <span>{item.label}</span>
            </span>
            {item.shortcut && <span className="tab-menu-shortcut">{item.shortcut}</span>}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}
