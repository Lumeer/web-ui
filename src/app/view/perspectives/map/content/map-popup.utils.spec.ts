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
import {createMapMarkerPopupContent, createMapPopupMenuItem} from './map-popup.utils';

function render(content: Node): HTMLElement {
  const container = document.createElement('div');
  container.appendChild(content);
  return container;
}

function hasEventHandler(element: Element): boolean {
  return Array.from(element.querySelectorAll('*')).some(child =>
    child.getAttributeNames().some(name => name.toLowerCase().startsWith('on'))
  );
}

describe('createMapMarkerPopupContent', () => {
  it('should keep formatting of the display value and remove event handlers', () => {
    const element = render(
      createMapMarkerPopupContent({
        displayValue: '<b>Title</b><img src=x onerror=alert(1)>',
        positionValue: '1, 2',
      })
    );

    expect(element.querySelector('b')?.textContent).toBe('Title');
    expect(hasEventHandler(element)).toBeFalse();
    expect(element.querySelector('script')).toBeNull();
    expect(element.textContent).toBe('Title1, 2');
  });

  it('should keep colours and links of the display value', () => {
    const element = render(
      createMapMarkerPopupContent({
        displayValue:
          '<em style="color: rgb(255, 0, 0)">red</em><a href="https://www.lumeer.io" onclick="alert(1)">link</a>',
        positionValue: '',
      })
    );

    expect((element.querySelector('em') as HTMLElement).style.color).toBe('rgb(255, 0, 0)');
    expect(element.querySelector('a').getAttribute('href')).toBe('https://www.lumeer.io');
    expect(hasEventHandler(element)).toBeFalse();
  });

  it('should not keep script links in the display value', () => {
    const element = render(
      createMapMarkerPopupContent({displayValue: '<a href="javascript:alert(1)">link</a>', positionValue: ''})
    );

    expect(element.querySelector('a')?.getAttribute('href') || '').not.toContain('javascript');
  });

  it('should show the position value as literal text', () => {
    const element = render(createMapMarkerPopupContent({displayValue: 'Title', positionValue: '<b>1, 2</b>'}));

    expect(element.querySelector('b')).toBeNull();
    expect(element.lastChild.nodeType).toBe(Node.TEXT_NODE);
    expect(element.lastChild.textContent).toBe('<b>1, 2</b>');
  });

  it('should not create markup from the position value', () => {
    const element = render(
      createMapMarkerPopupContent({displayValue: '', positionValue: '<img src=x onerror=alert(1)>'})
    );

    expect(element.children.length).toBe(0);
    expect(element.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('should hold the position text only without display value', () => {
    for (const displayValue of ['', null, undefined]) {
      const element = render(createMapMarkerPopupContent({displayValue, positionValue: '1, 2'}));

      expect(element.childNodes.length).toBe(1);
      expect(element.firstChild.nodeType).toBe(Node.TEXT_NODE);
      expect(element.textContent).toBe('1, 2');
    }
  });

  it('should wrap the display value and place the position after it', () => {
    const element = render(
      createMapMarkerPopupContent({displayValue: 'Title', positionValue: '1, 2'}, 'max-height: 14rem; overflow: hidden')
    );

    expect(element.childNodes.length).toBe(2);
    const wrapper = element.firstElementChild as HTMLElement;
    expect(wrapper.tagName).toBe('DIV');
    expect(wrapper.textContent).toBe('Title');
    expect(wrapper.style.maxHeight).toBe('14rem');
    expect(wrapper.style.overflow).toBe('hidden');
  });

  it('should not style the wrapper when no style is given', () => {
    const element = render(createMapMarkerPopupContent({displayValue: 'Title', positionValue: '1, 2'}));

    expect(element.firstElementChild.hasAttribute('style')).toBeFalse();
  });

  it('should show nothing for a missing position value', () => {
    const element = render(createMapMarkerPopupContent({displayValue: null, positionValue: undefined}));

    expect(element.textContent).toBe('');
  });
});

describe('createMapPopupMenuItem', () => {
  it('should show the title as literal text', () => {
    const item = createMapPopupMenuItem('<b>Create</b> Record');

    expect(item.classList.contains('dropdown-item')).toBeTrue();
    expect(item.children.length).toBe(0);
    expect(item.textContent).toBe('<b>Create</b> Record');
  });
});
