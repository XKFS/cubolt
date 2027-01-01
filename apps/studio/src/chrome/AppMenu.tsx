import { CubeMark, RevealInFileManagerIcon } from './icons';
import { MenuItem, MenuSeparator, TopMenu } from './TopMenu';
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

  const run = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <TopMenu
      label="Cubolt"
      open={open}
      onToggle={onToggle}
      onClose={onClose}
      buttonClassName="logo-button"
      trigger={
        <span className="logo-mark">
          <CubeMark size={20} />
        </span>
      }
    >
      <MenuItem label="Project Manager" shortcut="Ctrl+Shift+H" onClick={run(props.onHome)} />
      <MenuItem label="New Project" shortcut="Ctrl+N" onClick={run(props.onNewProject)} />
      {isDesktop && (
        <MenuItem label="Open Project…" shortcut="Ctrl+O" onClick={run(props.onOpenProject)} />
      )}
      {isDesktop && (
        <MenuItem label="Open Folder…" shortcut="Ctrl+Shift+O" onClick={run(props.onOpenFolder)} />
      )}

      <MenuSeparator />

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

      {isDesktop && (projectPath || folderName) && (
        <>
          <MenuSeparator />
          {projectPath && (
            <MenuItem
              label={showProjectInFileManagerLabel(platform)}
              icon={<RevealInFileManagerIcon platform={platform} />}
              onClick={run(props.onRevealProject)}
            />
          )}
          {folderName && (
            <MenuItem label="Close Folder" onClick={run(props.onCloseFolder)} />
          )}
        </>
      )}

      <MenuSeparator />
      <MenuItem label="About Cubolt" onClick={run(props.onAbout)} />
      {isDesktop && <MenuItem label="Exit" shortcut="Alt+F4" onClick={run(props.onQuit)} />}
    </TopMenu>
  );
}
