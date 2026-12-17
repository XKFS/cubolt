import type { BlockDefinition } from './types';

export const FORM_BLOCKS: BlockDefinition[] = [
  {
    id: 'form-contact',
    label: 'Contact form',
    category: 'Forms',
    icon: 'form',
    html: `
<section class="contact-form">
  <div class="contact-form-head">
    <h2 class="contact-form-title">Get in touch</h2>
    <p class="contact-form-lead">Tell us what you are building and we will reply within one business day.</p>
  </div>
  <form class="contact-form-body" action="#" method="post">
    <div class="contact-form-row">
      <label class="field">
        <span class="field-label">Name</span>
        <input class="field-input" type="text" name="name" placeholder="Jane Doe" autocomplete="name" required>
      </label>
      <label class="field">
        <span class="field-label">Email</span>
        <input class="field-input" type="email" name="email" placeholder="jane@example.com" autocomplete="email" required>
      </label>
    </div>
    <label class="field">
      <span class="field-label">Message</span>
      <textarea class="field-input field-textarea" name="message" rows="5" placeholder="How can we help?"></textarea>
    </label>
    <div class="contact-form-actions">
      <button class="btn" type="submit">Send message</button>
    </div>
  </form>
</section>`,
    css: `
.contact-form {
  max-width: 720px;
  margin: 0 auto;
  padding: clamp(40px, 6vw, 72px) 24px;
}

.contact-form-head {
  margin-bottom: 26px;
}

.contact-form-title {
  margin: 0 0 8px;
  font-size: clamp(28px, 3.6vw, 38px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.contact-form-lead {
  margin: 0;
  color: var(--muted);
  font-size: 16px;
}

.contact-form-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.contact-form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.contact-form-actions {
  margin-top: 4px;
}

@media (max-width: 680px) {
  .contact-form {
    padding: 40px 20px;
  }

  .contact-form-row {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
  {
    id: 'form-newsletter',
    label: 'Newsletter',
    category: 'Forms',
    icon: 'newsletter',
    html: `
<section class="newsletter">
  <div class="newsletter-inner">
    <div class="newsletter-copy">
      <h2 class="newsletter-title">One useful email a month</h2>
      <p class="newsletter-lead">Notes on design, code, and shipping small things. Unsubscribe any time.</p>
    </div>
    <form class="newsletter-form" action="#" method="post">
      <label class="field newsletter-field">
        <span class="field-label">Email address</span>
        <input class="field-input" type="email" name="email" placeholder="you@example.com" autocomplete="email" required>
      </label>
      <button class="btn newsletter-button" type="submit">Subscribe</button>
    </form>
  </div>
</section>`,
    css: `
.newsletter {
  padding: clamp(40px, 6vw, 72px) 24px;
  background: var(--surface);
}

.newsletter-inner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(24px, 4vw, 48px);
  max-width: 960px;
  margin: 0 auto;
}

.newsletter-title {
  margin: 0 0 10px;
  font-size: clamp(26px, 3.4vw, 36px);
  line-height: 1.14;
  letter-spacing: -0.03em;
}

.newsletter-lead {
  margin: 0;
  color: var(--muted);
  font-size: 16px;
}

.newsletter-form {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}

.newsletter-field {
  flex: 1;
}

.newsletter-button {
  flex: none;
  padding: 12px 20px;
}

@media (max-width: 680px) {
  .newsletter {
    padding: 40px 20px;
  }

  .newsletter-inner {
    grid-template-columns: minmax(0, 1fr);
  }

  .newsletter-form {
    flex-direction: column;
    align-items: stretch;
  }
}`,
  },
  {
    id: 'form-search',
    label: 'Search',
    category: 'Forms',
    icon: 'search',
    html: `
<form class="search-form" action="#" method="get" role="search">
  <label class="search-form-field">
    <span class="search-form-label">Search the site</span>
    <input class="field-input" type="search" name="q" placeholder="Search articles, docs, and pages">
  </label>
  <button class="btn" type="submit">Search</button>
</form>`,
    css: `
.search-form {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  max-width: 640px;
  margin: 0 auto;
  padding: 24px;
}

.search-form-field {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.search-form-label {
  color: var(--ink-soft);
  font-size: 13px;
  font-weight: 600;
}

@media (max-width: 680px) {
  .search-form {
    flex-direction: column;
    align-items: stretch;
    padding: 20px;
  }
}`,
  },
  {
    id: 'form-login',
    label: 'Login',
    category: 'Forms',
    icon: 'login',
    html: `
<section class="login">
  <form class="login-card" action="#" method="post">
    <h2 class="login-title">Welcome back</h2>
    <p class="login-lead">Sign in to continue to your workspace.</p>
    <label class="field">
      <span class="field-label">Email</span>
      <input class="field-input" type="email" name="email" placeholder="you@example.com" autocomplete="email" required>
    </label>
    <label class="field">
      <span class="field-label">Password</span>
      <input class="field-input" type="password" name="password" placeholder="Your password" autocomplete="current-password" required>
    </label>
    <button class="btn login-button" type="submit">Sign in</button>
    <p class="login-help">No account? <a class="login-link" href="#">Create one</a></p>
  </form>
</section>`,
    css: `
.login {
  padding: clamp(40px, 6vw, 72px) 24px;
  background: var(--surface);
}

.login-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  max-width: 400px;
  margin: 0 auto;
  padding: 32px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: #ffffff;
  box-shadow: var(--shadow);
}

.login-title {
  margin: 0;
  font-size: 26px;
  letter-spacing: -0.02em;
}

.login-lead {
  margin: -8px 0 4px;
  color: var(--muted);
  font-size: 15px;
}

.login-button {
  width: 100%;
  margin-top: 4px;
}

.login-help {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
  text-align: center;
}

.login-link {
  color: var(--accent);
  font-weight: 500;
}`,
  },
  {
    id: 'form-inline',
    label: 'Inline form',
    category: 'Forms',
    icon: 'input',
    html: `
<section class="inline-form">
  <div class="inline-form-inner">
    <div class="inline-form-copy">
      <h2 class="inline-form-title">Request an invite</h2>
      <p class="inline-form-lead">A small group gets access each week.</p>
    </div>
    <form class="inline-form-body" action="#" method="post">
      <input class="field-input inline-form-input" type="text" name="name" placeholder="Name" autocomplete="name" aria-label="Name">
      <input class="field-input inline-form-input" type="email" name="email" placeholder="Email address" autocomplete="email" aria-label="Email address" required>
      <button class="btn" type="submit">Request invite</button>
    </form>
  </div>
</section>`,
    css: `
.inline-form {
  padding: clamp(40px, 6vw, 72px) 24px;
  background: #0f172a;
}

.inline-form-inner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  align-items: center;
  gap: clamp(24px, 4vw, 48px);
  max-width: 1080px;
  margin: 0 auto;
}

.inline-form-title {
  margin: 0 0 6px;
  color: #ffffff;
  font-size: clamp(26px, 3.4vw, 34px);
  letter-spacing: -0.03em;
}

.inline-form-lead {
  margin: 0;
  color: #94a3b8;
  font-size: 15px;
}

.inline-form-body {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.inline-form-input {
  flex: 1 1 180px;
  border-color: #334155;
  background: #1e293b;
  color: #f8fafc;
}

.inline-form-input::placeholder {
  color: #94a3b8;
}

@media (max-width: 680px) {
  .inline-form {
    padding: 40px 20px;
  }

  .inline-form-inner {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
  {
    id: 'button',
    label: 'Button',
    category: 'Forms',
    icon: 'button',
    html: `
<div class="button-pair">
  <a class="btn" href="#">Primary action</a>
  <a class="btn btn-ghost" href="#">Secondary</a>
</div>`,
    css: `
.button-pair {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  padding: 20px 24px;
}`,
  },
];
