import type { BlockProperties } from 'grapesjs';
import { BASE_CSS } from './base';
import { ICONS, type IconName } from './icons';

/**
 * Palette groups. The order here is also the order of the block array below,
 * and GrapesJS creates categories in first-seen order.
 */
export type BlockCategory =
  | 'Layout'
  | 'Navigation'
  | 'Hero'
  | 'Features'
  | 'Content'
  | 'Media'
  | 'Forms'
  | 'Pricing'
  | 'Social proof'
  | 'Call to action'
  | 'Blog'
  | 'Team'
  | 'FAQ'
  | 'Footer'
  | 'Utility';

export interface BlockDefinition {
  id: string;
  label: string;
  category: BlockCategory;
  icon: IconName;
  /** Semantic markup with authored classes. No inline styles. */
  html: string;
  /** CSS for the classes in `html`. Injected on drop, deduplicated by GrapesJS. */
  css: string;
}

const styleTag = (css: string) => `<style>\n${css.trim()}\n</style>`;

/**
 * Turn library definitions into GrapesJS blocks.
 *
 * The CSS travels inside the block content as a `<style>` tag: GrapesJS's HTML
 * parser extracts it into the CSS composer on drop, so the stylesheet only ever
 * contains what the document actually uses. Rules already present are merged
 * rather than duplicated (the composer parses block content with `extend`).
 * The base tokens are included for every block so a block dropped into an empty
 * document is still self-contained.
 */
export function defineBlocks(definitions: BlockDefinition[]): BlockProperties[] {
  return definitions.map((definition) => ({
    id: definition.id,
    label: definition.label,
    category: definition.category,
    media: ICONS[definition.icon],
    content: `${definition.html.trim()}\n${styleTag(`${BASE_CSS}\n${definition.css}`)}`,
  }));
}
