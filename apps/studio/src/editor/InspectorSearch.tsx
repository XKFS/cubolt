import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { CloseIcon, SearchIcon } from '../chrome/icons';

export type InspectorSearchTab = 'style' | 'settings';

export interface InspectorSearchResult {
  id: string;
  tab: InspectorSearchTab;
  title: string;
  path: string[];
  selector: string;
  chain: string[];
  match: string;
  score: number;
  order: number;
}

interface IndexedSection extends InspectorSearchResult {
  haystack: string;
  titleKey: string;
  terms: string[];
}

const TOGGLE_ATTRS = [
  'data-lay-group',
  'data-sz-group',
  'data-ty-group',
  'data-dec-group',
  'data-anim-group',
  'data-bp-group',
  'data-sp-group',
];

const LABEL_SELECTOR = [
  '.cb-label',
  '.feat-row__label',
  '.gjs-sm-label',
  '.ty-label',
  '.gjs-label',
  '.gjs-label-wrp',
].join(', ');

const PROP_ATTRS = [
  'data-style-input',
  'data-prop-row',
  'data-unit-for',
  'data-dec',
  'data-anim',
  'data-ty-opt',
  'data-sp-side',
];

const normalize = (value: string | null | undefined) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const escapeAttr = (value: string) => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

const directToggle = (group: HTMLElement): HTMLElement | null => {
  const head = group.firstElementChild;
  if (!head || !head.classList.contains('cb-group__head')) return null;
  for (const child of Array.from(head.children)) {
    if (child.classList.contains('cb-group__toggle')) return child as HTMLElement;
  }
  return null;
};

const toggleTitle = (toggle: HTMLElement) =>
  String(toggle.textContent ?? '')
    .replace(/\s+/g, ' ')
    .trim();

const selectorForToggle = (toggle: HTMLElement): string | null => {
  for (const attr of TOGGLE_ATTRS) {
    if (!toggle.hasAttribute(attr)) continue;
    const value = toggle.getAttribute(attr) || '';
    return value ? `[${attr}="${escapeAttr(value)}"]` : `[${attr}]`;
  }
  if (toggle.closest('.cb-inspector__selector')) {
    return '.cb-inspector__selector > .cb-group__head .cb-group__toggle';
  }
  if (toggle.closest('.cb-inspector__attributes')) {
    return '.cb-inspector__attributes > .cb-group__head .cb-group__toggle';
  }
  return null;
};

const parentGroup = (group: HTMLElement): HTMLElement | null => {
  const parent = group.parentElement;
  return parent ? parent.closest<HTMLElement>('.cb-group') : null;
};

const collectTerms = (group: HTMLElement, body: HTMLElement) => {
  const terms: string[] = [];
  const seen = new Set<string>();
  const add = (value: string | null | undefined) => {
    const text = normalize(value);
    if (!text || seen.has(text)) return;
    seen.add(text);
    terms.push(text);
  };

  body.querySelectorAll('*').forEach((node) => {
    if (node.closest('.cb-group') !== group) return;

    PROP_ATTRS.forEach((attr) => {
      const value = node.getAttribute(attr);
      if (!value) return;
      value.split(',').forEach((part) => add(part));
    });

    if (node.matches(LABEL_SELECTOR)) add(node.textContent);
    if (node.matches('input, select, textarea, [role="tab"], [role="button"]')) {
      add(node.getAttribute('aria-label'));
    }
  });

  return terms;
};

function indexInspectorSections(panel: HTMLElement): IndexedSection[] {
  const results: IndexedSection[] = [];
  let order = 0;

  panel.querySelectorAll<HTMLElement>('.cb-group').forEach((group) => {
    const toggle = directToggle(group);
    if (!toggle) return;
    const selector = selectorForToggle(toggle);
    if (!selector) return;

    const title = toggleTitle(toggle);
    const titleKey = normalize(title);
    if (!titleKey) return;

    const pane = group.closest<HTMLElement>('[data-inspector-pane]');
    const tab: InspectorSearchTab = pane?.dataset.inspectorPane === 'settings' ? 'settings' : 'style';

    const path: string[] = [];
    const chain: string[] = [];
    let current: HTMLElement | null = group;
    while (current) {
      const ancestorToggle = directToggle(current);
      const ancestorTitle = ancestorToggle ? toggleTitle(ancestorToggle) : '';
      if (ancestorTitle) path.unshift(ancestorTitle);
      if (ancestorToggle) {
        const ancestorSelector = selectorForToggle(ancestorToggle);
        if (ancestorSelector) chain.unshift(ancestorSelector);
      }
      current = parentGroup(current);
    }

    const body = Array.from(group.children).find(
      (child): child is HTMLElement => child.classList.contains('cb-group__body'),
    );
    const terms = body ? collectTerms(group, body) : [];
    const haystack = [titleKey, ...terms].join(' ');

    results.push({
      id: `${tab}:${selector}:${titleKey}`,
      tab,
      title,
      path,
      selector,
      chain,
      match: '',
      score: 0,
      order,
      haystack,
      titleKey,
      terms,
    });
    order += 1;
  });

  return results;
}

export function searchInspectorSections(panel: HTMLElement | null, rawQuery: string): InspectorSearchResult[] {
  if (!panel) return [];
  const query = normalize(rawQuery);
  if (!query) return [];
  const tokens = query.split(' ').filter(Boolean);
  if (!tokens.length) return [];

  const indexed = indexInspectorSections(panel);
  const matches: IndexedSection[] = [];

  indexed.forEach((section) => {
    if (!tokens.every((token) => section.haystack.includes(token))) return;

    const titleHit = tokens.some((token) => section.titleKey.includes(token));
    let score = 0;
    if (section.titleKey === query) score = 120;
    else if (section.titleKey.startsWith(query)) score = 100;
    else if (section.titleKey.includes(query)) score = 80;
    else if (tokens.every((token) => section.titleKey.includes(token))) score = 65;
    else score = 30;

    if (section.terms.includes(query)) score += 20;
    else if (section.terms.some((term) => term.startsWith(query))) score += 10;

    let match = '';
    if (!titleHit) {
      match =
        section.terms.find(
          (term) => term.includes(query) || tokens.every((token) => term.includes(token)),
        ) ||
        section.terms.find((term) => tokens.some((token) => term.includes(token))) ||
        '';
    }

    matches.push({ ...section, score, match });
  });

  matches.sort((a, b) => b.score - a.score || a.order - b.order);
  return matches.slice(0, 30).map(({ haystack: _h, titleKey: _t, terms: _terms, ...section }) => section);
}

export function revealInspectorSection(panel: HTMLElement, result: InspectorSearchResult): boolean {
  const findToggle = () => panel.querySelector<HTMLElement>(result.selector);
  const toggle = findToggle();
  if (!toggle) return false;

  const sector = toggle.closest<HTMLElement>('.gjs-sm-sector');
  if (sector && !sector.classList.contains('gjs-sm-open')) {
    sector.querySelector<HTMLElement>('.gjs-sm-sector-title')?.click();
  }

  result.chain.forEach((selector) => {
    const item = panel.querySelector<HTMLElement>(selector);
    if (!item) return;
    const group = item.closest<HTMLElement>('.cb-group');
    if (group && !group.classList.contains('is-open') && item.tagName === 'BUTTON') {
      item.click();
    }
  });

  const finalToggle = findToggle();
  const target = finalToggle?.closest<HTMLElement>('.cb-group');
  if (!target) return false;

  panel.querySelectorAll('.is-search-target').forEach((el) => el.classList.remove('is-search-target'));
  target.classList.add('is-search-target');
  window.setTimeout(() => target.classList.remove('is-search-target'), 1500);

  const top =
    panel.scrollTop + target.getBoundingClientRect().top - panel.getBoundingClientRect().top - 8;
  const nextTop = Math.max(0, top);
  if (typeof panel.scrollTo === 'function') {
    panel.scrollTo({ top: nextTop, behavior: 'smooth' });
  } else {
    panel.scrollTop = nextTop;
  }
  return true;
}

interface InspectorSearchProps {
  panelRef: { current: HTMLDivElement | null };
  onSelectTab: (tab: InspectorSearchTab) => void;
}

export function InspectorSearch({ panelRef, onSelectTab }: InspectorSearchProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const results = useMemo(
    () => (open ? searchInspectorSections(panelRef.current, query) : []),
    [open, panelRef, query],
  );

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
        setShowResults(false);
        setQuery('');
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    setShowResults(false);
    setQuery('');
  };

  const choose = (result: InspectorSearchResult | undefined) => {
    if (!result) return;
    setShowResults(false);
    onSelectTab(result.tab);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const panel = panelRef.current;
        if (panel) revealInspectorSection(panel, result);
      });
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (!results.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setShowResults(true);
      setActiveIndex((index) => (index + 1) % results.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setShowResults(true);
      setActiveIndex((index) => (index - 1 + results.length) % results.length);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      setShowResults(true);
      choose(results[Math.min(activeIndex, results.length - 1)]);
    }
  };

  return (
    <div className="cb-inspector__search" ref={rootRef}>
      {open ? (
        <>
          <div className="cb-inspector__search-bar">
            <SearchIcon />
            <input
              ref={inputRef}
              type="search"
              value={query}
              placeholder="Search sections or properties…"
              aria-label="Search inspector sections"
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => {
                setQuery(event.target.value);
                setShowResults(true);
                setActiveIndex(0);
              }}
              onFocus={() => query.trim() && setShowResults(true)}
              onKeyDown={onKeyDown}
            />
            <button
              type="button"
              className="cb-inspector__search-clear"
              aria-label="Close search"
              title="Close search"
              onClick={close}
            >
              <CloseIcon />
            </button>
          </div>
          {showResults && query.trim() ? (
            <div className="cb-inspector__search-results" role="listbox" aria-label="Matching sections">
              {results.length ? (
                results.map((result, index) => {
                  const crumbs = result.path.slice(0, -1);
                  const meta =
                    [crumbs.join(' › '), result.match].filter(Boolean).join(' · ') ||
                    (result.tab === 'settings' ? 'Settings' : 'Style');
                  return (
                    <button
                      key={result.id}
                      type="button"
                      role="option"
                      aria-selected={index === activeIndex}
                      className={`cb-inspector__search-result${index === activeIndex ? ' is-active' : ''}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => choose(result)}
                    >
                      <strong>{result.title}</strong>
                      <small>{meta}</small>
                    </button>
                  );
                })
              ) : (
                <div className="cb-inspector__search-empty">No matching sections</div>
              )}
            </div>
          ) : null}
        </>
      ) : (
        <button
          type="button"
          className="cb-inspector__search-trigger"
          aria-label="Search sections"
          onClick={() => {
            setOpen(true);
            setShowResults(true);
          }}
        >
          <SearchIcon />
          <span>Search sections…</span>
        </button>
      )}
    </div>
  );
}
