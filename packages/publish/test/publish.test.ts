import { describe, expect, it } from 'vitest';
import {
  PUBLISH_ADAPTERS,
  defaultBranchName,
  defaultPublishValues,
  deployPathToFile,
  derivePreviewUrl,
  getPublishAdapter,
  isPublishAdapterId,
  joinSiteUrl,
  mergePublishValues,
  normalizeBranch,
  normalizePublishPath,
  readPath,
  sanitizePublishValues,
  validatePublishValues,
  visiblePublishFields,
} from '../src/index';
import type { PublishHelpLink } from '../src/index';

describe('publish adapter catalog', () => {
  it('has unique, resolvable ids', () => {
    const ids = PUBLISH_ADAPTERS.map((adapter) => adapter.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(isPublishAdapterId(id)).toBe(true);
      expect(getPublishAdapter(id)?.id).toBe(id);
    }
    expect(isPublishAdapterId('ftp')).toBe(false);
  });

  it('only requires fields the target really needs', () => {
    const github = getPublishAdapter('github-pr')!;
    const netlify = getPublishAdapter('netlify')!;
    const cloudflare = getPublishAdapter('cloudflare-pages')!;
    const http = getPublishAdapter('http')!;

    expect(github.fields.find((field) => field.key === 'repo')?.required).toBe(true);
    expect(netlify.fields.find((field) => field.key === 'siteId')?.required).toBe(true);
    expect(cloudflare.fields.find((field) => field.key === 'accountId')?.required).toBe(true);
    expect(cloudflare.fields.find((field) => field.key === 'project')?.required).toBe(true);
    expect(http.tokenRequired).toBe(false);
    expect(github.tokenRequired).toBe(true);
    expect(cloudflare.tokenRequired).toBe(true);
  });

  it('fills defaults and sanitizes unknown keys', () => {
    expect(defaultPublishValues('github-pr').baseBranch).toBe('main');
    expect(defaultPublishValues('netlify').mode).toBe('preview');
    expect(defaultPublishValues('cloudflare-pages').mode).toBe('preview');
    expect(defaultPublishValues('cloudflare-pages').deployPath).toBe('/');

    const clean = sanitizePublishValues('netlify', {
      siteId: '  my-site  ',
      unknown: 'ignored',
      mode: 'production',
    });
    expect(clean).toEqual({ siteId: 'my-site', mode: 'production' });

    expect(mergePublishValues('netlify', { siteId: 'x' }).deployPath).toBe('/');
  });

  it('hides conditional fields that do not apply', () => {
    const adapter = getPublishAdapter('http')!;
    expect(visiblePublishFields(adapter, { format: 'html' })).toContainEqual(
      expect.objectContaining({ key: 'endpoint' }),
    );
    expect(visiblePublishFields(adapter, { format: 'json' })).toContainEqual(
      expect.objectContaining({ key: 'format' }),
    );
  });

  it('links to the pages that hold every required provider value', () => {
    const linksFor = (links: PublishHelpLink[] | undefined) => links ?? [];

    for (const adapter of PUBLISH_ADAPTERS) {
      if (adapter.tokenRequired) {
        expect(adapter.tokenHelpLinks?.length ?? 0).toBeGreaterThan(0);
      }

      const links = [
        ...linksFor(adapter.tokenHelpLinks),
        ...adapter.fields.flatMap((field) => linksFor(field.helpLinks)),
      ];
      for (const link of links) {
        expect(link.label.trim()).not.toBe('');
        expect(link.href).toMatch(/^https:\/\//);
      }
    }

    expect(getPublishAdapter('github-pr')?.tokenHelpLinks?.[0].href).toContain(
      'github.com/settings/personal-access-tokens',
    );
    expect(getPublishAdapter('netlify')?.tokenHelpLinks?.[0].href).toContain(
      'app.netlify.com/user/applications',
    );
    expect(getPublishAdapter('vercel')?.tokenHelpLinks?.[0].href).toBe(
      'https://vercel.com/account/tokens',
    );
    expect(getPublishAdapter('cloudflare-pages')?.tokenHelpLinks?.[0].href).toBe(
      'https://dash.cloudflare.com/profile/api-tokens',
    );
    expect(
      getPublishAdapter('cloudflare-pages')?.fields.find(
        (field) => field.key === 'accountId',
      )?.helpLinks?.[0].href,
    ).toContain('cloudflare.com');
  });

  it('reports missing required fields and malformed JSON', () => {
    expect(validatePublishValues('github-pr', {})).toEqual(
      expect.arrayContaining([expect.stringContaining('Repository')]),
    );

    expect(
      validatePublishValues('http', {
        endpoint: 'https://example.com/publish',
        headers: '{not json}',
      }),
    ).toContainEqual('Extra headers must be valid JSON.');

    expect(
      validatePublishValues('http', {
        endpoint: 'example.com/publish',
      }),
    ).toContainEqual('URLs must start with http:// or https://.');

    expect(
      validatePublishValues('cloudflare-pages', {
        accountId: 'not-an-account-id',
        project: 'My Site',
      }),
    ).toEqual(
      expect.arrayContaining([
        'Cloudflare account ID must be 32 hexadecimal characters.',
        'Cloudflare project names use lowercase letters, digits and hyphens.',
      ]),
    );
    expect(
      validatePublishValues('cloudflare-pages', {
        accountId: '023e105f4ecef8ad9ca31a8372d0c353',
        project: 'my-site',
        deployPath: '/',
      }),
    ).toEqual([]);
  });
});

describe('publish path helpers', () => {
  it('normalizes Git file paths', () => {
    expect(normalizePublishPath('public/cubolt/index.html')).toBe('public/cubolt/index.html');
    expect(normalizePublishPath('/index.html')).toBe('index.html');
    expect(() => normalizePublishPath('../index.html')).toThrow();
    expect(() => normalizePublishPath('index.css')).toThrow();
  });

  it('turns URL paths into deploy files', () => {
    expect(deployPathToFile('/')).toEqual({ filePath: '/index.html', urlPath: '/' });
    expect(deployPathToFile('/cubolt/')).toEqual({
      filePath: '/cubolt/index.html',
      urlPath: '/cubolt/',
    });
    expect(deployPathToFile('cubolt')).toEqual({
      filePath: '/cubolt/index.html',
      urlPath: '/cubolt/',
    });
    expect(deployPathToFile('/about.html')).toEqual({
      filePath: '/about.html',
      urlPath: '/about.html',
    });
    expect(() => deployPathToFile('/../secret/')).toThrow();
  });

  it('normalizes branch names and generates a timestamped one', () => {
    expect(normalizeBranch(' cubolt/publish ')).toBe('cubolt/publish');
    expect(() => normalizeBranch('/bad')).toThrow();
    expect(defaultBranchName('cubolt/publish', new Date('2026-12-08T08:00:49Z'))).toBe(
      'cubolt/publish-20261208T080049',
    );
  });

  it('derives Netlify preview URLs and joins deploy paths', () => {
    expect(
      derivePreviewUrl(
        'https://soft-alfajores-89059e.netlify.app/',
        '/cubolt/',
        4,
      ),
    ).toBe('https://deploy-preview-4--soft-alfajores-89059e.netlify.app/cubolt/');

    expect(joinSiteUrl('https://example.com', '/cubolt/')).toBe(
      'https://example.com/cubolt/',
    );
    expect(joinSiteUrl('https://example.com/base', '/cubolt/')).toBe(
      'https://example.com/base/cubolt/',
    );
    expect(joinSiteUrl('not a url', '/')).toBe('');
  });

  it('reads dot paths from JSON responses', () => {
    const value = { data: { preview: { url: 'https://example.com/preview' } } };
    expect(readPath(value, 'data.preview.url')).toBe('https://example.com/preview');
    expect(readPath(value, 'data.missing.url')).toBeUndefined();
  });
});
