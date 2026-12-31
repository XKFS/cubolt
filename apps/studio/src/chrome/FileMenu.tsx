import { MenuItem, MenuSeparator, TopMenu } from './TopMenu';

interface Props {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  isDesktop: boolean;
  projectDirty: boolean;
  folderName: string | null;
  onNewProject: () => void;
  onOpenProject: () => void;
  onOpenFolder: () => void;
  onCloseFolder: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onExport: () => void;
  onPublish: () => void;
}

/** File menu. Keep the list small for now; new commands can be appended here. */
export function FileMenu(props: Props) {
  const {
    open,
    onToggle,
    onClose,
    isDesktop,
    projectDirty,
    folderName,
  } = props;

  const run = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <TopMenu
      label="File"
      open={open}
      onToggle={onToggle}
      onClose={onClose}
      trigger={<span>File</span>}
    >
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

      {isDesktop && folderName && (
        <>
          <MenuSeparator />
          <MenuItem label="Close Folder" onClick={run(props.onCloseFolder)} />
        </>
      )}
    </TopMenu>
  );
}
