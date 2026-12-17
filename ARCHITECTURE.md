# Cubolt — edit any site, any stack

This document was written with the help of AI and may contain inaccuracies.

> **Status: working plan plus a working vertical slice.** The plan is deliberately
> rough; the goal is to agree on the shape of the product before we harden
> individual pieces. Capture, edit, export and Git preview publish now run through
> the desktop UI on the live demo. Polish later; challenge the assumptions now.

---

## Running locally

```powershell
npm install            # workspaces: apps/* + packages/*
npm run dev            # studio renderer at http://localhost:5173
npm run desktop:dev    # Electron shell (studio renderer + native IPC)
npm test               # vitest: engine, blocks, pages, templates, desktop helpers
npm run typecheck      # studio + desktop tsc

# Native desktop packages -> apps/desktop/release (run on the matching OS;
# CI does this for every platform, see .github/workflows/desktop.yml)
npm run desktop:package:win      # NSIS installer (x64)
npm run desktop:package:mac      # dmg + zip (x64, arm64)
npm run desktop:package:linux    # AppImage + deb (x64)
```

Requires Node 20+. GrapesJS is vendored as source under `vendor/grapesjs` (no
submodule init needed) and is compiled by `build/gjs-babel.ts`.

---

## 1. The goal

Open **any website** — a hand-written HTML page, a React/Next app, an Angular
dashboard, a Vue/Nuxt marketing site, a WordPress theme, a Webflow export — and:

1. **See it in the editor** the way a browser renders it.
2. **Edit it visually** — text, images, links, styles, sections — without needing
   the original framework or build toolchain.
3. **Save** the work as a project.
4. **Update** it later, even if the original site changed.
5. **Publish** it somewhere: a static export, a hosting provider, or the live site
   itself.

The framework is an implementation detail. The editor should not care whether the
DOM came from PHP, React, Angular, or a static file.

---

## 2. The core idea

GrapesJS is a **DOM + CSS editor**, not a framework compiler. So we stop trying to
edit framework source and instead make the **rendered result** the thing we edit.

Two complementary modes:

| Mode | What it does | Best for |
| --- | --- | --- |
| **Snapshot mode** (default) | Render the site once in a headless browser, capture the hydrated DOM + all CSS + assets, load that into GrapesJS, export clean static HTML/CSS. | Redesigns, static exports, sites you own or can rebuild. |
| **Overlay mode** (live) | Proxy the real site into the canvas with its scripts running; store edits as selector-scoped patches; publish the patches at the edge or through a small runtime. | Sites you cannot rebuild, framework apps, CMS themes, quick copy/style changes. |
| **Source mode** (later) | Map DOM nodes back to source files with a build-time plugin, then open a PR with code edits. | Owned repos where the customer wants changes in Git, not an overlay. |

**Recommendation: build Snapshot mode first, then Overlay mode, then Source mode.**
Snapshot mode is the shortest path to "edit any site" and reuses the existing
`cloneSite` / `site-import` / `packages/engine` work. Overlay mode is the answer for
sites where the framework must keep running. Source mode is a differentiator, not a
prerequisite.

### Where we are today

| Piece | Current state | Gap to the goal |
| --- | --- | --- |
| `apps/studio/src/home/clone-site.ts` | Fetches a URL through the desktop main process, inlines linked stylesheets, absolutizes assets, strips scripts/iframes/CSP. | No JavaScript execution, so React/Angular/Vue client-rendered pages can be empty. No asset store, crawl, screenshots, or CSSOM/CSS-in-JS capture. |
| `apps/studio/src/editor/site-import.ts` | Opens a local HTML file in GrapesJS, inlines local CSS, strips scripts. | Same limitation: it is a static HTML importer, not a rendered-site importer. |
| `packages/engine` | Clean HTML/CSS export, diagnostics, round-trip invariant. | Reusable as-is for snapshot publishing. |
| `apps/desktop` | Electron shell, file/folder workspace, save/export, remote fetch. | Can capture with a hidden Chromium window; no import/publish backend yet. |
| Editor | GrapesJS with class-first styling, block library, style manager, code view, a Pages panel and link targets. | No islands, partials, patch model, crawl, or live proxy canvas. |

The existing clone path is the **L0 fallback**. It is useful today for static and
server-rendered pages, and it should stay as the "no JavaScript" option.

### Spike status (2026-12-07)

L1 is proven, not theoretical. A Playwright probe captured the hydrated page,
froze animations, wrote a standalone snapshot, and loaded it into the real
GrapesJS editor:

| Site | Stack | Snapshot diff | GrapesJS components | CSS rules | Editor load | Console |
| --- | --- | --- | --- | --- | --- | --- |
| `example.com` | static | 0 % | n/a | n/a | n/a | none |
| `react.dev` | Next/React | 0 % | 31 top-level | 1,348 | 4.0 s | none |
| `angular.dev` | Angular | 0 % | 3 top-level | 925 | 2.6 s | none |
| `vuejs.org` | Vue/VitePress | 0 % | 2 top-level | 1,316 | 2.7 s | font CORS only |
| `cubolt-demo` (local preview) | React/Vite/Tailwind | 0 % | 3 top-level | 593 | 2.4 s | none |
| `cubolt-demo` (Netlify prod) | React/Vite/Tailwind | 0.46 % (Netlify badge) | 3 top-level | 593 | 2.1 s | none |
| `cubolt-demo` (PR preview) | React/Vite/Tailwind | 2.42 % (Netlify toolbar) | 3 top-level | 593 | 2.1 s | none |
| published snapshot | static export | 2.43 % (toolbar only) | 4 top-level | 550 | 2.2 s | none |

The published-snapshot row was captured from the deployed export and re-imported,
so it is a full round trip, not one-way capture.

Findings that changed the implementation:

- **Raw stylesheet text is required.** CSSOM serialization drops `var()`
  shorthands; the Angular patterned hero disappeared until the probe preferred
  `<style>` and `<link>` text.
- **CSS URLs need a parser, not a regex.** A naive rewrite corrupted an SVG
  `data:` URI that contained its own `url(#pattern)`.
- **Freeze animations** before screenshots; an animated conic gradient caused a
  false 3.66 % diff.
- **Hotlinked fonts fail in the canvas** because the canvas origin is the app
  origin and font hosts often omit CORS headers. Fonts must be proxied or
  inlined; images can hotlink longer.
- **GrapesJS handles the scale** (1,760 nodes / 1,348 rules) without parser
  errors, and `<base>` survives `setComponents(asDocument)`.

The first **live demo fixture** is private:
`https://github.com/XKFS/cubolt-demo`. It is a multi-route React/Vite/Tailwind
site with remote fonts and images, animation, forms, and an iframe.

- Production: `https://soft-alfajores-89059e.netlify.app/`
- Deploy Previews: one per pull request.
- The full loop is proven: capture a PR preview, edit in Cubolt, export a static
  document, publish it from a branch, then capture and re-import the published
  result.

Export gaps found during the publish test:

- `editor.getHtml()` returns body markup only. The exporter must carry `<html
  lang>`, `<head>`, title, meta, favicon and manifest separately; the probe
  rebuilds a minimal head by hand.
- `<base href>` must be rewritten from the capture origin to the publish origin.
- Host-injected UI (Netlify badge, Deploy Preview toolbar, editor overlays) must
  be stripped before capture. The toolbar lives in a shadow root, so removing
  only visible nodes is not enough.
- The static export used to keep absolute internal links (`/work`). Cubolt now
  keeps every page in the project and rewrites internal links to bundle-relative
  URLs on export; a publish sends the whole bundle. Crawling a site into pages is
  still planned.

---

## 3. What "any site" actually means

Not every site can support every kind of edit. Be explicit about fidelity levels.

| Level | Name | How we get it | What is editable | Main limitation |
| --- | --- | --- | --- | --- |
| L0 | **Raw HTML** | Fetch HTML + CSS, strip scripts (today's `cloneSite`) | Text, images, classes, CSS | Client-rendered pages look empty; no JS components |
| L1 | **Rendered snapshot** | Headless Chromium: load, wait, serialize live DOM + CSSOM + assets | Text, images, links, styles, sections, most layout | Frozen; scripts are off in design mode; dynamic widgets become placeholders |
| L2 | **Live preview** | Reverse proxy the real site into the canvas with scripts on | Content/style edits; limited structure | Framework re-renders can wipe edits; proxy/auth complexity |
| L3 | **Source-aware** | Build plugin annotates DOM with source locations; AST edits | Text, props, styles in the real source | Requires repo access + per-framework adapters |

### Stack coverage (expected)

| Stack | Snapshot | Overlay | Source |
| --- | --- | --- | --- |
| Static HTML/CSS | ✅ excellent | ✅ | n/a |
| Bootstrap / Tailwind / plain CSS | ✅ | ✅ | ✅ |
| WordPress / PHP themes | ✅ (rendered) | ✅ | ⚠️ REST/theme adapter |
| React / Next.js | ✅ after hydration | ✅ | ⚠️ build plugin + AST |
| Angular | ✅ after bootstrap | ✅ | ⚠️ template adapter |
| Vue / Nuxt | ✅ after hydration | ✅ | ⚠️ template adapter |
| Svelte / SvelteKit | ✅ after hydration | ✅ | ⚠️ template adapter |
| CSS-in-JS (styled-components, Emotion) | ✅ CSSOM capture | ✅ | ❌ hard |
| Shadow DOM / Web Components | ⚠️ flatten or opaque island | ⚠️ | ❌ |
| Canvas / WebGL / heavy widgets | ❌ screenshot placeholder | ⚠️ live only | ❌ |
| Auth-gated apps | ⚠️ session import | ✅ with session | ⚠️ |

The honest promise: **"We can show and edit the rendered page of almost any site.
How much structure you can change depends on how much the framework owns."**

---

## 4. Why GrapesJS alone is not enough

GrapesJS gives us the editing model, style manager, components, layers, pages,
assets, undo, and a canvas iframe. It does **not** give us:

- a way to load a live URL into the canvas (the canvas is built from `srcdoc`),
- a browser that executes framework JavaScript during import,
- CSSOM capture from CSS-in-JS or adopted stylesheets,
- a patch/rebase model for updating an already-published site,
- a reverse proxy or publish runtime.

Those are our jobs. The plan below adds them around GrapesJS, not inside it.

### Options considered

| Option | Verdict |
| --- | --- |
| Fetch HTML + CSS only (today) | Keep as L0 fallback; not enough for React/Angular |
| Ask users to upload a built `dist/` | Good fallback; still misses client-rendered routes |
| Run the framework in the editor and edit live DOM | Fights hydration and re-renders; use only in Overlay mode |
| Parse React/Angular source and regenerate it | Very high effort, low coverage; defer to Source mode |
| Screenshot + AI-generated HTML | Loses fidelity and editability; not the product |
| iframe + `contenteditable` | Loses GrapesJS components/style manager; not worth it |

---

## 5. Architecture

```
                    ┌─────────────────────────────────────────────┐
                    │                Cubolt cloud                 │
                    │                                             │
  URL / upload ───► │  Import API ──► Import worker (Chromium)    │
  folder / repo     │       │              │                      │
                    │       │              ▼                      │
                    │       │        Site bundle                   │
                    │       │   html · css · assets · manifest     │
                    │       ▼              │                      │
                    │   Postgres       Object storage              │
                    │   projects       snapshots / assets          │
                    │   patches        screenshots                 │
                    └───────┬──────────────┬──────────────────────┘
                            │              │
                            ▼              ▼
                    ┌───────────────────────────────┐
                    │        Cubolt editor          │
                    │  GrapesJS canvas + panels     │
                    │  snapshot or live proxy       │
                    └───────┬───────────────┬───────┘
                            │               │
                  save project        publish version
                            │               │
                            ▼               ▼
                    ┌───────────┐   ┌──────────────────────────────┐
                    │  Store    │   │ Static export  → S3/R2/CDN   │
                    │  draft +  │   │ Overlay        → edge worker │
                    │  versions │   │ Source         → Git PR      │
                    └───────────┘   │ CMS            → REST API    │
                                    └──────────────────────────────┘
```

### End-to-end flow

```
Connect → Capture → Edit → Save → Update → Publish
   │         │        │       │       │        │
   │         │        │       │       │        └─ static / edge / git / cms
   │         │        │       │       └─ re-import + reapply patches
   │         │        │       └─ project JSON + patch log + versions
   │         │        └─ GrapesJS (snapshot or live proxy)
   │         └─ headless browser, CSSOM, assets, crawl
   └─ URL, auth, folder, git repo, CMS
```

---

## 6. Import pipeline (the part that makes any framework visible)

This replaces the current "fetch HTML, strip scripts" path with a **render-then-capture**
pipeline. It runs in the import worker (hosted) or in a hidden Electron window
(desktop).

### 6.1 Load

1. Normalize the URL (reuse `normalizeRemoteUrl` from `apps/desktop/electron/remote.ts`).
2. Open it in headless Chromium with a realistic user agent and viewport.
3. Apply auth: cookies, headers, basic auth, or a user-assisted login session.
4. Wait for the page to settle:
   - `networkidle` (with a timeout),
   - `document.fonts.ready`,
   - images decoded (`img.decode()`),
   - lazy content: scroll to bottom, then back to top,
   - optional "wait for selector" per site.
5. Detect the framework from markers (`__NEXT_DATA__`, `ng-version`, `data-reactroot`,
   `__NUXT__`, `data-svelte-h`, `wp-content`, `shopify`) for diagnostics and future
   adapters — **not** to change the editing model.

### 6.2 Capture the DOM

- Serialize `document.documentElement.outerHTML` **after** hydration.
- Remove:
  - `<script>` and event handler attributes (`onclick`, …),
  - CSP / `X-Frame-Options` / `refresh` meta tags,
  - editor artifacts (`data-gjs-*`, `gjs-*` classes),
  - tracking pixels and known cookie banners (best effort).
- Keep:
  - semantic structure, `aria-*`, `data-*` (except framework internals),
  - `<template>` contents,
  - forms (made inert),
  - `<video poster>`, `<picture>`, `srcset`.
- Rewrite URLs to the asset store or to absolute origin URLs.
- Replace risky embeds (`iframe`, `object`, `embed`, canvas/WebGL) with a
  **placeholder component** that keeps the original markup for export and shows a
  screenshot in the canvas. This is an "opaque island".
- Flatten **open shadow roots** into light DOM with a scoping attribute/class, or
  keep them as declarative shadow DOM islands. Do not pretend GrapesJS can select
  inside shadow DOM natively.

### 6.3 Capture the CSS

This is the hardest fidelity problem. Capture in this order:

1. `<style>` elements.
2. Local and same-origin `<link rel="stylesheet">` files.
3. `document.styleSheets` → `cssRules`, including:
   - `@media`, `@supports`, `@layer`, `@container`, `@font-face`, `@keyframes`,
   - constructed/adopted stylesheets (`document.adoptedStyleSheets`),
   - per-shadow-root adopted stylesheets.
4. CSS-in-JS output: the generated `<style>` tags and constructed sheets are in the
   CSSOM, so they are captured even though the source is not.
5. Inline `style="…"` attributes are preserved as authored.
6. For elements with **no matching class rule** (e.g. framework inline layout), do
   one of:
   - keep the inline style (simplest, but violates the clean-output policy), or
   - generate a `cubolt-import-<hash>` class with the computed declarations
     (cleaner output, larger CSS).

   **Decision needed.** My recommendation: preserve inline styles for import, then
   offer an explicit "clean up inline styles" command that moves them to classes.
   The output policy already treats authored inline styles as a warning, not a
   blocker.

7. Rewrite `url(...)` and `@import` to the asset store.

### 6.4 Capture assets

- Images, fonts, videos, SVGs, background images, favicons.
- Content-address them (`sha256`) and store in object storage.
- Deduplicate across pages.
- Keep a manifest mapping original URL → stored asset.
- **Fonts must be same-origin or CORS-enabled.** The canvas runs on the app origin,
  so a hotlinked font without `Access-Control-Allow-Origin` fails even though the
  standalone snapshot renders. Download/inline fonts first; images can hotlink
  longer but should follow the same path.
- Respect licensing: do not rehost assets the user is not allowed to use without a
  warning; allow "hotlink original" as an option.

### 6.5 Crawl multiple pages

- Start from the given URL.
- Follow same-origin `<a href>` links, `sitemap.xml`, and optionally a route list.
- Limits: max pages, max depth, max total bytes, max time.
- Normalize and dedupe URLs (strip fragments, tracking params, trailing slash).
- Skip dynamic routes (`/blog/:slug`, `/product/:id`) after one sample; mark them as
  templates.
- Detect shared layout:
  - hash header/nav/footer subtrees,
  - extract identical regions as **partials / symbols** so editing the header updates
    every page,
  - allow per-page overrides.

### 6.6 Output: the site bundle

```
site-bundle/
  manifest.json          # pages, assets, framework, warnings, screenshots
  pages/
    index.html           # captured, inert DOM
    index.css            # captured CSS
    about.html
    about.css
  assets/
    <sha256>.<ext>
  screenshots/
    index-1440.png
    index-390.png
```

`manifest.json` (rough):

```json
{
  "sourceUrl": "https://example.com",
  "finalUrl": "https://example.com/",
  "framework": "next",
  "capturedAt": "2026-12-07T00:00:00.000Z",
  "pages": [
    {
      "url": "https://example.com/",
      "route": "/",
      "html": "pages/index.html",
      "css": "pages/index.css",
      "screenshots": ["screenshots/index-1440.png"],
      "sharedLayout": "layout-main"
    }
  ],
  "assets": { "https://example.com/logo.svg": "assets/<sha256>.svg" },
  "warnings": []
}
```

### 6.7 Import jobs

- `POST /v1/imports` creates a job and returns an id.
- Worker reports progress: `fetching`, `rendering`, `capturing-css`, `assets`,
  `crawling`, `done`.
- Renderer subscribes via SSE/WebSocket or polls.
- Timeouts, retries, and per-job browser isolation.
- Cache: same URL + same auth scope within a short window can reuse a snapshot.

---

## 7. Editor integration (GrapesJS)

### 7.1 Loading a snapshot

Reuse the existing path:

```ts
editor.setComponents(html, { asDocument: true });
editor.setStyle(css);
```

with `avoidInlineStyle: true` and the class-first policy already in the repo.

### 7.2 Component types

Add a small set of Cubolt component types on top of GrapesJS:

| Type | Purpose |
| --- | --- |
| `cubolt-section` | A semantic page section; safe to move/duplicate/delete |
| `cubolt-island` | An opaque framework/widget subtree; styles and text editable, structure locked |
| `cubolt-slot` | An explicitly editable region inside an island (e.g. a CMS-driven card) |
| `cubolt-partial` | A shared header/footer/nav rendered as a symbol |
| `cubolt-embed` | iframe/video/canvas placeholder with screenshot + original markup |

Detection heuristics for islands:

- framework roots (`#root`, `#__next`, `app-root`, `#app`),
- custom elements with shadow roots,
- `canvas`, `video`, `iframe`, maps, charts,
- subtrees with many generated classes and no semantic structure,
- subtrees that change on a timer or after hydration (observe in capture).

### 7.3 Style editing policy for imported sites

Editing `.p-4` or `.btn-primary` globally is dangerous: it may be used on 200
elements. The Style Manager needs an explicit target choice:

- **This element** — add a unique `c-<hash>` class to the element and write the rule
  there. Default for imported sites.
- **This class** — edit the existing class rule. Explicit action, with a count of
  affected elements.
- **This breakpoint** — media-query rule.

This preserves the clean-output policy (class rules, not inline styles) without
accidentally rewriting a utility framework.

### 7.4 Pages and partials

- Use GrapesJS Pages as the page store; page metadata (path, title, captured
  head) lives on each page. **Implemented 2026-12-09**: Pages panel with
  navigation, link counts, add/import/duplicate/remove, and a link inspector.
- Represent shared header/footer as symbols/partials (planned).
- Page switcher shows route, title, link counts and a Home badge.

### 7.5 Assets

- Custom Asset Manager backed by the bundle manifest and object storage.
- Uploads go to the same store.
- Show original URL, dimensions, size, and license warning.

### 7.6 Design vs Preview

- **Design mode:** scripts off, inert forms, islands locked, selection works.
- **Preview mode:** scripts on in a sandboxed iframe or through the live proxy.
  Read-only by default; edits are applied through the patch runtime.
- A visible banner makes the mode obvious. Never let a script navigate the editor.

### 7.7 Canvas strategy

- **Snapshot mode:** current GrapesJS iframe with `srcdoc` (or `setComponents`). This
  already works.
- **Overlay mode:** GrapesJS's canvas is built from `srcdoc`, so loading a live URL is
  **not native**. Two options, both need a spike:
  1. **Custom frame:** extend/replace `FrameView` so the iframe loads the proxy URL,
     then inject the GrapesJS selection bridge. Higher fidelity, more GrapesJS work.
  2. **Headless editor + overlay:** run GrapesJS with a hidden/offscreen canvas for
     the model and render selection/hover/style handles over the live iframe. Less
     GrapesJS fighting, more custom UI.

  Recommendation: spike option 1 first for two days; fall back to option 2 if the
  frame lifecycle is too invasive.

### 7.8 Code view

- Shows the **generated static HTML/CSS**, not React/Angular source.
- Source mode (later) adds a second tab with the real source diff.
- Keep the existing canvas ↔ code two-way sync for snapshot mode.

---

## 8. Patch model (the part that makes updates work)

Do **not** store the edited page as a replacement HTML file. Store a **patch log**
against a snapshot. This is what lets us re-import a changed site, publish to a live
site, and support undo/collaboration.

### 8.1 Stable node identity

At import time, annotate each element in the working copy with a stable id:

```
data-cubolt-id="c-7f3a1b"
```

Derived from DOM path + tag + stable attributes, with a text fingerprint fallback.
The id is **not** exported to the final site; it is an editor/import concern.

### 8.2 Patch shape

```ts
type Patch = {
  id: string;
  pageId: string;
  target: {
    cuboltId: string;
    selector: string;      // fallback
    fingerprint: string;   // text/attrs hash, for rebase
  };
  op:
    | 'text.set'
    | 'attr.set' | 'attr.remove'
    | 'class.add' | 'class.remove'
    | 'style.set'
    | 'html.insert' | 'html.remove' | 'html.move'
    | 'asset.replace'
    | 'link.set'
    | 'component.set';
  value: unknown;
  media?: string;          // e.g. (max-width: 680px)
  state?: string;          // hover, focus, ...
  scope?: 'element' | 'class';
  createdAt: string;
  authorId?: string;
};
```

Examples:

```json
{ "op": "text.set", "target": { "cuboltId": "c-7f3a1b" }, "value": "New headline" }
{ "op": "style.set", "target": { "cuboltId": "c-7f3a1b" }, "value": { "color": "#0af" }, "scope": "element" }
{ "op": "html.remove", "target": { "cuboltId": "c-9e2c11" } }
```

### 8.3 Apply order

1. Structural ops (`insert`, `remove`, `move`) in dependency order.
2. Attributes and classes.
3. Styles (base, then media, then state).
4. Text last.

The runtime and the exporter share the same apply function. This is a testable
package (`packages/patches`).

### 8.4 Rebase on re-import

When the source site changes:

1. Capture a new snapshot.
2. Match old `cuboltId`s:
   - exact id → same node,
   - id missing → try selector,
   - selector missing → try fingerprint (text/attrs),
   - still missing → **conflict**.
3. Reapply patches in order.
4. Show a conflict list:
   - "Apply anyway by selector" (risky),
   - "Skip this patch",
   - "Recreate element from patch history",
   - "Open diff" (old vs new screenshot + DOM).
5. Never silently drop a patch.

### 8.5 Versions and drafts

- Draft = current patch log.
- Publish = immutable version (snapshot id + patch set + compiled output).
- Rollback = point production at an older version.
- Autosave drafts; explicit "Publish" creates a version.
- Later: comments, review, approvals.

---

## 9. Overlay mode (live sites, any framework)

When the site must keep its framework and scripts, do not freeze it. Proxy it and
apply patches on top.

### 9.1 Preview proxy

A per-session reverse proxy:

```
https://preview.cubolt.app/p/<session>/<origin-path>
```

Responsibilities:

- Fetch the origin with the session's cookies/headers.
- Rewrite the document:
  - inject the Cubolt bridge script and overlay CSS,
  - strip `X-Frame-Options` and `Content-Security-Policy` frame/script restrictions
    **for the preview session only**,
  - rewrite relative URLs to the proxy path (or set a `<base>`),
  - rewrite `Location` redirects to stay in the proxy,
  - neutralize frame-busting scripts where possible (`sandbox` without
    `allow-top-navigation`).
- Proxy subresources (CSS, images, fonts) so mixed content and CORS do not break the
  canvas.
- Maintain a cookie jar per session; rewrite `Set-Cookie` domain/path.
- Disable service workers in preview.
- Never cache authenticated content publicly.

### 9.2 Canvas bridge

The bridge script inside the proxied page:

- reports DOM ready, scroll, resize, and mutations,
- maps clicks/hovers to `cuboltId` / selector,
- draws selection, hover, and spacing overlays,
- applies patch operations on request,
- re-applies patches after framework re-renders (`MutationObserver`),
- exposes a `postMessage` protocol to the editor.

### 9.3 Edit capture

GrapesJS edits are translated into patches. For live mode:

- text edits → `text.set` on the nearest stable node,
- style edits → `style.set` with `scope: element` (a generated class),
- image/link edits → `asset.replace` / `link.set`,
- structural edits → only inside `cubolt-slot` regions; elsewhere show
  "This area is controlled by the site's framework" and offer snapshot mode.

### 9.4 Known limits (state them in the UI)

- A framework re-render can replace a patched node. We reapply, but a component that
  recreates nodes with new identities may lose edits.
- Structural changes inside framework-managed regions are unsafe.
- Dynamic/personalized content may differ between preview and production.
- Client-side overlays can flash the original content before patches apply; edge
  rendering avoids this.
- Sites with aggressive bot protection may not be proxyable.

---

## 10. Publishing

Publishing is a first-class pipeline, not a download button.

### 10.1 Targets

| Target | Mode | Notes |
| --- | --- | --- |
| **Zip / local folder** | Snapshot | Works in desktop today; good for handoff |
| **S3 / Cloudflare R2 + CDN** | Snapshot | Cheap static hosting; asset hashing + cache headers |
| **Netlify / Vercel / GitHub Pages** | Snapshot | Git branch/PR or direct deploy API (Netlify and Vercel implemented) |
| **FTP / SFTP** | Snapshot | Legacy hosting; careful with partial uploads |
| **Cloudflare Worker / edge middleware** | Overlay | Fetch origin, apply patches, inject CSS; cache per version |
| **Node/nginx reverse proxy** | Overlay | Self-hosted alternative |
| **`cubolt.js` snippet** | Overlay | Last resort when edge is impossible; client-side apply |
| **GitHub branch / PR (static export)** | Snapshot | Proven on `cubolt-demo`: commit the export, let Netlify build a Deploy Preview |
| **GitHub PR (source edits)** | Source | Later; requires repo + build plugin |
| **WordPress REST / theme** | Snapshot/Source | Later; plugin or theme upload |
| **Contentful / Sanity / Shopify** | Source | Later; content adapters |

### 10.2 Publish pipeline

```
Draft → Build → Validate → Preview URL → Promote → Production → Rollback
```

- **Build:** compile the snapshot + patches to HTML/CSS (snapshot) or patch JSON +
  CSS (overlay).
- **Validate:**
  - links resolve,
  - assets exist,
  - no editor artifacts,
  - no `#id` rules (or warnings),
  - output policy diagnostics,
  - screenshot diff against the imported baseline.
- **Preview:** unique URL per version, password/cookie protected. For Git
  targets, a branch + PR already produces the preview URL; the fixture proved
  this with a committed static export and a Netlify Deploy Preview.
- **Promote:** atomic switch of the production pointer; keep the previous version.
- **Rollback:** one click to the previous version.
- **Cache:** hashed assets, short HTML cache, purge on publish.

### 10.3 Overlay publish details

- Patches are versioned JSON + generated CSS.
- Edge worker:
  1. fetch origin HTML,
  2. apply text/attr/class/link patches,
  3. inject CSS,
  4. apply structural patches where supported,
  5. return with cache headers.
- For Cloudflare, `HTMLRewriter` is fast for text/attr/CSS; structural changes may
  need a buffered parser or a Node proxy. Measure before promising.
- Client runtime fallback: inject CSS early, apply DOM patches on `DOMContentLoaded`
  and after hydration; reapply on mutations.
- SEO: edge-rendered HTML is indexable; client-only overlays are a downgrade. Mark
  this in the UI.

---

## 11. Git support (future, design now)

Git is the long-term answer for sites the customer owns and wants to keep in code.
It is not required for the first "edit any site" milestone, but the data model must
not block it. Design it in now; build it after snapshot + overlay publishing work.

### 11.1 Git as a source

Connect GitHub, GitLab, or Bitbucket with an OAuth app or GitHub App. The user picks:

- repo, branch, subdirectory (monorepo support),
- package manager and build command,
- output directory,
- environment variables (encrypted, never exposed to the renderer).

Two import paths:

1. **Build + capture (first Git milestone).**
   Clone the repo at a commit, install dependencies, run the build in a sandbox,
   serve the output, then use the same rendered-snapshot capture as any URL. The
   framework stays in Git; Cubolt edits the built result. This works for Next.js,
   Angular, Vite, Astro, static-site generators, and plain HTML.
2. **Source-aware capture (later).**
   A build plugin (Vite/Next/Angular/Vue) annotates DOM nodes with source locations
   (`data-cubolt-source="src/components/Hero.tsx:42"`). The editor maps edits back to
   the source and publishes AST changes instead of an overlay. This is the only path
   that produces a real code review of the edit.

### 11.2 Git as a publish target

A `git` publish target writes one of two things:

- **Static output:** commit the built HTML/CSS/assets to a branch
  (`cubolt/<site>/<version>`, `gh-pages`, or a configured branch), then push or open
  a PR. CI can deploy a preview (Vercel, Netlify, Cloudflare Pages, GitHub Pages).
- **Source edits:** commit the source files produced by the source adapters, open a
  PR, and let the repo's CI validate it. Never force-push; respect branch protection.

Branch-per-version keeps drafts isolated. The PR body includes screenshots,
diagnostics, the patch summary, and the base commit. Rollback is a revert or a
version pointer to a previous commit.

### 11.3 Data model additions

```
git_connections  (id, org_id, provider, installation_id, created_at)
repos            (id, connection_id, owner, name, default_branch)
site_sources     (id, site_id, repo_id, branch, subdir,
                  build_command, output_dir, env_encrypted)
versions         (..., base_commit, target_branch, pr_url, commit_sha)
```

- `sites.source_type = 'url' | 'upload' | 'folder' | 'git' | 'cms'`.
- Every snapshot/version records its `base_commit`, so a re-import can tell whether
  the source moved and whether patches still apply.
- A Git source can also be imported as a **snapshot only** (no repo write access),
  which downgrades publishing to static export.

### 11.4 Flows

```
connect repo → choose branch → build → capture → edit → open PR
                                  ▲
push/webhook → new commit → re-capture → rebase patches → conflicts?
```

- Connect once; webhooks on the selected branch trigger re-import/rebase.
- Preview deployments come from the PR branch, not from Cubolt infrastructure.
- Promote = merge the PR or point the static target at the new build.
- A Git source can coexist with a live URL source; the URL can be used for visual
  comparison against the built output.

### 11.5 Security and constraints

- **Building a repo executes arbitrary code.** Run it in an isolated container with
  no host mounts, no ambient credentials, CPU/memory/time limits, and restricted
  network egress. Treat every repo as untrusted.
- Use short-lived GitHub App installation tokens or OAuth tokens scoped to the
  selected repo. Never send tokens to the renderer.
- Enforce repo size, build time, and concurrency limits; support private repos.
- Detect Git LFS, submodules, and monorepos early; warn instead of failing silently.
- Respect branch protection, required checks, and signed commits where configured.

### 11.6 Build order

1. Snapshot + patches + static publish must be stable first.
2. Add **Git snapshot import** (read-only): connect repo → build → capture.
3. Add **Git static publish** (write): commit built output → PR/preview.
4. Add **source-aware adapters** (React/Angular/Vue) with the build plugin.
5. Add CMS connectors that use Git as the delivery mechanism.

The important part for now: store `source_type`, `base_commit`, and `target_branch`
from day one, so Git support is an adapter rather than a migration.

**Implemented so far (2026-12-17):** local source control in the Cubolt desktop
app for the open folder — branch/ahead/behind status, staged/unstaged/conflict
lists, per-file stage/unstage, commit, modal diff viewer, init, clone, and
push/pull against the configured upstream. It uses the system `git` CLI and the
user's existing credentials; the hosted Git source/build pipeline and
GitLab/Bitbucket publish adapters above remain future work.

---

## 12. Server / backend

The current app is local-first. Hosted import and publish need a small backend.

### 12.1 Services

| Service | Responsibility |
| --- | --- |
| **API** (Fastify/Hono, Node/TS) | Auth, projects, pages, patches, versions, publish jobs |
| **Import worker** | Playwright/Chromium, capture, crawl, asset download |
| **Publish worker** | Static build + upload, edge deploy, git/cms adapters |
| **Preview proxy** | Session-scoped reverse proxy for live mode |
| **Scheduler** | Re-import/rebase jobs, scheduled publishes, cleanup |

Reuse TypeScript and the existing `packages/engine` so the same export code runs in
the browser, Electron, and the worker.

### 12.2 Storage

- **Postgres:** users, orgs, sites, pages, patches, versions, deployments, jobs.
- **Object storage (S3/R2):** snapshots, assets, screenshots, builds.
- **Redis:** job queue, cache, rate limits.
- **Secrets:** encrypted per-site credentials (cookies, deploy keys, CMS tokens).

### 12.3 Rough schema

```
orgs, users, memberships
sites            (id, org_id, name, source_url, mode, created_at)
pages            (id, site_id, url, route, snapshot_id, status)
snapshots        (id, site_id, manifest_key, html_key, css_key, created_at)
patches          (id, page_id, author_id, op, target, value, media, state, created_at)
versions         (id, site_id, label, snapshot_id, patch_ids, created_at)
publish_targets  (id, site_id, type, config_encrypted)
deployments      (id, site_id, version_id, target_id, status, url, created_at)
import_jobs      (id, site_id, status, progress, error)
preview_sessions (id, site_id, cookies_encrypted, expires_at)
```

### 12.4 API sketch

```
POST   /v1/imports                 { url, auth?, crawl? } -> { jobId }
GET    /v1/imports/:jobId          -> { status, progress, siteId?, pages? }
GET    /v1/sites/:id               -> site + pages + latest version
GET    /v1/pages/:id/snapshot      -> bundle URLs
PUT    /v1/pages/:id/patches       { patches } -> { version }
POST   /v1/sites/:id/publish       { targetId, versionId } -> { deploymentId }
POST   /v1/preview-sessions        { siteId, url } -> { proxyUrl, expiresAt }
POST   /v1/sites/:id/reimport      -> { jobId }
```

### 12.5 Desktop vs hosted

- **Desktop** can capture locally with Electron's Chromium (hidden `BrowserWindow`,
  `executeJavaScript`, `capturePage`). No server needed for import or static export.
  This is a strong differentiator and a good fallback for authenticated sites.
- **Hosted** is needed for scheduled re-import, edge publishing, collaboration, and
  customers who do not install an app.
- Share `packages/capture` and `packages/patches` between both.

### 12.6 Hosting choice

- Start with a Node/TS service + Docker image containing Chromium. Deploy on Fly.io,
  Render, Railway, or a small VM.
- Later, consider Cloudflare Browser Rendering + Workers + R2 + D1 for scale.
- Do not put Chromium in the same process as the API; isolate workers.

---

## 13. Setup: choose the outcome, then generate the configuration

Setup must not be one long form that asks every user for every credential. The
user chooses what they want to do; the product derives the required source,
capture, publish, and auth configuration from that choice. Save the result as a
`SetupProfile` on the site.

### 13.1 Flow

1. **Edit mode** — whole pages, CMS content, live site, or source code.
2. **Source** — public URL, Git repo, CMS, upload, or local folder.
3. **Publish** — Git branch/PR, HTTP endpoint, static upload, CMS API, or edge
   overlay.
4. **Access** — public, login/cookies, private network, or desktop-only.
5. **Review** — show the generated plan and the exact credentials requested.
6. **Test** — capture one page, publish a preview, open the result. Only then
   mark setup complete.

### 13.2 Edit modes

| User-facing choice | Mode | What is edited |
| --- | --- | --- |
| Design and content of whole pages | `page` | Rendered DOM/CSS snapshot |
| Text and images in existing templates | `content` | CMS fields bound to DOM nodes |
| Small changes on a running site | `overlay` | Selector-scoped patches |
| The code in my repository | `source` | AST/source edits (later) |

`page` is the default and the only mode proven end to end.

### 13.3 Compatible combinations

| User chooses | Source | Publish | Status |
| --- | --- | --- | --- |
| Whole pages, public URL, Git host | URL | Git branch + PR | **Proven** on `cubolt-demo` |
| Whole pages, public URL, Netlify/Vercel/custom server | URL | Netlify, Vercel or HTTP endpoint | Implemented 2026-12-08 |
| Whole pages, uploaded HTML | Upload | Zip / local folder | MVP |
| CMS content, WordPress/headless | CMS | CMS API | Later; needs field mapping |
| Live site, no rebuild | URL | Edge/proxy overlay | Later |
| Source code in a repo | Git | Git branch + PR | Later; needs framework adapters |

Reject invalid combinations in the picker with a plain reason. Never ask for
credentials first and discover the incompatibility afterward.

### 13.4 Generated setup

The review screen must show, and the test must exercise:

- **Capture:** URL or build target, auth, viewport sizes, wait conditions, crawl
  depth, animation policy.
- **Publish:** branch/bucket/endpoint, preview behavior, rollback, cache purge.
- **Validation:** screenshot diff, links, assets, no scripts, no editor
  artifacts.
- **Credentials:** exact scopes, encrypted at rest, never exposed to the renderer.
- **Test:** capture one page, publish a preview, open the URL.

If the test fails, keep the profile in `draft` and show the failing stage.

### 13.5 Rules

- Detection can pre-fill framework, host, CMS, or repo, but the user confirms it.
- The UI renders adapter fields from a schema, so adding an adapter does not add
  a new wizard.
- Changing a profile later re-runs validation; it must not silently migrate the
  capture mode, publish target, or existing project.
- Do not promise a mode before its adapter has a passing capture and preview test.

The normative detail is in this section.

---

## 14. Security, privacy, and legal

- **Authorization:** only import sites the user owns or has permission to edit. Show
  a confirmation and keep an audit log.
- **SSRF:** block private IPs, link-local addresses, metadata endpoints, and
  non-HTTP(S) schemes; resolve DNS and re-check after redirects.
- **Sandboxing:** run Chromium in a container with CPU/memory/time limits; no host
  mounts; no persistent profile.
- **Captured HTML is untrusted:** sanitize before rendering in the editor, even
  inside the canvas iframe. Scripts are off in design mode by default.
- **Credentials:** encrypt at rest; never log cookies or tokens; short-lived preview
  sessions.
- **Preview proxy:** prevent open-proxy abuse; bind sessions to users and origins;
  strip auth headers on subresource requests where appropriate.
- **Publishing:** sign overlay artifacts; verify before deploy; protect preview URLs.
- **Legal:** respect robots.txt, copyright, trademarks, and asset licenses. Do not
  present a cloned site as the user's own without permission. Add a "you must own
  this site" gate.

---

## 15. Roadmap

Estimates assume one focused engineer; adjust for the team.

### Phase 0 — Baseline hardening (1–2 weeks)

- Keep `cloneSite` as the L0 fallback.
- Add asset manifest + screenshot to the current clone.
- Improve CSS capture (CSSOM, `@media`, fonts) in the current path.
- Add fixture sites and screenshot tests.
- **Done when:** a vanilla/Bootstrap site imports and exports cleanly, with warnings.

### Phase 1 — Rendered snapshot (3–5 weeks)

- Headless Chromium capture service (hosted) + Electron capture (desktop).
- DOM after hydration, CSSOM capture, asset download, screenshots.
- Single-page import → GrapesJS.
- Setup profile v1: choose edit mode + source + publish, then generate the
  capture/publish plan.
- Framework detection + warnings.
- **Done when:** React, Angular, Vue, and Next marketing pages render in the editor
  within a small pixel-diff threshold, and text/image/style edits export cleanly.
- **Implemented 2026-12-08:** desktop Electron capture, the setup picker and
  `SetupProfile` persistence; `example.com` and the React demo both load into
  GrapesJS. Asset download, screenshots, hosted capture and crawl are still open.

### Phase 2 — Multi-page + partials (2–3 weeks)

- Crawl, page tree, route normalization.
- Shared header/footer detection as partials.
- Page switcher in the editor.
- **Done when:** a 10-page site imports, shared nav edits propagate, and pages export.
- **Implemented 2026-12-09 (manual multi-page):** a Pages panel navigates pages,
  shows outgoing/incoming links, assigns link targets without code, imports HTML
  files, folders and captured URLs, and exports/publishes every page as one
  bundle. Remaining: crawling a site into pages automatically, page reordering,
  and shared partials.

### Phase 3 — Patch model + rebase (3–4 weeks)

- `packages/patches` with apply/rebase/conflict.
- Stable ids, patch log, versions.
- Re-import and reapply UI.
- **Done when:** edit → re-import changed source → edits survive or are listed as
  conflicts; no silent loss.

### Phase 4 — Publish (2–3 weeks)

- Static publish to S3/R2 + CDN (or local folder first).
- Preview URLs, versions, rollback.
- Adapter-schema-driven setup forms with a test step (`draft` → `active`).
- Validation + diagnostics.
- **Done when:** one-click publish, preview, promote, and rollback work end to end.
- **Implemented 2026-12-08 (multi-target publish):** one schema-driven Publish
  dialog renders only the fields the chosen target needs. Four adapters work:
  **GitHub branch + PR** (derives the Netlify Deploy Preview), **Netlify deploy**
  (draft by default), **Vercel deployment** (preview by default), and a
  **custom HTTP endpoint** (raw HTML or JSON, configurable auth header, response
  URL extraction). Values are stored per adapter; tokens stay in the main
  process and are encrypted with the OS keychain. A successful publish moves the
  setup profile to `active`.
- Still open: preview readiness polling for GitHub, asset rehosting,
  Netlify file preservation outside the bundle, rollback/promote,
  GitLab/Bitbucket, local git.

### Phase 5 — Live overlay preview (3–5 weeks)

- Preview proxy with auth/cookies.
- Canvas bridge + selection.
- Patch capture + reapply on mutation.
- **Done when:** a Next.js or Angular site opens live in the editor, and text/style
  edits survive a reload.

### Phase 6 — Overlay publish (3–4 weeks)

- Edge worker / reverse proxy runtime.
- Versioned patch deployment, cache, rollback.
- **Done when:** a published live site serves patched HTML/CSS with acceptable
  latency and no flash for edge-rendered pages.

### Phase 7 — Git support (3–4 weeks)

- GitHub App connect, repo picker, branch/subdir/build settings.
- Sandboxed clone + install + build + serve.
- Read-only Git snapshot import (same capture pipeline).
- Git static publish: commit built output to a branch and open a PR.
- Re-import on push/webhook; rebase patches against the new commit.
- **Done when:** connect a repo, build it, edit the captured site, and open a PR with
  the built output; a new commit on the branch re-imports and rebases cleanly.

### Phase 8 — Source adapters (ongoing)

- Build plugin (Vite/Next/Angular) that annotates DOM with source locations.
- Text/style edits → AST edits for React/Angular/Vue/Svelte.
- Source publish: commit source changes and let repo CI validate.
- **Done when:** an owned repo can receive a PR for a text/style change with a
  passing build.

### MVP vertical slice (what to demo first)

1. Paste a URL.
2. Headless capture (rendered DOM + CSS + assets).
3. Editor shows the page.
4. Edit headline, image, colors, add a section.
5. Publish the export to a Git branch + PR and open its Deploy Preview.
6. Re-import the published snapshot and confirm the page still loads.

That is the smallest end-to-end proof of the main purpose. Overlay mode comes after.
Steps 1–6 now run through the desktop UI on `cubolt-demo`.

---

## 16. Proposed repo changes

```
apps/
  studio/            existing editor
  desktop/           existing Electron shell
  api/               NEW: Fastify/Hono API
  worker/            NEW: import + publish workers (Playwright)
  proxy/             NEW: preview proxy service

packages/
  engine/            existing exporter (reuse)
  capture/           NEW: headless capture, CSSOM, assets, crawl
  patches/           NEW: patch model, apply, rebase, diff
  overlay-runtime/   NEW: bridge + client/edge patch runtime
  connectors/        NEW: S3/R2, Cloudflare, GitHub, WordPress, FTP
  shared/            NEW: types shared by API, worker, studio

vendor/grapesjs/     vendored GrapesJS source (patched, compiled as TS)
```

---

## 17. Testing strategy

### Fixture sites

Create a `fixtures/sites/` set (not imported by the app). Also keep the live
`https://github.com/XKFS/cubolt-demo` fixture as the first real deploy target:

- vanilla HTML + hand-written CSS,
- Bootstrap,
- Tailwind,
- React (Vite),
- Next.js (SSR + client components),
- Angular,
- Vue/Nuxt,
- SvelteKit,
- WordPress export,
- styled-components / Emotion,
- shadow DOM / Web Components,
- iframe/video/canvas-heavy page,
- multi-page site with shared header/footer (live demo fixture covers this),
- CSS `@layer`, container queries, dark mode.

### Checks

- **Capture:** DOM node count, CSS rule count, asset count, screenshot diff at 390 /
  768 / 1440 px.
- **Editor:** loads without console errors; selection works; no `#id` rules; no
  editor artifacts.
- **Export:** existing golden-file + round-trip invariant
  (`export(import(export(doc))) === export(doc)`).
- **Patches:** apply/rebase/conflict unit tests; structural ops order.
- **Proxy:** cookies, redirects, CSP stripping, frame-busting, asset rewriting.
- **Publish:** preview → promote → rollback; cache purge; asset 404s.
- **E2E:** Playwright: import a fixture, edit, save, reload, export, re-import.

### Performance budgets

- Capture: < 30 s per page (excluding crawl).
- Editor open: < 3 s for a 1 MB snapshot.
- Patch apply: < 50 ms for 1,000 patches.
- Edge overhead: < 100 ms p95 (measure per provider).

---

## 18. Risks and hard problems

| Risk | Impact | Mitigation |
| --- | --- | --- |
| CSS fidelity (CSS-in-JS, `@layer`, shadow DOM) | Editor looks wrong | Raw stylesheet text first, CSSOM fallback, computed-style fallback, screenshot diff, opaque islands |
| Framework re-renders wipe patches | Live edits disappear | MutationObserver reapply, stable ids, slots, prefer edge render |
| Hydration mismatch | Static export broken if scripts kept | Static export strips scripts; overlay keeps them |
| Frame-busting / CSP / X-Frame-Options | Live site will not load in canvas | Preview proxy strips/relaxes for session; sandbox iframe |
| Auth / private sites | Cannot import | Session import, cookies, desktop capture, manual upload |
| Anti-bot / Cloudflare | Capture fails | User-assisted browser, desktop capture, allow manual HTML |
| Asset licensing / hotlinking | Legal + broken images | Manifest warnings, hotlink option, do not rehost by default |
| Asset CORS (fonts, XHR) | Canvas shows fallback fonts or broken assets | Proxy/rehost assets, inline fonts, serve with CORS headers; hotlinking is not enough |
| Scale/cost of Chromium | Expensive | Browser pool, on-demand workers, desktop capture, cache |
| GrapesJS canvas limitations | Live mode needs patching | Spike custom FrameView; fallback headless editor + overlay |
| Re-import drift | Edits lost | Patch model + conflicts; never silently drop |
| SEO for client overlay | Lower value | Edge rendering first; mark client overlay as degraded |
| Legal/ToS | Abuse | Ownership confirmation, audit log, robots.txt |

---

## 19. Decisions to make

1. **Primary mode first:** snapshot vs overlay. *Recommendation: snapshot.*
2. **Hosted vs desktop first:** *Recommendation: desktop capture + hosted publish,
   then hosted capture.*
3. **First publish target:** *Recommendation: local folder/zip + S3/R2; Cloudflare
   edge later.*
4. **How much structural editing on framework sites:** *Recommendation: content/style
   anywhere, structure only in slots/islands.*
5. **Inline styles on import:** preserve and warn, or convert to classes.
   *Recommendation: preserve, then offer a cleanup command.*
6. **Source mode in scope?** *Recommendation: not for v1; design the data model so it
   can be added.*
7. **Git provider first:** *Recommendation: GitHub App, then GitLab/Bitbucket.*
8. **Git first milestone:** read-only build + capture, or static publish?
   *Recommendation: read-only capture first; add PR publishing next.*
9. **Auth/private sites in v1?** *Recommendation: yes for desktop; hosted later.*
10. **Crawl limits:** pages, depth, bytes, time.
11. **Collaboration:** comments/review in v1 or later?
12. **Pricing/quotas:** imports, pages, publishes, storage, Git builds.

---

## 20. Glossary

- **Snapshot** — a rendered, inert copy of a page (DOM + CSS + assets) at a point in
  time.
- **Bundle** — the snapshot files + manifest.
- **Patch** — one edit operation against a stable node id.
- **Rebase** — reapply old patches to a new snapshot.
- **Island** — an opaque subtree (widget, canvas, iframe, framework root) that is not
  structurally editable.
- **Slot** — an explicitly editable region inside an island.
- **Partial / symbol** — shared markup (header, footer) rendered on many pages.
- **Overlay** — patches applied to the live site instead of a static export.
- **Edge runtime** — code that applies overlays at the CDN/proxy layer.
- **L0–L3** — fidelity levels in section 3.

---

## 21. One-paragraph summary

Cubolt should treat the **rendered page** as the editable source of truth. A
headless browser captures the hydrated DOM, the full CSSOM, and every asset, and
GrapesJS edits that snapshot. Edits are stored as patches against stable node ids, so
the site can be re-imported and the changes reapplied. For sites that must keep their
framework running, a preview proxy loads the real page into the canvas and the same
patches are published through an edge runtime. Static export remains the default
publish path; source-code commits are a later, opt-in adapter. That is how one editor
can handle vanilla HTML, React, Angular, Vue, WordPress, and everything else without
rewriting the web.
