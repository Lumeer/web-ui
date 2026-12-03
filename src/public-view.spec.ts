/*
 * Lumeer: Modern Data Definition and Processing Platform
 *
 * Copyright (C) since 2017 Lumeer.io, s.r.o. and/or its affiliates.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

/*
 * Spec of the standalone embed script `src/public-view.js` (served from a CDN, embedded by third-party pages).
 * The script is executed inside a same-origin iframe which plays the role of the hosting page, so that the script
 * sees its own `document.currentScript`, `data-*` attributes and a `window.location` with a controllable query string.
 */
const SCRIPT_URL = '/public-view.js';

const ORGANIZATION = '5e5a1c2f9d3b4a0001a2b3c4';
const PROJECT = '5e5a1c2f9d3b4a0001a2b3c5';
const VIEW = '1a2b3c4d5e6f7a8b';

const PUBLIC_VIEW_EN = 'https://d2b894al51csxx.cloudfront.net/en/index.html';
const PUBLIC_VIEW_CS = 'https://d2b894al51csxx.cloudfront.net/cs/index.html';

interface HostingPage {
  window: Window;
  document: Document;
  container: HTMLElement;
  alert: jasmine.Spy;
  errors: string[];
}

describe('public-view.js embed script', () => {
  let scriptText: string;
  let frames: HTMLIFrameElement[] = [];

  beforeAll(async () => {
    const response = await fetch(SCRIPT_URL);
    expect(response.ok).toBe(true);
    scriptText = await response.text();
    expect(scriptText).toContain('lumeer_public_view_fce');
  });

  afterEach(() => {
    frames.forEach(frame => frame.remove());
    frames = [];
  });

  async function openHostingPage(query: string): Promise<HostingPage> {
    const frame = document.createElement('iframe');
    // any same-origin resource will do, the point is the query string of the hosting page
    frame.src = `${SCRIPT_URL}${query}`;
    frames.push(frame);
    await new Promise(resolve => {
      frame.addEventListener('load', resolve);
      document.body.appendChild(frame);
    });

    const hostWindow = frame.contentWindow;
    const hostDocument = hostWindow.document;

    // the view embedded by the script must never be loaded from the network during the test
    const meta = hostDocument.createElement('meta');
    meta.setAttribute('http-equiv', 'Content-Security-Policy');
    meta.setAttribute('content', "frame-src 'none'");
    hostDocument.head.appendChild(meta);

    const alert = jasmine.createSpy('alert');
    hostWindow.alert = alert;
    const errors: string[] = [];
    hostWindow.addEventListener('error', event => errors.push(event.message || 'resource error'));

    hostDocument.body.textContent = '';
    const container = hostDocument.createElement('div');
    hostDocument.body.appendChild(container);

    return {window: hostWindow, document: hostDocument, container, alert, errors};
  }

  function includeScript(page: HostingPage, attributes: Record<string, string>) {
    const script = page.document.createElement('script');
    script.setAttribute('type', 'text/javascript');
    Object.keys(attributes).forEach(name => script.setAttribute(name, attributes[name]));
    script.textContent = scriptText;
    page.container.appendChild(script);
  }

  async function runEmbedded(attributes: Record<string, string>, query = ''): Promise<HostingPage> {
    const page = await openHostingPage(query);
    includeScript(page, attributes);
    return page;
  }

  async function runFullScreen(query: string): Promise<HostingPage> {
    const page = await openHostingPage(query);
    includeScript(page, {'data-fs': 'true'});
    return page;
  }

  function iframeSrc(page: HostingPage): string {
    return page.document.querySelector('.lumeer-public iframe')?.getAttribute('src');
  }

  function linkHrefs(page: HostingPage): string[] {
    return Array.from(page.document.querySelectorAll('.lumeer-public a')).map(link => link.getAttribute('href'));
  }

  function expectNoOutput(page: HostingPage) {
    expect(page.document.querySelector('.lumeer-public')).toBeNull();
    expect(page.document.querySelector('iframe')).toBeNull();
    expect(page.document.querySelector('a')).toBeNull();
    expect(page.document.querySelector('img')).toBeNull();
    expect(page.container.children.length).toBe(1); // the script element only
    expect(page.errors).toEqual([]);
  }

  function expectNoInjectedMarkup(page: HostingPage) {
    expect(page.document.querySelector('img:not([src^="blob:"])')).toBeNull();
    expect(page.document.querySelector('[onerror], [onload], [onclick], [onfocus]')).toBeNull();
    expect(page.document.querySelectorAll('script').length).toBe(1);
    expect(page.document.querySelectorAll('iframe').length).toBeLessThanOrEqual(1);
  }

  function wait(milliseconds: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
  }

  describe('full-screen mode', () => {
    it('should not inject markup from a query parameter value and should not forward foreign parameters', async () => {
      const payload = encodeURIComponent('x"><img src=x onerror=alert(1)>');
      const page = await runFullScreen(`?_o=${payload}&utm_source=mail`);
      await wait(300);

      expectNoInjectedMarkup(page);
      expect(page.alert).not.toHaveBeenCalled();
      expect(iframeSrc(page) || '').not.toContain('<img');
      expect(iframeSrc(page) || '').not.toContain('utm_source');
      // the organization id is not valid, so nothing is rendered at all
      expectNoOutput(page);
    });

    it('should not inject markup from a query parameter name', async () => {
      const payload = encodeURIComponent('"><img src=x onerror=alert(2)>');
      const page = await runFullScreen(`?_o=${ORGANIZATION}&_p=${PROJECT}&${payload}=1&utm_source=mail`);
      await wait(300);

      expectNoInjectedMarkup(page);
      expect(page.alert).not.toHaveBeenCalled();
      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_EN}?o=${ORGANIZATION}&p=${PROJECT}&tp=true`);
      expect(page.errors).toEqual([]);
    });

    it('should forward exactly its own parameters', async () => {
      const page = await runFullScreen(
        `?_o=${ORGANIZATION}&_p=${PROJECT}&tp=false&v=${VIEW}&l=cs&utm_source=mail&o=foreign&fbclid=abc`
      );

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_CS}?o=${ORGANIZATION}&p=${PROJECT}&tp=false&v=${VIEW}&l=cs`);
      expect(linkHrefs(page)).toEqual([
        'https://www.lumeer.io/',
        `https://get.lumeer.io/cs/open/${ORGANIZATION}/${PROJECT}`,
      ]);
      expect(page.errors).toEqual([]);
    });

    it('should show the top panel by default and omit a missing view', async () => {
      const page = await runFullScreen(`?_o=${ORGANIZATION}&_p=${PROJECT}`);

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_EN}?o=${ORGANIZATION}&p=${PROJECT}&tp=true`);
      expect(linkHrefs(page)).toEqual([
        'https://www.lumeer.io/',
        `https://get.lumeer.io/en/open/${ORGANIZATION}/${PROJECT}`,
      ]);
    });

    it('should fall back to English for an unknown language', async () => {
      const page = await runFullScreen(`?_o=${ORGANIZATION}&_p=${PROJECT}&l=${encodeURIComponent('../../x')}`);

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_EN}?o=${ORGANIZATION}&p=${PROJECT}&tp=true&l=en`);
      expect(linkHrefs(page)).toEqual([
        'https://www.lumeer.io/',
        `https://get.lumeer.io/en/open/${ORGANIZATION}/${PROJECT}`,
      ]);
    });

    it('should ignore an invalid top panel value', async () => {
      const page = await runFullScreen(`?_o=${ORGANIZATION}&_p=${PROJECT}&tp=${encodeURIComponent('1"x')}`);

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_EN}?o=${ORGANIZATION}&p=${PROJECT}&tp=true`);
    });

    it('should produce no output without the organization and project', async () => {
      expectNoOutput(await runFullScreen(''));
      expectNoOutput(await runFullScreen(`?_o=${ORGANIZATION}`));
    });

    it('should produce no output for an invalid view', async () => {
      const view = encodeURIComponent('a"><svg onload=alert(3)>');
      const page = await runFullScreen(`?_o=${ORGANIZATION}&_p=${PROJECT}&v=${view}`);

      expectNoOutput(page);
      expect(page.document.querySelector('svg')).toBeNull();
    });
  });

  describe('embedded mode', () => {
    const attributes = {'data-o': ORGANIZATION, 'data-p': PROJECT, 'data-v': VIEW, 'data-tp': 'false', 'data-l': 'cs'};

    it('should produce the same URLs as before for valid attributes', async () => {
      const page = await runEmbedded(attributes);

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_CS}?o=${ORGANIZATION}&p=${PROJECT}&tp=false&v=${VIEW}`);
      expect(linkHrefs(page)).toEqual([
        'https://www.lumeer.io/',
        `https://get.lumeer.io/cs/open/${ORGANIZATION}/${PROJECT}`,
        `https://www.lumeer.io/app-demo?_o=${ORGANIZATION}&_p=${PROJECT}&tp=false&v=${VIEW}&l=cs`,
      ]);
      expect(page.errors).toEqual([]);
    });

    it('should render the element next to the script with its images', async () => {
      const page = await runEmbedded(attributes);

      const element = page.container.querySelector('.lumeer-public');
      expect(element).not.toBeNull();
      expect(element.previousElementSibling.tagName).toBe('SCRIPT');
      const images = Array.from(element.querySelectorAll('img'));
      expect(images.length).toBe(5);
      images.forEach(image => expect(image.getAttribute('src')).toMatch(/^blob:/));
      expect(element.querySelectorAll('.icon-text').length).toBe(2);
    });

    it('should omit a missing view', async () => {
      const page = await runEmbedded({'data-o': ORGANIZATION, 'data-p': PROJECT, 'data-tp': 'true', 'data-l': 'en'});

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_EN}?o=${ORGANIZATION}&p=${PROJECT}&tp=true`);
      expect(linkHrefs(page)[2]).toBe(`https://www.lumeer.io/app-demo?_o=${ORGANIZATION}&_p=${PROJECT}&tp=true&l=en`);
    });

    it('should use the Hungarian landing page with the English application', async () => {
      const page = await runEmbedded({...attributes, 'data-l': 'hu'});

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_EN}?o=${ORGANIZATION}&p=${PROJECT}&tp=false&v=${VIEW}`);
      expect(linkHrefs(page).slice(1)).toEqual([
        `https://get.lumeer.io/hu/open/${ORGANIZATION}/${PROJECT}`,
        `https://www.lumeer.io/app-demo?_o=${ORGANIZATION}&_p=${PROJECT}&tp=false&v=${VIEW}&l=hu`,
      ]);
    });

    it('should fall back to English for an unknown language in every URL', async () => {
      const page = await runEmbedded({...attributes, 'data-l': '../../x'});

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_EN}?o=${ORGANIZATION}&p=${PROJECT}&tp=false&v=${VIEW}`);
      expect(linkHrefs(page).slice(1)).toEqual([
        `https://get.lumeer.io/en/open/${ORGANIZATION}/${PROJECT}`,
        `https://www.lumeer.io/app-demo?_o=${ORGANIZATION}&_p=${PROJECT}&tp=false&v=${VIEW}&l=en`,
      ]);
    });

    it('should not read parameters of the hosting page', async () => {
      const payload = encodeURIComponent('"><img src=x onerror=alert(4)>');
      const page = await runEmbedded(attributes, `?_o=${payload}&v=other&utm_source=mail&${payload}=1`);
      await wait(300);

      expectNoInjectedMarkup(page);
      expect(page.alert).not.toHaveBeenCalled();
      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_CS}?o=${ORGANIZATION}&p=${PROJECT}&tp=false&v=${VIEW}`);
    });

    it('should produce no output for an invalid organization', async () => {
      const page = await runEmbedded({...attributes, 'data-o': 'x" onload="alert(1)'});
      await wait(300);

      expectNoOutput(page);
      expect(page.alert).not.toHaveBeenCalled();
    });

    it('should produce no output for an invalid project or view', async () => {
      expectNoOutput(await runEmbedded({...attributes, 'data-p': `${PROJECT}"><img src=x onerror=alert(5)>`}));
      expectNoOutput(await runEmbedded({...attributes, 'data-v': 'a"></a><img src=x onerror=alert(6)>'}));
      expectNoOutput(await runEmbedded({...attributes, 'data-p': `${PROJECT}/../x`}));
    });

    it('should produce no output without any attribute', async () => {
      expectNoOutput(await runEmbedded({}));
    });

    it('should omit an invalid top panel value', async () => {
      const page = await runEmbedded({...attributes, 'data-tp': 'true&x=1"><b>'});

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_CS}?o=${ORGANIZATION}&p=${PROJECT}&v=${VIEW}`);
      expect(page.document.querySelector('b')).toBeNull();
    });

    it('should protect every link opened in a new tab', async () => {
      const page = await runEmbedded(attributes);

      const links = Array.from(page.document.querySelectorAll('a[target="_blank"]'));
      expect(links.length).toBe(3);
      links.forEach(link => expect(link.getAttribute('rel')).toBe('noopener noreferrer'));

      const fullScreenPage = await runFullScreen(`?_o=${ORGANIZATION}&_p=${PROJECT}`);
      const fullScreenLinks = Array.from(fullScreenPage.document.querySelectorAll('a[target="_blank"]'));
      expect(fullScreenLinks.length).toBe(2);
      fullScreenLinks.forEach(link => expect(link.getAttribute('rel')).toBe('noopener noreferrer'));
    });

    it('should render every inclusion of the script', async () => {
      const page = await runEmbedded(attributes);
      includeScript(page, {...attributes, 'data-v': ''});

      const sources = Array.from(page.document.querySelectorAll('.lumeer-public iframe')).map(node =>
        node.getAttribute('src')
      );
      expect(sources).toEqual([
        `${PUBLIC_VIEW_CS}?o=${ORGANIZATION}&p=${PROJECT}&tp=false&v=${VIEW}`,
        `${PUBLIC_VIEW_CS}?o=${ORGANIZATION}&p=${PROJECT}&tp=false`,
      ]);
      expect(page.errors).toEqual([]);
    });
  });

  // the forms emitted by project-template-script.component.ts
  describe('generated snippets', () => {
    function scriptAttributes(snippet: string): Record<string, string> {
      const script = new DOMParser().parseFromString(snippet, 'text/html').querySelector('script');
      return Array.from(script.attributes)
        .filter(attribute => attribute.name.startsWith('data-'))
        .reduce((result, attribute) => ({...result, [attribute.name]: attribute.value}), {});
    }

    it('should work with the HTML snippet', async () => {
      const view = `data-v="${VIEW}"`;
      const snippet = `<script type="text/javascript" src="https://cdn.example.com/public-view.js"
            data-o="${ORGANIZATION}" data-p="${PROJECT}" ${view}
            data-tp="${true}" data-l="${'en'}"></script>`;
      const page = await runEmbedded(scriptAttributes(snippet));

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_EN}?o=${ORGANIZATION}&p=${PROJECT}&tp=true&v=${VIEW}`);
      expect(linkHrefs(page)).toEqual([
        'https://www.lumeer.io/',
        `https://get.lumeer.io/en/open/${ORGANIZATION}/${PROJECT}`,
        `https://www.lumeer.io/app-demo?_o=${ORGANIZATION}&_p=${PROJECT}&tp=true&v=${VIEW}&l=en`,
      ]);
    });

    it('should work with the HTML snippet without a view', async () => {
      const snippet = `<script type="text/javascript" src="https://cdn.example.com/public-view.js"
            data-o="${ORGANIZATION}" data-p="${PROJECT}" ${''}
            data-tp="${false}" data-l="${'cs'}"></script>`;
      const page = await runEmbedded(scriptAttributes(snippet));

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_CS}?o=${ORGANIZATION}&p=${PROJECT}&tp=false`);
      expect(linkHrefs(page)[2]).toBe(`https://www.lumeer.io/app-demo?_o=${ORGANIZATION}&_p=${PROJECT}&tp=false&l=cs`);
    });

    it('should work with the attributes rendered by the WordPress shortcode', async () => {
      // [lumeer_embed code="<organization>/<project>" lang="hu" show_panel="false"] renders an empty data-v
      const page = await runEmbedded({
        'data-o': ORGANIZATION,
        'data-p': PROJECT,
        'data-v': '',
        'data-tp': 'false',
        'data-l': 'hu',
      });

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_EN}?o=${ORGANIZATION}&p=${PROJECT}&tp=false`);
      expect(linkHrefs(page)[2]).toBe(`https://www.lumeer.io/app-demo?_o=${ORGANIZATION}&_p=${PROJECT}&tp=false&l=hu`);
    });

    it('should work with the link', async () => {
      const link = `https://www.lumeer.io/app-demo?_o=${ORGANIZATION}&_p=${PROJECT}&tp=${false}&v=${VIEW}&l=${'cs'}`;
      const page = await runFullScreen(new URL(link).search);

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_CS}?o=${ORGANIZATION}&p=${PROJECT}&tp=false&v=${VIEW}&l=cs`);
      expect(linkHrefs(page)).toEqual([
        'https://www.lumeer.io/',
        `https://get.lumeer.io/cs/open/${ORGANIZATION}/${PROJECT}`,
      ]);
    });

    it('should work with the link without a view', async () => {
      const link = `https://www.lumeer.io/app-demo?_o=${ORGANIZATION}&_p=${PROJECT}&tp=${true}&l=${'en'}`;
      const page = await runFullScreen(new URL(link).search);

      expect(iframeSrc(page)).toBe(`${PUBLIC_VIEW_EN}?o=${ORGANIZATION}&p=${PROJECT}&tp=true&l=en`);
    });
  });
});
