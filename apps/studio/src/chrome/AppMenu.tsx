import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { ChevronDownIcon, CubeMark, RevealInFileManagerIcon } from './icons';
import { showProjectInFileManagerLabel } from './platform';

interface Props {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  isDesktop: boolean;
  platform?: string;
  projectPath: string | null;
  projectDirty: boolean;
  folderName: string | null;
  onHome: () => void;
  onNewProject: () => void;
  onOpenProject: () => void;
  onOpenFolder: () => void;
  onCloseFolder: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onExport: () => void;
  onPublish: () => void;
  onRevealProject: () => void;
  onAbout: () => void;
  onQuit: () => void;
}

export function AppMenu(props: Props) {
  const {
    open,
    onToggle,
    onClose,
    isDesktop,
    platform,
    projectPath,
    projectDirty,
    folderName,
  } = props;

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest('.logo-wrap')) onClose();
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

  const run = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <div className="logo-wrap">
      <button
        type="button"
        className={`logo-button ${open ? 'is-open' : ''}`}
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Cubolt menu"
      >
        <span className="logo-mark">
          <CubeMark size={20} />
        </span>
        <span className="logo-name">Cubolt</span>
        <span className="logo-caret">
          <ChevronDownIcon />
        </span>
      </button>

      {open && (
        <div className="app-menu" role="menu" aria-label="Cubolt">
          <MenuItem label="Project Manager" shortcut="Ctrl+Shift+H" onClick={run(props.onHome)} />
          <MenuItem label="New Project" shortcut="Ctrl+N" onClick={run(props.onNewProject)} />
          {isDesktop && (
            <MenuItem label="Open Project…" shortcut="Ctrl+O" onClick={run(props.onOpenProject)} />
          )}
          {isDesktop && (
            <MenuItem label="Open Folder…" shortcut="Ctrl+Shift+O" onClick={run(props.onOpenFolder)} />
          )}

          <div className="app-menu-sep" />

          {isDesktop && (
            <>
              <MenuItem
                label="Save"
                shortcut="Ctrl+S"
                onClick={run(props.onSave)}
                disabled={!projectDirty}
              />
              <MenuItem label="Save As…" shortcut="Ctrl+Shift+S" onClick={run(props.onSaveAs)} />
            </>
          )}
          <MenuItem label="Export Site…" shortcut="Ctrl+E" onClick={run(props.onExport)} />
          {isDesktop && (
            <MenuItem label="Publish to Git…" onClick={run(props.onPublish)} />
          )}

          <div className="app-menu-sep" />

          {isDesktop && projectPath && (
            <MenuItem
              label={showProjectInFileManagerLabel(platform)}
              icon={<RevealInFileManagerIcon platform={platform} />}
              onClick={run(props.onRevealProject)}
            />
          )}
          {isDesktop && folderName && (
            <MenuItem label="Close Folder" onClick={run(props.onCloseFolder)} />
          )}

          {isDesktop && (
            <>
              <div className="app-menu-sep" />
              <MenuItem label="About Cubolt" onClick={run(props.onAbout)} />
              <MenuItem label="Exit" shortcut="Alt+F4" onClick={run(props.onQuit)} />
            </>
          )}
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

function MenuItem({ label, shortcut, icon, disabled, onClick }: MenuItemProps) {
  return (
    <button type="button" role="menuitem" className="app-menu-item" onClick={onClick} disabled={disabled}>
      {icon}
      <span>{label}</span>
      {shortcut && <span className="shortcut">{shortcut}</span>}
    </button>
  );
}
