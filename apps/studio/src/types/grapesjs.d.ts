/**
 * Type surface for the vendored GrapesJS build.
 *
 * The app consumes GrapesJS from `vendor/grapesjs` as source so patches stay
 * visible and hot-reloadable. That source ships its own compiler settings, and
 * type-checking it under this project's strict config produces hundreds of
 * third-party errors that say nothing about our code. This shim is the type
 * surface TypeScript sees; Vite and Vitest still alias `grapesjs` to the real
 * source at runtime.
 *
 * Keep this file honest. If a caller depends on a real shape, declare it here
 * instead of falling back to `any`.
 */
declare module 'grapesjs' {
  export interface Editor {
    /** Imperative editor API. Loose by design, see the file header. */
    [key: string]: any;
    destroy(): void;
    getHtml(opts?: Record<string, unknown>): string;
    getCss(opts?: Record<string, unknown>): string;
    setComponents(html: string | unknown): void;
    setStyle(css: string | unknown): void;
    on(event: string, cb: (...args: any[]) => void): void;
    off(event: string, cb?: (...args: any[]) => void): void;
    runCommand(id: string, opts?: Record<string, unknown>): unknown;
    stopCommand(id: string): void;
  }

  export type BlockProperties = Record<string, any>;

  export interface InitEditorConfig {
    [key: string]: any;
  }

  export interface EditorConfig extends InitEditorConfig {}

  const grapesjs: {
    init(config?: InitEditorConfig): Editor;
  };

  export default grapesjs;
}
