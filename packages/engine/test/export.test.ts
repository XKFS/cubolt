import { describe, expect, it } from 'vitest';
import grapesjs from 'grapesjs';
import { exportSite } from '../src/index';

const HTML_SOURCE = `
<section class="hero">
  <h1 class="hero-title">Hello &amp; welcome</h1>
  <p class="lead">Body <strong>text</strong></p>
  <img src="a.png" alt="">
  <br>
  <div class="empty"></div>
  <a class="hero-link" href="/x">Go</a>
</section>
<section class="features">
  <div class="card">
    <h2 class="card-title">One</h2>
    <p class="card-text">First card.</p>
  </div>
  <div class="card">
    <h2 class="card-title">Two</h2>
    <p class="card-text">Second card.</p>
  </div>
</section>`;

const CSS_SOURCE = `
.hero { padding: 48px; }
.hero-title { font-size: 40px; color: #ffffff; margin: 0px auto; }
.lead { margin: 0 0 16px; }
.empty {}
a.hero-link { margin: 0px auto; }
.hero-link:hover { color: #ff0000; }
.features { display: flex; gap: 24px; }
.card { padding: 24px; border-radius: 12px 12px 12px 12px; }
.card-title { font-size: 20px; }
.card-text { color: rgb(91, 100, 114); }
@media (max-width: 768px) {
  .features { flex-direction: column; }
  .hero { padding: 16px; }
}
@font-face { font-family: Test; src: url(test.woff2); }
@media (max-width: 768px) { .hero-title { font-size: 28px; } }
`;

const EXPECTED_HTML = `<section class="hero">
  <h1 class="hero-title">Hello &amp; welcome</h1>
  <p class="lead">Body <strong>text</strong></p>
  <img alt="" src="a.png">
  <br>
  <div class="empty"></div>
  <a class="hero-link" href="/x">Go</a>
</section>
<section class="features">
  <div class="card">
    <h2 class="card-title">One</h2>
    <p class="card-text">First card.</p>
  </div>
  <div class="card">
    <h2 class="card-title">Two</h2>
    <p class="card-text">Second card.</p>
  </div>
</section>
`;

const EXPECTED_CSS = `.hero {
  padding: 48px;
}

.hero-title {
  color: #fff;
  font-size: 40px;
  margin: 0 auto;
}

.lead {
  margin: 0 0 16px;
}

a.hero-link {
  margin: 0 auto;
}

.hero-link:hover {
  color: #f00;
}

.features {
  display: flex;
  gap: 24px;
}

.card {
  border-radius: 12px;
  padding: 24px;
}

.card-title {
  font-size: 20px;
}

.card-text {
  color: #5b6472;
}

@font-face {
  font-family: Test;
  src: url("test.woff2");
}

@media (max-width: 768px) {
  .features {
    flex-direction: column;
  }

  .hero {
    padding: 16px;
  }

  .hero-title {
    font-size: 28px;
  }
}
`;

function makeEditor(components = HTML_SOURCE, style = CSS_SOURCE) {
  return grapesjs.init({
    headless: true,
    storageManager: false,
    avoidInlineStyle: true,
    components,
    style,
  });
}

describe('exportSite', () => {
  it('produces the expected clean HTML and CSS', () => {
    const editor = makeEditor();
    const result = exportSite(editor);
    editor.destroy();

    expect(result.html).toBe(EXPECTED_HTML);
    expect(result.css).toBe(EXPECTED_CSS);
  });

  it('is stable across an export -> parse -> export round trip', () => {
    const editor = makeEditor();
    const first = exportSite(editor);

    editor.setComponents(first.html);
    editor.setStyle(first.css);
    const second = exportSite(editor);
    editor.destroy();

    expect(second.html).toBe(first.html);
    expect(second.css).toBe(first.css);
  });

  it('wraps a full document with escaped title and indented styles', () => {
    const editor = makeEditor();
    const result = exportSite(editor, { document: true, title: 'Cubolt <demo>' });
    editor.destroy();

    expect(result.html.startsWith('<!doctype html>\n<html lang="en">\n  <head>')).toBe(true);
    expect(result.html).toContain('<title>Cubolt &lt;demo&gt;</title>');
    expect(result.html).toContain('      .hero {\n        padding: 48px;\n      }');
    expect(result.html).toContain('  <body>\n    <section class="hero">');
    expect(result.html.endsWith('</html>')).toBe(true);
  });

  it('preserves captured head metadata and replaces base and title', () => {
    const editor = makeEditor();
    const headHtml = `
      <meta name="description" content="Alder &amp; Ash">
      <base href="https://source.example/">
      <title>Source title</title>
      <link rel="icon" href="/favicon.ico">
      <script>window.bad = true</script>
    `;
    const result = exportSite(editor, {
      document: true,
      title: 'Published title',
      language: 'fr',
      headHtml,
      baseHref: './',
    });
    editor.destroy();

    expect(result.html).toContain('<html lang="fr">');
    expect(result.html).toContain('<base href="./">');
    expect(result.html).toContain('<meta name="description" content="Alder &amp; Ash">');
    expect(result.html).toContain('<link rel="icon" href="/favicon.ico">');
    expect(result.html).toContain('<title>Published title</title>');
    expect(result.html.match(/<title>/g)).toHaveLength(1);
    expect(result.html).not.toContain('source.example');
    expect(result.html).not.toContain('<script');
  });

  it('links an external stylesheet instead of inlining CSS', () => {
    const editor = makeEditor();
    const result = exportSite(editor, {
      document: true,
      cssMode: 'link',
      stylesheetHref: '../styles.css',
    });
    editor.destroy();

    expect(result.html).toContain('<link rel="stylesheet" href="../styles.css">');
    expect(result.html).not.toContain('<style>');
    expect(result.css).toContain('.hero {');
  });

  it('can omit CSS from a full document while still returning it', () => {
    const editor = makeEditor();
    const result = exportSite(editor, { document: true, cssMode: 'none' });
    editor.destroy();

    expect(result.html).not.toContain('<style>');
    expect(result.html).not.toContain('<link rel="stylesheet"');
    expect(result.css).toContain('.hero {');
  });

  it('drops empty and unused rules when asked, and reports them', () => {
    const editor = makeEditor(
      '<section class="hero"><h1 class="title">Hi</h1></section>',
      `.hero { padding: 8px; }
       .title { color: #000000; }
       .unused { color: red; }
       .ghost {}`,
    );
    const result = exportSite(editor, { keepUnusedCss: false });
    editor.destroy();

    expect(result.css).not.toContain('.unused');
    expect(result.css).not.toContain('.ghost');

    const codes = result.diagnostics.map((item) => item.code);
    expect(codes).toContain('empty-rule');
    expect(codes).toContain('unused-class');
  });

  it('keeps rules and ids that are genuinely referenced', () => {
    const editor = makeEditor(
      '<div id="app"><p>Hi</p></div>',
      '#app { min-height: 100vh; }',
    );
    const result = exportSite(editor);
    editor.destroy();

    expect(result.html).toContain('<div id="app">');
    expect(result.css).toContain('#app {');
    expect(result.diagnostics.some((item) => item.code === 'id-selector')).toBe(true);
  });

  it('preserves whitespace inside pre', () => {
    const editor = makeEditor(
      '<pre class="code">  a\n    b\n</pre>',
      '.code { padding: 8px; }',
    );
    const result = exportSite(editor);
    editor.destroy();

    expect(result.html).toBe('<pre class="code">  a\n    b\n</pre>\n');
  });
});
