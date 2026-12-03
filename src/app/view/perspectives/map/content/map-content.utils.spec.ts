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
import {AddressConstraint} from '@lumeer/data-filters';

import {AttributesResourceType} from '../../../../core/model/resource';
import {MapAttributeType, MapMarkerData} from '../../../../core/store/maps/map.model';
import {createMarkerPropertyFromData} from './map-content.utils';
import {createMapMarkerPopupContent} from './map-popup.utils';

describe('createMarkerPropertyFromData', () => {
  function createData(name: string, address: string): MapMarkerData {
    return {
      resource: {
        id: 'c1',
        name: 'Places',
        defaultAttributeId: 'a1',
        attributes: [
          {id: 'a1', name: 'Name'},
          {id: 'a2', name: 'Address', constraint: new AddressConstraint({fields: []})},
        ],
      } as any,
      dataResource: {id: 'd1', data: {a1: name, a2: address}} as any,
      resourceType: AttributesResourceType.Collection,
      color: '#ffffff',
      icons: [],
      attributeId: 'a2',
    };
  }

  it('should keep the display value as HTML and the position value as plain text', () => {
    // values are stored HTML-escaped
    const data = createData('Marks &amp; Spencer', 'O&#39;Connell Street &amp; Bridge &lt;1&gt;');

    const properties = createMarkerPropertyFromData(data, {lat: 1, lng: 2}, MapAttributeType.Address, null);

    expect(properties.displayValue).toBe('Marks &amp; Spencer');
    expect(properties.positionValue).toBe("O'Connell Street & Bridge <1>");
  });

  it('should show both values literally in the popup', () => {
    const data = createData('Marks &amp; Spencer', 'O&#39;Connell Street &amp; Bridge &lt;1&gt;');
    const properties = createMarkerPropertyFromData(data, {lat: 1, lng: 2}, MapAttributeType.Address, null);

    const element = document.createElement('div');
    element.appendChild(createMapMarkerPopupContent(properties));

    expect(element.textContent).toBe("Marks & SpencerO'Connell Street & Bridge <1>");
    expect(element.querySelector('img, script')).toBeNull();
  });
});
