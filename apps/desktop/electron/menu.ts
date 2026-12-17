import { app, Menu } from 'electron';
import type { MenuItemConstructorOptions } from 'electron';

/**
 * Cubolt draws its own chrome: the logo menu and the tab strip replace the
 * native application menu on Windows and Linux. macOS still needs an app menu
 * for standard shortcuts (Cmd+Q, copy/paste, window management), so a minimal
 * one is installed there.
 */
export function installMenu(showAbout: () => void): void {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }

  const template: MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { label: `About ${app.name}`, click: showAbout },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    { role: 'windowMenu' },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
