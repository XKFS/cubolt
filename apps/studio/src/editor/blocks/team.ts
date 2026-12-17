import type { BlockDefinition } from './types';

export const TEAM_BLOCKS: BlockDefinition[] = [
  {
    id: 'team-grid',
    label: 'Team grid',
    category: 'Team',
    icon: 'team',
    html: `
<section class="team-grid">
  <div class="team-grid-inner">
    <div class="team-grid-head">
      <h2 class="team-grid-title">The people behind the page</h2>
      <p class="team-grid-lead">A small, senior team that works in the open.</p>
    </div>
    <div class="team-grid-grid">
      <article class="team-grid-member">
        <span class="team-grid-avatar" aria-hidden="true">AM</span>
        <h3 class="team-grid-name">Ari Morgan</h3>
        <p class="team-grid-role">Design lead</p>
        <a class="team-grid-link" href="#">@arimorgan</a>
      </article>
      <article class="team-grid-member">
        <span class="team-grid-avatar" aria-hidden="true">JL</span>
        <h3 class="team-grid-name">Jo Lee</h3>
        <p class="team-grid-role">Front-end engineer</p>
        <a class="team-grid-link" href="#">@jolee</a>
      </article>
      <article class="team-grid-member">
        <span class="team-grid-avatar" aria-hidden="true">SP</span>
        <h3 class="team-grid-name">Sam Patel</h3>
        <p class="team-grid-role">Founder</p>
        <a class="team-grid-link" href="#">@sampatel</a>
      </article>
      <article class="team-grid-member">
        <span class="team-grid-avatar" aria-hidden="true">RN</span>
        <h3 class="team-grid-name">Rae Nguyen</h3>
        <p class="team-grid-role">Engineering manager</p>
        <a class="team-grid-link" href="#">@raenguyen</a>
      </article>
    </div>
  </div>
</section>`,
    css: `
.team-grid {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: #ffffff;
}

.team-grid-inner {
  max-width: 1080px;
  margin: 0 auto;
}

.team-grid-head {
  max-width: 540px;
  margin-bottom: 32px;
}

.team-grid-title {
  margin: 0 0 8px;
  font-size: clamp(28px, 3.6vw, 40px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.team-grid-lead {
  margin: 0;
  color: var(--muted);
  font-size: 16px;
}

.team-grid-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
}

.team-grid-member {
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: #ffffff;
}

.team-grid-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  margin-bottom: 16px;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 16px;
  font-weight: 700;
}

.team-grid-name {
  margin: 0 0 2px;
  font-size: 17px;
}

.team-grid-role {
  margin: 0 0 10px;
  color: var(--muted);
  font-size: 14px;
}

.team-grid-link {
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
}

@media (max-width: 680px) {
  .team-grid {
    padding: 48px 20px;
  }

  .team-grid-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}`,
  },
  {
    id: 'team-member',
    label: 'Team member',
    category: 'Team',
    icon: 'member',
    html: `
<section class="team-member">
  <div class="team-member-inner">
    <figure class="team-member-media">
      <img
        class="team-member-image"
        src="https://placehold.co/480x560/e2e8f0/334155?text=Portrait"
        alt="Portrait of Ari Morgan"
        width="480"
        height="560"
      >
    </figure>
    <div class="team-member-copy">
      <p class="eyebrow">Design lead</p>
      <h2 class="team-member-title">Ari Morgan</h2>
      <p class="team-member-bio">
        Ari looks after the design language and spends most of the day deciding
        which eight pixels to remove. Before Cubolt, Ari built editorial products
        for independent publishers.
      </p>
      <p class="team-member-contact">
        <a class="team-member-link" href="#">ari@example.com</a>
      </p>
    </div>
  </div>
</section>`,
    css: `
.team-member {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: var(--surface);
}

.team-member-inner {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  align-items: center;
  gap: clamp(28px, 4vw, 56px);
  max-width: 900px;
  margin: 0 auto;
}

.team-member-media {
  margin: 0;
}

.team-member-image {
  width: 100%;
  border-radius: var(--radius);
}

.team-member-title {
  margin: 0 0 14px;
  font-size: clamp(30px, 4vw, 44px);
  line-height: 1.1;
  letter-spacing: -0.03em;
}

.team-member-bio {
  margin: 0 0 18px;
  color: var(--ink-soft);
  font-size: 16.5px;
  line-height: 1.7;
}

.team-member-contact {
  margin: 0;
}

.team-member-link {
  color: var(--accent);
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
}

@media (max-width: 680px) {
  .team-member {
    padding: 48px 20px;
  }

  .team-member-inner {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
];
