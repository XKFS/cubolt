import type { BlockDefinition } from './types';

const icon = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const ICON_CODE = icon('<path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/>');
const ICON_GRID = icon('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>');
const ICON_SHIELD = icon('<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/>');
const ICON_BOLT = icon('<path d="M13 2L5 14h6l-1 8 8-12h-6l1-8z"/>');
const ICON_LAYERS = icon('<path d="M12 3l8 4-8 4-8-4 8-4z"/><path d="M4 12l8 4 8-4"/><path d="M4 17l8 4 8-4"/>');
const ICON_GLOBE = icon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14 0 18M12 3c-3 3.5-3 14 0 18"/>');
const ICON_CLOCK = icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');

export const FEATURE_BLOCKS: BlockDefinition[] = [
  {
    id: 'features-3',
    label: 'Feature cards',
    category: 'Features',
    icon: 'features',
    html: `
<section class="features-3">
  <div class="features-3-inner">
    <div class="features-3-head">
      <p class="eyebrow">Why Cubolt</p>
      <h2 class="features-3-title">Everything you need to ship a page</h2>
      <p class="features-3-lead">A small set of sharp tools instead of a drawer full of knobs.</p>
    </div>
    <div class="features-3-grid">
      <article class="features-3-card">
        <span class="features-3-icon">${ICON_CODE}</span>
        <h3 class="features-3-name">Clean output</h3>
        <p class="features-3-text">Readable markup and class-based CSS, with no editor artifacts in the export.</p>
      </article>
      <article class="features-3-card">
        <span class="features-3-icon">${ICON_GRID}</span>
        <h3 class="features-3-name">Real blocks</h3>
        <p class="features-3-text">Sections you can drop in, edit, and rearrange without rebuilding the wheel.</p>
      </article>
      <article class="features-3-card">
        <span class="features-3-icon">${ICON_SHIELD}</span>
        <h3 class="features-3-name">Two-way sync</h3>
        <p class="features-3-text">Change the canvas or the code; the other side follows within a moment.</p>
      </article>
    </div>
  </div>
</section>`,
    css: `
.features-3 {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: #ffffff;
}

.features-3-inner {
  max-width: 1080px;
  margin: 0 auto;
}

.features-3-head {
  max-width: 620px;
  margin-bottom: 40px;
}

.features-3-title {
  margin: 0 0 12px;
  font-size: clamp(28px, 3.6vw, 40px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.features-3-lead {
  margin: 0;
  color: var(--muted);
  font-size: 17px;
}

.features-3-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}

.features-3-card {
  padding: 26px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: #ffffff;
}

.features-3-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  margin-bottom: 18px;
  border-radius: 10px;
  background: var(--accent-soft);
  color: var(--accent-strong);
}

.features-3-icon svg {
  width: 22px;
  height: 22px;
}

.features-3-name {
  margin: 0 0 8px;
  font-size: 18px;
  letter-spacing: -0.01em;
}

.features-3-text {
  margin: 0;
  color: var(--muted);
  font-size: 15px;
}

@media (max-width: 680px) {
  .features-3 {
    padding: 48px 20px;
  }

  .features-3-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
  {
    id: 'features-icons',
    label: 'Icon features',
    category: 'Features',
    icon: 'featuresGrid',
    html: `
<section class="features-icons">
  <div class="features-icons-inner">
    <h2 class="features-icons-title">Built for the whole workflow</h2>
    <div class="features-icons-grid">
      <div class="features-icons-item">
        <span class="features-icons-icon">${ICON_BOLT}</span>
        <h3 class="features-icons-name">Fast by default</h3>
        <p class="features-icons-text">Static output that loads before anyone has time to scroll.</p>
      </div>
      <div class="features-icons-item">
        <span class="features-icons-icon">${ICON_LAYERS}</span>
        <h3 class="features-icons-name">Reusable sections</h3>
        <p class="features-icons-text">Compose pages from blocks that share one design language.</p>
      </div>
      <div class="features-icons-item">
        <span class="features-icons-icon">${ICON_GLOBE}</span>
        <h3 class="features-icons-name">Works anywhere</h3>
        <p class="features-icons-text">Plain HTML and CSS, ready for any host or static pipeline.</p>
      </div>
      <div class="features-icons-item">
        <span class="features-icons-icon">${ICON_CLOCK}</span>
        <h3 class="features-icons-name">Less waiting</h3>
        <p class="features-icons-text">Edit in place and see the result without a build step.</p>
      </div>
    </div>
  </div>
</section>`,
    css: `
.features-icons {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: var(--surface);
}

.features-icons-inner {
  max-width: 1080px;
  margin: 0 auto;
}

.features-icons-title {
  margin: 0 0 36px;
  font-size: clamp(28px, 3.6vw, 40px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.features-icons-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 28px 24px;
}

.features-icons-icon {
  display: inline-flex;
  color: var(--accent);
}

.features-icons-icon svg {
  width: 26px;
  height: 26px;
}

.features-icons-name {
  margin: 14px 0 6px;
  font-size: 17px;
}

.features-icons-text {
  margin: 0;
  color: var(--muted);
  font-size: 15px;
}

@media (max-width: 680px) {
  .features-icons {
    padding: 48px 20px;
  }

  .features-icons-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}`,
  },
  {
    id: 'feature-split',
    label: 'Split feature',
    category: 'Features',
    icon: 'featureSplit',
    html: `
<section class="feature-split">
  <div class="feature-split-inner">
    <figure class="feature-split-media">
      <img
        class="feature-split-image"
        src="https://placehold.co/640x520/f1f5f9/334155?text=Feature"
        alt="Feature preview"
        width="640"
        height="520"
      >
    </figure>
    <div class="feature-split-copy">
      <p class="eyebrow">Workflow</p>
      <h2 class="feature-split-title">Edit the canvas. Fix the details in code.</h2>
      <p class="feature-split-lead">
        Both views are the same document, so switching between them is not a
        hand-off. Change a class in code and watch the canvas update.
      </p>
      <ul class="feature-split-list">
        <li class="feature-split-item">Semantic HTML with authored class names</li>
        <li class="feature-split-item">Collapsed shorthands and tidy colours</li>
        <li class="feature-split-item">Diagnostics for unused and empty rules</li>
      </ul>
      <a class="btn btn-ghost" href="#">Learn more</a>
    </div>
  </div>
</section>`,
    css: `
.feature-split {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: #ffffff;
}

.feature-split-inner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(32px, 5vw, 64px);
  max-width: 1080px;
  margin: 0 auto;
}

.feature-split-media {
  margin: 0;
}

.feature-split-image {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.feature-split-title {
  margin: 0 0 14px;
  font-size: clamp(28px, 3.6vw, 40px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.feature-split-lead {
  margin: 0 0 22px;
  color: var(--muted);
  font-size: 17px;
}

.feature-split-list {
  margin: 0 0 28px;
  padding: 0;
  list-style: none;
}

.feature-split-item {
  position: relative;
  padding: 6px 0 6px 26px;
  color: var(--ink-soft);
  font-size: 15px;
}

.feature-split-item::before {
  content: "✓";
  position: absolute;
  left: 0;
  color: var(--accent);
  font-weight: 700;
}

@media (max-width: 680px) {
  .feature-split {
    padding: 48px 20px;
  }

  .feature-split-inner {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
  {
    id: 'feature-alternating',
    label: 'Alternating rows',
    category: 'Features',
    icon: 'featureRows',
    html: `
<section class="feature-alt">
  <div class="feature-alt-inner">
    <div class="feature-alt-row">
      <figure class="feature-alt-media">
        <img
          class="feature-alt-image"
          src="https://placehold.co/560x420/e0e7ff/3730a3?text=Design"
          alt="Design view"
          width="560"
          height="420"
        >
      </figure>
      <div class="feature-alt-copy">
        <h2 class="feature-alt-title">Start with the layout</h2>
        <p class="feature-alt-text">
          Drag a section, swap the copy, and adjust spacing. Everything you place
          is real HTML from the first click.
        </p>
      </div>
    </div>
    <div class="feature-alt-row feature-alt-row-reverse">
      <figure class="feature-alt-media">
        <img
          class="feature-alt-image"
          src="https://placehold.co/560x420/dcfce7/166534?text=Code"
          alt="Code view"
          width="560"
          height="420"
        >
      </figure>
      <div class="feature-alt-copy">
        <h2 class="feature-alt-title">Finish in the editor</h2>
        <p class="feature-alt-text">
          Open the code panel for the details a canvas cannot express: custom
          attributes, semantic tags, and a tidy cascade.
        </p>
      </div>
    </div>
  </div>
</section>`,
    css: `
.feature-alt {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: #ffffff;
}

.feature-alt-inner {
  display: flex;
  flex-direction: column;
  gap: clamp(40px, 6vw, 72px);
  max-width: 1080px;
  margin: 0 auto;
}

.feature-alt-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(32px, 5vw, 64px);
}

.feature-alt-row-reverse .feature-alt-media {
  order: 2;
}

.feature-alt-media {
  margin: 0;
}

.feature-alt-image {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.feature-alt-title {
  margin: 0 0 12px;
  font-size: clamp(26px, 3.2vw, 36px);
  line-height: 1.14;
  letter-spacing: -0.03em;
}

.feature-alt-text {
  margin: 0;
  color: var(--muted);
  font-size: 17px;
}

@media (max-width: 680px) {
  .feature-alt {
    padding: 48px 20px;
  }

  .feature-alt-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .feature-alt-row-reverse .feature-alt-media {
    order: 0;
  }
}`,
  },
  {
    id: 'features-grid-6',
    label: 'Feature grid',
    category: 'Features',
    icon: 'featuresGrid',
    html: `
<section class="features-grid">
  <div class="features-grid-inner">
    <h2 class="features-grid-title">One toolkit, every page</h2>
    <div class="features-grid-grid">
      <div class="features-grid-item">
        <h3 class="features-grid-name">Landing pages</h3>
        <p class="features-grid-text">Heroes, proof, and calls to action that fit together.</p>
      </div>
      <div class="features-grid-item">
        <h3 class="features-grid-name">Pricing</h3>
        <p class="features-grid-text">Plans, comparisons, and a clear next step.</p>
      </div>
      <div class="features-grid-item">
        <h3 class="features-grid-name">Blog</h3>
        <p class="features-grid-text">Post grids, featured stories, and article headers.</p>
      </div>
      <div class="features-grid-item">
        <h3 class="features-grid-name">Documentation</h3>
        <p class="features-grid-text">Long-form content with tables and code samples.</p>
      </div>
      <div class="features-grid-item">
        <h3 class="features-grid-name">Contact</h3>
        <p class="features-grid-text">Accessible forms without a pile of wrappers.</p>
      </div>
      <div class="features-grid-item">
        <h3 class="features-grid-name">Footers</h3>
        <p class="features-grid-text">Simple, multi-column, or newsletter-first.</p>
      </div>
    </div>
  </div>
</section>`,
    css: `
.features-grid {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: var(--surface);
}

.features-grid-inner {
  max-width: 1080px;
  margin: 0 auto;
}

.features-grid-title {
  margin: 0 0 32px;
  font-size: clamp(28px, 3.6vw, 40px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.features-grid-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--line);
  overflow: hidden;
}

.features-grid-item {
  padding: 26px;
  background: #ffffff;
}

.features-grid-name {
  margin: 0 0 6px;
  font-size: 17px;
}

.features-grid-text {
  margin: 0;
  color: var(--muted);
  font-size: 15px;
}

@media (max-width: 680px) {
  .features-grid {
    padding: 48px 20px;
  }

  .features-grid-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
];
