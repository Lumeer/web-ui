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
import {LinkConstraint} from '@lumeer/data-filters';

import {AttributeTitlePipe} from '../pipes/attribute-title.pipe';
import {HighlightTextPipe} from '../pipes/highlight-text.pipe';
import {StripHtmlPipe} from '../pipes/strip-html.pipe';
import {sanitizeHtml, sanitizePrintHtml} from './sanitize.utils';

// parsed into an inert document fragment, nothing is loaded or executed
function parse(html: string): DocumentFragment {
  const template = document.createElement('template');
  template.innerHTML = html; // eslint-disable-line no-unsanitized/property
  return template.content;
}

// the sanitiser does not preserve the order of attributes
function expectSameMarkup(actual: string, expected: string) {
  expect(parse(actual).isEqualNode(parse(expected)))
    .withContext(`expected '${actual}' to be the same markup as '${expected}'`)
    .toBeTrue();
}

function hasEventHandler(html: string): boolean {
  return Array.from(parse(html).querySelectorAll('*')).some(element =>
    element.getAttributeNames().some(name => name.toLowerCase().startsWith('on'))
  );
}

describe('sanitizeHtml', () => {
  it('should remove event handlers', () => {
    const result = sanitizeHtml('<b>Title</b><img src=x onerror=alert(1)>');
    expect(result).toContain('<b>Title</b>');
    expect(hasEventHandler(result)).toBeFalse();
    expect(result).not.toContain('onerror');
  });

  it('should remove active and form elements', () => {
    const result = sanitizeHtml(
      'a<script>alert(1)</script><iframe src="https://example.com"></iframe><form action="/x"><input name="q">' +
        '<button>go</button></form><style>p {color: red}</style><object data="x"></object><embed src="x">b'
    );
    expect(parse(result).querySelector('script, iframe, form, input, button, style, object, embed')).toBeNull();
    expect(result).not.toContain('alert(1)');
    expect(result).not.toContain('color: red');
  });

  it('should leave no handler in svg content', () => {
    const result = sanitizeHtml('<svg><animate onbegin=alert(1) attributeName=x dur=1s></svg><p>text</p>');
    expect(hasEventHandler(result)).toBeFalse();
    expect(parse(result).querySelector('svg, animate')).toBeNull();
    expect(result).toContain('<p>text</p>');
  });

  it('should keep only editor classes', () => {
    expect(sanitizeHtml('<p class="position-fixed w-100 h-100 stretched-link ql-align-center">x</p>')).toBe(
      '<p class="ql-align-center">x</p>'
    );
    expect(sanitizeHtml('<p class="position-fixed">x</p>')).toBe('<p>x</p>');
    expect(sanitizeHtml('<p class="ql-tooltip ql-hidden ql-editor">x</p>')).toBe('<p>x</p>');
  });

  it('should drop id, name and aria attributes', () => {
    expect(sanitizeHtml('<a id="cookie" name="body" aria-label="x">x</a><p id="x" title="t">y</p>')).toBe(
      '<a>x</a><p>y</p>'
    );
  });

  it('should drop remote images and media', () => {
    const result = sanitizeHtml(
      '<img src="https://example.com/track.png"><img src="//example.com/a.png"><img src="/a.png"><img>' +
        '<img src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="><video autoplay src="https://example.com/a.mp4"></video>' +
        '<audio autoplay src="x"></audio>text'
    );
    expect(result).toBe('text');
  });

  it('should keep pasted raster images', () => {
    const image = '<img src="data:image/png;base64,iVBORw0KGgo=" alt="pasted">';
    expectSameMarkup(sanitizeHtml(image), image);
  });

  it('should keep editor output unchanged', () => {
    const editorOutput =
      '<h1>Heading</h1><p><strong>bold</strong> <em>italic</em> <u>underline</u> <s>strike</s> x<sub>2</sub> y<sup>3</sup></p>' +
      '<ol><li data-list="ordered"><span class="ql-ui" contenteditable="false"></span>first</li>' +
      '<li data-list="bullet" class="ql-indent-1"><span class="ql-ui" contenteditable="false"></span>second</li></ol>' +
      '<p class="ql-align-center"><span class="ql-size-large">large</span> <span class="ql-font-monospace">mono</span></p>' +
      '<p class="ql-align-right ql-direction-rtl">right</p>' +
      '<p><span style="color: rgb(230, 0, 0); background-color: rgb(255, 255, 0);">coloured</span></p>' +
      '<blockquote>quote</blockquote><div class="ql-code-block-container" spellcheck="false">' +
      '<div class="ql-code-block">code</div></div><p><code>inline</code><br></p>';
    expectSameMarkup(sanitizeHtml(editorOutput), editorOutput.replace(' spellcheck="false"', ''));
  });

  it('should keep only colours in styles', () => {
    expect(sanitizeHtml('<span style="position:fixed; color:red; top:0">x</span>')).toBe(
      '<span style="color: red;">x</span>'
    );
    expect(sanitizeHtml('<span style="position:fixed; inset:0">x</span>')).toBe('<span>x</span>');
    expect(sanitizeHtml('<span style="background-color: url(https://example.com/x)">x</span>')).toBe('<span>x</span>');
  });

  it('should open links in a new tab without opener', () => {
    expectSameMarkup(
      sanitizeHtml('<a href="https://lumeer.io">Lumeer</a>'),
      '<a href="https://lumeer.io" target="_blank" rel="noopener noreferrer">Lumeer</a>'
    );
    expectSameMarkup(
      sanitizeHtml('<a href="https://lumeer.io" target="_self" rel="opener">Lumeer</a>'),
      '<a href="https://lumeer.io" target="_blank" rel="noopener noreferrer">Lumeer</a>'
    );
  });

  it('should remove script urls', () => {
    const result = sanitizeHtml('<a href="javascript:alert(1)" target="_blank">x</a><a href="data:text/html,x">y</a>');
    expect(result).toBe('<a>x</a><a>y</a>');
  });

  it('should not allow making content editable', () => {
    expect(sanitizeHtml('<p contenteditable="true">x</p><p contenteditable>y</p>')).toBe('<p>x</p><p>y</p>');
  });

  it('should keep escaped text and handle empty values', () => {
    expect(sanitizeHtml('a &lt; b')).toBe('a &lt; b');
    expect(sanitizeHtml('')).toBe('');
    expect(sanitizeHtml(null)).toBe('');
    expect(sanitizeHtml(undefined)).toBe('');
    expect(sanitizeHtml(0)).toBe('0');
    expect(sanitizeHtml(12.5)).toBe('12.5');
  });

  describe('producers in front of safeHtml', () => {
    it('should keep a highlighted search hint', () => {
      const highlighted = new HighlightTextPipe().transform('Tasks of the week', 'week');
      expect(highlighted).toBe('Tasks of the <span class="text-success">week</span>');
      expect(sanitizeHtml(highlighted)).toBe(highlighted);
    });

    it('should keep an attribute title with description', () => {
      const title = new AttributeTitlePipe().transform({
        name: 'Price',
        description: '<p>Price <strong>without</strong> tax</p>',
      });
      expect(title).toBe('Price: <p>Price <strong>without</strong> tax</p>');
      expect(sanitizeHtml(title)).toBe(title);
    });

    it('should keep a link value preview', () => {
      const preview = new LinkConstraint({}).createDataValue('https://lumeer.io [Lumeer]').preview();
      expect(preview).toBe('<a href="https://lumeer.io" target="_blank">Lumeer</a>');
      expectSameMarkup(
        sanitizeHtml(preview),
        '<a href="https://lumeer.io" target="_blank" rel="noopener noreferrer">Lumeer</a>'
      );
    });

    it('should keep a comment with a mention', () => {
      const comment = new StripHtmlPipe().transform(
        '<p>Hello <span class="mention" data-index="0" data-denotation-char="@" data-id="1" data-value="Joe">' +
          '<span contenteditable="false">@Joe</span></span> see <strong>this</strong></p>'
      );
      expect(comment).toContain('data-denotation-char');
      expectSameMarkup(sanitizeHtml(comment), comment);
    });
  });
});

describe('sanitizePrintHtml', () => {
  it('should keep rules of a leading style element', () => {
    const result = sanitizePrintHtml('<style>.total { font-weight: bold; }</style><p class="total">10</p>');
    const style = parse(result).querySelector('style');
    expect(style.textContent).toContain('.total');
    expect(style.textContent).toContain('font-weight: bold');
    expect(result).toContain('<p class="total">10</p>');
  });

  it('should remove imports and remote resources from style elements', () => {
    const result = sanitizePrintHtml(
      '<style>@import url("https://example.com/a.css"); @import "https://example.com/b.css";' +
        '.a { background: url(https://example.com/track.png); color: red; }' +
        '.b { background-image: \\75rl(https://example.com/escaped.png); }' +
        '@media print { .c { list-style-image: url("//example.com/c.png"); margin: 0; } }' +
        '.d { background-image: url("data:image/png;base64,iVBORw0KGgo="); }</style><p class="a">x</p>'
    );
    expect(result).not.toContain('@import');
    expect(result).not.toContain('example.com');
    expect(result).toContain('color: red');
    expect(result).toContain('margin: 0');
    expect(result).toContain('data:image/png');
  });

  it('should remove at-rules which can hide a remote resource', () => {
    const result = sanitizePrintHtml(
      "<style>@property --x { syntax: '<url>'; inherits: false; initial-value: url(https://example.com/a); }" +
        '.a { background-image: var(--x); color: red; }' +
        '.b { --y: url(https://example.com/b); background-image: var(--y); margin: 0; }' +
        '@font-face { font-family: remote; src: url(https://example.com/font.woff2); }' +
        '@supports (display: grid) { .c { background: url(https://example.com/c.png); padding: 0; } }' +
        '@media print { @supports (display: grid) { .d { cursor: url(https://example.com/d.cur), auto; top: 0; } } }' +
        '</style><p class="a">x</p>'
    );
    expect(result).not.toContain('@property');
    expect(result).not.toContain('@font-face');
    expect(result).not.toContain('example.com');
    expect(result).toContain('color: red');
    expect(result).toContain('margin: 0');
    expect(result).toContain('padding: 0');
    expect(result).toContain('top: 0');
  });

  it('should remove remote resources from inline styles', () => {
    const result = sanitizePrintHtml('<p style="background: url(https://example.com/a.png); width: 50%;">x</p>');
    expect(result).not.toContain('example.com');
    expect(result).toContain('width: 50%');
  });

  it('should keep tables, classes and inline layout', () => {
    const content =
      '<table class="table table-bordered" style="width: 100%;"><thead><tr><th colspan="2">Invoice</th></tr></thead>' +
      '<tbody><tr><td style="text-align: right;">1</td><td class="total">2</td></tr></tbody></table>' +
      '<div class="row"><div class="col-6" id="left">left</div></div>';
    expectSameMarkup(sanitizePrintHtml(content), content);
    const result = sanitizePrintHtml(
      content.replace('<td class="total">', '<td class="total" onclick="alert(1)">') + '<script>alert(1)</script>'
    );
    expectSameMarkup(result, content);
  });

  it('should remove forms and handlers', () => {
    const result = sanitizePrintHtml(
      '<form action="https://example.com"><input name="password"><button>Send</button></form>' +
        '<img src="x" onerror="alert(1)"><a href="https://lumeer.io">x</a>'
    );
    expect(parse(result).querySelector('form, input, button')).toBeNull();
    expect(hasEventHandler(result)).toBeFalse();
    const link = parse(result).querySelector('a');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('should handle empty values', () => {
    expect(sanitizePrintHtml(null)).toBe('');
    expect(sanitizePrintHtml(undefined)).toBe('');
    expect(sanitizePrintHtml('')).toBe('');
  });
});
