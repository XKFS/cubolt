import type { BlockDefinition } from './types';

export const CONTENT_BLOCKS: BlockDefinition[] = [
  {
    id: 'heading',
    label: 'Heading',
    category: 'Content',
    icon: 'heading',
    html: '<h2 class="heading">A clear heading</h2>',
    css: `
.heading {
  margin: 0 0 12px;
  font-size: clamp(26px, 3.4vw, 38px);
  line-height: 1.15;
  letter-spacing: -0.03em;
}`,
  },
  {
    id: 'paragraph',
    label: 'Paragraph',
    category: 'Content',
    icon: 'paragraph',
    html: '<p class="text">Write something useful. A paragraph can carry the main idea of a section, or set up the block that follows.</p>',
    css: `
.text {
  margin: 0;
  max-width: 680px;
  color: var(--ink-soft);
  font-size: 17px;
  line-height: 1.7;
}`,
  },
  {
    id: 'quote',
    label: 'Quote',
    category: 'Content',
    icon: 'quote',
    html: `
<blockquote class="quote">
  <p class="quote-text">The best interface is the one you stop noticing.</p>
  <cite class="quote-source">Ada Lovelace</cite>
</blockquote>`,
    css: `
.quote {
  margin: 0;
  padding: 8px 0 8px 24px;
  border-left: 3px solid var(--accent);
}

.quote-text {
  margin: 0 0 10px;
  font-size: clamp(20px, 2.4vw, 26px);
  font-style: italic;
  line-height: 1.45;
}

.quote-source {
  color: var(--muted);
  font-size: 14px;
  font-style: normal;
}`,
  },
  {
    id: 'list',
    label: 'List',
    category: 'Content',
    icon: 'list',
    html: `
<ul class="list">
  <li class="list-item">First item</li>
  <li class="list-item">Second item</li>
  <li class="list-item">Third item</li>
</ul>`,
    css: `
.list {
  margin: 0;
  padding-left: 22px;
  color: var(--ink-soft);
  font-size: 16px;
}

.list-item {
  margin: 6px 0;
}`,
  },
  {
    id: 'checklist',
    label: 'Checklist',
    category: 'Content',
    icon: 'checklist',
    html: `
<ul class="checklist">
  <li class="checklist-item">
    <span class="checklist-mark" aria-hidden="true">✓</span>
    Semantic markup that survives export
  </li>
  <li class="checklist-item">
    <span class="checklist-mark" aria-hidden="true">✓</span>
    Class-based styles with readable names
  </li>
  <li class="checklist-item">
    <span class="checklist-mark" aria-hidden="true">✓</span>
    No generated ids in the final page
  </li>
</ul>`,
    css: `
.checklist {
  margin: 0;
  padding: 0;
  list-style: none;
}

.checklist-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 6px 0;
  color: var(--ink-soft);
  font-size: 16px;
}

.checklist-mark {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 12px;
  font-weight: 700;
  line-height: 22px;
  text-align: center;
}`,
  },
  {
    id: 'rich-text',
    label: 'Two-column text',
    category: 'Content',
    icon: 'richText',
    html: `
<section class="rich-text">
  <div class="rich-text-inner">
    <div class="rich-text-col">
      <h2 class="rich-text-title">A page with room to breathe</h2>
      <p class="rich-text-body">
        Long-form content does not need a complicated layout. A generous measure,
        a clear hierarchy, and consistent spacing carry most of the work.
      </p>
    </div>
    <div class="rich-text-col">
      <p class="rich-text-body">
        Use the second column for supporting detail, a short biography, or notes
        that would otherwise interrupt the main argument.
      </p>
      <p class="rich-text-body">
        Both columns are ordinary paragraphs. Edit them in place or in the code
        panel; the export stays the same.
      </p>
    </div>
  </div>
</section>`,
    css: `
.rich-text {
  padding: clamp(40px, 6vw, 72px) 24px;
  background: #ffffff;
}

.rich-text-inner {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(28px, 4vw, 56px);
  max-width: 1080px;
  margin: 0 auto;
}

.rich-text-title {
  margin: 0 0 14px;
  font-size: clamp(28px, 3.6vw, 40px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.rich-text-body {
  margin: 0 0 16px;
  color: var(--ink-soft);
  font-size: 16.5px;
  line-height: 1.75;
}

.rich-text-body:last-child {
  margin-bottom: 0;
}

@media (max-width: 680px) {
  .rich-text {
    padding: 40px 20px;
  }

  .rich-text-inner {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
  {
    id: 'table',
    label: 'Table',
    category: 'Content',
    icon: 'table',
    html: `
<div class="table-wrap">
  <table class="table">
    <thead class="table-head">
      <tr class="table-row">
        <th class="table-cell table-heading" scope="col">Plan</th>
        <th class="table-cell table-heading" scope="col">Seats</th>
        <th class="table-cell table-heading" scope="col">Price</th>
      </tr>
    </thead>
    <tbody class="table-body">
      <tr class="table-row">
        <td class="table-cell">Starter</td>
        <td class="table-cell">1</td>
        <td class="table-cell">$0</td>
      </tr>
      <tr class="table-row">
        <td class="table-cell">Team</td>
        <td class="table-cell">10</td>
        <td class="table-cell">$24</td>
      </tr>
      <tr class="table-row">
        <td class="table-cell">Studio</td>
        <td class="table-cell">Unlimited</td>
        <td class="table-cell">$79</td>
      </tr>
    </tbody>
  </table>
</div>`,
    css: `
.table-wrap {
  overflow-x: auto;
  padding: 8px 24px;
}

.table {
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
  border-collapse: collapse;
  font-size: 15px;
}

.table-heading {
  background: var(--surface);
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.table-cell {
  padding: 14px 18px;
  border-bottom: 1px solid var(--line);
  color: var(--ink-soft);
  text-align: left;
}

.table-heading.table-cell {
  color: var(--muted);
}

.table-body .table-row:hover {
  background: var(--surface);
}`,
  },
  {
    id: 'code-block',
    label: 'Code block',
    category: 'Content',
    icon: 'code',
    html: `
<pre class="code-block"><code class="code-block-code">&lt;section class="hero"&gt;
  &lt;h1 class="hero-title"&gt;Hello&lt;/h1&gt;
  &lt;p class="hero-lead"&gt;Clean output.&lt;/p&gt;
&lt;/section&gt;</code></pre>`,
    css: `
.code-block {
  margin: 24px;
  padding: 20px 22px;
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: #0f172a;
  color: #e2e8f0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13.5px;
  line-height: 1.65;
}

.code-block-code {
  font-family: inherit;
  white-space: pre;
}`,
  },
  {
    id: 'callout',
    label: 'Callout',
    category: 'Content',
    icon: 'callout',
    html: `
<div class="callout" role="note">
  <span class="callout-icon" aria-hidden="true">i</span>
  <div class="callout-body">
    <strong class="callout-title">Good to know</strong>
    <p class="callout-text">Blocks add their styles once and reuse them for every copy of the same section.</p>
  </div>
</div>`,
    css: `
.callout {
  display: flex;
  gap: 14px;
  margin: 20px 24px;
  padding: 18px 20px;
  border: 1px solid var(--accent-soft);
  border-radius: 12px;
  background: #eff6ff;
}

.callout-icon {
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--accent);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  font-style: italic;
  line-height: 24px;
  text-align: center;
}

.callout-title {
  display: block;
  margin-bottom: 2px;
  color: var(--ink);
  font-size: 15px;
}

.callout-text {
  margin: 0;
  color: var(--ink-soft);
  font-size: 15px;
}`,
  },
  {
    id: 'badge',
    label: 'Badge',
    category: 'Content',
    icon: 'badge',
    html: '<span class="badge"><span class="badge-dot" aria-hidden="true"></span>Now in beta</span>',
    css: `
.badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: #ffffff;
  color: var(--ink-soft);
  font-size: 12.5px;
  font-weight: 600;
}

.badge-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}`,
  },
];
