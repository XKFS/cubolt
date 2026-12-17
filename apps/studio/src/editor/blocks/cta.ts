import type { BlockDefinition } from './types';

export const CTA_BLOCKS: BlockDefinition[] = [
  {
    id: 'cta-center',
    label: 'CTA banner',
    category: 'Call to action',
    icon: 'cta',
    html: `
<section class="cta-center">
  <div class="cta-center-inner">
    <h2 class="cta-center-title">Ready to build something clean?</h2>
    <p class="cta-center-lead">Start with a blank page or a finished section. Export when it looks right.</p>
    <div class="cta-center-actions">
      <a class="btn cta-center-primary" href="#">Start building</a>
      <a class="btn cta-center-secondary" href="#">Talk to us</a>
    </div>
  </div>
</section>`,
    css: `
.cta-center {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: #0f172a;
}

.cta-center-inner {
  max-width: 720px;
  margin: 0 auto;
  text-align: center;
}

.cta-center-title {
  margin: 0 0 12px;
  color: #ffffff;
  font-size: clamp(30px, 4vw, 44px);
  line-height: 1.1;
  letter-spacing: -0.03em;
}

.cta-center-lead {
  margin: 0 0 28px;
  color: #94a3b8;
  font-size: 17px;
}

.cta-center-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}

.cta-center-primary {
  background: #ffffff;
  color: #0f172a;
}

.cta-center-primary:hover {
  background: #e2e8f0;
}

.cta-center-secondary {
  background: transparent;
  border-color: #334155;
  color: #ffffff;
}

.cta-center-secondary:hover {
  background: #1e293b;
}`,
  },
  {
    id: 'cta-split',
    label: 'Split CTA',
    category: 'Call to action',
    icon: 'ctaSplit',
    html: `
<section class="cta-split">
  <div class="cta-split-inner">
    <div class="cta-split-copy">
      <h2 class="cta-split-title">A page that pays for itself</h2>
      <p class="cta-split-lead">
        Publish a landing page this afternoon, then hand the repository to your
        developer without a cleanup sprint.
      </p>
      <a class="btn" href="#">Get the template</a>
    </div>
    <figure class="cta-split-media">
      <img
        class="cta-split-image"
        src="https://placehold.co/560x420/fef3c7/92400e?text=Launch"
        alt="Launch preview"
        width="560"
        height="420"
      >
    </figure>
  </div>
</section>`,
    css: `
.cta-split {
  padding: clamp(40px, 6vw, 72px) 24px;
  background: #ffffff;
}

.cta-split-inner {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  align-items: center;
  gap: clamp(28px, 4vw, 56px);
  max-width: 1000px;
  margin: 0 auto;
  padding: clamp(28px, 4vw, 48px);
  border: 1px solid var(--line);
  border-radius: 20px;
  background: var(--surface);
}

.cta-split-title {
  margin: 0 0 12px;
  font-size: clamp(28px, 3.6vw, 38px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.cta-split-lead {
  margin: 0 0 24px;
  color: var(--muted);
  font-size: 16px;
}

.cta-split-media {
  margin: 0;
}

.cta-split-image {
  width: 100%;
  border-radius: 12px;
}

@media (max-width: 680px) {
  .cta-split {
    padding: 40px 20px;
  }

  .cta-split-inner {
    grid-template-columns: minmax(0, 1fr);
    padding: 28px 22px;
  }
}`,
  },
  {
    id: 'cta-newsletter',
    label: 'Newsletter CTA',
    category: 'Call to action',
    icon: 'newsletter',
    html: `
<section class="cta-newsletter">
  <div class="cta-newsletter-inner">
    <div class="cta-newsletter-copy">
      <h2 class="cta-newsletter-title">Get the occasional build note</h2>
      <p class="cta-newsletter-lead">Short emails about output quality, tooling, and the things we break.</p>
    </div>
    <form class="cta-newsletter-form" action="#" method="post">
      <label class="cta-newsletter-field">
        <span class="cta-newsletter-label">Email address</span>
        <input class="field-input" type="email" name="email" placeholder="you@example.com" autocomplete="email" required>
      </label>
      <button class="btn cta-newsletter-button" type="submit">Join the list</button>
    </form>
  </div>
</section>`,
    css: `
.cta-newsletter {
  padding: clamp(40px, 6vw, 72px) 24px;
  background: #eff6ff;
}

.cta-newsletter-inner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(24px, 4vw, 48px);
  max-width: 960px;
  margin: 0 auto;
}

.cta-newsletter-title {
  margin: 0 0 8px;
  font-size: clamp(26px, 3.4vw, 36px);
  line-height: 1.14;
  letter-spacing: -0.03em;
}

.cta-newsletter-lead {
  margin: 0;
  color: var(--muted);
  font-size: 16px;
}

.cta-newsletter-form {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}

.cta-newsletter-field {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cta-newsletter-label {
  color: var(--ink-soft);
  font-size: 13px;
  font-weight: 600;
}

.cta-newsletter-button {
  flex: none;
}

@media (max-width: 680px) {
  .cta-newsletter {
    padding: 40px 20px;
  }

  .cta-newsletter-inner {
    grid-template-columns: minmax(0, 1fr);
  }

  .cta-newsletter-form {
    flex-direction: column;
    align-items: stretch;
  }
}`,
  },
  {
    id: 'cta-app',
    label: 'App CTA',
    category: 'Call to action',
    icon: 'app',
    html: `
<section class="cta-app">
  <div class="cta-app-inner">
    <div class="cta-app-copy">
      <h2 class="cta-app-title">Take the editor with you</h2>
      <p class="cta-app-lead">Draft on the train, publish when you land. Projects sync across devices.</p>
    </div>
    <div class="cta-app-actions">
      <a class="btn cta-app-button" href="#">Download for iOS</a>
      <a class="btn cta-app-button" href="#">Download for Android</a>
    </div>
  </div>
</section>`,
    css: `
.cta-app {
  padding: clamp(40px, 6vw, 64px) 24px;
  background: #0f172a;
}

.cta-app-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 28px;
  flex-wrap: wrap;
  max-width: 1080px;
  margin: 0 auto;
}

.cta-app-title {
  margin: 0 0 6px;
  color: #ffffff;
  font-size: clamp(24px, 3vw, 32px);
  letter-spacing: -0.02em;
}

.cta-app-lead {
  margin: 0;
  color: #94a3b8;
  font-size: 15px;
}

.cta-app-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.cta-app-button {
  background: #ffffff;
  color: #0f172a;
}

.cta-app-button:hover {
  background: #e2e8f0;
}

@media (max-width: 680px) {
  .cta-app {
    padding: 40px 20px;
  }
}`,
  },
];
