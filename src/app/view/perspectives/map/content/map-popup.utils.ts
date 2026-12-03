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
import {MapMarkerProperties} from '../../../../core/store/maps/map.model';
import {sanitizeHtml} from '../../../../shared/utils/sanitize.utils';

/**
 * Builds content of a marker popup. The display value is HTML by design (rich text, links), so it is sanitised.
 * The position value is plain text and is never parsed as markup.
 */
export function createMapMarkerPopupContent(
  properties: Pick<MapMarkerProperties, 'displayValue' | 'positionValue'>,
  displayValueStyle?: string
): DocumentFragment {
  const content = document.createDocumentFragment();

  if (properties.displayValue) {
    const displayElement = document.createElement('div');
    if (displayValueStyle) {
      displayElement.setAttribute('style', displayValueStyle);
    }
    displayElement.innerHTML = sanitizeHtml(properties.displayValue);
    content.appendChild(displayElement);
  }

  content.appendChild(document.createTextNode(String(properties.positionValue ?? '')));

  return content;
}

export function createMapPopupMenuItem(title: string): HTMLDivElement {
  const item = document.createElement('div');
  item.classList.add('dropdown-item', 'cursor-pointer', 'user-select-none', 'border-radius-small');
  item.textContent = title;
  return item;
}
