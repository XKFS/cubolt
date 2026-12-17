import { BrowserWindow, session } from 'electron';
import { randomUUID } from 'node:crypto';
import { normalizeRemoteUrl } from './remote';
import type { CaptureBundle, CaptureRequest, CaptureStats } from './shared';

/**
 * Rendered-snapshot capture.
 *
 * The editor needs the DOM that a framework actually produced, not the HTML
 * the server sent. This module loads the URL in a hidden, isolated Chromium
 * window, waits for hydration, scrolls to trigger lazy content, freezes
 * animations, then serialises the live DOM and every accessible stylesheet.
 *
 * The result is a self-contained document: scripts, frames, handlers and host
 * toolbars are removed, asset URLs are absolute, and all CSS is inlined.
 */

const DEFAULT_VIEWPORT = { width: 1440, height: 900 };
const DEFAULT_SETTLE_MS = 1_200;
const LOAD_TIMEOUT_MS = 45_000;
const SETTLE_TIMEOUT_MS = 12_000;
const SCROLL_TIMEOUT_MS = 20_000;
const CAPTURE_TIMEOUT_MS = 40_000;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Cubolt/0.1';

export type CaptureProgress = (message: string) => void;

let activeCapture = false;

export function isCaptureRequest(value: unknown): value is CaptureRequest {
  if (!value || typeof value !== 'object') return false;
  const request = value as Partial<CaptureRequest>;
  if (typeof request.url !== 'string' || !request.url.trim()) return false;
  if (request.viewport !== undefined) {
    const viewport = request.viewport;
    if (
      !viewport ||
      typeof viewport.width !== 'number' ||
      typeof viewport.height !== 'number' ||
      viewport.width < 320 ||
      viewport.height < 240 ||
      viewport.width > 4096 ||
      viewport.height > 4096
    ) {
      return false;
    }
  }
  if (request.settleMs !== undefined) {
    if (typeof request.settleMs !== 'number' || request.settleMs < 0 || request.settleMs > 10_000) {
      return false;
    }
  }
  return true;
}

export async function captureUrl(
  request: CaptureRequest,
  onProgress: CaptureProgress = () => undefined,
): Promise<CaptureBundle> {
  if (activeCapture) throw new Error('A capture is already running. Wait for it to finish.');

  const url = normalizeRemoteUrl(request.url);
  const viewport = request.viewport ?? DEFAULT_VIEWPORT;
  const settleMs = request.settleMs ?? DEFAULT_SETTLE_MS;
  const partition = `cubolt-capture-${randomUUID()}`;
  const captureSession = session.fromPartition(partition, { cache: false });
  captureSession.setUserAgent(USER_AGENT);

  const win = new BrowserWindow({
    show: false,
    width: viewport.width,
    height: viewport.height,
    webPreferences: {
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      partition,
    },
  });
  activeCapture = true;
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  try {
    onProgress('Loading the page…');
    await withTimeout(win.loadURL(url), LOAD_TIMEOUT_MS, 'load');

    onProgress('Waiting for scripts and fonts…');
    await delay(settleMs);
    await withTimeout(
      win.webContents.executeJavaScript(SETTLE_SCRIPT, true),
      SETTLE_TIMEOUT_MS,
      'settle',
    );

    onProgress('Scrolling to load lazy content…');
    await withTimeout(
      win.webContents.executeJavaScript(SCROLL_SCRIPT, true),
      SCROLL_TIMEOUT_MS,
      'scroll',
    );
    await delay(400);

    await withTimeout(
      win.webContents.executeJavaScript(FREEZE_SCRIPT, true),
      5_000,
      'freeze',
    );

    onProgress('Capturing the rendered page…');
    const captured = (await withTimeout(
      win.webContents.executeJavaScript(CAPTURE_SCRIPT, true),
      CAPTURE_TIMEOUT_MS,
      'capture',
    )) as CaptureResult;

    if (!captured || typeof captured.html !== 'string' || !captured.html.trim()) {
      throw new Error('The page did not produce any editable HTML.');
    }

    const finalUrl = captured.finalUrl || win.webContents.getURL() || url;
    const title = cleanTitle(captured.title, finalUrl);

    onProgress('Preparing the editable document…');
    return {
      requestedUrl: url,
      finalUrl,
      title,
      framework: Array.isArray(captured.framework) ? captured.framework : [],
      html: captured.html,
      css: captured.css || '',
      stats: captured.stats ?? emptyStats(),
      externalStylesheets: Array.isArray(captured.external) ? captured.external : [],
    };
  } catch (error) {
    throw new Error(describeCaptureError(error, url));
  } finally {
    activeCapture = false;
    if (!win.isDestroyed()) win.destroy();
    await captureSession.clearStorageData().catch(() => undefined);
  }
}

interface CaptureResult {
  html: string;
  css: string;
  stats: CaptureStats;
  external: string[];
  title: string;
  framework: string[];
  finalUrl: string;
}

function emptyStats(): CaptureStats {
  return {
    title: '',
    framework: [],
    sheets: 0,
    rawSheets: 0,
    cssomSheets: 0,
    rules: 0,
    inaccessibleSheets: 0,
    constructedSheets: 0,
    shadowRoots: 0,
    removedEmbeds: 0,
    removedInjected: 0,
    canvases: 0,
    domNodes: 0,
    cssBytes: 0,
    htmlBytes: 0,
  };
}

function cleanTitle(raw: unknown, finalUrl: string): string {
  const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (text) return text.slice(0, 120);
  try {
    return new URL(finalUrl).host;
  } catch {
    return 'Website';
  }
}

function describeCaptureError(error: unknown, url: string): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const host = hostOf(url);

  if (/Timeout:/i.test(message)) return `Capturing ${host} took too long.`;
  if (/ERR_NAME_NOT_RESOLVED|ERR_NAME_RESOLUTION_FAILED/i.test(message)) {
    return `${host} could not be found. Check the address and your connection.`;
  }
  if (/ERR_CONNECTION_REFUSED/i.test(message)) return `${host} refused the connection.`;
  if (/ERR_CERT|SSL|TLS/i.test(message)) return `${host} has an invalid TLS certificate.`;
  if (/ERR_ABORTED/i.test(message)) return `${host} stopped loading before the page was ready.`;
  if (/ERR_BLOCKED_BY_RESPONSE|ERR_FAILED/i.test(message)) {
    return `${host} blocked the capture request.`;
  }
  return message || `Could not capture ${host}.`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timeout: ${label} (${ms}ms)`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  }) as Promise<T>;
}

/* ------------------------------------------------------------------ */
/* In-page scripts                                                     */
/*                                                                     */
/* Kept as strings because the main process has no DOM types and these */
/* run inside the captured page. They are self-contained by design.    */
/* ------------------------------------------------------------------ */

const SETTLE_SCRIPT = `(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  await Promise.race([document.fonts.ready.catch(() => undefined), sleep(3000)]);
  await Promise.race([
    Promise.all(Array.from(document.images).map((image) => image.decode().catch(() => undefined))),
    sleep(4000),
  ]);
  return { images: document.images.length };
})()`;

const SCROLL_SCRIPT = `(async () => {
  const step = Math.max(window.innerHeight / 2, 300);
  for (let index = 0; index < 40; index += 1) {
    const y = index * step;
    if (y > document.documentElement.scrollHeight) break;
    window.scrollTo(0, y);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  window.scrollTo(0, 0);
  await new Promise((resolve) => setTimeout(resolve, 200));
  return document.documentElement.scrollHeight;
})()`;

const FREEZE_SCRIPT = `(() => {
  for (const animation of document.getAnimations()) {
    try {
      animation.pause();
      animation.currentTime = 0;
    } catch (error) {
      // Animations that cannot be paused are left alone.
    }
  }
})()`;

const CAPTURE_SCRIPT = `(async () => {
  const baseURI = document.baseURI;
  const stats = {
    title: document.title,
    framework: detectFramework(),
    sheets: 0,
    rawSheets: 0,
    cssomSheets: 0,
    rules: 0,
    inaccessibleSheets: 0,
    constructedSheets: 0,
    shadowRoots: 0,
    removedEmbeds: 0,
    removedInjected: 0,
    canvases: 0,
    domNodes: 0,
    cssBytes: 0,
    htmlBytes: 0,
  };
  const external = [];
  const cssParts = [];
  const seen = new Set();
  const capturedHrefs = new Set();
  const capturedStyleNodes = new Set();

  const fetchCssText = async (href) => {
    try {
      const sameOrigin = new URL(href).origin === location.origin;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const response = await fetch(href, {
          credentials: sameOrigin ? 'include' : 'omit',
          signal: controller.signal,
        });
        if (!response.ok) return null;
        return await response.text();
      } finally {
        clearTimeout(timer);
      }
    } catch (error) {
      return null;
    }
  };

  const styleNodes = Array.from(document.querySelectorAll('style'));
  for (const style of styleNodes) {
    const text = style.textContent || '';
    if (!text.trim()) continue;
    const media = style.media && style.media !== 'all' ? style.media : '';
    const block = media ? '@media ' + media + ' {\\n' + text + '\\n}' : text;
    cssParts.push('/* inline <style> */\\n' + absolutizeUrls(block, baseURI));
    capturedStyleNodes.add(style);
    stats.rawSheets += 1;
  }

  const linkNodes = Array.from(document.querySelectorAll('link[rel~="stylesheet" i]'))
    .filter((link) => link.href && !link.disabled);
  const fetchedLinks = await Promise.all(
    linkNodes.map(async (link) => ({ link: link, text: await fetchCssText(link.href) })),
  );

  for (const item of fetchedLinks) {
    if (!item.text) continue;
    const href = item.link.href;
    const media = item.link.media && item.link.media !== 'all' ? item.link.media : '';
    const block = media ? '@media ' + media + ' {\\n' + item.text + '\\n}' : item.text;
    cssParts.push('/* ' + href + ' */\\n' + absolutizeUrls(block, href));
    capturedHrefs.add(href);
    stats.rawSheets += 1;
  }

  const serializeRules = (rules, base) => {
    let out = '';
    for (const rule of Array.from(rules)) {
      if (rule.type === CSSRule.IMPORT_RULE && rule.styleSheet) {
        let inner = '';
        try {
          inner = serializeRules(rule.styleSheet.cssRules, rule.styleSheet.href || base);
        } catch (error) {
          out += rule.cssText + '\\n';
          continue;
        }
        const media = rule.media && rule.media.mediaText;
        if (inner) out += media ? '@media ' + media + ' {\\n' + inner + '\\n}\\n' : inner;
        continue;
      }
      out += absolutizeUrls(rule.cssText, base) + '\\n';
    }
    return out;
  };

  const addSheet = (sheet, owner) => {
    if (!sheet || seen.has(sheet)) return;

    const ownerNode = sheet.ownerNode;
    if (ownerNode && ownerNode.nodeType === 1) {
      if (capturedStyleNodes.has(ownerNode)) return;
      if (ownerNode.tagName === 'LINK' && capturedHrefs.has(ownerNode.href)) return;
    }

    seen.add(sheet);
    stats.sheets += 1;
    stats.cssomSheets += 1;

    let rules;
    try {
      rules = sheet.cssRules;
    } catch (error) {
      stats.inaccessibleSheets += 1;
      external.push(sheet.href || owner || 'inline');
      return;
    }

    const base = sheet.href || baseURI;
    const text = serializeRules(rules, base);
    stats.rules += rules.length;
    if (!text.trim()) return;
    cssParts.push('/* ' + (owner || sheet.href || 'inline') + ' */\\n' + text);
    if (sheet.href) capturedHrefs.add(sheet.href);
  };

  for (const sheet of Array.from(document.styleSheets)) {
    addSheet(sheet, sheet.ownerNode && sheet.ownerNode.tagName ? sheet.ownerNode.tagName.toLowerCase() : 'style');
  }

  if (document.adoptedStyleSheets) {
    for (const sheet of Array.from(document.adoptedStyleSheets)) {
      stats.constructedSheets += 1;
      addSheet(sheet, 'adopted');
    }
  }

  for (const element of Array.from(document.querySelectorAll('*'))) {
    if (!element.shadowRoot) continue;
    stats.shadowRoots += 1;
    if (element.shadowRoot.adoptedStyleSheets) {
      for (const sheet of Array.from(element.shadowRoot.adoptedStyleSheets)) {
        stats.constructedSheets += 1;
        addSheet(sheet, 'shadow-adopted');
      }
    }
  }

  const clone = document.documentElement.cloneNode(true);

  clone.querySelectorAll('base').forEach((node) => node.remove());
  clone
    .querySelectorAll(
      'script, noscript, meta[http-equiv="content-security-policy" i], meta[http-equiv="refresh" i]',
    )
    .forEach((node) => node.remove());

  clone.querySelectorAll('link').forEach((link) => {
    const rel = (link.getAttribute('rel') || '').toLowerCase();
    const as = (link.getAttribute('as') || '').toLowerCase();
    if (rel.includes('modulepreload') || (rel.includes('preload') && as === 'script')) {
      link.remove();
    }
  });

  clone.querySelectorAll('style').forEach((node) => node.remove());
  clone.querySelectorAll('link[rel~="stylesheet" i]').forEach((link) => {
    const href = link.href;
    if (capturedHrefs.has(href)) {
      link.remove();
      return;
    }
    link.setAttribute('href', href);
    link.removeAttribute('integrity');
    link.removeAttribute('crossorigin');
  });

  for (const element of Array.from(clone.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      if (/^on/i.test(attribute.name)) element.removeAttribute(attribute.name);
      if (attribute.name === 'integrity' || attribute.name === 'crossorigin') {
        element.removeAttribute(attribute.name);
      }
    }
  }

  // Hosting/editor overlays are not part of the site. Netlify injects an empty
  // toolbar wrapper into Deploy Previews; its visible content lives in a shadow
  // root, so the wrapper would otherwise become a stray top-level component.
  clone
    .querySelectorAll(
      '[data-netlify-deploy-id], [data-netlify-site-id], #netlify-drawer, netlify-toolbar, netlify-deploy-toolbar, [data-cubolt-overlay]',
    )
    .forEach((node) => {
      stats.removedInjected += 1;
      node.remove();
    });

  clone.querySelectorAll('iframe, frame, frameset, object, embed').forEach((node) => {
    stats.removedEmbeds += 1;
    node.remove();
  });

  stats.canvases = clone.querySelectorAll('canvas').length;
  stats.domNodes = clone.querySelectorAll('*').length;

  const head =
    clone.querySelector('head') ||
    clone.insertBefore(clone.ownerDocument.createElement('head'), clone.firstChild);
  const base = clone.ownerDocument.createElement('base');
  base.setAttribute('href', baseURI);
  head.prepend(base);

  const html = '<!DOCTYPE html>\\n' + clone.outerHTML;
  const css = cssParts.join('\\n\\n');
  stats.cssBytes = css.length;
  stats.htmlBytes = html.length;

  return { html: html, css: css, stats: stats, external: external, title: document.title, framework: detectFramework(), finalUrl: location.href };

  function absolutizeUrls(css, base) {
    // A regex is not enough: data: URIs can contain their own url(#fragment)
    // (SVG masks/patterns), and rewriting that fragment corrupts the image.
    let out = '';
    let index = 0;
    const lower = css.toLowerCase();

    while (index < css.length) {
      const start = lower.indexOf('url(', index);
      if (start < 0) {
        out += css.slice(index);
        break;
      }
      out += css.slice(index, start);

      let cursor = start + 4;
      while (cursor < css.length && /\\s/.test(css[cursor])) cursor += 1;

      let quote = '';
      if (css[cursor] === '"' || css[cursor] === "'") {
        quote = css[cursor];
        cursor += 1;
      }

      const valueStart = cursor;
      let value;
      if (quote) {
        while (cursor < css.length && css[cursor] !== quote) cursor += 1;
        value = css.slice(valueStart, cursor);
        if (css[cursor] === quote) cursor += 1;
        while (cursor < css.length && /\\s/.test(css[cursor])) cursor += 1;
        if (css[cursor] === ')') cursor += 1;
      } else {
        while (cursor < css.length && css[cursor] !== ')') cursor += 1;
        value = css.slice(valueStart, cursor).trim();
        if (css[cursor] === ')') cursor += 1;
      }

      out += rewrite(value, quote);
      index = cursor;
    }

    return out;

    function rewrite(value, quote) {
      const trimmed = value.trim();
      if (!trimmed || /^(data:|blob:|#|https?:|mailto:|tel:|var\\()/i.test(trimmed)) {
        return 'url(' + quote + value + quote + ')';
      }
      try {
        return 'url(' + quote + new URL(trimmed, base).href + quote + ')';
      } catch (error) {
        return 'url(' + quote + value + quote + ')';
      }
    }
  }

  function detectFramework() {
    const markers = [];
    if (document.querySelector('#__next, script#__NEXT_DATA__')) markers.push('next');
    if (document.querySelector('[ng-version]')) markers.push('angular');
    if (document.querySelector('#root, [data-reactroot]')) markers.push('react');
    if (
      window.__VUE__ ||
      window.__NUXT__ ||
      document.querySelector('#app[data-v-app], [data-v-app]') ||
      /data-v-[a-f0-9]+/i.test(document.documentElement.innerHTML)
    ) {
      markers.push('vue');
    }
    if (document.querySelector('[data-svelte-h], [data-sveltekit-preload-data]')) {
      markers.push('svelte');
    }
    if (document.querySelector('meta[name="generator"][content*="WordPress" i]')) {
      markers.push('wordpress');
    }
    if (document.querySelector('meta[name="generator"][content*="Webflow" i]')) {
      markers.push('webflow');
    }
    return markers;
  }
})()`;
