import type { BlockDefinition } from './types';

export const FOOTER_BLOCKS: BlockDefinition[] = [
  {
    id: 'footer-simple',
    label: 'Simple footer',
    category: 'Footer',
    icon: 'footer',
    html: `
<footer class="footer-simple">
  <div class="footer-simple-inner">
    <a class="footer-simple-brand" href="#">Northwind</a>
    <p class="footer-simple-copy">© 2026 Northwind Studio. All rights reserved.</p>
    <nav class="footer-simple-links" aria-label="Footer">
      <a class="footer-simple-link" href="#">Privacy</a>
      <a class="footer-simple-link" href="#">Terms</a>
      <a class="footer-simple-link" href="#">Contact</a>
    </nav>
  </div>
</footer>`,
    css: `
.footer-simple {
  padding: 28px 24px;
  border-top: 1px solid var(--line);
  background: #ffffff;
}

.footer-simple-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  max-width: 1080px;
  margin: 0 auto;
}

.footer-simple-brand {
  color: var(--ink);
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
  text-decoration: none;
}

.footer-simple-copy {
  order: 3;
  width: 100%;
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.footer-simple-links {
  display: flex;
  gap: 18px;
  flex-wrap: wrap;
}

.footer-simple-link {
  color: var(--muted);
  font-size: 13.5px;
  text-decoration: none;
}

.footer-simple-link:hover {
  color: var(--accent);
}`,
  },
  {
    id: 'footer-columns',
    label: 'Footer columns',
    category: 'Footer',
    icon: 'footerColumns',
    html: `
<footer class="footer-columns">
  <div class="footer-columns-inner">
    <div class="footer-columns-brand">
      <a class="footer-columns-logo" href="#">Northwind</a>
      <p class="footer-columns-copy">Tools for people who care about the page after it ships.</p>
    </div>
    <nav class="footer-columns-group" aria-label="Product">
      <h3 class="footer-columns-heading">Product</h3>
      <a class="footer-columns-link" href="#">Features</a>
      <a class="footer-columns-link" href="#">Pricing</a>
      <a class="footer-columns-link" href="#">Changelog</a>
      <a class="footer-columns-link" href="#">Roadmap</a>
    </nav>
    <nav class="footer-columns-group" aria-label="Resources">
      <h3 class="footer-columns-heading">Resources</h3>
      <a class="footer-columns-link" href="#">Docs</a>
      <a class="footer-columns-link" href="#">Guides</a>
      <a class="footer-columns-link" href="#">API</a>
      <a class="footer-columns-link" href="#">Status</a>
    </nav>
    <nav class="footer-columns-group" aria-label="Company">
      <h3 class="footer-columns-heading">Company</h3>
      <a class="footer-columns-link" href="#">About</a>
      <a class="footer-columns-link" href="#">Blog</a>
      <a class="footer-columns-link" href="#">Careers</a>
      <a class="footer-columns-link" href="#">Contact</a>
    </nav>
  </div>
  <div class="footer-columns-bottom">
    <p class="footer-columns-legal">© 2026 Northwind Studio</p>
    <div class="footer-columns-social">
      <a class="footer-columns-social-link" href="#">X</a>
      <a class="footer-columns-social-link" href="#">GitHub</a>
      <a class="footer-columns-social-link" href="#">LinkedIn</a>
    </div>
  </div>
</footer>`,
    css: `
.footer-columns {
  padding: 48px 24px 28px;
  border-top: 1px solid var(--line);
  background: #ffffff;
}

.footer-columns-inner {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) repeat(3, minmax(0, 1fr));
  gap: 32px;
  max-width: 1080px;
  margin: 0 auto;
}

.footer-columns-logo {
  display: inline-block;
  margin-bottom: 10px;
  color: var(--ink);
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
  text-decoration: none;
}

.footer-columns-copy {
  margin: 0;
  max-width: 260px;
  color: var(--muted);
  font-size: 14px;
}

.footer-columns-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.footer-columns-heading {
  margin: 0 0 4px;
  color: var(--ink);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.footer-columns-link {
  color: var(--muted);
  font-size: 14px;
  text-decoration: none;
}

.footer-columns-link:hover {
  color: var(--accent);
}

.footer-columns-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  max-width: 1080px;
  margin: 36px auto 0;
  padding-top: 20px;
  border-top: 1px solid var(--line);
}

.footer-columns-legal {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.footer-columns-social {
  display: flex;
  gap: 16px;
}

.footer-columns-social-link {
  color: var(--muted);
  font-size: 13px;
  text-decoration: none;
}

.footer-columns-social-link:hover {
  color: var(--accent);
}

@media (max-width: 680px) {
  .footer-columns {
    padding: 40px 20px 24px;
  }

  .footer-columns-inner {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .footer-columns-brand {
    grid-column: 1 / -1;
  }
}`,
  },
  {
    id: 'footer-newsletter',
    label: 'Newsletter footer',
    category: 'Footer',
    icon: 'footerNewsletter',
    html: `
<footer class="footer-newsletter">
  <div class="footer-newsletter-inner">
    <div class="footer-newsletter-copy">
      <a class="footer-newsletter-brand" href="#">Northwind</a>
      <p class="footer-newsletter-text">A short note when there is something worth sharing.</p>
    </div>
    <form class="footer-newsletter-form" action="#" method="post">
      <label class="footer-newsletter-field">
        <span class="footer-newsletter-label">Email address</span>
        <input class="field-input" type="email" name="email" placeholder="you@example.com" autocomplete="email" required>
      </label>
      <button class="btn" type="submit">Subscribe</button>
    </form>
  </div>
  <div class="footer-newsletter-bottom">
    <p class="footer-newsletter-legal">© 2026 Northwind Studio</p>
    <div class="footer-newsletter-links">
      <a class="footer-newsletter-link" href="#">Privacy</a>
      <a class="footer-newsletter-link" href="#">Terms</a>
    </div>
  </div>
</footer>`,
    css: `
.footer-newsletter {
  padding: 40px 24px 24px;
  border-top: 1px solid var(--line);
  background: var(--surface);
}

.footer-newsletter-inner {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
  max-width: 1080px;
  margin: 0 auto;
}

.footer-newsletter-brand {
  display: inline-block;
  margin-bottom: 6px;
  color: var(--ink);
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
  text-decoration: none;
}

.footer-newsletter-text {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.footer-newsletter-form {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  flex: 1 1 360px;
  max-width: 460px;
}

.footer-newsletter-field {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.footer-newsletter-label {
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 600;
}

.footer-newsletter-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  max-width: 1080px;
  margin: 28px auto 0;
  padding-top: 18px;
  border-top: 1px solid var(--line);
}

.footer-newsletter-legal {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.footer-newsletter-links {
  display: flex;
  gap: 16px;
}

.footer-newsletter-link {
  color: var(--muted);
  font-size: 13px;
  text-decoration: none;
}

.footer-newsletter-link:hover {
  color: var(--accent);
}

@media (max-width: 680px) {
  .footer-newsletter {
    padding: 32px 20px 20px;
  }

  .footer-newsletter-form {
    flex-direction: column;
    align-items: stretch;
  }
}`,
  },
  {
    id: 'footer-minimal',
    label: 'Minimal footer',
    category: 'Footer',
    icon: 'footerNewsletter',
    html: `
<footer class="footer-minimal">
  <div class="footer-minimal-inner">
    <p class="footer-minimal-copy">© 2026 Northwind Studio</p>
    <div class="footer-minimal-links">
      <a class="footer-minimal-link" href="#">Email</a>
      <a class="footer-minimal-link" href="#">GitHub</a>
      <a class="footer-minimal-link" href="#">RSS</a>
    </div>
  </div>
</footer>`,
    css: `
.footer-minimal {
  padding: 24px;
  border-top: 1px solid var(--line);
  background: #ffffff;
}

.footer-minimal-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  max-width: 1080px;
  margin: 0 auto;
}

.footer-minimal-copy {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.footer-minimal-links {
  display: flex;
  gap: 16px;
}

.footer-minimal-link {
  color: var(--muted);
  font-size: 13px;
  text-decoration: none;
}

.footer-minimal-link:hover {
  color: var(--accent);
}`,
  },
];
