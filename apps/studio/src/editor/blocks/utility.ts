import type { BlockDefinition } from './types';

export const UTILITY_BLOCKS: BlockDefinition[] = [
  {
    id: 'announcement',
    label: 'Announcement',
    category: 'Utility',
    icon: 'announcement',
    html: `
<div class="announcement">
  <p class="announcement-text">
    New: 60+ building blocks, ready to drop in.
    <a class="announcement-link" href="#">Read the notes</a>
  </p>
</div>`,
    css: `
.announcement {
  padding: 10px 24px;
  background: var(--ink);
}

.announcement-text {
  margin: 0;
  color: #e2e8f0;
  font-size: 13.5px;
  text-align: center;
}

.announcement-link {
  color: #ffffff;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}`,
  },
  {
    id: 'social-links',
    label: 'Social links',
    category: 'Utility',
    icon: 'social',
    html: `
<nav class="social-links" aria-label="Social">
  <a class="social-links-item" href="#">X / Twitter</a>
  <a class="social-links-item" href="#">GitHub</a>
  <a class="social-links-item" href="#">LinkedIn</a>
  <a class="social-links-item" href="#">YouTube</a>
</nav>`,
    css: `
.social-links {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  padding: 12px 24px;
}

.social-links-item {
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--ink-soft);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
}

.social-links-item:hover {
  border-color: var(--accent);
  color: var(--accent);
}`,
  },
  {
    id: 'tag-list',
    label: 'Tags',
    category: 'Utility',
    icon: 'badge',
    html: `
<div class="tag-list" aria-label="Tags">
  <a class="tag-list-item" href="#">Design</a>
  <a class="tag-list-item" href="#">Engineering</a>
  <a class="tag-list-item" href="#">Tooling</a>
  <a class="tag-list-item" href="#">Process</a>
</div>`,
    css: `
.tag-list {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  padding: 12px 24px;
}

.tag-list-item {
  padding: 4px 11px;
  border-radius: 6px;
  background: var(--surface);
  color: var(--ink-soft);
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: none;
}

.tag-list-item:hover {
  background: var(--accent-soft);
  color: var(--accent-strong);
}`,
  },
];
