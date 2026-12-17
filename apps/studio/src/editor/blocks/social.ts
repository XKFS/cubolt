import type { BlockDefinition } from './types';

export const SOCIAL_BLOCKS: BlockDefinition[] = [
  {
    id: 'testimonials-3',
    label: 'Testimonials',
    category: 'Social proof',
    icon: 'testimonials',
    html: `
<section class="testimonials-3">
  <div class="testimonials-3-inner">
    <div class="testimonials-3-head">
      <p class="eyebrow">Customers</p>
      <h2 class="testimonials-3-title">People who ship with it</h2>
    </div>
    <div class="testimonials-3-grid">
      <figure class="testimonials-3-card">
        <blockquote class="testimonials-3-quote">
          We replaced three tools and a hand-off document. The export is the first
          one a developer has not complained about.
        </blockquote>
        <figcaption class="testimonials-3-author">
          <span class="testimonials-3-avatar" aria-hidden="true">AM</span>
          <span class="testimonials-3-meta">
            <span class="testimonials-3-name">Ari Morgan</span>
            <span class="testimonials-3-role">Design lead, Fathom</span>
          </span>
        </figcaption>
      </figure>
      <figure class="testimonials-3-card">
        <blockquote class="testimonials-3-quote">
          The two-way sync is the part I did not expect to use every day. I prototype
          in the canvas and fix details in code without switching context.
        </blockquote>
        <figcaption class="testimonials-3-author">
          <span class="testimonials-3-avatar" aria-hidden="true">JL</span>
          <span class="testimonials-3-meta">
            <span class="testimonials-3-name">Jo Lee</span>
            <span class="testimonials-3-role">Front-end engineer, Northwind</span>
          </span>
        </figcaption>
      </figure>
      <figure class="testimonials-3-card">
        <blockquote class="testimonials-3-quote">
          Our marketing pages now live in the same repository as the product, with
          CSS we can actually review.
        </blockquote>
        <figcaption class="testimonials-3-author">
          <span class="testimonials-3-avatar" aria-hidden="true">SP</span>
          <span class="testimonials-3-meta">
            <span class="testimonials-3-name">Sam Patel</span>
            <span class="testimonials-3-role">Founder, Relay</span>
          </span>
        </figcaption>
      </figure>
    </div>
  </div>
</section>`,
    css: `
.testimonials-3 {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: #ffffff;
}

.testimonials-3-inner {
  max-width: 1080px;
  margin: 0 auto;
}

.testimonials-3-head {
  max-width: 560px;
  margin-bottom: 32px;
}

.testimonials-3-title {
  margin: 0;
  font-size: clamp(28px, 3.6vw, 40px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.testimonials-3-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}

.testimonials-3-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 24px;
  margin: 0;
  padding: 26px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

.testimonials-3-quote {
  margin: 0;
  color: var(--ink-soft);
  font-size: 16px;
  line-height: 1.65;
}

.testimonials-3-author {
  display: flex;
  align-items: center;
  gap: 12px;
}

.testimonials-3-avatar {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 13px;
  font-weight: 700;
  line-height: 40px;
  text-align: center;
}

.testimonials-3-meta {
  display: flex;
  flex-direction: column;
}

.testimonials-3-name {
  font-size: 14px;
  font-weight: 600;
}

.testimonials-3-role {
  color: var(--muted);
  font-size: 13px;
}

@media (max-width: 680px) {
  .testimonials-3 {
    padding: 48px 20px;
  }

  .testimonials-3-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
  {
    id: 'testimonial-single',
    label: 'Single quote',
    category: 'Social proof',
    icon: 'rating',
    html: `
<section class="testimonial-single">
  <figure class="testimonial-single-inner">
    <p class="testimonial-single-stars" aria-label="Rated 5 out of 5">★★★★★</p>
    <blockquote class="testimonial-single-quote">
      Cubolt is the first builder where the exported page looks like something we
      would have written by hand. That changes the whole conversation.
    </blockquote>
    <figcaption class="testimonial-single-author">
      <span class="testimonial-single-avatar" aria-hidden="true">RN</span>
      <span class="testimonial-single-name">Rae Nguyen</span>
      <span class="testimonial-single-role">Engineering manager, Kite</span>
    </figcaption>
  </figure>
</section>`,
    css: `
.testimonial-single {
  padding: clamp(56px, 8vw, 104px) 24px;
  background: var(--surface);
}

.testimonial-single-inner {
  max-width: 760px;
  margin: 0 auto;
  text-align: center;
}

.testimonial-single-stars {
  margin: 0 0 18px;
  color: #f59e0b;
  font-size: 18px;
  letter-spacing: 4px;
}

.testimonial-single-quote {
  margin: 0 0 28px;
  font-size: clamp(22px, 3vw, 32px);
  line-height: 1.4;
  letter-spacing: -0.02em;
}

.testimonial-single-author {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.testimonial-single-avatar {
  width: 48px;
  height: 48px;
  margin-bottom: 8px;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 14px;
  font-weight: 700;
  line-height: 48px;
}

.testimonial-single-name {
  font-size: 15px;
  font-weight: 600;
}

.testimonial-single-role {
  color: var(--muted);
  font-size: 13px;
}`,
  },
  {
    id: 'stats',
    label: 'Stats band',
    category: 'Social proof',
    icon: 'stats',
    html: `
<section class="stats">
  <dl class="stats-inner">
    <div class="stats-item">
      <dt class="stats-label">Pages published</dt>
      <dd class="stats-value">12,480</dd>
    </div>
    <div class="stats-item">
      <dt class="stats-label">Clean exports</dt>
      <dd class="stats-value">100%</dd>
    </div>
    <div class="stats-item">
      <dt class="stats-label">Median build</dt>
      <dd class="stats-value">0.9s</dd>
    </div>
    <div class="stats-item">
      <dt class="stats-label">Teams</dt>
      <dd class="stats-value">640</dd>
    </div>
  </dl>
</section>`,
    css: `
.stats {
  padding: 40px 24px;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  background: #ffffff;
}

.stats-inner {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
  max-width: 1080px;
  margin: 0 auto;
}

.stats-item {
  text-align: center;
}

.stats-label {
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.stats-value {
  margin: 6px 0 0;
  font-size: clamp(26px, 3.4vw, 38px);
  font-weight: 700;
  letter-spacing: -0.03em;
}

@media (max-width: 680px) {
  .stats {
    padding: 32px 20px;
  }

  .stats-inner {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px 16px;
  }
}`,
  },
  {
    id: 'logos',
    label: 'Logo cloud',
    category: 'Social proof',
    icon: 'logos',
    html: `
<section class="logos">
  <p class="logos-title">Trusted by teams at</p>
  <div class="logos-row">
    <span class="logos-item">Northwind</span>
    <span class="logos-item">Fathom</span>
    <span class="logos-item">Relay</span>
    <span class="logos-item">Kite</span>
    <span class="logos-item">Lumen</span>
  </div>
</section>`,
    css: `
.logos {
  padding: 40px 24px;
  background: #ffffff;
}

.logos-title {
  margin: 0 0 20px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-align: center;
  text-transform: uppercase;
}

.logos-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(20px, 5vw, 56px);
  flex-wrap: wrap;
  max-width: 1080px;
  margin: 0 auto;
}

.logos-item {
  color: #94a3b8;
  font-size: clamp(16px, 2vw, 20px);
  font-weight: 700;
  letter-spacing: -0.02em;
}

@media (max-width: 680px) {
  .logos {
    padding: 32px 20px;
  }
}`,
  },
];
