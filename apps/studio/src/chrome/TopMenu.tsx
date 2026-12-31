import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface TopMenuProps {
  label: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  /** Extra classes for the trigger button (e.g. `logo-button`). */
  buttonClassName?: string;
  trigger: ReactNode;
  children: ReactNode;
}

/** In-app top-bar dropdown: closes on outside pointer down or Escape. */
export function TopMenu({
  label,
  open,
  onToggle,
  onClose,
  buttonClassName = '',
  trigger,
  children,
}: TopMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return (
    <div className="top-menu" ref={rootRef}>
      <button
        type="button"
        className={`menu-button ${buttonClassName} ${open ? 'is-open' : ''}`.trim()}
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`${label} menu`}
      >
        {trigger}
      </button>

      {open && (
        <div className="app-menu" role="menu" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  label: string;
  shortcut?: string;
  icon?: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}

export function MenuItem({ label, shortcut, icon, disabled, onClick }: MenuItemProps) {
  return (
    <button type="button" role="menuitem" className="app-menu-item" onClick={onClick} disabled={disabled}>
      {icon}
      <span>{label}</span>
      {shortcut && <span className="shortcut">{shortcut}</span>}
    </button>
  );
}

export function MenuSeparator() {
  return <div className="app-menu-sep" role="separator" />;
}
