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
import {Component} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';

import {SanitizeHtmlStringPipe} from './sanitize-html-string.pipe';

@Component({
  template: '<div class="host" [attr.data-content]="content | sanitizeHtmlString"></div>',
  standalone: false,
})
class HostComponent {
  public content: any = '<b>one</b>';
}

// parsed into an inert document fragment, nothing is loaded or executed
function parse(html: string): DocumentFragment {
  const template = document.createElement('template');
  template.innerHTML = html; // eslint-disable-line no-unsanitized/property
  return template.content;
}

describe('SanitizeHtmlStringPipe', () => {
  let pipe: SanitizeHtmlStringPipe;

  beforeEach(() => {
    pipe = new SanitizeHtmlStringPipe();
  });

  it('should return a string', () => {
    expect(typeof pipe.transform('<b>Title</b>')).toBe('string');
    expect(pipe.transform('<b>Title</b>')).toBe('<b>Title</b>');
  });

  it('should keep formatting and remove event handlers', () => {
    const result = pipe.transform('<b>Title</b><img src=x onerror=alert(1)>');

    expect(result).toContain('<b>Title</b>');
    expect(result).not.toContain('onerror');
    expect(result).not.toContain('alert');
  });

  it('should remove script, svg and iframe elements', () => {
    const result = pipe.transform(
      '<p>text</p><script>alert(1)</script><svg onload="alert(2)"><circle/></svg><iframe src="javascript:alert(3)"></iframe>'
    );
    const element = parse(result);

    expect(element.querySelector('p').textContent).toBe('text');
    expect(element.querySelector('script, svg, iframe')).toBeNull();
    expect(result).not.toContain('alert');
  });

  it('should remove script urls and inline handlers from links', () => {
    const result = pipe.transform('<a href="javascript:alert(1)" onclick="alert(2)">link</a>');
    const link = parse(result).querySelector('a');

    expect(link.textContent).toBe('link');
    expect(link.hasAttribute('onclick')).toBe(false);
    expect(link.getAttribute('href') || '').not.toContain('javascript');
  });

  it('should keep alignment and colour of the editor', () => {
    const result = pipe.transform(
      '<p class="ql-align-center"><span style="color: rgb(230, 0, 0); background-color: rgb(255, 255, 0);">x</span></p>'
    );
    const element = parse(result);

    expect(element.querySelector('p').classList.contains('ql-align-center')).toBe(true);
    const span = element.querySelector('span');
    expect(span.textContent).toBe('x');
    expect(span.style.color).toBe('rgb(230, 0, 0)');
    expect(span.style.backgroundColor).toBe('rgb(255, 255, 0)');
  });

  it('should keep lists of the editor', () => {
    const result = pipe.transform('<ol><li data-list="bullet">a</li><li data-list="ordered">b</li></ol>');
    const items = Array.from(parse(result).querySelectorAll('ol > li'));

    expect(items.map(item => item.textContent)).toEqual(['a', 'b']);
    expect(items.map(item => item.getAttribute('data-list'))).toEqual(['bullet', 'ordered']);
  });

  it('should keep headings, sizes, inline formatting and links', () => {
    const result = pipe.transform(
      '<h1>H</h1><h2 class="ql-indent-1">I</h2><p><strong>b</strong><em>i</em><u>u</u><s>s</s>' +
        '<span class="ql-size-large">big</span><a href="https://www.lumeer.io">link</a></p>'
    );
    const element = parse(result);

    expect(element.querySelector('h1').textContent).toBe('H');
    expect(element.querySelector('h2').classList.contains('ql-indent-1')).toBe(true);
    expect(element.querySelector('strong').textContent).toBe('b');
    expect(element.querySelector('em').textContent).toBe('i');
    expect(element.querySelector('u').textContent).toBe('u');
    expect(element.querySelector('s').textContent).toBe('s');
    expect(element.querySelector('span').classList.contains('ql-size-large')).toBe(true);
    expect(element.querySelector('a').getAttribute('href')).toBe('https://www.lumeer.io');
  });

  it('should return plain text unchanged', () => {
    expect(pipe.transform('just text')).toBe('just text');
  });

  it('should return empty string for empty input', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
    expect(pipe.transform('')).toBe('');
  });

  it('should convert non string input to sanitised string', () => {
    expect(pipe.transform(42 as any)).toBe('42');
    expect(pipe.transform({toString: () => '<i>x</i><script>alert(1)</script>'} as any)).toBe('<i>x</i>');
  });

  describe('in a template', () => {
    let fixture: ComponentFixture<HostComponent>;
    let transformSpy: jasmine.Spy;

    function content(): string {
      return fixture.nativeElement.querySelector('.host').getAttribute('data-content');
    }

    beforeEach(() => {
      TestBed.configureTestingModule({declarations: [HostComponent, SanitizeHtmlStringPipe]});
      transformSpy = spyOn(SanitizeHtmlStringPipe.prototype, 'transform').and.callThrough();
      fixture = TestBed.createComponent(HostComponent);
    });

    it('should be evaluated only when the input changes', () => {
      fixture.detectChanges();
      fixture.detectChanges();
      fixture.detectChanges();

      expect(transformSpy).toHaveBeenCalledTimes(1);
      expect(content()).toBe('<b>one</b>');

      fixture.componentInstance.content = '<i>two</i><img src=x onerror=alert(1)>';
      fixture.detectChanges();
      fixture.detectChanges();

      expect(transformSpy).toHaveBeenCalledTimes(2);
      expect(content()).toBe('<i>two</i>');
    });

    it('should render empty string for null input', () => {
      fixture.componentInstance.content = null;
      fixture.detectChanges();

      expect(content()).toBe('');
    });
  });
});
