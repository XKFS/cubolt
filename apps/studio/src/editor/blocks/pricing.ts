import type { BlockDefinition } from './types';

export const PRICING_BLOCKS: BlockDefinition[] = [
  {
    id: 'pricing-3',
    label: 'Pricing plans',
    category: 'Pricing',
    icon: 'pricing',
    html: `
<section class="pricing-3">
  <div class="pricing-3-inner">
    <div class="pricing-3-head">
      <p class="eyebrow">Pricing</p>
      <h2 class="pricing-3-title">Simple plans for every stage</h2>
      <p class="pricing-3-lead">Start free, upgrade when the page starts paying for itself.</p>
    </div>
    <div class="pricing-3-grid">
      <article class="pricing-3-card">
        <h3 class="pricing-3-name">Starter</h3>
        <p class="pricing-3-price"><span class="pricing-3-amount">$0</span> / month</p>
        <ul class="pricing-3-list">
          <li class="pricing-3-item">One project</li>
          <li class="pricing-3-item">Clean HTML export</li>
          <li class="pricing-3-item">Community support</li>
        </ul>
        <a class="btn btn-ghost pricing-3-action" href="#">Start free</a>
      </article>
      <article class="pricing-3-card pricing-3-featured">
        <span class="pricing-3-tag">Most popular</span>
        <h3 class="pricing-3-name">Studio</h3>
        <p class="pricing-3-price"><span class="pricing-3-amount">$24</span> / month</p>
        <ul class="pricing-3-list">
          <li class="pricing-3-item">Unlimited projects</li>
          <li class="pricing-3-item">Shared component library</li>
          <li class="pricing-3-item">Priority support</li>
        </ul>
        <a class="btn pricing-3-action" href="#">Choose Studio</a>
      </article>
      <article class="pricing-3-card">
        <h3 class="pricing-3-name">Team</h3>
        <p class="pricing-3-price"><span class="pricing-3-amount">$79</span> / month</p>
        <ul class="pricing-3-list">
          <li class="pricing-3-item">Everything in Studio</li>
          <li class="pricing-3-item">Roles and review links</li>
          <li class="pricing-3-item">SAML single sign-on</li>
        </ul>
        <a class="btn btn-ghost pricing-3-action" href="#">Contact sales</a>
      </article>
    </div>
  </div>
</section>`,
    css: `
.pricing-3 {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: #ffffff;
}

.pricing-3-inner {
  max-width: 1080px;
  margin: 0 auto;
}

.pricing-3-head {
  max-width: 600px;
  margin: 0 auto 40px;
  text-align: center;
}

.pricing-3-title {
  margin: 0 0 10px;
  font-size: clamp(28px, 3.6vw, 40px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.pricing-3-lead {
  margin: 0;
  color: var(--muted);
  font-size: 17px;
}

.pricing-3-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: start;
  gap: 20px;
}

.pricing-3-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 28px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: #ffffff;
}

.pricing-3-featured {
  border-color: var(--accent);
  box-shadow: var(--shadow);
}

.pricing-3-tag {
  align-self: flex-start;
  margin-bottom: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.pricing-3-name {
  margin: 0;
  font-size: 17px;
  letter-spacing: -0.01em;
}

.pricing-3-price {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 14px;
}

.pricing-3-amount {
  color: var(--ink);
  font-size: 38px;
  font-weight: 700;
  letter-spacing: -0.03em;
}

.pricing-3-list {
  flex: 1;
  margin: 0 0 20px;
  padding: 0;
  list-style: none;
}

.pricing-3-item {
  position: relative;
  padding: 5px 0 5px 24px;
  color: var(--ink-soft);
  font-size: 15px;
}

.pricing-3-item::before {
  content: "✓";
  position: absolute;
  left: 0;
  color: var(--accent);
  font-weight: 700;
}

.pricing-3-action {
  width: 100%;
}

@media (max-width: 680px) {
  .pricing-3 {
    padding: 48px 20px;
  }

  .pricing-3-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
  {
    id: 'pricing-card',
    label: 'Price card',
    category: 'Pricing',
    icon: 'priceCard',
    html: `
<section class="price-card">
  <div class="price-card-inner">
    <div class="price-card-copy">
      <p class="eyebrow">Lifetime license</p>
      <h2 class="price-card-title">Pay once. Use it forever.</h2>
      <p class="price-card-lead">One purchase covers every project you build, on every machine you own.</p>
    </div>
    <div class="price-card-box">
      <p class="price-card-price">$149</p>
      <p class="price-card-note">One-time payment · 14-day refund</p>
      <a class="btn price-card-action" href="#">Buy the license</a>
      <ul class="price-card-list">
        <li class="price-card-item">Unlimited projects</li>
        <li class="price-card-item">Source access</li>
        <li class="price-card-item">Free updates for a year</li>
      </ul>
    </div>
  </div>
</section>`,
    css: `
.price-card {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: var(--surface);
}

.price-card-inner {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  align-items: center;
  gap: clamp(32px, 5vw, 64px);
  max-width: 960px;
  margin: 0 auto;
}

.price-card-title {
  margin: 0 0 12px;
  font-size: clamp(30px, 4vw, 44px);
  line-height: 1.1;
  letter-spacing: -0.03em;
}

.price-card-lead {
  margin: 0;
  color: var(--muted);
  font-size: 17px;
}

.price-card-box {
  padding: 30px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: #ffffff;
  box-shadow: var(--shadow);
}

.price-card-price {
  margin: 0;
  font-size: 46px;
  font-weight: 700;
  letter-spacing: -0.04em;
}

.price-card-note {
  margin: 4px 0 20px;
  color: var(--muted);
  font-size: 13.5px;
}

.price-card-action {
  width: 100%;
}

.price-card-list {
  margin: 22px 0 0;
  padding: 18px 0 0;
  border-top: 1px solid var(--line);
  list-style: none;
}

.price-card-item {
  padding: 4px 0;
  color: var(--ink-soft);
  font-size: 14px;
}

@media (max-width: 680px) {
  .price-card {
    padding: 48px 20px;
  }

  .price-card-inner {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
];
