import type { BlockDefinition } from './types';

export const HERO_BLOCKS: BlockDefinition[] = [
  {
    id: 'hero-center',
    label: 'Centered hero',
    category: 'Hero',
    icon: 'hero',
    html: `
<section class="hero-center">
  <div class="hero-center-inner">
    <p class="eyebrow">New · Clean output</p>
    <h1 class="hero-center-title">Build websites that ship clean code</h1>
    <p class="hero-center-lead">
      Design on the canvas, refine in the editor, and export readable HTML and CSS
      that a developer would be happy to maintain.
    </p>
    <div class="hero-center-actions">
      <a class="btn" href="#">Start building</a>
      <a class="btn btn-ghost" href="#">See the output</a>
    </div>
    <p class="hero-center-note">No credit card required</p>
  </div>
</section>`,
    css: `
.hero-center {
  padding: clamp(64px, 9vw, 120px) 24px;
  background: linear-gradient(180deg, var(--surface) 0%, #ffffff 100%);
  text-align: center;
}

.hero-center-inner {
  max-width: 760px;
  margin: 0 auto;
}

.hero-center-title {
  margin: 0 0 18px;
  font-size: clamp(36px, 5.4vw, 60px);
  line-height: 1.05;
  letter-spacing: -0.03em;
}

.hero-center-lead {
  margin: 0 auto 32px;
  max-width: 580px;
  color: var(--muted);
  font-size: clamp(16px, 1.8vw, 19px);
}

.hero-center-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}

.hero-center-note {
  margin: 20px 0 0;
  color: var(--muted);
  font-size: 13px;
}`,
  },
  {
    id: 'hero-split',
    label: 'Split hero',
    category: 'Hero',
    icon: 'heroSplit',
    html: `
<section class="hero-split">
  <div class="hero-split-inner">
    <div class="hero-split-copy">
      <p class="eyebrow">Website builder</p>
      <h1 class="hero-split-title">A visual editor that respects your code</h1>
      <p class="hero-split-lead">
        Drag components into place, then open the code panel and keep going. Both
        views edit the same document, so nothing gets out of sync.
      </p>
      <div class="hero-split-actions">
        <a class="btn" href="#">Get started</a>
        <a class="btn btn-ghost" href="#">Watch the demo</a>
      </div>
    </div>
    <figure class="hero-split-media">
      <img
        class="hero-split-image"
        src="https://placehold.co/720x560/eef2ff/1d4ed8?text=Preview"
        alt="Product preview"
        width="720"
        height="560"
      >
    </figure>
  </div>
</section>`,
    css: `
.hero-split {
  padding: clamp(48px, 7vw, 96px) 24px;
  background: #ffffff;
}

.hero-split-inner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(32px, 5vw, 64px);
  max-width: 1080px;
  margin: 0 auto;
}

.hero-split-title {
  margin: 0 0 16px;
  font-size: clamp(34px, 4.6vw, 52px);
  line-height: 1.06;
  letter-spacing: -0.03em;
}

.hero-split-lead {
  margin: 0 0 28px;
  max-width: 520px;
  color: var(--muted);
  font-size: 18px;
}

.hero-split-actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.hero-split-media {
  margin: 0;
}

.hero-split-image {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

@media (max-width: 680px) {
  .hero-split {
    padding: 48px 20px;
  }

  .hero-split-inner {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
  {
    id: 'hero-image',
    label: 'Image hero',
    category: 'Hero',
    icon: 'heroImage',
    html: `
<section class="hero-image">
  <div class="hero-image-inner">
    <p class="hero-image-eyebrow">Field notes</p>
    <h1 class="hero-image-title">Made for the long way around</h1>
    <p class="hero-image-lead">Gear and stories for people who take the scenic route.</p>
    <a class="btn btn-light" href="#">Explore the collection</a>
  </div>
</section>`,
    css: `
.hero-image {
  display: flex;
  align-items: center;
  min-height: 520px;
  padding: clamp(56px, 8vw, 104px) 24px;
  background-color: #0f172a;
  background-image:
    linear-gradient(90deg, rgba(15, 23, 42, 0.9) 0%, rgba(15, 23, 42, 0.45) 60%, rgba(15, 23, 42, 0.2) 100%),
    url("https://placehold.co/1800x1000/1e293b/e2e8f0?text=Hero+image");
  background-position: center;
  background-size: cover;
}

.hero-image-inner {
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  color: #ffffff;
}

.hero-image-eyebrow {
  margin: 0 0 12px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.hero-image-title {
  margin: 0 0 16px;
  max-width: 620px;
  color: #ffffff;
  font-size: clamp(38px, 5.4vw, 64px);
  line-height: 1.02;
  letter-spacing: -0.03em;
}

.hero-image-lead {
  margin: 0 0 28px;
  max-width: 480px;
  color: #e2e8f0;
  font-size: 18px;
}

@media (max-width: 680px) {
  .hero-image {
    min-height: 420px;
    padding: 56px 20px;
  }
}`,
  },
  {
    id: 'hero-stats',
    label: 'Hero + stats',
    category: 'Hero',
    icon: 'heroStats',
    html: `
<section class="hero-stats">
  <div class="hero-stats-inner">
    <div class="hero-stats-copy">
      <p class="eyebrow">Since 2016</p>
      <h1 class="hero-stats-title">Design and code, finally on the same page</h1>
      <p class="hero-stats-lead">
        Teams use Cubolt to prototype quickly without handing over a pile of
        divs with generated classes.
      </p>
      <a class="btn" href="#">Start a project</a>
    </div>
    <dl class="hero-stats-list">
      <div class="hero-stats-item">
        <dt class="hero-stats-label">Projects</dt>
        <dd class="hero-stats-value">24k</dd>
      </div>
      <div class="hero-stats-item">
        <dt class="hero-stats-label">Countries</dt>
        <dd class="hero-stats-value">38</dd>
      </div>
      <div class="hero-stats-item">
        <dt class="hero-stats-label">Uptime</dt>
        <dd class="hero-stats-value">99.9%</dd>
      </div>
    </dl>
  </div>
</section>`,
    css: `
.hero-stats {
  padding: clamp(56px, 8vw, 104px) 24px;
  background: var(--surface);
}

.hero-stats-inner {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(32px, 5vw, 64px);
  max-width: 1080px;
  margin: 0 auto;
}

.hero-stats-title {
  margin: 0 0 16px;
  font-size: clamp(32px, 4.4vw, 50px);
  line-height: 1.08;
  letter-spacing: -0.03em;
}

.hero-stats-lead {
  margin: 0 0 28px;
  max-width: 520px;
  color: var(--muted);
  font-size: 18px;
}

.hero-stats-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  margin: 0;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: #ffffff;
}

.hero-stats-item {
  text-align: center;
}

.hero-stats-label {
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.hero-stats-value {
  margin: 6px 0 0;
  font-size: clamp(24px, 3vw, 34px);
  font-weight: 700;
  letter-spacing: -0.02em;
}

@media (max-width: 680px) {
  .hero-stats {
    padding: 48px 20px;
  }

  .hero-stats-inner {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
  {
    id: 'hero-minimal',
    label: 'Minimal hero',
    category: 'Hero',
    icon: 'heroMinimal',
    html: `
<section class="hero-minimal">
  <div class="hero-minimal-inner">
    <h1 class="hero-minimal-title">Less interface. More work.</h1>
    <p class="hero-minimal-lead">
      A quiet place to write, design, and publish. Nothing between you and the page.
    </p>
  </div>
</section>`,
    css: `
.hero-minimal {
  padding: clamp(72px, 11vw, 140px) 24px;
  background: #ffffff;
}

.hero-minimal-inner {
  max-width: 820px;
  margin: 0 auto;
}

.hero-minimal-title {
  margin: 0 0 18px;
  font-size: clamp(40px, 6vw, 72px);
  font-weight: 600;
  line-height: 1.02;
  letter-spacing: -0.04em;
}

.hero-minimal-lead {
  margin: 0;
  max-width: 560px;
  color: var(--muted);
  font-size: 19px;
}`,
  },
];
