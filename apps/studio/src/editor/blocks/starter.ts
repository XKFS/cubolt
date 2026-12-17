import { BASE_CSS } from './base';
import { CTA_BLOCKS } from './cta';
import { FEATURE_BLOCKS } from './features';
import { FOOTER_BLOCKS } from './footer';
import { HERO_BLOCKS } from './hero';
import { NAVIGATION_BLOCKS } from './navigation';
import { SOCIAL_BLOCKS } from './social';
import { UTILITY_BLOCKS } from './utility';
import type { BlockDefinition } from './types';

/**
 * The starter page is assembled from the library itself: what a new project
 * opens with is exactly what the palette produces. This keeps the initial
 * document honest and gives every block a working reference on the canvas.
 */
const STARTER_IDS = [
  'announcement',
  'nav-simple',
  'hero-split',
  'logos',
  'features-3',
  'cta-center',
  'footer-columns',
] as const;

const ALL: BlockDefinition[] = [
  ...NAVIGATION_BLOCKS,
  ...HERO_BLOCKS,
  ...FEATURE_BLOCKS,
  ...SOCIAL_BLOCKS,
  ...CTA_BLOCKS,
  ...FOOTER_BLOCKS,
  ...UTILITY_BLOCKS,
];

const byId = new Map(ALL.map((block) => [block.id, block]));

const starterBlocks = STARTER_IDS.map((id) => {
  const block = byId.get(id);
  if (!block) throw new Error(`Unknown starter block: ${id}`);
  return block;
});

export const STARTER_HTML = starterBlocks.map((block) => block.html.trim()).join('\n\n');

export const STARTER_CSS = [BASE_CSS, ...starterBlocks.map((block) => block.css.trim())].join('\n\n');
