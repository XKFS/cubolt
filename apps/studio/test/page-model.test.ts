import { describe, expect, it } from 'vitest';
import {
  addPage,
  canonicalPath,
  clearLinksToPage,
  collectPageLinks,
  countLinks,
  duplicatePage,
  internalHrefPath,
  normalizePagePath,
  pageOutputFile,
  readComponentLink,
  readPageEntries,
  relativePageLink,
  removePage,
  resolveHrefToPage,
  setComponentPageLink,
  setPageMeta,
  stampLinksToPage,
  uniquePagePath,
} from '../src/pages/page-model';

interface FakeComponentOptions {
  id: string;
  tagName?: string;
  attributes?: Record<string, string>;
  content?: string;
  children?: FakeComponent[];
}

function fakeComponent(options: FakeComponentOptions) {
  const attributes = { ...(options.attributes ?? {}) };
  const children = options.children ?? [];
  const component = {
    tagName: options.tagName ?? 'div',
    content: options.content ?? '',
    getId: () => options.id,
    get(key: string) {
      if (key === 'tagName') return this.tagName;
      if (key === 'content') return this.content;
      if (key === 'attributes') return { ...attributes };
      return undefined;
    },
    set(key: string, value: unknown) {
      if (key === 'tagName') this.tagName = String(value);
      return this;
    },
    getAttributes: () => ({ ...attributes }),
    setAttributes(next: Record<string, unknown>) {
      for (const key of Object.keys(attributes)) delete attributes[key];
      Object.assign(attributes, next);
      return this;
    },
    attributes: () => attributes,
    components() {
      return {
        length: children.length,
        forEach: (cb: (child: FakeComponent) => void) => children.forEach(cb),
        map: <U>(cb: (child: FakeComponent) => U) => children.map(cb),
      };
    },
    toJSON: () => ({ id: options.id, tagName: component.tagName }),
  };
  return component;
}

type FakeComponent = ReturnType<typeof fakeComponent>;

interface FakePageOptions {
  id: string;
  name: string;
  path?: string;
  title?: string;
  children?: FakeComponent[];
}

function fakeEditor(pageOptions: FakePageOptions[]) {
  let selected = pageOptions[0]?.id;
  const pages = pageOptions.map((options) => {
    let name = options.name;
    let cubolt: Record<string, unknown> | undefined = options.path
      ? {
          name: options.name,
          path: options.path,
          title: options.title ?? options.name,
        }
      : undefined;
    const root = fakeComponent({ id: `${options.id}-root`, children: options.children ?? [] });

    return {
      getId: () => options.id,
      get: (key: string) => (key === 'cubolt' ? cubolt : key === 'name' ? name : undefined),
      set(key: string, value: unknown) {
        if (key === 'cubolt') cubolt = value as Record<string, unknown>;
        if (key === 'name') name = String(value);
        return this;
      },
      getName: () => name,
      getMainComponent: () => root,
      root,
    };
  });

  return {
    Pages: {
      getAll: () => pages,
      getSelected: () => pages.find((page) => page.getId() === selected),
      select(id: string) {
        selected = id;
      },
      add(props: Record<string, unknown>) {
        const page = {
          getId: () => `page-${pages.length + 1}`,
          get: (key: string) => props[key],
          set: () => page,
          getName: () => String(props.name ?? ''),
          getMainComponent: () => fakeComponent({ id: `page-${pages.length + 1}-root` }),
        };
        pages.push(page as (typeof pages)[number]);
        return page;
      },
      remove(page: { getId(): string }) {
        const index = pages.findIndex((entry) => entry.getId() === page.getId());
        if (index >= 0) pages.splice(index, 1);
      },
    },
  };
}

describe('page paths', () => {
  it('normalizes directory and file paths', () => {
    expect(normalizePagePath('')).toBe('/');
    expect(normalizePagePath('about')).toBe('/about/');
    expect(normalizePagePath('/about')).toBe('/about/');
    expect(normalizePagePath('\\blog\\post\\')).toBe('/blog/post/');
    expect(normalizePagePath('/about.html?x=1#top')).toBe('/about.html');
    expect(normalizePagePath('/docs/intro.HTM')).toBe('/docs/intro.HTM');
    expect(() => normalizePagePath('/../secret')).toThrow(/cannot contain/);
  });

  it('maps page paths to bundle files', () => {
    expect(pageOutputFile('/')).toBe('index.html');
    expect(pageOutputFile('/about/')).toBe('about/index.html');
    expect(pageOutputFile('/blog/post/')).toBe('blog/post/index.html');
    expect(pageOutputFile('/about.html')).toBe('about.html');
  });

  it('builds relative links between bundle pages', () => {
    expect(relativePageLink('/', '/about/')).toBe('about/');
    expect(relativePageLink('/about/', '/')).toBe('../');
    expect(relativePageLink('/about/', '/contact/')).toBe('../contact/');
    expect(relativePageLink('/blog/post/', '/blog/')).toBe('../');
    expect(relativePageLink('/blog/', '/blog/post/')).toBe('post/');
    expect(relativePageLink('/about.html', '/')).toBe('./');
    expect(relativePageLink('/about.html', '/contact.html')).toBe('contact.html');
  });

  it('avoids duplicate paths', () => {
    expect(uniquePagePath('/about/', ['/about/'])).toBe('/about-2/');
    expect(uniquePagePath('/', ['/'])).toBe('/page-2/');
    expect(uniquePagePath('/about/index.html', ['/about/'])).toBe('/about-2/');
  });

  it('canonicalizes index files and trailing slashes', () => {
    expect(canonicalPath('/about')).toBe('/about/');
    expect(canonicalPath('/about/index.html')).toBe('/about/');
    expect(canonicalPath('/about.html')).toBe('/about.html');
  });
});

describe('link resolution', () => {
  const pages = readPageEntries(
    fakeEditor([
      { id: 'home', name: 'Home', path: '/' },
      { id: 'about', name: 'About', path: '/about/' },
      { id: 'contact', name: 'Contact', path: '/contact.html' },
      { id: 'post', name: 'Post', path: '/blog/post/' },
    ]),
  );

  it('resolves relative, absolute and output-file hrefs', () => {
    expect(resolveHrefToPage('about/', '/', pages)?.id).toBe('about');
    expect(resolveHrefToPage('/about/', '/', pages)?.id).toBe('about');
    expect(resolveHrefToPage('about/index.html', '/', pages)?.id).toBe('about');
    expect(resolveHrefToPage('../../contact.html', '/blog/post/', pages)?.id).toBe('contact');
    expect(resolveHrefToPage('../../', '/blog/post/', pages)?.id).toBe('home');
    expect(resolveHrefToPage('https://example.com/about/', '/', pages)).toBeUndefined();
    expect(resolveHrefToPage('#top', '/', pages)).toBeUndefined();
  });

  it('ignores query strings and fragments when matching', () => {
    expect(internalHrefPath('/about/?ref=nav', '/')).toBe('/about/');
    expect(internalHrefPath('post/#comments', '/blog/')).toBe('/blog/post/');
  });

  it('collects outgoing and incoming links with marks and hrefs', () => {
    const homeLink = fakeComponent({
      id: 'a1',
      tagName: 'a',
      attributes: { href: '/about/' },
      content: 'About us',
    });
    const contactLink = fakeComponent({
      id: 'a2',
      tagName: 'a',
      attributes: { href: '/contact/', 'data-cubolt-page': 'contact' },
      content: 'Contact',
    });
    const external = fakeComponent({
      id: 'a3',
      tagName: 'a',
      attributes: { href: 'https://example.com' },
      content: 'Elsewhere',
    });
    const editor = fakeEditor([
      { id: 'home', name: 'Home', path: '/', children: [homeLink, contactLink, external] },
      { id: 'about', name: 'About', path: '/about/' },
      { id: 'contact', name: 'Contact', path: '/contact/' },
    ]);

    const links = collectPageLinks(editor);
    expect(links).toHaveLength(3);
    expect(links[0]).toMatchObject({ targetPageId: 'about', href: '/about/' });
    expect(links[1].targetPageId).toBe('contact');
    expect(links[2]).toMatchObject({ targetPageId: undefined, external: true });
  });

  it('converts a button into an anchor and strips the marker on unlink', () => {
    const button = fakeComponent({
      id: 'btn',
      tagName: 'button',
      content: 'Go',
    });
    const page = readPageEntries(fakeEditor([{ id: 'about', name: 'About', path: '/about/' }]))[0];

    setComponentPageLink(button, page);
    expect(button.get('tagName')).toBe('a');
    expect(button.getAttributes()).toMatchObject({
      href: '/about/',
      'data-cubolt-page': 'about',
    });

    const location = readComponentLink(button);
    expect(location?.pageId).toBe('about');
  });

  it('stamps existing links before a page moves', () => {
    const link = fakeComponent({
      id: 'link',
      tagName: 'a',
      attributes: { href: '/about/' },
      content: 'About',
    });
    const editor = fakeEditor([
      { id: 'home', name: 'Home', path: '/', children: [link] },
      { id: 'about', name: 'About', path: '/about/' },
    ]);

    stampLinksToPage(editor, 'about');
    expect(link.getAttributes()).toMatchObject({ 'data-cubolt-page': 'about' });
  });
});

describe('page records', () => {
  it('updates name, title and path together', () => {
    const editor = fakeEditor([{ id: 'home', name: 'Home', path: '/' }]);
    expect(setPageMeta(editor, 'home', { name: 'Landing', title: 'Welcome' })).toMatchObject({
      name: 'Landing',
      title: 'Welcome',
      path: '/',
    });
    expect(setPageMeta(editor, 'home', { path: '/start/' })?.path).toBe('/start/');
  });

  it('adds and duplicates pages without reusing a path', () => {
    const editor = fakeEditor([{ id: 'home', name: 'Home', path: '/' }]);
    const added = addPage(editor, { name: 'About' });
    expect(added?.path).toBe('/about/');
    const copy = duplicatePage(editor, added!.id);
    expect(copy?.path).not.toBe('/about/');
  });

  it('counts incoming and outgoing page links', () => {
    const link = fakeComponent({
      id: 'a1',
      tagName: 'a',
      attributes: { href: '/about/' },
      content: 'About',
    });
    const editor = fakeEditor([
      { id: 'home', name: 'Home', path: '/', children: [link] },
      { id: 'about', name: 'About', path: '/about/' },
    ]);
    const pages = readPageEntries(editor);
    const counts = countLinks(collectPageLinks(editor), pages);
    expect(counts.get('home')?.outgoing).toBe(1);
    expect(counts.get('about')?.incoming).toBe(1);
  });

  it('unlinks links to a removed page', () => {
    const link = fakeComponent({
      id: 'a1',
      tagName: 'a',
      attributes: { href: '/about/', 'data-cubolt-page': 'about' },
      content: 'About',
    });
    const editor = fakeEditor([
      { id: 'home', name: 'Home', path: '/', children: [link] },
      { id: 'about', name: 'About', path: '/about/' },
    ]);

    expect(removePage(editor, 'about')).toBe(true);
    expect(readPageEntries(editor)).toHaveLength(1);
    expect(link.getAttributes()).not.toHaveProperty('href');
    expect(link.getAttributes()).not.toHaveProperty('data-cubolt-page');
  });

  it('promotes another page to / when the home page is removed', () => {
    const link = fakeComponent({
      id: 'a1',
      tagName: 'a',
      attributes: { href: '/', 'data-cubolt-page': 'home' },
      content: 'Home',
    });
    const editor = fakeEditor([
      { id: 'home', name: 'Home', path: '/' },
      { id: 'about', name: 'About', path: '/about/', children: [link] },
    ]);

    expect(removePage(editor, 'home')).toBe(true);
    const remaining = readPageEntries(editor);
    expect(remaining).toHaveLength(1);
    expect(remaining[0]).toMatchObject({ id: 'about', path: '/' });
    expect(link.getAttributes()).toMatchObject({ href: '/' });
    expect(link.getAttributes()).not.toHaveProperty('data-cubolt-page');
  });

  it('clears links to a page without removing its path', () => {
    const link = fakeComponent({
      id: 'a1',
      tagName: 'a',
      attributes: { href: 'about/' },
      content: 'About',
    });
    const editor = fakeEditor([
      { id: 'home', name: 'Home', path: '/', children: [link] },
      { id: 'about', name: 'About', path: '/about/' },
    ]);

    expect(clearLinksToPage(editor, 'about')).toBe(1);
    expect(link.getAttributes()).toEqual({});
  });
});
