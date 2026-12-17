import type { BlockDefinition } from './types';

export const FAQ_BLOCKS: BlockDefinition[] = [
  {
    id: 'faq',
    label: 'FAQ',
    category: 'FAQ',
    icon: 'faq',
    html: `
<section class="faq">
  <div class="faq-inner">
    <div class="faq-head">
      <p class="eyebrow">Questions</p>
      <h2 class="faq-title">Answers before you ask</h2>
      <p class="faq-lead">Still stuck? <a class="faq-link" href="#">Send us a note</a> and a person will reply.</p>
    </div>
    <div class="faq-list">
      <details class="faq-item">
        <summary class="faq-question">Is the exported code really clean?</summary>
        <p class="faq-answer">
          Yes. The exporter drops editor attributes, converts generated ids into
          classes where needed, collapses shorthands, and normalises colours.
          The result is ordinary HTML and CSS.
        </p>
      </details>
      <details class="faq-item">
        <summary class="faq-question">Can I edit the code and keep the canvas?</summary>
        <p class="faq-answer">
          Both views edit the same document. Typing in the code panel parses back
          into components on pause, and canvas changes appear in the editor.
        </p>
      </details>
      <details class="faq-item">
        <summary class="faq-question">Do blocks bring their own styles?</summary>
        <p class="faq-answer">
          Each block ships the CSS for its classes. The styles are added when the
          block is dropped and merged with rules that already exist, so the same
          block can be used more than once without duplicates.
        </p>
      </details>
      <details class="faq-item">
        <summary class="faq-question">What happens to unused sections?</summary>
        <p class="faq-answer">
          Their CSS stays in the document, which is how GrapesJS models styles.
          The export reports unused rules as diagnostics instead of silently
          deleting them.
        </p>
      </details>
    </div>
  </div>
</section>`,
    css: `
.faq {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: #ffffff;
}

.faq-inner {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: clamp(28px, 4vw, 56px);
  max-width: 1000px;
  margin: 0 auto;
}

.faq-title {
  margin: 0 0 12px;
  font-size: clamp(28px, 3.6vw, 40px);
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.faq-lead {
  margin: 0;
  color: var(--muted);
  font-size: 15px;
}

.faq-link {
  color: var(--accent);
  font-weight: 600;
  text-decoration: none;
}

.faq-list {
  border-top: 1px solid var(--line);
}

.faq-item {
  border-bottom: 1px solid var(--line);
}

.faq-question {
  padding: 18px 0;
  color: var(--ink);
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  list-style: none;
}

.faq-question::-webkit-details-marker {
  display: none;
}

.faq-question::after {
  content: "+";
  float: right;
  color: var(--muted);
  font-weight: 400;
}

.faq-item[open] .faq-question::after {
  content: "−";
}

.faq-answer {
  margin: 0;
  padding: 0 0 20px;
  color: var(--muted);
  font-size: 15px;
  line-height: 1.7;
}

@media (max-width: 680px) {
  .faq {
    padding: 48px 20px;
  }

  .faq-inner {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
];
