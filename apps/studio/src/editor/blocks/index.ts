import { BASE_CSS } from './base';
import { BLOG_BLOCKS } from './blog';
import { CONTENT_BLOCKS } from './content';
import { CTA_BLOCKS } from './cta';
import { FAQ_BLOCKS } from './faq';
import { FEATURE_BLOCKS } from './features';
import { FOOTER_BLOCKS } from './footer';
import { FORM_BLOCKS } from './forms';
import { HERO_BLOCKS } from './hero';
import { LAYOUT_BLOCKS } from './layout';
import { MEDIA_BLOCKS } from './media';
import { NAVIGATION_BLOCKS } from './navigation';
import { PRICING_BLOCKS } from './pricing';
import { SOCIAL_BLOCKS } from './social';
import { TEAM_BLOCKS } from './team';
import type { BlockDefinition } from './types';
import { UTILITY_BLOCKS } from './utility';
import { defineBlocks } from './types';

/**
 * Every block in the library. Order matters twice: it is the order inside a
 * category, and categories are created in first-seen order by GrapesJS.
 */
export const BLOCK_LIBRARY: BlockDefinition[] = [
  ...LAYOUT_BLOCKS,
  ...NAVIGATION_BLOCKS,
  ...HERO_BLOCKS,
  ...FEATURE_BLOCKS,
  ...CONTENT_BLOCKS,
  ...MEDIA_BLOCKS,
  ...FORM_BLOCKS,
  ...PRICING_BLOCKS,
  ...SOCIAL_BLOCKS,
  ...CTA_BLOCKS,
  ...BLOG_BLOCKS,
  ...TEAM_BLOCKS,
  ...FAQ_BLOCKS,
  ...FOOTER_BLOCKS,
  ...UTILITY_BLOCKS,
];

/** Blocks registered with the GrapesJS BlockManager. */
export const SITE_BLOCKS = defineBlocks(BLOCK_LIBRARY);

export const BLOCK_COUNT = BLOCK_LIBRARY.length;

export const BLOCK_CATEGORIES = [...new Set(BLOCK_LIBRARY.map((block) => block.category))];

export { STARTER_CSS, STARTER_HTML } from './starter';
