import { MenuItem, MenuSeparator, TopMenu } from './TopMenu';
import { CUBOLT_GITHUB_URL, CUBOLT_ISSUES_URL, CUBOLT_RELEASES_URL } from '../about/links';

interface Props {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onAbout: () => void;
}

/** Top-bar About menu: app info and project links. */
export function AboutMenu(props: Props) {
  const run = (action: () => void) => () => {
    props.onClose();
    action();
  };

  const openExternal = (url: string) => () => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <TopMenu
      label="About"
      open={props.open}
      onToggle={props.onToggle}
      onClose={props.onClose}
      trigger={<span>About</span>}
    >
      <MenuItem label="About Cubolt" onClick={run(props.onAbout)} />
      <MenuSeparator />
      <MenuItem label="GitHub Repository" onClick={run(openExternal(CUBOLT_GITHUB_URL))} />
      <MenuItem label="Releases" onClick={run(openExternal(CUBOLT_RELEASES_URL))} />
      <MenuItem label="Report an Issue" onClick={run(openExternal(CUBOLT_ISSUES_URL))} />
    </TopMenu>
  );
}
