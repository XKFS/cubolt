import type { BlockDefinition } from './types';

export const LAYOUT_BLOCKS: BlockDefinition[] = [
  {
    id: 'section',
    label: 'Section',
    category: 'Layout',
    icon: 'section',
    html: `
<section class="section">
  <div class="section-inner">
    <h2 class="section-title">Section title</h2>
    <p class="section-text">Describe this section in one or two sentences.</p>
  </div>
</section>`,
    css: `
.section {
  padding: clamp(48px, 7vw, 88px) 24px;
}

.section-inner {
  max-width: 1080px;
  margin: 0 auto;
}

.section-title {
  margin: 0 0 12px;
  font-size: clamp(26px, 3vw, 34px);
  line-height: 1.2;
  letter-spacing: -0.02em;
}

.section-text {
  margin: 0;
  max-width: 680px;
  color: var(--muted);
  font-size: 17px;
}

@media (max-width: 680px) {
  .section {
    padding: 48px 20px;
  }
}`,
  },
  {
    id: 'container',
    label: 'Container',
    category: 'Layout',
    icon: 'container',
    html: '<div class="container"></div>',
    css: `
.container {
  width: 100%;
  max-width: 1080px;
  min-height: 40px;
  margin: 0 auto;
  padding: 0 24px;
}

@media (max-width: 680px) {
  .container {
    padding: 0 20px;
  }
}`,
  },
  {
    id: 'cols-2',
    label: '2 columns',
    category: 'Layout',
    icon: 'columns2',
    html: `
<div class="cols-2">
  <div class="cols-2-item">
    <p class="cols-2-text">Column one</p>
  </div>
  <div class="cols-2-item">
    <p class="cols-2-text">Column two</p>
  </div>
</div>`,
    css: `
.cols-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  padding: 32px 24px;
}

.cols-2-item {
  min-height: 80px;
}

.cols-2-text {
  margin: 0;
  color: var(--muted);
}

@media (max-width: 680px) {
  .cols-2 {
    grid-template-columns: minmax(0, 1fr);
    padding: 24px 20px;
  }
}`,
  },
  {
    id: 'cols-3',
    label: '3 columns',
    category: 'Layout',
    icon: 'columns3',
    html: `
<div class="cols-3">
  <div class="cols-3-item">
    <p class="cols-3-text">Column one</p>
  </div>
  <div class="cols-3-item">
    <p class="cols-3-text">Column two</p>
  </div>
  <div class="cols-3-item">
    <p class="cols-3-text">Column three</p>
  </div>
</div>`,
    css: `
.cols-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
  padding: 32px 24px;
}

.cols-3-item {
  min-height: 80px;
}

.cols-3-text {
  margin: 0;
  color: var(--muted);
}

@media (max-width: 680px) {
  .cols-3 {
    grid-template-columns: minmax(0, 1fr);
    padding: 24px 20px;
  }
}`,
  },
  {
    id: 'cols-4',
    label: '4 columns',
    category: 'Layout',
    icon: 'columns4',
    html: `
<div class="cols-4">
  <div class="cols-4-item">
    <p class="cols-4-text">Column one</p>
  </div>
  <div class="cols-4-item">
    <p class="cols-4-text">Column two</p>
  </div>
  <div class="cols-4-item">
    <p class="cols-4-text">Column three</p>
  </div>
  <div class="cols-4-item">
    <p class="cols-4-text">Column four</p>
  </div>
</div>`,
    css: `
.cols-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
  padding: 32px 24px;
}

.cols-4-item {
  min-height: 80px;
}

.cols-4-text {
  margin: 0;
  color: var(--muted);
}

@media (max-width: 680px) {
  .cols-4 {
    grid-template-columns: minmax(0, 1fr);
    padding: 24px 20px;
  }
}`,
  },
  {
    id: 'spacer',
    label: 'Spacer',
    category: 'Layout',
    icon: 'spacer',
    html: '<div class="spacer" aria-hidden="true"></div>',
    css: `
.spacer {
  height: 64px;
}

@media (max-width: 680px) {
  .spacer {
    height: 40px;
  }
}`,
  },
  {
    id: 'divider',
    label: 'Divider',
    category: 'Layout',
    icon: 'divider',
    html: '<hr class="divider">',
    css: `
.divider {
  margin: 32px auto;
  border: 0;
  border-top: 1px solid var(--line);
}`,
  },
];
