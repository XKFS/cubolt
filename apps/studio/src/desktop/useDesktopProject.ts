import { useCallback, useEffect, useRef, useState } from 'react';
import type { Editor } from 'grapesjs';
import type { GjsEditor } from '@cubolt/engine';
import { APP_VERSION } from '../version';
import type { RuntimeVersions } from '../about/AboutDialog';
import {
  buildFormatExport,
  exportPagesForEditor,
  getExportFormat,
  isFrameworkFormat,
} from '../editor/export-formats';
import type { ExportFile, ExportFormatId, ExportPage } from '../editor/export-formats';
import {
  applyFrameworkFileEdit,
  generateFrameworkProject,
  isFrameworkProject,
  mergeFrameworkProject,
} from '../editor/framework-project';
import type { FrameworkProject } from '../editor/framework-project';
import { isHtmlPage, readSiteDocument } from '../editor/site-import';
import { cloneSite } from '../home/clone-site';
import { templateById } from '../home/templates';
import type { SiteTemplate } from '../home/templates';
import {
  attachPageSource,
  ensurePageMeta,
  getSelectedPageId,
  normalizePagePath,
  readPageEntries,
  resetToSinglePage,
  selectPage,
} from '../pages/page-model';
import {
  insertImportedPages,
  pageNameFromFile,
  pagePathFromFile,
  parsePageDocument,
} from '../pages/page-import';
import type { ImportedPage } from '../pages/page-import';
import { messageFromError } from './ipc-error';

/**
 * Events that can change the persisted GrapesJS project. Selection events
 * (`page:select`) and the canvas `load` event are deliberately excluded: they
 * fire while the document is only being displayed, and treating them as edits
 * is what made a freshly opened page look unsaved.
 */
const RELEVANT_EVENT =
  /^(component:(add|remove|update)|css:(add|remove|update)|styleable:change|page(:|$)|undo|redo)/;

const SNAPSHOT_DEBOUNCE_MS = 600;
const SUPPRESS_AFTER_LOAD_MS = 900;
/** Ignore canvas-driven source regeneration for a moment after typing in a source file. */
const FRAMEWORK_EDIT_HOLD_MS = 1500;
const PROJECT_FORMAT = 'cubolt-project' as const;
const PROJECT_VERSION = 1;

export interface CloneResult {
  ok: boolean;
  error?: string;
}

export interface CaptureResult extends CloneResult {
  /** Why a rendered capture fell back to static HTML. */
  fallbackReason?: string;
  capture?: {
    requestedUrl: string;
    finalUrl: string;
    title: string;
    framework: string[];
    stats: unknown;
  };
}

/** Document metadata preserved from the captured source for clean export. */
interface SourceMeta {
  headHtml: string;
  baseHref: string;
  language: string;
  finalUrl: string;
}

/** Page-level state that belongs to the project envelope, not GrapesJS. */
interface SiteState {
  version: 1;
  activePageId?: string;
  /** Export format preselected in the export dialog; set by project starters. */
  defaultExportFormat?: ExportFormatId;
  /** Generated framework source files; derived from the editor document. */
  framework?: FrameworkProject;
}

interface BuiltExport {
  title: string;
  html?: string;
  files?: CuboltExportFile[];
  pageCount: number;
}

export interface ExportOutcome {
  /** Empty when files were downloaded directly from the browser build. */
  filePath: string;
  /** Total files written or downloaded. */
  files: number;
  pageCount: number;
  format: ExportFormatId;
  downloaded?: boolean;
}

export interface DesktopProjectOptions {
  /** Called whenever a document is loaded or created and the editor should show it. */
  onLoaded?: () => void;
  /** Called from the native menu/shortcut when the user asks to export. */
  onExportRequested?: () => void;
  /** Called from the native menu when the user asks to open About. */
  onAboutRequested?: () => void;
}

export interface DesktopProject {
  isDesktop: boolean;
  platform: string;
  appVersion: string;
  runtimeVersions: RuntimeVersions | null;
  filePath: string | null;
  displayName: string;
  dirty: boolean;
  recentProjects: string[];
  save: (saveAs?: boolean) => Promise<boolean>;
  open: () => Promise<boolean>;
  openPath: (filePath: string) => Promise<boolean>;
  /** Load an HTML file (and its local stylesheets) as an unsaved document. */
  importSite: (filePath: string, html?: string) => Promise<boolean>;
  /** Pick an HTML file from disk and open it in the designer. */
  openHtmlDialog: () => Promise<boolean>;
  /** Append one HTML file as a page. Returns how many pages were added. */
  addPageFromFile: () => Promise<number | null>;
  /** Pick a folder and append its HTML files (max 50) as pages. */
  importPageFolder: () => Promise<number | null>;
  /** Capture a live URL into a new page. */
  addPageFromUrl: (url: string, onProgress?: (message: string) => void) => Promise<number | null>;
  /** Fetch a live website and load it as an unsaved mockup. */
  cloneSite: (url: string, onProgress?: (message: string) => void) => Promise<CloneResult>;
  /** Render a live website in the desktop app and load the rendered page. */
  captureSite: (
    url: string,
    onProgress?: (message: string) => void,
    options?: { rendered?: boolean },
  ) => Promise<CaptureResult>;
  /** Export format preselected in the export dialog for the open project. */
  defaultExportFormat: ExportFormatId;
  /** Live framework source files for framework projects, otherwise null. */
  frameworkProject: FrameworkProject | null;
  /** Edit one framework source file and apply templates/styles back to the canvas. */
  editFrameworkFile: (filePath: string, content: string) => void;
  /** Load the example website as an unsaved project, with a default export format. */
  createFromTemplate: (template: SiteTemplate, format?: ExportFormatId) => Promise<boolean>;
  newProject: () => Promise<boolean>;
  exportProject: (format?: ExportFormatId) => Promise<ExportOutcome | null>;
  /** Export the current document and publish it through the chosen adapter. */
  publishProject: (
    adapter: CuboltPublishAdapterId,
    values: Record<string, string>,
    onProgress?: (message: string) => void,
  ) => Promise<CuboltPublishResult>;
  getPublishConfig: () => Promise<CuboltPublishConfig | null>;
  savePublishConfig: (input: CuboltPublishConfigInput) => Promise<CuboltPublishConfig | null>;
  clearRecent: () => Promise<void>;
  showAbout: () => void;
  quit: () => void;
}

export function useDesktopProject(
  editor: Editor | null,
  notify: (message: string) => void,
  fileDirtyNames: string[] = [],
  options: DesktopProjectOptions = {},
): DesktopProject {
  const api = typeof window === 'undefined' ? undefined : window.cuboltDesktop;

  const [filePath, setFilePath] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('Untitled');
  const [dirty, setDirty] = useState(false);
  const [recentProjects, setRecentProjects] = useState<string[]>([]);
  const [appVersion, setAppVersion] = useState(APP_VERSION);
  const [platform, setPlatform] = useState('');
  const [runtimeVersions, setRuntimeVersions] = useState<RuntimeVersions | null>(null);
  const [defaultExportFormat, setDefaultExportFormat] = useState<ExportFormatId>('single-html');
  const [frameworkProject, setFrameworkProject] = useState<FrameworkProject | null>(null);

  const editorRef = useRef(editor);
  editorRef.current = editor;

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const loaded = useCallback(() => {
    optionsRef.current.onLoaded?.();
  }, []);

  const apiRef = useRef(api);
  apiRef.current = api;

  useEffect(() => {
    if (!api) return;
    let cancelled = false;

    void api
      .getInfo()
      .then((info) => {
        if (!cancelled) {
          setRecentProjects(info.recentProjects);
          setAppVersion(info.version);
          setPlatform(info.platform);
          if (info.versions) {
            setRuntimeVersions({
              electron: info.versions.electron ?? '',
              chrome: info.versions.chrome ?? '',
              node: info.versions.node ?? '',
            });
          }
        }
      })
      .catch((error) => console.error('[cubolt] could not read app info', error));

    const unsubscribe = api.onRecentProjects((filePaths) => setRecentProjects(filePaths));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [api]);

  const filePathRef = useRef<string | null>(filePath);
  const displayNameRef = useRef(displayName);
  const dirtyRef = useRef(dirty);

  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const fileDirtyNamesRef = useRef(fileDirtyNames);
  fileDirtyNamesRef.current = fileDirtyNames;

  const starterProject = useRef<unknown>(null);
  const cleanSignature = useRef<string | null>(null);
  const sourceMeta = useRef<SourceMeta | null>(null);
  const defaultFormatRef = useRef<ExportFormatId>('single-html');
  const frameworkRef = useRef<FrameworkProject | null>(null);
  const frameworkHoldUntil = useRef(0);
  const requestSnapshot = useRef<(() => void) | null>(null);
  const suppressUntil = useRef(0);
  const snapshotTimer = useRef<number | undefined>(undefined);

  const applyDefaultFormat = useCallback((format: ExportFormatId) => {
    defaultFormatRef.current = format;
    setDefaultExportFormat(format);
  }, []);

  const applyFramework = useCallback((next: FrameworkProject | null) => {
    frameworkRef.current = next;
    setFrameworkProject(next);
  }, []);

  const makeProjectDocument = useCallback(
    (currentEditor: Editor) =>
      buildProjectDocument(
        currentEditor,
        sourceMeta.current,
        defaultFormatRef.current,
        frameworkRef.current,
      ),
    [],
  );

  const cancelPendingSnapshot = useCallback(() => {
    window.clearTimeout(snapshotTimer.current);
    snapshotTimer.current = undefined;
  }, []);

  const applyMeta = useCallback((nextFilePath: string | null, nextName: string, nextDirty: boolean) => {
    filePathRef.current = nextFilePath;
    displayNameRef.current = nextName;
    dirtyRef.current = nextDirty;
    setFilePath(nextFilePath);
    setDisplayName(nextName);
    setDirty(nextDirty);
  }, []);

  const pushState = useCallback((payload: CuboltProjectDocument | null, nextDirty = dirtyRef.current) => {
    apiRef.current?.updateDocument({
      filePath: filePathRef.current,
      displayName: displayNameRef.current,
      dirty: nextDirty,
      payload,
      fileDirtyNames: fileDirtyNamesRef.current,
    });
  }, []);

  /** The project data that was last saved or loaded, without the timestamp. */
  const markClean = useCallback((payload: CuboltProjectDocument) => {
    cleanSignature.current = projectSignature(payload);
  }, []);

  /**
   * Compare the live project with the last clean one. GrapesJS emits change
   * events for redraws and selection too, so the event stream alone cannot tell
   * whether there is anything worth saving.
   */
  const syncDirty = useCallback((currentEditor: Editor): boolean => {
    const payload = makeProjectDocument(currentEditor);
    const changed =
      cleanSignature.current !== null && projectSignature(payload) !== cleanSignature.current;

    if (changed !== dirtyRef.current) {
      dirtyRef.current = changed;
      setDirty(changed);
    }

    return changed;
  }, []);

  /**
   * Capture the exact document GrapesJS created, so File → New restores the
   * starter (including page metadata and styles) rather than a re-parse.
   */
  useEffect(() => {
    if (!editor || starterProject.current !== null) return;
    starterProject.current = structuredClone((editor as any).getProjectData());
  }, [editor]);

  useEffect(() => {
    if (!editor || !api) return;
    const payload = makeProjectDocument(editor);
    markClean(payload);
    pushState(payload, false);
  }, [editor, api, markClean, pushState]);

  // File tabs live outside the GrapesJS document, so their dirty names need
  // their own push to the main process (used by the close prompt).
  useEffect(() => {
    if (!editor || !api) return;
    pushState(makeProjectDocument(editor), dirtyRef.current);
  }, [fileDirtyNames, editor, api, pushState]);

  useEffect(() => {
    // Keep live state (dirty flag and generated framework files) in sync even
    // in the browser preview, where there is no desktop bridge.
    if (!editor) return;

    const scheduleSnapshot = () => {
      if (Date.now() < suppressUntil.current) return;

      if (!dirtyRef.current) {
        dirtyRef.current = true;
        setDirty(true);
      }

      window.clearTimeout(snapshotTimer.current);
      snapshotTimer.current = window.setTimeout(() => {
        // While the RTE is open, serializing the project makes GrapesJS sync
        // the live DOM back into the component (`sync:content`), which re-parses
        // and re-mounts it. That is disruptive in the middle of typing, so wait
        // for edit mode to close; leaving it emits a component update that
        // schedules this snapshot again. The document is already marked dirty.
        if ((editor as any).getEditing?.()) {
          snapshotTimer.current = undefined;
          return;
        }

        // Regenerate framework source before serializing so the pushed document
        // carries the same snapshot that the Code view shows. While the user is
        // typing in a source file, keep their draft instead of re-exporting it.
        const format = defaultFormatRef.current;
        if (isFrameworkFormat(format) && Date.now() >= frameworkHoldUntil.current) {
          applyFramework(
            mergeFrameworkProject(
              generateFrameworkProject(
                editor as unknown as GjsEditor,
                format,
                projectTitle(displayNameRef.current),
                sourceMeta.current ?? undefined,
              ),
              frameworkRef.current,
            ),
          );
        }

        // Compare at fire time: a save may have happened after this timer was
        // scheduled, and redraws must not mark the title dirty again.
        const payload = makeProjectDocument(editor);
        const changed =
          cleanSignature.current !== null && projectSignature(payload) !== cleanSignature.current;

        if (changed !== dirtyRef.current) {
          dirtyRef.current = changed;
          setDirty(changed);
        }

        pushState(payload);
        snapshotTimer.current = undefined;
      }, SNAPSHOT_DEBOUNCE_MS);
    };

    const onEditorEvent = (event: string) => {
      if (RELEVANT_EVENT.test(event)) scheduleSnapshot();
    };

    const onCssEvent = () => scheduleSnapshot();

    requestSnapshot.current = scheduleSnapshot;

    editor.on('all', onEditorEvent);
    const cssRules = (editor as any).Css?.all;
    cssRules?.on?.('add remove change reset', onCssEvent);

    return () => {
      if (requestSnapshot.current === scheduleSnapshot) requestSnapshot.current = null;
      editor.off('all', onEditorEvent);
      cssRules?.off?.('add remove change reset', onCssEvent);
      cancelPendingSnapshot();
    };
  }, [editor, pushState, cancelPendingSnapshot, applyFramework]);

  const saveProject = useCallback(
    async (saveAs = false): Promise<boolean> => {
      const currentEditor = editorRef.current;
      const desktop = apiRef.current;
      if (!currentEditor || !desktop) return false;

      const payload = makeProjectDocument(currentEditor);

      try {
        const request: CuboltSaveProjectRequest = {
          payload,
          filePath: filePathRef.current,
          suggestedName: displayNameRef.current,
        };

        const result = saveAs
          ? await desktop.saveProjectAs(request)
          : await desktop.saveProject(request);

        if (!result) return false;

        cancelPendingSnapshot();
        markClean(payload);
        applyMeta(result.filePath, result.name, false);
        pushState(payload, false);
        notifyRef.current(saveAs ? 'Project saved as' : 'Project saved');
        return true;
      } catch (error) {
        await desktop.showError('Could not save the project', errorMessage(error));
        return false;
      }
    },
    [applyMeta, cancelPendingSnapshot, markClean, pushState],
  );

  const applyProject = useCallback(
    (payload: CuboltProjectDocument, nextFilePath: string | null, nextName: string) => {
      const currentEditor = editorRef.current;
      if (!currentEditor) return;

      // Loading fires a burst of component/css events. They are not user edits.
      suppressUntil.current = Date.now() + SUPPRESS_AFTER_LOAD_MS;
      cancelPendingSnapshot();
      (currentEditor as any).loadProjectData(structuredClone(payload.project));
      ensurePageMeta(currentEditor as unknown as GjsEditor);

      const site = isSiteState(payload.site) ? payload.site : null;
      const format = site?.defaultExportFormat ?? site?.framework?.format ?? 'single-html';
      applyDefaultFormat(format);
      if (
        site?.activePageId &&
        readPageEntries(currentEditor as unknown as GjsEditor).some(
          (page) => page.id === site.activePageId,
        )
      ) {
        selectPage(currentEditor as unknown as GjsEditor, site.activePageId);
      }

      (currentEditor as any).UndoManager?.clear?.();
      (currentEditor as any).refresh?.();

      // Baseline what the editor actually holds after loading, not the raw
      // file, so a normalizing reload is not reported as a user edit.
      sourceMeta.current = isSourceMeta(payload.source) ? payload.source : null;
      if (sourceMeta.current) {
        const first = readPageEntries(currentEditor as unknown as GjsEditor)[0];
        if (first) {
          attachPageSource(currentEditor as unknown as GjsEditor, first.id, sourceMeta.current);
        }
      }
      frameworkHoldUntil.current = 0;
      if (isFrameworkFormat(format)) {
        const generated = generateFrameworkProject(
          currentEditor as unknown as GjsEditor,
          format,
          projectTitle(nextName),
          sourceMeta.current ?? undefined,
        );
        const saved = site?.framework?.format === format ? site.framework : null;
        applyFramework(mergeFrameworkProject(generated, saved));
      } else {
        applyFramework(null);
      }

      const loadedProject = makeProjectDocument(currentEditor);
      markClean(loadedProject);
      applyMeta(nextFilePath, nextName, false);
      pushState(loadedProject, false);
      loaded();
    },
    [applyDefaultFormat, applyFramework, applyMeta, cancelPendingSnapshot, loaded, markClean, pushState],
  );

  /**
   * Load an HTML/CSS pair as an unsaved document. Used by imports, website
   * clones and templates: the editor is reset to a clean baseline but keeps
   * the source name so Save As suggests something useful.
   */
  const loadDocument = useCallback(
    (html: string, css: string, name: string, format: ExportFormatId = 'single-html'): void => {
      const currentEditor = editorRef.current;
      if (!currentEditor) return;

      suppressUntil.current = Date.now() + SUPPRESS_AFTER_LOAD_MS;
      cancelPendingSnapshot();

      const source = extractSourceMeta(html);
      sourceMeta.current = source;
      applyDefaultFormat(format);
      resetToSinglePage(currentEditor as unknown as GjsEditor, name, source ?? undefined);

      (currentEditor as any).setComponents(html, { asDocument: true });
      currentEditor.setStyle(css);
      (currentEditor as any).UndoManager?.clear?.();
      currentEditor.refresh();

      frameworkHoldUntil.current = 0;
      applyFramework(
        isFrameworkFormat(format)
          ? generateFrameworkProject(
              currentEditor as unknown as GjsEditor,
              format,
              projectTitle(name),
              source ?? undefined,
            )
          : null,
      );

      const next = makeProjectDocument(currentEditor);
      markClean(next);
      applyMeta(null, name, false);
      pushState(next, false);
      loaded();
    },
    [applyDefaultFormat, applyFramework, applyMeta, cancelPendingSnapshot, loaded, markClean, pushState],
  );

  const editFrameworkFile = useCallback(
    (filePath: string, content: string) => {
      const currentEditor = editorRef.current;
      const current = frameworkRef.current;
      if (!currentEditor || !current) return;

      const result = applyFrameworkFileEdit(
        currentEditor as unknown as GjsEditor,
        current,
        filePath,
        content,
        {
          title: projectTitle(displayNameRef.current),
          source: sourceMeta.current ?? undefined,
        },
      );
      applyFramework(result.project);
      frameworkHoldUntil.current = Date.now() + FRAMEWORK_EDIT_HOLD_MS;

      if (!dirtyRef.current) {
        dirtyRef.current = true;
        setDirty(true);
      }
      requestSnapshot.current?.();
    },
    [applyFramework],
  );

  const noteRecent = useCallback((note: CuboltRecentNote): void => {
    void apiRef.current?.noteRecent(note).catch((error: unknown) => {
      console.error('[cubolt] could not update recent items', error);
    });
  }, []);

  const ensureSaved = useCallback(async (): Promise<boolean> => {
    const desktop = apiRef.current;
    if (!desktop) return true;

    const currentEditor = editorRef.current;
    if (currentEditor) syncDirty(currentEditor);
    if (!dirtyRef.current) return true;

    const choice = await desktop.confirmDiscard(displayNameRef.current);
    if (choice === 'save') return saveProject(false);
    return choice === 'discard';
  }, [saveProject, syncDirty]);

  const open = useCallback(async (): Promise<boolean> => {
    const desktop = apiRef.current;
    if (!desktop) return false;
    if (!(await ensureSaved())) return false;

    try {
      const result = await desktop.openProject();
      if (!result) return false;

      applyProject(result.payload, result.filePath, result.name);
      notifyRef.current(`Opened ${result.name}`);
      return true;
    } catch (error) {
      await desktop.showError('Could not open the project', errorMessage(error));
      return false;
    }
  }, [applyProject, ensureSaved]);

  const openPath = useCallback(
    async (nextPath: string): Promise<boolean> => {
      const desktop = apiRef.current;
      if (!desktop) return false;
      if (!(await ensureSaved())) return false;

      try {
        const result = await desktop.readProject(nextPath);
        applyProject(result.payload, result.filePath, result.name);
        notifyRef.current(`Opened ${result.name}`);
        return true;
      } catch (error) {
        await desktop.showError('Could not open the project', errorMessage(error));
        return false;
      }
    },
    [applyProject, ensureSaved],
  );

  const importSite = useCallback(
    async (nextPath: string, htmlOverride?: string): Promise<boolean> => {
      const currentEditor = editorRef.current;
      const desktop = apiRef.current;
      if (!currentEditor || !desktop) return false;
      if (!(await ensureSaved())) return false;

      try {
        const html = htmlOverride ?? (await desktop.readFile(nextPath)).content;
        const source = await readSiteDocument(nextPath, html, (target) => desktop.readFile(target));

        loadDocument(source.html, source.css, source.name);
        noteRecent({ kind: 'page', filePath: nextPath, label: source.name });

        const details = [
          source.stylesheets.length
            ? `${source.stylesheets.length} stylesheet${source.stylesheets.length === 1 ? '' : 's'}`
            : 'no local stylesheets',
        ];
        if (source.missing.length) details.push(`${source.missing.length} missing`);
        notifyRef.current(`Editing ${source.name} · ${details.join(' · ')}`);
        return true;
      } catch (error) {
        await desktop.showError('Could not open the page in the designer', errorMessage(error));
        return false;
      }
    },
    [ensureSaved, loadDocument, noteRecent],
  );

  const openHtmlDialog = useCallback(async (): Promise<boolean> => {
    const desktop = apiRef.current;
    if (!desktop) {
      notifyRef.current('Importing pages is available in the desktop app.');
      return false;
    }

    try {
      const filePath = await desktop.openHtmlFile();
      if (!filePath) return false;
      return importSite(filePath);
    } catch (error) {
      await desktop.showError('Could not open that page', errorMessage(error));
      return false;
    }
  }, [importSite]);

  const addPageFromFile = useCallback(async (): Promise<number | null> => {
    const desktop = apiRef.current;
    const currentEditor = editorRef.current;
    if (!desktop) {
      notifyRef.current('Importing pages is available in the desktop app.');
      return null;
    }
    if (!currentEditor) return null;
    if (!(await ensureSaved())) return null;

    try {
      const filePath = await desktop.openHtmlFile();
      if (!filePath) return null;

      const html = (await desktop.readFile(filePath)).content;
      const source = await readSiteDocument(filePath, html, (target) => desktop.readFile(target));
      const fileName = filePath.split(/[\\/]/).pop() || source.name;
      const imported = parsePageDocument(source.html, {
        path: importPathFor(currentEditor as unknown as GjsEditor, pagePathFromFile(fileName)),
        name: source.name,
        css: source.css,
        finalUrl: filePath,
      });

      const count = insertImportedPages(currentEditor as unknown as GjsEditor, [imported], {
        replaceFirst: true,
      });
      if (count) notifyRef.current(`Added ${imported.name}`);
      return count;
    } catch (error) {
      await desktop.showError('Could not add that page', errorMessage(error));
      return null;
    }
  }, [ensureSaved]);

  const importPageFolder = useCallback(async (): Promise<number | null> => {
    const desktop = apiRef.current;
    const currentEditor = editorRef.current;
    if (!desktop) {
      notifyRef.current('Importing a folder is available in the desktop app.');
      return null;
    }
    if (!currentEditor) return null;
    if (!(await ensureSaved())) return null;

    try {
      const snapshot = await desktop.openFolder();
      if (!snapshot) return null;

      const files = collectHtmlFiles(snapshot.tree, 50).sort(
        (a, b) => rankHtmlFile(a.path) - rankHtmlFile(b.path),
      );
      if (!files.length) {
        await desktop.showError('No HTML pages found', 'That folder has no .html files.');
        return null;
      }

      const imported: ImportedPage[] = [];
      for (const file of files) {
        const html = (await desktop.readFile(file.path)).content;
        const source = await readSiteDocument(file.path, html, (target) =>
          desktop.readFile(target),
        );
        const relative = relativeToRoot(snapshot.rootPath, file.path);
        imported.push(
          parsePageDocument(source.html, {
            path: pagePathFromFile(relative),
            name: pageNameFromFile(relative),
            css: source.css,
            finalUrl: file.path,
          }),
        );
      }

      const count = insertImportedPages(currentEditor as unknown as GjsEditor, imported, {
        replaceFirst: true,
      });
      if (count) {
        notifyRef.current(
          `Added ${count} page${count === 1 ? '' : 's'} from ${snapshot.name}`,
        );
      }
      return count;
    } catch (error) {
      await desktop.showError('Could not import that folder', errorMessage(error));
      return null;
    }
  }, [ensureSaved]);

  const addPageFromUrl = useCallback(
    async (
      url: string,
      onProgress?: (message: string) => void,
    ): Promise<number | null> => {
      const desktop = apiRef.current;
      const currentEditor = editorRef.current;
      if (!desktop) {
        notifyRef.current('Capturing a URL is available in the desktop app.');
        return null;
      }
      if (!currentEditor) return null;
      if (!(await ensureSaved())) return null;

      const unsubscribe =
        typeof desktop.onCaptureProgress === 'function'
          ? desktop.onCaptureProgress((progress) => {
              if (progress.url === url) onProgress?.(progress.message);
            })
          : undefined;

      try {
        onProgress?.('Capturing the page…');
        const bundle = await desktop.captureUrl({
          url,
          viewport: { width: 1440, height: 900 },
        });

        const finalPath = safeUrlPath(bundle.finalUrl || url);
        const name = captureName(bundle.title, bundle.finalUrl || url);
        const imported = parsePageDocument(bundle.html, {
          path: importPathFor(currentEditor as unknown as GjsEditor, finalPath),
          name,
          title: bundle.title,
          css: bundle.css,
          finalUrl: bundle.finalUrl,
        });

        const count = insertImportedPages(currentEditor as unknown as GjsEditor, [imported], {
          replaceFirst: true,
        });
        if (count) notifyRef.current(`Added ${name} from ${endpointLabel(url)}`);
        return count;
      } catch (error) {
        await desktop.showError('Could not capture that page', errorMessage(error));
        return null;
      } finally {
        unsubscribe?.();
      }
    },
    [ensureSaved],
  );

  const clone = useCallback(
    async (url: string, onProgress?: (message: string) => void): Promise<CloneResult> => {
      const desktop = apiRef.current;
      if (!desktop) {
        return { ok: false, error: 'Website cloning is available in the desktop app.' };
      }
      const currentEditor = editorRef.current;
      if (!currentEditor) return { ok: false, error: 'The editor is not ready yet.' };
      if (!(await ensureSaved())) return { ok: false };

      try {
        const site = await cloneSite(
          url,
          (target) => desktop.fetchRemote(target),
          { onProgress },
        );

        loadDocument(site.html, site.css, site.name);

        const summary = [
          site.stylesheets.length
            ? `${site.stylesheets.length} stylesheet${site.stylesheets.length === 1 ? '' : 's'} inlined`
            : 'no external styles',
          site.failedStylesheets.length ? `${site.failedStylesheets.length} left linked` : '',
        ].filter(Boolean);

        notifyRef.current(`Cloned ${site.name} · ${summary.join(' · ')}`);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: errorMessage(error) };
      }
    },
    [ensureSaved, loadDocument],
  );

  const capture = useCallback(
    async (
      url: string,
      onProgress?: (message: string) => void,
      options: { rendered?: boolean } = {},
    ): Promise<CaptureResult> => {
      const desktop = apiRef.current;
      if (!desktop) {
        return { ok: false, error: 'Website capture is available in the desktop app.' };
      }
      const currentEditor = editorRef.current;
      if (!currentEditor) return { ok: false, error: 'The editor is not ready yet.' };
      if (!(await ensureSaved())) return { ok: false };

      const rendered = options.rendered !== false;
      let fallbackReason: string | undefined;

      if (rendered && typeof desktop.captureUrl === 'function') {
        const unsubscribe =
          typeof desktop.onCaptureProgress === 'function'
            ? desktop.onCaptureProgress((progress) => {
                if (progress.url === url) onProgress?.(progress.message);
              })
            : undefined;

        try {
          onProgress?.('Starting rendered capture…');
          const bundle = await desktop.captureUrl({
            url,
            viewport: { width: 1440, height: 900 },
          });

          const name = captureName(bundle.title, bundle.finalUrl);
          loadDocument(bundle.html, bundle.css, name);

          const summary = [
            bundle.framework.length ? bundle.framework.join(' + ') : 'rendered',
            `${bundle.stats.domNodes} nodes`,
            `${bundle.stats.rules} CSS rules`,
          ];
          notifyRef.current(`Captured ${name} · ${summary.join(' · ')}`);

          return {
            ok: true,
            capture: {
              requestedUrl: bundle.requestedUrl,
              finalUrl: bundle.finalUrl,
              title: bundle.title,
              framework: bundle.framework,
              stats: bundle.stats,
            },
          };
        } catch (error) {
          fallbackReason = errorMessage(error);
          onProgress?.('Rendered capture failed; trying static HTML…');
        } finally {
          unsubscribe?.();
        }
      }

      try {
        const site = await cloneSite(
          url,
          (target) => desktop.fetchRemote(target),
          { onProgress },
        );

        loadDocument(site.html, site.css, site.name);

        const summary = [
          site.stylesheets.length
            ? `${site.stylesheets.length} stylesheet${site.stylesheets.length === 1 ? '' : 's'} inlined`
            : 'no external styles',
          site.failedStylesheets.length ? `${site.failedStylesheets.length} left linked` : '',
        ].filter(Boolean);

        notifyRef.current(
          fallbackReason
            ? `Used static HTML for ${site.name} · ${fallbackReason}`
            : `Cloned ${site.name} · ${summary.join(' · ')}`,
        );
        return { ok: true, fallbackReason };
      } catch (error) {
        return {
          ok: false,
          error: fallbackReason
            ? `${fallbackReason} Static fallback also failed: ${errorMessage(error)}`
            : errorMessage(error),
        };
      }
    },
    [ensureSaved, loadDocument],
  );

  const createFromTemplate = useCallback(
    async (template: SiteTemplate, format: ExportFormatId = 'single-html'): Promise<boolean> => {
      const currentEditor = editorRef.current;
      if (!currentEditor) return false;
      if (!(await ensureSaved())) return false;

      const resolved = templateById(template.id) ?? template;
      loadDocument(resolved.html, resolved.css, resolved.name, format);
      notifyRef.current(`Started ${resolved.name}`);
      return true;
    },
    [ensureSaved, loadDocument],
  );

  const newProject = useCallback(async (): Promise<boolean> => {
    const currentEditor = editorRef.current;
    if (!currentEditor) return false;
    if (!(await ensureSaved())) return false;

    suppressUntil.current = Date.now() + SUPPRESS_AFTER_LOAD_MS;
    cancelPendingSnapshot();
    sourceMeta.current = null;
    frameworkHoldUntil.current = 0;
    applyDefaultFormat('single-html');
    applyFramework(null);

    if (starterProject.current !== null) {
      (currentEditor as any).loadProjectData(structuredClone(starterProject.current));
      (currentEditor as any).UndoManager?.clear?.();
      (currentEditor as any).refresh?.();
    }
    ensurePageMeta(currentEditor as unknown as GjsEditor);

    const fresh = makeProjectDocument(currentEditor);
    markClean(fresh);
    applyMeta(null, 'Untitled', false);
    pushState(fresh, false);
    notifyRef.current('New project');
    loaded();
    return true;
  }, [
    applyDefaultFormat,
    applyFramework,
    applyMeta,
    cancelPendingSnapshot,
    ensureSaved,
    loaded,
    markClean,
    pushState,
  ]);

  const buildCurrentExport = useCallback(
    (format: ExportFormatId): BuiltExport | null => {
      const currentEditor = editorRef.current;
      if (!currentEditor) return null;

      const engineEditor = currentEditor as unknown as GjsEditor;
      const title = projectTitle(displayNameRef.current);
      const pages: ExportPage[] = exportPagesForEditor(
        engineEditor,
        title,
        sourceMeta.current ?? undefined,
      );

      const built = buildFormatExport(format, engineEditor, pages, title);
      return {
        title,
        html: built.html,
        files: built.files,
        pageCount: built.pageCount,
      };
    },
    [],
  );

  const exportProject = useCallback(
    async (format: ExportFormatId = 'single-html'): Promise<ExportOutcome | null> => {
      const currentEditor = editorRef.current;
      if (!currentEditor) return null;

      const built = buildCurrentExport(format);
      if (!built) return null;

      const desktop = apiRef.current;
      const fileCount = built.files?.length ?? 1;

      if (desktop) {
        try {
          const exported = await desktop.exportSite({
            ...(built.files ? { files: built.files } : { html: built.html }),
            suggestedName: displayNameRef.current,
            filePath: filePathRef.current,
          });

          if (!exported) return null;
          const label = getExportFormat(format).label;
          notifyRef.current(
            built.pageCount > 1
              ? `Exported ${built.pageCount} pages as ${label}`
              : `Exported as ${label}`,
          );
          return {
            filePath: exported.filePath,
            files: exported.files ?? fileCount,
            pageCount: built.pageCount,
            format,
          };
        } catch (error) {
          await desktop.showError('Could not export the site', errorMessage(error));
          return null;
        }
      }

      // Browser fallback: the app still works at http://localhost:5173.
      const files = built.files ?? [
        { path: 'index.html', content: built.html ?? '' },
      ];
      for (const file of files) {
        // Browsers cannot recreate folders from a download, so keep the bundle
        // path visible in the file name instead of letting pages overwrite each
        // other's index.html.
        const name = file.path.replace(/\//g, '__');
        downloadText(file.content, name);
      }
      notifyRef.current(
        files.length > 1 ? `Downloaded ${files.length} files` : 'index.html downloaded',
      );
      return {
        filePath: '',
        files: files.length,
        pageCount: built.pageCount,
        format,
        downloaded: true,
      };
    },
    [buildCurrentExport],
  );

  const publishProject = useCallback(
    async (
      adapter: CuboltPublishAdapterId,
      values: Record<string, string>,
      onProgress?: (message: string) => void,
    ): Promise<CuboltPublishResult> => {
      const desktop = apiRef.current;
      if (!desktop?.publish) {
        throw new Error('Publishing requires the Cubolt desktop app.');
      }

      const built = buildCurrentExport('single-html');
      if (!built) throw new Error('The editor is not ready yet.');

      const unsubscribe = desktop.onPublishProgress?.((progress) => onProgress?.(progress.message));
      try {
        const published = await desktop.publish({
          adapter,
          ...(built.files ? { files: built.files } : { html: built.html }),
          title: built.title,
          values,
        });

        notifyRef.current(
          `Published ${built.title}${built.pageCount > 1 ? ` · ${built.pageCount} pages` : ''} with ${published.label}`,
        );

        return published;
      } finally {
        unsubscribe?.();
      }
    },
    [buildCurrentExport],
  );

  const getPublishConfig = useCallback(async (): Promise<CuboltPublishConfig | null> => {
    const desktop = apiRef.current;
    if (!desktop?.getPublishConfig) return null;
    return desktop.getPublishConfig();
  }, []);

  const savePublishConfig = useCallback(
    async (input: CuboltPublishConfigInput): Promise<CuboltPublishConfig | null> => {
      const desktop = apiRef.current;
      if (!desktop?.savePublishConfig) return null;
      return desktop.savePublishConfig(input);
    },
    [],
  );

  const clearRecent = useCallback(async (): Promise<void> => {
    const desktop = apiRef.current;
    if (!desktop) return;

    try {
      const next = await desktop.clearRecentProjects();
      setRecentProjects(next);
      notifyRef.current('Cleared recent projects');
    } catch (error) {
      await desktop.showError('Could not clear recent projects', errorMessage(error));
    }
  }, []);

  const showAbout = useCallback((): void => {
    if (optionsRef.current.onAboutRequested) {
      optionsRef.current.onAboutRequested();
      return;
    }
    void apiRef.current?.showAbout();
  }, []);

  const quit = useCallback((): void => {
    apiRef.current?.quit();
  }, []);

  useEffect(() => {
    if (!api) return;

    const unsubscribeCommand = api.onMenuCommand((command) => {
      if (command === 'new') void newProject();
      else if (command === 'open') void open();
      else if (command === 'save') void saveProject(false);
      else if (command === 'save-as') void saveProject(true);
      else if (command === 'export') {
        if (optionsRef.current.onExportRequested) optionsRef.current.onExportRequested();
        else void exportProject();
      }
    });

    const unsubscribeOpenPath = api.onOpenPath((nextPath) => {
      void openPath(nextPath);
    });

    const unsubscribeBeforeClose = api.onBeforeClose(() => {
      const currentEditor = editorRef.current;
      const nextDirty = currentEditor ? syncDirty(currentEditor) : dirtyRef.current;
      return {
        filePath: filePathRef.current,
        displayName: displayNameRef.current,
        dirty: nextDirty,
        payload: currentEditor ? makeProjectDocument(currentEditor) : null,
        fileDirtyNames: fileDirtyNamesRef.current,
      };
    });

    const unsubscribeShowAbout = api.onShowAbout(() => {
      if (optionsRef.current.onAboutRequested) optionsRef.current.onAboutRequested();
      else showAbout();
    });

    return () => {
      unsubscribeCommand();
      unsubscribeOpenPath();
      unsubscribeBeforeClose();
      unsubscribeShowAbout();
    };
  }, [api, exportProject, newProject, open, openPath, saveProject, showAbout, syncDirty]);

  return {
    isDesktop: Boolean(api),
    platform,
    appVersion,
    runtimeVersions,
    filePath,
    displayName,
    dirty,
    recentProjects,
    save: saveProject,
    open,
    openPath,
    importSite,
    openHtmlDialog,
    addPageFromFile,
    importPageFolder,
    addPageFromUrl,
    cloneSite: clone,
    captureSite: capture,
    defaultExportFormat,
    frameworkProject,
    editFrameworkFile,
    createFromTemplate,
    newProject,
    exportProject,
    publishProject,
    getPublishConfig,
    savePublishConfig,
    clearRecent,
    showAbout,
    quit,
  };
}

function buildProjectDocument(
  editor: Editor,
  source: SourceMeta | null,
  defaultExportFormat: ExportFormatId = 'single-html',
  framework: FrameworkProject | null = null,
): CuboltProjectDocument {
  const site: SiteState = {
    version: 1,
    activePageId: getSelectedPageId(editor as unknown as GjsEditor),
    ...(defaultExportFormat !== 'single-html' ? { defaultExportFormat } : {}),
    ...(framework ? { framework } : {}),
  };

  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    savedAt: new Date().toISOString(),
    project: (editor as any).getProjectData(),
    site,
    source: source ?? undefined,
  };
}

function captureName(title: string, finalUrl: string): string {
  const text = (title || '').replace(/\s+/g, ' ').trim();
  if (text) return text.slice(0, 80);
  try {
    return new URL(finalUrl).host;
  } catch {
    return 'Website';
  }
}

/** When the project is still the single blank Home, the next import is home. */
function importPathFor(editor: GjsEditor, desired: string): string {
  const pages = readPageEntries(editor);
  if (pages.length === 1 && pages[0].path === '/') return '/';
  return desired;
}

/** Pathname of a captured URL, normalized like a page path. */
function safeUrlPath(url: string): string {
  try {
    return normalizePagePath(new URL(url).pathname || '/');
  } catch {
    return '/';
  }
}

interface FolderNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: FolderNode[];
}

const SKIP_FOLDERS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'vendor']);

function collectHtmlFiles(root: FolderNode, limit: number): FolderNode[] {
  const out: FolderNode[] = [];

  const visit = (node: FolderNode): void => {
    if (out.length >= limit) return;
    if (node.type === 'file') {
      if (isHtmlPage(node.name)) out.push(node);
      return;
    }
    for (const child of node.children ?? []) {
      if (out.length >= limit) return;
      if (child.type === 'directory' && SKIP_FOLDERS.has(child.name.toLowerCase())) continue;
      visit(child);
    }
  };

  visit(root);
  return out;
}

function rankHtmlFile(filePath: string): number {
  const lower = filePath.replace(/\\/g, '/').toLowerCase();
  if (/(^|\/)index\.html?$/.test(lower)) {
    return lower.split('/').length * 10;
  }
  return 1000 + lower.length;
}

function relativeToRoot(rootPath: string, filePath: string): string {
  const root = rootPath.replace(/\\/g, '/').replace(/\/+$/, '');
  const file = filePath.replace(/\\/g, '/');
  return file.startsWith(`${root}/`) ? file.slice(root.length + 1) : file.split('/').pop() || file;
}

function endpointLabel(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function extractSourceMeta(html: string): SourceMeta | null {
  const headMatch = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html);
  if (!headMatch) return null;

  const headHtml = headMatch[1].trim();
  const baseHref =
    /<base\b[^>]*href\s*=\s*["']([^"']+)["']/i.exec(html)?.[1] ?? '';
  const language =
    /<html\b[^>]*lang\s*=\s*["']([^"']+)["']/i.exec(html)?.[1] ?? 'en';
  const finalUrl =
    /<link\b[^>]*rel\s*=\s*["'][^"']*canonical[^"']*["'][^>]*href\s*=\s*["']([^"']+)["']/i.exec(
      headHtml,
    )?.[1] ?? '';

  return { headHtml, baseHref, language, finalUrl };
}

function isSourceMeta(value: unknown): value is SourceMeta {
  if (!value || typeof value !== 'object') return false;
  const meta = value as Partial<SourceMeta>;
  return (
    typeof meta.headHtml === 'string' &&
    typeof meta.baseHref === 'string' &&
    typeof meta.language === 'string' &&
    typeof meta.finalUrl === 'string'
  );
}

function isSiteState(value: unknown): value is SiteState {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<SiteState>;
  return (
    record.version === 1 &&
    (record.activePageId === undefined || typeof record.activePageId === 'string') &&
    (record.defaultExportFormat === undefined ||
      EXPORT_FORMAT_IDS.includes(record.defaultExportFormat)) &&
    (record.framework === undefined || isFrameworkProject(record.framework))
  );
}

const EXPORT_FORMAT_IDS: ExportFormatId[] = [
  'single-html',
  'html-css',
  'react',
  'vue',
  'nextjs',
  'svelte',
  'angular',
];

function projectTitle(name: string | null | undefined): string {
  return name && name !== 'Untitled' ? name : 'Cubolt page';
}

/** Stable content key; `savedAt` changes on every read and must not matter. */
function projectSignature(payload: CuboltProjectDocument): string {
  return JSON.stringify(payload.project);
}

function errorMessage(error: unknown): string {
  return messageFromError(error);
}

function downloadText(content: string, fileName: string): void {
  const blob = new Blob([content], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}


