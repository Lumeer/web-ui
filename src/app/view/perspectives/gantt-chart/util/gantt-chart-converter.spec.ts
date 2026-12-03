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
import {LOCALE_ID} from '@angular/core';
import {TestBed} from '@angular/core/testing';

import {
  ConstraintData,
  DocumentsAndLinksData,
  LinkConstraint,
  SelectConstraint,
  TextConstraint,
} from '@lumeer/data-filters';
import {GanttSwimlane, GanttTask} from '@lumeer/lumeer-gantt';

import {Configuration} from '../../../../../environments/configuration-type';
import {AllowedPermissions, ResourcesPermissions} from '../../../../core/model/allowed-permissions';
import {AttributesResourceType} from '../../../../core/model/resource';
import {Attribute, Collection} from '../../../../core/store/collections/collection';
import {DocumentModel} from '../../../../core/store/documents/document.model';
import {GanttChartBarModel, GanttChartConfig, GanttChartMode} from '../../../../core/store/gantt-charts/gantt-chart';
import {Query} from '../../../../core/store/navigation/query/query';
import {SelectItemWithConstraintFormatter} from '../../../../shared/select/select-constraint-item/select-item-with-constraint-formatter.service';
import {GanttChartConverter, escapeGanttText, ganttSwimlaneSaveValue} from './gantt-chart-converter';

const HANDLER_PAYLOAD = '<set onbegin=alert(1)>';

const allowedPermissions = {rolesWithView: {DataWrite: true, DataRead: true}} as AllowedPermissions;
const permissions: ResourcesPermissions = {collections: {C1: allowedPermissions}, linkTypes: {}};
const query: Query = {stems: [{collectionId: 'C1'}]};
const constraintData: ConstraintData = {};

function model(attributeId: string): GanttChartBarModel {
  return {resourceId: 'C1', attributeId, resourceIndex: 0, resourceType: AttributesResourceType.Collection};
}

function createCollection(attributes: Attribute[]): Collection {
  return {id: 'C1', name: 'Tasks', color: '#ffffff', attributes};
}

function createDocument(id: string, data: Record<string, any>): DocumentModel {
  return {id, collectionId: 'C1', data: {start: '2024-01-10T00:00:00.000Z', end: '2024-01-12T00:00:00.000Z', ...data}};
}

function createConfig(stemConfig: {categories?: string[]; attributes?: string[]} = {}): GanttChartConfig {
  return {
    mode: GanttChartMode.Day,
    stemsConfigs: [
      {
        stem: query.stems[0],
        name: model('name'),
        start: model('start'),
        end: model('end'),
        categories: (stemConfig.categories || []).map(id => model(id)),
        attributes: (stemConfig.attributes || []).map(id => model(id)),
      },
    ],
  };
}

/**
 * Does the same thing as the gantt library (see createSVG in its svg.utils): the string becomes markup of a SVG text.
 */
function renderAsGanttLibrary(markup: string): SVGTextElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  element.innerHTML = markup; // eslint-disable-line no-unsanitized/property
  return element;
}

function expectRenderedText(markup: string, text: string) {
  const element = renderAsGanttLibrary(markup);
  expect(element.childElementCount).toBe(0);
  expect(element.textContent).toBe(text);
}

describe('Gantt chart converter', () => {
  let converter: GanttChartConverter;

  const baseAttributes: Attribute[] = [
    {id: 'start', name: 'Start'},
    {id: 'end', name: 'End'},
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [{provide: LOCALE_ID, useFactory: () => 'en'}]});
    converter = new GanttChartConverter(TestBed.inject(SelectItemWithConstraintFormatter), {
      locale: 'en',
    } as Configuration);
  });

  function convert(config: GanttChartConfig, attributes: Attribute[], documents: DocumentModel[]) {
    const collections = [createCollection([...baseAttributes, ...attributes])];
    const data: DocumentsAndLinksData = {
      uniqueDocuments: documents,
      uniqueLinkInstances: [],
      dataByStems: [{stem: query.stems[0], documents, linkInstances: []}],
    };
    return converter.convert(config, collections, [], data, true, permissions, query, null, constraintData);
  }

  function convertNames(nameAttribute: Attribute, names: any[]): string[] {
    const documents = names.map((name, index) => createDocument(`D${index}`, {name}));
    const {tasks} = convert(createConfig(), [nameAttribute], documents);
    expect(tasks.length).toBe(names.length);
    return documents.map(document => tasks.find(task => task.id.startsWith(document.id)).name);
  }

  describe('task name', () => {
    it('should keep plain text as it is', () => {
      const [name] = convertNames({id: 'name', name: 'Name'}, ['Build the house']);
      expect(name).toBe('Build the house');
      expectRenderedText(name, 'Build the house');
    });

    it('should show stored escaped characters literally and escape them only once', () => {
      const [name] = convertNames({id: 'name', name: 'Name'}, ['a &lt; b']);
      expect(name).toBe('a &lt; b');
      expectRenderedText(name, 'a < b');
    });

    it('should show a typed tag literally', () => {
      const [name] = convertNames({id: 'name', name: 'Name'}, ['&lt;b&gt;bold&lt;/b&gt; &amp; more']);
      expectRenderedText(name, '<b>bold</b> & more');
    });

    it('should show a typed entity literally', () => {
      const [name] = convertNames({id: 'name', name: 'Name'}, ['&amp;lt;']);
      expectRenderedText(name, '&lt;');
    });

    it('should escape markup stored without escaping', () => {
      const payloads = [
        HANDLER_PAYLOAD,
        '<a href="javascript:alert(1)">x</a>',
        '<animate onbegin=alert(1) attributeName=x dur=1s>',
        '</text><script>alert(1)</script>',
        `<a xlink:href='javascript:alert(1)'>x</a>`,
      ];
      const names = convertNames({id: 'name', name: 'Name'}, payloads);
      names.forEach((name, index) => {
        expect(name).not.toContain('<');
        expectRenderedText(name, payloads[index]);
      });
      expect(names[0]).toBe('&lt;set onbegin=alert(1)&gt;');
    });

    it('should show a link as its title or address without an anchor', () => {
      const attribute = {id: 'name', name: 'Name', constraint: new LinkConstraint({} as any)};
      const [titled, plain, payload] = convertNames(attribute, [
        'https://www.lumeer.io [Lumeer]',
        'https://www.lumeer.io',
        `javascript:alert(1) [${HANDLER_PAYLOAD}]`,
      ]);
      expectRenderedText(titled, 'Lumeer');
      expectRenderedText(plain, 'https://www.lumeer.io');
      expectRenderedText(payload, HANDLER_PAYLOAD);
    });

    it('should show rich text as plain text', () => {
      const attribute = {id: 'name', name: 'Name', constraint: new TextConstraint({} as any)};
      const [rich, escaped, handler] = convertNames(attribute, [
        '<p><strong>bold</strong> text</p>',
        '<p>a &lt; b &lt;i&gt;</p>',
        '<p>safe<img src=x onerror=alert(1)></p>',
      ]);
      expectRenderedText(rich, 'bold text');
      expectRenderedText(escaped, 'a < b <i>');
      expectRenderedText(handler, 'safe');
    });

    it('should handle empty and non string values', () => {
      const names = convertNames({id: 'name', name: 'Name'}, [null, undefined, '', 0, 42, true]);
      expect(names).toEqual(['', '', '', '0', '42', 'true']);
    });

    it('should create a task without the name attribute', () => {
      const config = createConfig();
      delete config.stemsConfigs[0].name;
      const {tasks} = convert(config, [], [createDocument('D1', {})]);
      expect(tasks.length).toBe(1);
      expect(tasks[0].name).toBe('');
    });
  });

  describe('swimlanes', () => {
    const attributes: Attribute[] = [
      {id: 'name', name: 'Name'},
      {id: 'category', name: 'Category'},
      {id: 'note', name: 'Note', constraint: new TextConstraint({} as any)},
    ];

    function taskByDocument(tasks: GanttTask[], id: string): GanttTask {
      return tasks.find(task => task.id.startsWith(id));
    }

    it('should escape a category value and keep the raw value', () => {
      const documents = [
        createDocument('D1', {name: 'First', category: HANDLER_PAYLOAD}),
        createDocument('D2', {name: 'Second', category: 'a &lt; b'}),
        createDocument('D3', {name: 'Third', category: 'Plain'}),
        createDocument('D4', {name: 'Fourth'}),
      ];
      const {tasks} = convert(createConfig({categories: ['category']}), attributes, documents);
      expect(tasks.length).toBe(4);

      const payload = taskByDocument(tasks, 'D1').swimlanes[0];
      expect(payload.title).toBe('&lt;set onbegin=alert(1)&gt;');
      expectRenderedText(payload.title, HANDLER_PAYLOAD);
      // the grouping keeps values in the form they are stored in, which is the escaped one
      expect(payload.value).toBe('&lt;set onbegin=alert(1)&gt;');

      const escaped = taskByDocument(tasks, 'D2').swimlanes[0];
      expect(escaped.title).toBe('a &lt; b');
      expectRenderedText(escaped.title, 'a < b');
      expect(escaped.value).toBe('a &lt; b');

      const plain = taskByDocument(tasks, 'D3').swimlanes[0];
      expect(plain.title).toBe('Plain');
      expect(plain.value).toBe('Plain');

      const empty = taskByDocument(tasks, 'D4').swimlanes[0];
      expect(empty?.title || '').toBe('');
    });

    it('should escape an attribute column value', () => {
      const documents = [
        createDocument('D1', {name: HANDLER_PAYLOAD, note: '<p><strong>bold</strong> text</p>'}),
        createDocument('D2', {name: 'a &lt; b', note: '<p>x<img src=x onerror=alert(1)></p>'}),
      ];
      const {tasks} = convert(createConfig({attributes: ['name', 'note']}), attributes, documents);

      const [name1, note1] = taskByDocument(tasks, 'D1').swimlanes;
      expectRenderedText(name1.title, HANDLER_PAYLOAD);
      expect(name1.value).toBe(HANDLER_PAYLOAD);
      expectRenderedText(note1.title, 'bold text');

      const [name2, note2] = taskByDocument(tasks, 'D2').swimlanes;
      expect(name2.title).toBe('a &lt; b');
      expectRenderedText(name2.title, 'a < b');
      expectRenderedText(note2.title, 'x');
    });

    it('should escape attribute names in the header', () => {
      const namedAttributes: Attribute[] = [
        {id: 'name', name: HANDLER_PAYLOAD},
        {id: 'category', name: 'a < b & c'},
        {id: 'note', name: 'Note'},
      ];
      const documents = [createDocument('D1', {name: 'First', category: 'Plain', note: 'x'})];
      const {options} = convert(
        createConfig({categories: ['category'], attributes: ['name', 'note']}),
        namedAttributes,
        documents
      );

      const titles = options.swimlaneInfo.map(info => info.title);
      expect(titles).toEqual(['a &lt; b &amp; c', '&lt;set onbegin=alert(1)&gt;', 'Note']);
      expectRenderedText(titles[0], 'a < b & c');
      expectRenderedText(titles[1], HANDLER_PAYLOAD);
    });

    it('should store the raw value when a task is moved to another swimlane', () => {
      const selectAttributes: Attribute[] = [
        {id: 'name', name: 'Name'},
        {
          id: 'category',
          name: 'Category',
          constraint: new SelectConstraint({
            multi: false,
            displayValues: true,
            options: [
              {value: 'plain', displayValue: 'Plain'},
              {value: 'compare', displayValue: 'a < b & c'},
              {value: 'payload', displayValue: HANDLER_PAYLOAD},
            ],
          }),
        },
      ];
      const documents = [
        createDocument('D1', {name: 'First', category: 'plain'}),
        createDocument('D2', {name: 'Second', category: 'compare'}),
        createDocument('D3', {name: 'Third', category: 'payload'}),
      ];
      const {tasks} = convert(createConfig({categories: ['category']}), selectAttributes, documents);
      const moved = taskByDocument(tasks, 'D1');
      expect(ganttSwimlaneSaveValue(moved.swimlanes[0])).toBe('plain');

      // the library replaces swimlanes of the dragged task with the ones of the target line
      const toCompare = {...moved, swimlanes: taskByDocument(tasks, 'D2').swimlanes};
      expect(toCompare.swimlanes[0].title).toBe('a &lt; b &amp; c');
      expect(ganttSwimlaneSaveValue(toCompare.swimlanes[0])).toBe('compare');

      const toPayload = {...moved, swimlanes: taskByDocument(tasks, 'D3').swimlanes};
      expect(toPayload.swimlanes[0].title).toBe('&lt;set onbegin=alert(1)&gt;');
      expectRenderedText(toPayload.swimlanes[0].title, HANDLER_PAYLOAD);
      expect(ganttSwimlaneSaveValue(toPayload.swimlanes[0])).toBe('payload');
    });

    it('should store rich text and not its plain title', () => {
      const richText = '<p><strong>bold</strong> a &lt; b</p>';
      const documents = [createDocument('D1', {name: 'First', note: richText})];
      const {tasks} = convert(createConfig({categories: ['note']}), attributes, documents);

      const swimlane = tasks[0].swimlanes[0];
      expect(swimlane.title).toBe('bold a &lt; b');
      expectRenderedText(swimlane.title, 'bold a < b');
      expect(ganttSwimlaneSaveValue(swimlane)).toBe(richText);
    });
  });

  describe('swimlane save value', () => {
    it('should never use the title', () => {
      const swimlanes: GanttSwimlane[] = [
        {value: 'raw', title: 'escaped'},
        {value: 0, title: '0'},
        {value: false, title: ''},
        {value: '', title: 'escaped'},
        {value: null, title: 'escaped'},
        {title: 'escaped'},
        null,
        undefined,
      ];
      expect(swimlanes.map(swimlane => ganttSwimlaneSaveValue(swimlane))).toEqual([
        'raw',
        0,
        false,
        '',
        '',
        '',
        '',
        '',
      ]);
    });
  });

  describe('text escaping', () => {
    it('should escape every character with a meaning in markup', () => {
      expect(escapeGanttText(`<a href="x" title='y'>&</a>`)).toBe(
        '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;'
      );
    });

    it('should not unescape the input', () => {
      expect(escapeGanttText('&lt;')).toBe('&amp;lt;');
    });

    it('should handle empty and non string values', () => {
      expect([null, undefined, '', 0, 12.5, false].map(value => escapeGanttText(value))).toEqual([
        '',
        '',
        '',
        '0',
        '12.5',
        'false',
      ]);
    });
  });
});
