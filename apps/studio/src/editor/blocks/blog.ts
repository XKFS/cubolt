import type { BlockDefinition } from './types';

export const BLOG_BLOCKS: BlockDefinition[] = [
  {
    id: 'blog-grid',
    label: 'Post grid',
    category: 'Blog',
    icon: 'blog',
    html: `
<section class="blog-grid">
  <div class="blog-grid-inner">
    <div class="blog-grid-head">
      <h2 class="blog-grid-title">From the journal</h2>
      <a class="blog-grid-more" href="#">All posts</a>
    </div>
    <div class="blog-grid-grid">
      <article class="blog-grid-card">
        <img
          class="blog-grid-image"
          src="https://placehold.co/640x400/e2e8f0/334155?text=Post+one"
          alt="Post preview"
          width="640"
          height="400"
        >
        <div class="blog-grid-body">
          <p class="blog-grid-meta">Design · 6 min read</p>
          <h3 class="blog-grid-name"><a class="blog-grid-link" href="#">Spacing is the interface</a></h3>
          <p class="blog-grid-text">A practical look at rhythm, measure, and why the gaps matter more than the type.</p>
        </div>
      </article>
      <article class="blog-grid-card">
        <img
          class="blog-grid-image"
          src="https://placehold.co/640x400/e2e8f0/334155?text=Post+two"
          alt="Post preview"
          width="640"
          height="400"
        >
        <div class="blog-grid-body">
          <p class="blog-grid-meta">Code · 4 min read</p>
          <h3 class="blog-grid-name"><a class="blog-grid-link" href="#">Exporting HTML people can read</a></h3>
          <p class="blog-grid-text">What gets stripped, what gets kept, and the rules behind the formatter.</p>
        </div>
      </article>
      <article class="blog-grid-card">
        <img
          class="blog-grid-image"
          src="https://placehold.co/640x400/e2e8f0/334155?text=Post+three"
          alt="Post preview"
          width="640"
          height="400"
        >
        <div class="blog-grid-body">
          <p class="blog-grid-meta">Process · 8 min read</p>
          <h3 class="blog-grid-name"><a class="blog-grid-link" href="#">Design and code, one document</a></h3>
          <p class="blog-grid-text">Why two views of the same model beat a one-way hand-off.</p>
        </div>
      </article>
    </div>
  </div>
</section>`,
    css: `
.blog-grid {
  padding: clamp(48px, 7vw, 88px) 24px;
  background: #ffffff;
}

.blog-grid-inner {
  max-width: 1080px;
  margin: 0 auto;
}

.blog-grid-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 28px;
}

.blog-grid-title {
  margin: 0;
  font-size: clamp(26px, 3.4vw, 38px);
  line-height: 1.14;
  letter-spacing: -0.03em;
}

.blog-grid-more {
  color: var(--accent);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
}

.blog-grid-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
}

.blog-grid-card {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: #ffffff;
}

.blog-grid-image {
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
}

.blog-grid-body {
  padding: 20px;
}

.blog-grid-meta {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.blog-grid-name {
  margin: 0 0 8px;
  font-size: 18px;
  line-height: 1.3;
  letter-spacing: -0.01em;
}

.blog-grid-link {
  color: var(--ink);
  text-decoration: none;
}

.blog-grid-link:hover {
  color: var(--accent);
}

.blog-grid-text {
  margin: 0;
  color: var(--muted);
  font-size: 15px;
}

@media (max-width: 680px) {
  .blog-grid {
    padding: 48px 20px;
  }

  .blog-grid-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}`,
  },
  {
    id: 'blog-featured',
    label: 'Featured post',
    category: 'Blog',
    icon: 'featured',
    html: `
<section class="blog-featured">
  <a class="blog-featured-card" href="#">
    <figure class="blog-featured-media">
      <img
        class="blog-featured-image"
        src="https://placehold.co/800x600/e0e7ff/3730a3?text=Featured"
        alt="Featured post preview"
        width="800"
        height="600"
      >
    </figure>
    <div class="blog-featured-copy">
      <p class="blog-featured-meta">Featured · 12 min read</p>
      <h2 class="blog-featured-title">The quiet work of making a page feel finished</h2>
      <p class="blog-featured-text">
        Most of the polish is not in the components. It is in the spacing, the
        contrast, and the confidence to remove one more thing.
      </p>
      <span class="blog-featured-action">Read the story →</span>
    </div>
  </a>
</section>`,
    css: `
.blog-featured {
  padding: clamp(40px, 6vw, 72px) 24px;
  background: var(--surface);
}

.blog-featured-card {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  align-items: stretch;
  max-width: 1000px;
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 20px;
  background: #ffffff;
  color: inherit;
  text-decoration: none;
}

.blog-featured-media {
  margin: 0;
}

.blog-featured-image {
  width: 100%;
  height: 100%;
  min-height: 280px;
  object-fit: cover;
}

.blog-featured-copy {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: clamp(24px, 4vw, 48px);
}

.blog-featured-meta {
  margin: 0 0 10px;
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.blog-featured-title {
  margin: 0 0 12px;
  font-size: clamp(26px, 3.4vw, 36px);
  line-height: 1.15;
  letter-spacing: -0.03em;
}

.blog-featured-text {
  margin: 0 0 20px;
  color: var(--muted);
  font-size: 16px;
}

.blog-featured-action {
  color: var(--accent);
  font-size: 14px;
  font-weight: 600;
}

@media (max-width: 680px) {
  .blog-featured {
    padding: 40px 20px;
  }

  .blog-featured-card {
    grid-template-columns: minmax(0, 1fr);
  }

  .blog-featured-image {
    min-height: 0;
    aspect-ratio: 16 / 10;
  }
}`,
  },
  {
    id: 'article-header',
    label: 'Article header',
    category: 'Blog',
    icon: 'article',
    html: `
<header class="article-header">
  <div class="article-header-inner">
    <p class="article-header-category">Engineering</p>
    <h1 class="article-header-title">What we learned rewriting the exporter</h1>
    <p class="article-header-lead">
      Three months of edge cases, one invariant, and the formatting rules that
      finally made the output predictable.
    </p>
    <div class="article-header-meta">
      <span class="article-header-avatar" aria-hidden="true">JK</span>
      <span class="article-header-author">Jamie Kim</span>
      <span class="article-header-dot" aria-hidden="true">·</span>
      <time class="article-header-date" datetime="2026-11-20">November 20, 2026</time>
    </div>
  </div>
</header>`,
    css: `
.article-header {
  padding: clamp(48px, 7vw, 88px) 24px clamp(28px, 4vw, 40px);
  background: #ffffff;
}

.article-header-inner {
  max-width: 760px;
  margin: 0 auto;
}

.article-header-category {
  margin: 0 0 12px;
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.article-header-title {
  margin: 0 0 16px;
  font-size: clamp(34px, 4.8vw, 54px);
  line-height: 1.06;
  letter-spacing: -0.03em;
}

.article-header-lead {
  margin: 0 0 24px;
  color: var(--muted);
  font-size: 19px;
}

.article-header-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 14px;
}

.article-header-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 12px;
  font-weight: 700;
  line-height: 34px;
  text-align: center;
}

.article-header-author {
  color: var(--ink);
  font-weight: 600;
}

.article-header-dot {
  color: var(--line);
}`,
  },
];
