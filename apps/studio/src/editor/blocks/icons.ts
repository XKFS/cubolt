/**
 * Line icons for the block palette. They are inline SVG so the palette needs
 * no icon font, sprite, or network request. None of them ship in the export:
 * they are block metadata, not content.
 */
const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const columns = (count: number) => {
  const gap = 2;
  const width = (18 - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => {
    const x = 3 + i * (width + gap);
    return `<rect x="${x.toFixed(2)}" y="5" width="${width.toFixed(2)}" height="14" rx="1.2"/>`;
  }).join('');
};

export const ICONS = {
  section: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>'),
  container: svg('<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 3"/>'),
  columns2: svg(columns(2)),
  columns3: svg(columns(3)),
  columns4: svg(columns(4)),
  spacer: svg('<path d="M12 3v18M8 6l4-3 4 3M8 18l4 3 4-3"/>'),
  divider: svg('<path d="M3 12h18"/><path d="M6 7h12M6 17h12" opacity="0.35"/>'),

  nav: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/><circle cx="7" cy="7" r="0.6"/><path d="M12 7h6"/>'),
  navCta: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/><rect x="14" y="6" width="5" height="2" rx="1"/>'),
  navCentered: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/><path d="M6 7h3M15 7h3"/><path d="M10 7h4"/>'),
  breadcrumbs: svg('<path d="M4 12h4M10 12h4M16 12h4"/><path d="M8 8l4 4-4 4M14 8l4 4-4 4"/>'),
  pagination: svg('<path d="M6 12h12"/><rect x="3" y="8" width="4" height="8" rx="1"/><rect x="17" y="8" width="4" height="8" rx="1"/>'),
  announcement: svg('<path d="M4 10v4h4l6 4V6l-6 4H4z"/><path d="M17 9l3 3-3 3"/>'),

  hero: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 10h8M8 14h5"/><rect x="8" y="16" width="4" height="2" rx="1"/>'),
  heroSplit: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M6 9h5M6 13h5M6 17h3"/><rect x="13" y="7" width="5" height="10" rx="1"/>'),
  heroImage: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.2"/><path d="M21 16l-5-5-6 6"/><path d="M6 13h4"/>'),
  heroStats: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M6 9h5M6 13h4"/><path d="M15 10v6M18 12v4M12 13v3"/>'),
  heroMinimal: svg('<path d="M4 8h16M4 12h10M4 16h6"/>'),

  features: svg('<rect x="3" y="4" width="5" height="5" rx="1"/><rect x="10" y="4" width="5" height="5" rx="1"/><rect x="17" y="4" width="4" height="5" rx="1"/><path d="M3 13h6M3 17h9M14 13h7M14 17h5"/>'),
  featuresGrid: svg('<rect x="3" y="4" width="7" height="7" rx="1"/><rect x="14" y="4" width="7" height="7" rx="1"/><rect x="3" y="13" width="7" height="7" rx="1"/><rect x="14" y="13" width="7" height="7" rx="1"/>'),
  featureSplit: svg('<rect x="3" y="4" width="8" height="16" rx="1.5"/><path d="M14 7h7M14 11h7M14 15h5"/>'),
  featureRows: svg('<rect x="3" y="4" width="7" height="6" rx="1"/><path d="M13 5h8M13 8h6"/><rect x="14" y="14" width="7" height="6" rx="1"/><path d="M3 15h8M3 18h6"/>'),
  featureCheck: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>'),

  heading: svg('<path d="M5 6v12M13 6v12M5 12h8"/>'),
  paragraph: svg('<path d="M4 7h16M4 11h16M4 15h12M4 19h8"/>'),
  quote: svg('<path d="M7 8h4v4a4 4 0 0 1-4 4M15 8h4v4a4 4 0 0 1-4 4"/>'),
  list: svg('<path d="M9 7h11M9 12h11M9 17h11"/><circle cx="4.5" cy="7" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="17" r="1"/>'),
  checklist: svg('<path d="M4 7l1.5 1.5L8 6M10 7h10M4 13l1.5 1.5L8 12M10 13h10M4 19l1.5 1.5L8 18M10 19h10"/>'),
  richText: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M11 4v16"/><path d="M6 9h3M6 13h3M14 9h4M14 13h4M14 17h2"/>'),
  table: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/>'),
  code: svg('<path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/>'),
  callout: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.5"/>'),
  badge: svg('<rect x="4" y="8" width="16" height="8" rx="4"/><circle cx="8" cy="12" r="1"/>'),

  image: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M21 16l-5-5-6 6"/>'),
  figure: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M6 19h9M6 21h6"/>'),
  gallery: svg('<rect x="3" y="5" width="7" height="7" rx="1"/><rect x="12" y="5" width="9" height="7" rx="1"/><rect x="3" y="14" width="9" height="6" rx="1"/><rect x="14" y="14" width="7" height="6" rx="1"/>'),
  video: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3V9z"/>'),
  logos: svg('<circle cx="6" cy="12" r="3"/><circle cx="12" cy="12" r="3"/><circle cx="18" cy="12" r="3"/>'),

  form: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10"/><rect x="7" y="16" width="5" height="2" rx="1"/>'),
  search: svg('<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>'),
  login: svg('<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 12h6M12 9v6"/>'),
  input: svg('<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7 11v2"/>'),
  button: svg('<rect x="3" y="8" width="18" height="8" rx="4"/>'),
  newsletter: svg('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 8l9 6 9-6"/>'),

  pricing: svg('<rect x="3" y="5" width="5" height="14" rx="1"/><rect x="9.5" y="3" width="5" height="16" rx="1"/><rect x="16" y="5" width="5" height="14" rx="1"/>'),
  priceCard: svg('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h4"/><rect x="8" y="15" width="5" height="2" rx="1"/>'),

  testimonials: svg('<rect x="3" y="5" width="7" height="9" rx="1.5"/><rect x="14" y="5" width="7" height="9" rx="1.5"/><path d="M5 17h5M15 17h4"/>'),
  stats: svg('<path d="M4 20V10M9 20V6M14 20V13M19 20V4"/>'),
  rating: svg('<path d="M12 3l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.9-5.4 2.9 1-6L3.3 9.4l6-.9L12 3z"/>'),

  cta: svg('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h6M7 14h4"/><rect x="15" y="10" width="4" height="4" rx="1"/>'),
  ctaSplit: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14"/><path d="M6 10h3M6 14h2"/><rect x="15" y="9" width="3" height="5" rx="1"/>'),
  app: svg('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M10 6h4M11 18h2"/>'),

  blog: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="6" y="7" width="5" height="4" rx="1"/><path d="M13 8h5M13 11h4M6 14h12M6 17h8"/>'),
  featured: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="6" y="7" width="6" height="10" rx="1"/><path d="M15 8h3M15 12h3M15 16h2"/>'),
  article: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),

  team: svg('<circle cx="9" cy="9" r="3"/><circle cx="17" cy="9" r="2.3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c3 .3 5 2.6 5 5.5"/>'),
  member: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>'),

  faq: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17v.5"/>'),

  footer: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16h18"/><path d="M6 19h4M14 19h4"/>'),
  footerColumns: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15h18"/><path d="M6 17v1M10 17v1M14 17v1M18 17v1"/>'),
  footerNewsletter: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/><rect x="12" y="16" width="6" height="2" rx="1"/>'),

  social: svg('<path d="M9 15l6-6"/><path d="M8 13l-2 2a3.5 3.5 0 0 0 5 5l2-2"/><path d="M16 11l2-2a3.5 3.5 0 0 0-5-5l-2 2"/>'),
} as const;

export type IconName = keyof typeof ICONS;
