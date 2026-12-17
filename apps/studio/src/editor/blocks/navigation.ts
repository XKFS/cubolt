import type { BlockDefinition } from './types';

export const NAVIGATION_BLOCKS: BlockDefinition[] = [
  {
    id: 'nav-simple',
    label: 'Simple nav',
    category: 'Navigation',
    icon: 'nav',
    html: `
<header class="nav-simple">
  <div class="nav-simple-inner">
    <a class="nav-simple-brand" href="#">Northwind</a>
    <nav class="nav-simple-links" aria-label="Primary">
      <a class="nav-simple-link" href="#">Product</a>
      <a class="nav-simple-link" href="#">Pricing</a>
      <a class="nav-simple-link" href="#">Docs</a>
    </nav>
    <a class="btn btn-ghost nav-simple-action" href="#">Sign in</a>
  </div>
</header>`,
    css: `
.nav-simple {
  padding: 0 24px;
  border-bottom: 1px solid var(--line);
  background: #ffffff;
}

.nav-simple-inner {
  display: flex;
  align-items: center;
  gap: 28px;
  flex-wrap: wrap;
  max-width: 1080px;
  min-height: 68px;
  margin: 0 auto;
  padding: 12px 0;
}

.nav-simple-brand {
  color: var(--ink);
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.02em;
  text-decoration: none;
}

.nav-simple-links {
  display: flex;
  gap: 22px;
  flex-wrap: wrap;
}

.nav-simple-link {
  color: var(--ink-soft);
  font-size: 15px;
  text-decoration: none;
}

.nav-simple-link:hover {
  color: var(--accent);
}

.nav-simple-action {
  margin-left: auto;
  padding: 8px 16px;
  font-size: 14px;
}

@media (max-width: 680px) {
  .nav-simple {
    padding: 0 20px;
  }

  .nav-simple-action {
    margin-left: 0;
  }
}`,
  },
  {
    id: 'nav-cta',
    label: 'Nav + CTA',
    category: 'Navigation',
    icon: 'navCta',
    html: `
<header class="nav-cta">
  <div class="nav-cta-inner">
    <a class="nav-cta-brand" href="#">Northwind</a>
    <nav class="nav-cta-links" aria-label="Primary">
      <a class="nav-cta-link" href="#">Features</a>
      <a class="nav-cta-link" href="#">Customers</a>
      <a class="nav-cta-link" href="#">Pricing</a>
      <a class="nav-cta-link" href="#">About</a>
    </nav>
    <a class="btn nav-cta-action" href="#">Start free</a>
  </div>
</header>`,
    css: `
.nav-cta {
  padding: 0 24px;
  border-bottom: 1px solid var(--line);
  background: #ffffff;
}

.nav-cta-inner {
  display: flex;
  align-items: center;
  gap: 32px;
  flex-wrap: wrap;
  max-width: 1080px;
  min-height: 72px;
  margin: 0 auto;
  padding: 12px 0;
}

.nav-cta-brand {
  color: var(--ink);
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.02em;
  text-decoration: none;
}

.nav-cta-links {
  display: flex;
  gap: 22px;
  flex-wrap: wrap;
}

.nav-cta-link {
  color: var(--ink-soft);
  font-size: 15px;
  text-decoration: none;
}

.nav-cta-link:hover {
  color: var(--accent);
}

.nav-cta-action {
  margin-left: auto;
  padding: 10px 18px;
  font-size: 14px;
}

@media (max-width: 680px) {
  .nav-cta {
    padding: 0 20px;
  }

  .nav-cta-action {
    margin-left: 0;
  }
}`,
  },
  {
    id: 'nav-centered',
    label: 'Centered nav',
    category: 'Navigation',
    icon: 'navCentered',
    html: `
<header class="nav-centered">
  <nav class="nav-centered-inner" aria-label="Primary">
    <div class="nav-centered-side">
      <a class="nav-centered-link" href="#">Shop</a>
      <a class="nav-centered-link" href="#">Journal</a>
    </div>
    <a class="nav-centered-brand" href="#">Northwind</a>
    <div class="nav-centered-side nav-centered-side-end">
      <a class="nav-centered-link" href="#">Account</a>
      <a class="nav-centered-link" href="#">Cart (0)</a>
    </div>
  </nav>
</header>`,
    css: `
.nav-centered {
  padding: 0 24px;
  border-bottom: 1px solid var(--line);
  background: #ffffff;
}

.nav-centered-inner {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 16px;
  max-width: 1080px;
  min-height: 72px;
  margin: 0 auto;
}

.nav-centered-side {
  display: flex;
  gap: 20px;
  flex-wrap: wrap;
}

.nav-centered-side-end {
  justify-content: flex-end;
}

.nav-centered-brand {
  color: var(--ink);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  text-decoration: none;
}

.nav-centered-link {
  color: var(--ink-soft);
  font-size: 14px;
  text-decoration: none;
}

.nav-centered-link:hover {
  color: var(--accent);
}

@media (max-width: 680px) {
  .nav-centered {
    padding: 0 20px;
  }

  .nav-centered-inner {
    grid-template-columns: 1fr;
    justify-items: center;
    gap: 10px;
    padding: 16px 0;
  }

  .nav-centered-side,
  .nav-centered-side-end {
    justify-content: center;
  }
}`,
  },
  {
    id: 'breadcrumbs',
    label: 'Breadcrumbs',
    category: 'Navigation',
    icon: 'breadcrumbs',
    html: `
<nav class="breadcrumbs" aria-label="Breadcrumb">
  <ol class="breadcrumbs-list">
    <li class="breadcrumbs-item"><a class="breadcrumbs-link" href="#">Home</a></li>
    <li class="breadcrumbs-item"><a class="breadcrumbs-link" href="#">Library</a></li>
    <li class="breadcrumbs-item"><span class="breadcrumbs-current" aria-current="page">Current page</span></li>
  </ol>
</nav>`,
    css: `
.breadcrumbs {
  padding: 0 24px;
}

.breadcrumbs-list {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  max-width: 1080px;
  margin: 0 auto;
  padding: 16px 0;
  list-style: none;
}

.breadcrumbs-item {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 14px;
}

.breadcrumbs-item + .breadcrumbs-item::before {
  content: "/";
  color: var(--line);
}

.breadcrumbs-link {
  color: var(--muted);
  text-decoration: none;
}

.breadcrumbs-link:hover {
  color: var(--accent);
}

.breadcrumbs-current {
  color: var(--ink);
  font-weight: 500;
}`,
  },
  {
    id: 'pagination',
    label: 'Pagination',
    category: 'Navigation',
    icon: 'pagination',
    html: `
<nav class="pagination" aria-label="Pagination">
  <a class="pagination-link pagination-prev" href="#">Previous</a>
  <a class="pagination-link is-current" href="#" aria-current="page">1</a>
  <a class="pagination-link" href="#">2</a>
  <a class="pagination-link" href="#">3</a>
  <span class="pagination-gap">…</span>
  <a class="pagination-link" href="#">12</a>
  <a class="pagination-link pagination-next" href="#">Next</a>
</nav>`,
    css: `
.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 24px;
}

.pagination-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 38px;
  height: 38px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 9px;
  color: var(--ink-soft);
  font-size: 14px;
  text-decoration: none;
}

.pagination-link:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.pagination-link.is-current {
  border-color: var(--accent);
  background: var(--accent);
  color: #ffffff;
}

.pagination-gap {
  padding: 0 4px;
  color: var(--muted);
}

.pagination-prev,
.pagination-next {
  padding: 0 16px;
}`,
  },
];
