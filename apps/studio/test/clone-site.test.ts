import { describe, expect, it } from 'vitest';
import { absolutizeCss, cloneSite, rewriteSrcset } from '../src/home/clone-site';
import type { RemoteFetcher, RemoteFetcherResult } from '../src/home/clone-site';

const PAGE = `<!DOCTYPE html>
<html lang="en">
  <head>
    <title>Acme — Tools for teams</title>
    <base href="https://acme.example/docs/">
    <link rel="stylesheet" href="/css/site.css">
    <link rel="stylesheet" href="missing.css">
    <style>.hero { background: url("img/bg.png"); }</style>
    <script>window.secret = true;</script>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'">
  </head>
  <body>
    <img src="images/hero.png" srcset="images/hero.png 1x, images/hero@2x.png 2x" onclick="steal()">
    <iframe src="https://ads.example/widget"></iframe>
    <a href="/pricing">Pricing</a>
    <a href="javascript:alert(1)">Bad link</a>
    <a href="#top">Top</a>
    <form action="/submit" method="post"><input name="email"></form>
    <script>alert('nope')</script>
  </body>
</html>`;

function makeFetcher(): { fetcher: RemoteFetcher; requested: string[] } {
  const requested: string[] = [];
  const fetcher: RemoteFetcher = async (url): Promise<RemoteFetcherResult> => {
    requested.push(url);
    if (url.endsWith('/css/site.css')) {
      return {
        finalUrl: url,
        contentType: 'text/css',
        content: '.hero { background: url("../img/hero.jpg"); } @import "theme.css";',
        truncated: false,
      };
    }
    if (url.endsWith('missing.css')) {
      throw new Error('HTTP 404');
    }
    return {
      finalUrl: 'https://acme.example/docs/',
      contentType: 'text/html; charset=utf-8',
      content: PAGE,
      truncated: false,
    };
  };
  return { fetcher, requested };
}

describe('cloneSite', () => {
  it('inlines styles, resolves URLs and strips active content', async () => {
    const { fetcher, requested } = makeFetcher();
    const site = await cloneSite('https://acme.example', fetcher);

    expect(site.title).toBe('Acme — Tools for teams');
    expect(site.name).toBe('Acme — Tools for teams');
    expect(requested).toContain('https://acme.example/css/site.css');

    // Inline and fetched CSS both make it into the returned stylesheet.
    expect(site.css).toContain('.hero { background: url("https://acme.example/docs/img/bg.png"); }');
    expect(site.css).toContain('url("https://acme.example/img/hero.jpg")');
    expect(site.css).toContain('@import "https://acme.example/css/theme.css"');

    // Asset references are absolutised against the document base.
    expect(site.html).toContain('src="https://acme.example/docs/images/hero.png"');
    expect(site.html).toContain('https://acme.example/docs/images/hero@2x.png 2x');
    expect(site.html).toContain('href="https://acme.example/pricing"');
    expect(site.html).toContain('href="#top"');

    // Nothing executable survives, and the failed stylesheet stays linked.
    expect(site.html).not.toContain('<script');
    expect(site.html).not.toContain('onclick');
    expect(site.html).not.toContain('action=');
    expect(site.html).not.toContain('<iframe');
    expect(site.html).not.toContain('javascript:');
    expect(site.html).not.toContain('Content-Security-Policy');
    expect(site.html).toContain('https://acme.example/docs/missing.css');
    expect(site.failedStylesheets).toEqual(['https://acme.example/docs/missing.css']);
    expect(site.warnings.join(' ')).toMatch(/missing\.css/);
  });

  it('rejects non-page responses', async () => {
    const fetcher: RemoteFetcher = async () => ({
      finalUrl: 'https://acme.example/logo.png',
      contentType: 'image/png',
      content: 'not html',
      truncated: false,
    });

    await expect(cloneSite('https://acme.example/logo.png', fetcher)).rejects.toThrow(/not a web page/i);
  });
});

describe('URL helpers', () => {
  it('rewrites srcset candidates', () => {
    expect(
      rewriteSrcset('a.png 1x, /b.png 2x, https://cdn.example/c.png 3x', 'https://site.example/x/'),
    ).toBe(
      'https://site.example/x/a.png 1x, https://site.example/b.png 2x, https://cdn.example/c.png 3x',
    );
  });

  it('leaves data and fragment URLs alone', () => {
    expect(absolutizeCss('a{background:url(#paint)} b{background:url(data:image/png;base64,AA)}', 'https://x/')).toBe(
      'a{background:url(#paint)} b{background:url(data:image/png;base64,AA)}',
    );
  });
});
