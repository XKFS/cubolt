declare const __CUBOLT_VERSION__: string;

/** App version injected by Vite from the root package.json. */
export const APP_VERSION: string =
  typeof __CUBOLT_VERSION__ === 'string' && __CUBOLT_VERSION__ ? __CUBOLT_VERSION__ : '0.0.0';
