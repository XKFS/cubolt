/**
 * Publish adapters: the single source of truth for what each publish target
 * needs and how the UI should render it.
 *
 * This package is framework-free and has no Node or DOM dependencies. The
 * desktop main process implements the network calls; the renderer uses the
 * same catalog to render only the fields a target actually needs.
 */

export type PublishAdapterId =
  | 'github-pr'
  | 'netlify'
  | 'vercel'
  | 'cloudflare-pages'
  | 'http';

export type PublishFieldType = 'text' | 'password' | 'url' | 'select' | 'textarea';

export interface PublishFieldOption {
  value: string;
  label: string;
}

/** External documentation or dashboard link shown beside a field. */
export interface PublishHelpLink {
  /** Short action label, for example "Create a token". */
  label: string;
  /** Absolute URL opened in the user's browser. */
  href: string;
}

export interface PublishField {
  /** Stable key used in `values`. */
  key: string;
  label: string;
  type: PublishFieldType;
  placeholder?: string;
  help?: string;
  /** Clickable links that help the user find this value. */
  helpLinks?: PublishHelpLink[];
  required?: boolean;
  /** Render the field across both columns. */
  wide?: boolean;
  /** Pre-filled value for a new profile. */
  defaultValue?: string;
  options?: PublishFieldOption[];
  /** Only show this field when another field has one of these values. */
  showWhen?: { key: string; equals: string[] };
}

export interface PublishAdapterDefinition {
  id: PublishAdapterId;
  label: string;
  /** Short label for tabs/chips. */
  shortLabel: string;
  description: string;
  /** Verb shown on the primary button. */
  action: string;
  /** True when the adapter deploys directly, without a review branch. */
  direct: boolean;
  /** Label for the result link, for example "Preview" or "Deploy". */
  resultLabel: string;
  tokenLabel: string;
  tokenHelp: string;
  /** Clickable links for creating or finding the token. */
  tokenHelpLinks?: PublishHelpLink[];
  tokenRequired: boolean;
  fields: PublishField[];
}

export const PUBLISH_ADAPTERS: PublishAdapterDefinition[] = [
  {
    id: 'github-pr',
    label: 'GitHub pull request',
    shortLabel: 'GitHub PR',
    description:
      'Commit the snapshot to a branch and open a pull request. The host Deploy Preview becomes the preview, and merging is left to you.',
    action: 'Publish to Git',
    direct: false,
    resultLabel: 'Deploy Preview',
    tokenLabel: 'GitHub token',
    tokenHelp:
      'A fine-grained token with repository contents and pull requests read/write. Stored encrypted in the desktop app.',
    tokenHelpLinks: [
      {
        label: 'Create a fine-grained token',
        href: 'https://github.com/settings/personal-access-tokens/new',
      },
      {
        label: 'Token guide',
        href: 'https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens',
      },
    ],
    tokenRequired: true,
    fields: [
      {
        key: 'repo',
        label: 'Repository',
        type: 'text',
        placeholder: 'owner/name',
        required: true,
        wide: true,
        helpLinks: [{ label: 'Create a repository', href: 'https://github.com/new' }],
      },
      {
        key: 'baseBranch',
        label: 'Base branch',
        type: 'text',
        defaultValue: 'main',
        required: true,
      },
      {
        key: 'branch',
        label: 'Publish branch',
        type: 'text',
        placeholder: 'cubolt/publish-<timestamp>',
        help: 'Leave blank to generate a branch name.',
      },
      {
        key: 'branchPrefix',
        label: 'Branch prefix',
        type: 'text',
        defaultValue: 'cubolt/publish',
      },
      {
        key: 'publishPath',
        label: 'File path in repo',
        type: 'text',
        defaultValue: 'public/cubolt/index.html',
        required: true,
        wide: true,
        help: 'Where the snapshot is written. For Vite, Next or Astro, public/ is copied into the build output.',
      },
      {
        key: 'previewPath',
        label: 'Preview path on site',
        type: 'text',
        defaultValue: '/cubolt/',
        help: 'The URL path the host serves that file at.',
      },
      {
        key: 'siteUrl',
        label: 'Production site URL',
        type: 'url',
        placeholder: 'https://your-site.netlify.app/',
        wide: true,
        help: 'Used to derive the Netlify Deploy Preview link. Other hosts use the same origin.',
        helpLinks: [{ label: 'Find your Netlify site URL', href: 'https://app.netlify.com/' }],
      },
    ],
  },
  {
    id: 'netlify',
    label: 'Netlify deploy',
    shortLabel: 'Netlify',
    description:
      'Create a Netlify deploy directly from the exported page. No repository or build step is needed.',
    action: 'Deploy to Netlify',
    direct: true,
    resultLabel: 'Deploy',
    tokenLabel: 'Netlify personal access token',
    tokenHelp:
      'A personal access token lets Cubolt create deploys for your site. Stored encrypted in the desktop app.',
    tokenHelpLinks: [
      {
        label: 'Create a Netlify token',
        href: 'https://app.netlify.com/user/applications#personal-access-tokens',
      },
      { label: 'Netlify API guide', href: 'https://docs.netlify.com/api/get-started/' },
    ],
    tokenRequired: true,
    fields: [
      {
        key: 'siteId',
        label: 'Site ID or domain',
        type: 'text',
        placeholder: '1234abcd-… or my-site.netlify.app',
        required: true,
        wide: true,
        help: 'Project configuration → General → Project information → Project ID. A site domain also works.',
        helpLinks: [{ label: 'Open your Netlify sites', href: 'https://app.netlify.com/' }],
      },
      {
        key: 'deployPath',
        label: 'Publish path on site',
        type: 'text',
        defaultValue: '/',
        required: true,
        help: 'Use / for the homepage or /cubolt/ for a subpath.',
      },
      {
        key: 'mode',
        label: 'Deploy mode',
        type: 'select',
        defaultValue: 'preview',
        options: [
          { value: 'preview', label: 'Preview (draft deploy)' },
          { value: 'production', label: 'Production (replace live deploy)' },
        ],
        help: 'A preview deploy does not change the live site. Production replaces the current deploy with this page.',
      },
    ],
  },
  {
    id: 'vercel',
    label: 'Vercel deploy',
    shortLabel: 'Vercel',
    description:
      'Create a Vercel deployment directly from the exported page. No repository or build step is needed.',
    action: 'Deploy to Vercel',
    direct: true,
    resultLabel: 'Deployment',
    tokenLabel: 'Vercel access token',
    tokenHelp:
      'An access token scoped to the team that owns the project. Stored encrypted in the desktop app.',
    tokenHelpLinks: [
      { label: 'Create a Vercel token', href: 'https://vercel.com/account/tokens' },
    ],
    tokenRequired: true,
    fields: [
      {
        key: 'project',
        label: 'Project name',
        type: 'text',
        placeholder: 'my-site',
        required: true,
        help: 'A new project is created if it does not exist.',
        helpLinks: [{ label: 'Open Vercel projects', href: 'https://vercel.com/dashboard' }],
      },
      {
        key: 'deployPath',
        label: 'Publish path on site',
        type: 'text',
        defaultValue: '/',
        required: true,
        help: 'Use / for the homepage or /cubolt/ for a subpath.',
      },
      {
        key: 'mode',
        label: 'Deploy mode',
        type: 'select',
        defaultValue: 'preview',
        options: [
          { value: 'preview', label: 'Preview' },
          { value: 'production', label: 'Production' },
        ],
        help: 'Production assigns the project domains. Preview gets a unique deployment URL.',
      },
      {
        key: 'teamId',
        label: 'Team ID (optional)',
        type: 'text',
        placeholder: 'team_…',
        wide: true,
      },
    ],
  },
  {
    id: 'cloudflare-pages',
    label: 'Cloudflare Pages deploy',
    shortLabel: 'Cloudflare',
    description:
      'Create a Cloudflare Pages deployment directly from the exported page. No repository or build step is needed.',
    action: 'Deploy to Cloudflare',
    direct: true,
    resultLabel: 'Deployment',
    tokenLabel: 'Cloudflare API token',
    tokenHelp:
      'An API token with Cloudflare Pages edit permission. Stored encrypted in the desktop app.',
    tokenHelpLinks: [
      { label: 'Create a Cloudflare token', href: 'https://dash.cloudflare.com/profile/api-tokens' },
      {
        label: 'Pages token guide',
        href: 'https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/#generate-an-api-token',
      },
    ],
    tokenRequired: true,
    fields: [
      {
        key: 'accountId',
        label: 'Account ID',
        type: 'text',
        placeholder: '023e105f4ecef8ad9ca31a8372d0c353',
        required: true,
        wide: true,
        help: 'The 32-character account ID shown in the Cloudflare dashboard API section.',
        helpLinks: [
          {
            label: 'Find your account ID',
            href: 'https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/#get-project-account-id',
          },
        ],
      },
      {
        key: 'project',
        label: 'Pages project',
        type: 'text',
        placeholder: 'my-site',
        required: true,
        help: 'A new Pages project is created if it does not exist. Use lowercase letters, digits and hyphens.',
        helpLinks: [
          {
            label: 'Open Workers & Pages',
            href: 'https://dash.cloudflare.com/?to=/:account/workers-and-pages',
          },
        ],
      },
      {
        key: 'deployPath',
        label: 'Publish path on site',
        type: 'text',
        defaultValue: '/',
        required: true,
        help: 'Use / for the homepage or /cubolt/ for a subpath.',
      },
      {
        key: 'mode',
        label: 'Deploy mode',
        type: 'select',
        defaultValue: 'preview',
        options: [
          { value: 'preview', label: 'Preview' },
          { value: 'production', label: 'Production' },
        ],
        help: 'Preview gets a unique deployment URL. Production replaces the live site for the project.',
      },
    ],
  },
  {
    id: 'http',
    label: 'Custom HTTP endpoint',
    shortLabel: 'HTTP',
    description:
      'POST or PUT the exported page to any server, webhook or CMS endpoint. This is the escape hatch for hosts without a first-class adapter.',
    action: 'Send to endpoint',
    direct: true,
    resultLabel: 'Endpoint',
    tokenLabel: 'Endpoint token (optional)',
    tokenHelp:
      'Sent in the header you choose. Leave blank for a public endpoint.',
    tokenRequired: false,
    fields: [
      {
        key: 'endpoint',
        label: 'Endpoint URL',
        type: 'url',
        placeholder: 'https://api.example.com/publish',
        required: true,
        wide: true,
      },
      {
        key: 'method',
        label: 'Method',
        type: 'select',
        defaultValue: 'POST',
        options: [
          { value: 'POST', label: 'POST' },
          { value: 'PUT', label: 'PUT' },
        ],
      },
      {
        key: 'format',
        label: 'Body format',
        type: 'select',
        defaultValue: 'html',
        options: [
          { value: 'html', label: 'Raw HTML' },
          { value: 'json', label: 'JSON { html, title }' },
        ],
      },
      {
        key: 'tokenHeader',
        label: 'Token header',
        type: 'text',
        defaultValue: 'Authorization',
        help: 'Only used when a token is set.',
      },
      {
        key: 'tokenPrefix',
        label: 'Token prefix',
        type: 'text',
        defaultValue: 'Bearer',
        help: 'Leave empty to send the token as-is.',
      },
      {
        key: 'headers',
        label: 'Extra headers (JSON)',
        type: 'textarea',
        placeholder: '{"X-Site": "example"}',
        wide: true,
      },
      {
        key: 'responseUrlField',
        label: 'Response URL field',
        type: 'text',
        defaultValue: 'url',
        help: 'Dot path to a URL in the JSON response, for example data.previewUrl.',
      },
    ],
  },
];

export function isPublishAdapterId(value: unknown): value is PublishAdapterId {
  return (
    value === 'github-pr' ||
    value === 'netlify' ||
    value === 'vercel' ||
    value === 'cloudflare-pages' ||
    value === 'http'
  );
}

export function getPublishAdapter(id: string): PublishAdapterDefinition | undefined {
  return PUBLISH_ADAPTERS.find((adapter) => adapter.id === id);
}

/** Only the fields this adapter knows about, as strings. */
export function sanitizePublishValues(
  adapterId: PublishAdapterId,
  values: Record<string, unknown> | undefined,
): Record<string, string> {
  const adapter = getPublishAdapter(adapterId);
  if (!adapter || !values) return {};

  const clean: Record<string, string> = {};
  for (const field of adapter.fields) {
    const value = values[field.key];
    if (typeof value === 'string') clean[field.key] = value.trim();
  }
  return clean;
}

export function defaultPublishValues(adapterId: PublishAdapterId): Record<string, string> {
  const adapter = getPublishAdapter(adapterId);
  if (!adapter) return {};
  const values: Record<string, string> = {};
  for (const field of adapter.fields) {
    if (field.defaultValue !== undefined) values[field.key] = field.defaultValue;
  }
  return values;
}

/** Merge saved values with defaults without dropping saved data. */
export function mergePublishValues(
  adapterId: PublishAdapterId,
  saved: Record<string, string> | undefined,
): Record<string, string> {
  return { ...defaultPublishValues(adapterId), ...(saved ?? {}) };
}

/** Fields that should be shown given the current values. */
export function visiblePublishFields(
  adapter: PublishAdapterDefinition,
  values: Record<string, string>,
): PublishField[] {
  return adapter.fields.filter((field) => {
    if (!field.showWhen) return true;
    const current = values[field.showWhen.key];
    return field.showWhen.equals.includes(current ?? '');
  });
}

/** Required-field errors, before any network call is attempted. */
export function validatePublishValues(
  adapterId: PublishAdapterId,
  values: Record<string, string>,
): string[] {
  const adapter = getPublishAdapter(adapterId);
  if (!adapter) return ['Choose a publish target.'];

  const errors: string[] = [];
  for (const field of adapter.fields) {
    if (!field.required) continue;
    if (!values[field.key]?.trim()) errors.push(`${field.label} is required.`);
  }

  const url = values.endpoint || values.siteUrl;
  if (url && !/^https?:\/\//i.test(url)) {
    errors.push('URLs must start with http:// or https://.');
  }

  if (values.headers?.trim()) {
    try {
      const parsed: unknown = JSON.parse(values.headers);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        errors.push('Extra headers must be a JSON object.');
      }
    } catch {
      errors.push('Extra headers must be valid JSON.');
    }
  }

  if (adapterId === 'cloudflare-pages') {
    const accountId = values.accountId?.trim();
    if (accountId && !/^[a-f0-9]{32}$/i.test(accountId)) {
      errors.push('Cloudflare account ID must be 32 hexadecimal characters.');
    }
    const project = values.project?.trim();
    if (project && !/^[a-z0-9][a-z0-9-]*$/.test(project)) {
      errors.push('Cloudflare project names use lowercase letters, digits and hyphens.');
    }
  }

  return errors;
}

/* ------------------------------------------------------------------ */
/* Result and config contracts                                         */
/* ------------------------------------------------------------------ */

export interface PublishResultLink {
  label: string;
  href: string;
}

/** One file in a multi-page publish. */
export interface PublishFile {
  /** Bundle-relative path, for example `index.html` or `about/index.html`. */
  path: string;
  content: string;
}

export interface PublishResult {
  adapter: PublishAdapterId;
  /** Primary URL: the preview, deploy or endpoint. */
  url: string;
  /** Human label for `url`, for example "Deploy Preview". */
  label: string;
  /** One-line summary for the dialog. */
  message: string;
  links: PublishResultLink[];
  /** Adapter-specific details (repo, branch, deploy id, status). */
  meta: Record<string, string | number>;
}

export interface PublishRequest {
  adapter: PublishAdapterId;
  /** Full exported HTML document for a single-page publish. */
  html?: string;
  /** Files for a multi-page publish. Takes precedence over `html`. */
  files?: PublishFile[];
  /** Page or site title, used for commits, deploys and PR titles. */
  title?: string;
  /** Adapter field values. Saved values are merged in the main process. */
  values?: Record<string, string>;
}

export interface PublishAdapterState {
  values: Record<string, string>;
  hasToken: boolean;
  tokenPersisted: boolean;
}

export interface PublishConfigView {
  adapter: PublishAdapterId;
  adapters: Record<string, PublishAdapterState>;
  encryptionAvailable: boolean;
}

export interface PublishConfigInput {
  adapter?: PublishAdapterId;
  values?: Record<string, string>;
  /** Applies to the selected adapter. Empty string clears the stored token. */
  token?: string;
}

/* ------------------------------------------------------------------ */
/* Pure path helpers (shared by adapters and tests)                    */
/* ------------------------------------------------------------------ */

export function normalizeBranch(value: string): string {
  const branch = value.trim().replace(/\s+/g, '-');
  if (!branch || branch.includes('..') || /^[-/]|[-/]$/.test(branch)) {
    throw new Error('Enter a valid branch name, for example cubolt/publish.');
  }
  return branch;
}

export function defaultBranchName(prefix: string, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..+$/, '');
  const clean = prefix.replace(/^\/+|\/+$/g, '') || 'cubolt/publish';
  return `${clean}-${stamp}`;
}

export function normalizePublishPath(value: string): string {
  const clean = value.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!clean || clean.split('/').some((part) => part === '..' || part === '.')) {
    throw new Error('The publish path must be a file inside the repository.');
  }
  if (!/\.html?$/i.test(clean)) {
    throw new Error('The publish path must end in .html or .htm.');
  }
  return clean;
}

export function normalizePreviewPath(value: string): string {
  const clean = value.trim() || '/';
  return clean.startsWith('/') ? clean : `/${clean}`;
}

/**
 * Turn a URL path into a deploy file path and the public URL path.
 *
 *   "/"          -> { filePath: "/index.html",         urlPath: "/" }
 *   "/cubolt/"   -> { filePath: "/cubolt/index.html",  urlPath: "/cubolt/" }
 *   "/about.html"-> { filePath: "/about.html",         urlPath: "/about.html" }
 */
export function deployPathToFile(value: string): { filePath: string; urlPath: string } {
  const raw = (value.trim() || '/').replace(/\\/g, '/');
  const withoutQuery = raw.split(/[?#]/, 1)[0] || '/';
  const clean = `/${withoutQuery}`.replace(/\/{2,}/g, '/');
  const parts = clean.split('/').filter(Boolean);

  if (parts.some((part) => part === '..' || part === '.')) {
    throw new Error('The publish path must not contain . or .. segments.');
  }

  if (clean.endsWith('/')) {
    return { filePath: `${clean}index.html`, urlPath: clean };
  }

  const last = parts[parts.length - 1] ?? '';
  if (last.includes('.')) {
    return { filePath: clean, urlPath: clean };
  }

  return { filePath: `${clean}/index.html`, urlPath: `${clean}/` };
}

/** Combine a site origin (and any base path) with a deploy URL path. */
export function joinSiteUrl(siteUrl: string, urlPath: string): string {
  try {
    const url = new URL(siteUrl);
    const basePath = url.pathname.replace(/\/+$/, '');
    const suffix = urlPath.startsWith('/') ? urlPath : `/${urlPath}`;
    return `${url.origin}${basePath}${suffix}`;
  } catch {
    return '';
  }
}

/** Derive the Netlify Deploy Preview URL for a pull request. */
export function derivePreviewUrl(
  siteUrl: string,
  previewPath: string,
  pullNumber: number,
): string {
  if (!siteUrl) return '';

  try {
    const url = new URL(siteUrl);
    const netlify = /^([^.]+)\.netlify\.app$/i.exec(url.hostname);
    const origin = netlify
      ? `https://deploy-preview-${pullNumber}--${netlify[1]}.netlify.app`
      : url.origin;
    const suffix = previewPath === '/' ? '/' : `${previewPath.replace(/\/+$/, '')}/`;
    return `${origin}${suffix}`;
  } catch {
    return '';
  }
}

/** Read a dot path from a JSON value, for HTTP adapter responses. */
export function readPath(value: unknown, path: string): unknown {
  if (!path) return undefined;
  let current: unknown = value;
  for (const part of path.split('.')) {
    if (!current || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}
