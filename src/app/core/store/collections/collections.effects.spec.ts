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
import {TestBed} from '@angular/core/testing';

import {provideMockActions} from '@ngrx/effects/testing';
import {Action} from '@ngrx/store';
import {provideMockStore} from '@ngrx/store/testing';

import {Observable, ReplaySubject, of} from 'rxjs';
import {toArray} from 'rxjs/operators';

import {ConfigurationService} from '../../../configuration/configuration.service';
import {CollectionService} from '../../data-service';
import {CollectionDto} from '../../dto';
import {Rule, RuleTiming, RuleType} from '../../model/rule';
import {ImportService} from '../../rest';
import {Ga4Service} from '../../service/ga4.service';
import {LimitsService} from '../../service/limits.service';
import {CommonAction} from '../common/common.action';
import {CollectionsAction} from './collections.action';
import {CollectionsEffects} from './collections.effects';
import {selectCollectionsDictionary} from './collections.state';

describe('CollectionsEffects updateRule$', () => {
  let actions$: ReplaySubject<Action>;
  let service: jasmine.SpyObj<CollectionService>;
  let effects: CollectionsEffects;

  const resource = <CollectionDto>{id: 'r1', name: 'resource', attributes: [], rules: {}};
  const rule = (id?: string): Rule => ({
    id,
    name: 'rule',
    type: RuleType.Blockly,
    timing: RuleTiming.Create,
    configuration: {blocklyXml: '', blocklyJs: '', blocklyDryRun: false},
  });

  beforeEach(() => {
    actions$ = new ReplaySubject(1);
    service = jasmine.createSpyObj('service', ['createRule', 'updateRule', 'deleteRule']);
    TestBed.configureTestingModule({
      providers: [
        CollectionsEffects,
        provideMockActions(() => actions$ as Observable<Action>),
        provideMockStore({selectors: [{selector: selectCollectionsDictionary, value: {}}]}),
        {provide: CollectionService, useValue: service},
        {provide: ImportService, useValue: {}},
        {provide: LimitsService, useValue: {}},
        {provide: Ga4Service, useValue: {}},
        {provide: ConfigurationService, useValue: {}},
      ],
    });
    effects = TestBed.inject(CollectionsEffects);
  });

  const run = (action: Action, done: (actions: Action[]) => void) => {
    effects.upsertRule$.pipe(toArray()).subscribe(done);
    actions$.next(action);
    actions$.complete();
  };

  it('creates a new rule through the engine, which gives it its id', done => {
    service.createRule.and.returnValue(of({ruleId: 'generated', resource}));
    let savedRule: Rule;
    run(
      new CollectionsAction.UpsertRule({collectionId: 'r1', rule: rule(), onSuccess: r => (savedRule = r)}),
      actions => {
        expect(service.createRule).toHaveBeenCalledWith('r1', jasmine.objectContaining({name: 'rule'}), undefined);
        expect(service.updateRule).not.toHaveBeenCalled();
        expect(actions[0]).toBeInstanceOf(CollectionsAction.UpsertRuleSuccess);
        (<CommonAction.ExecuteCallback>actions[1]).payload.callback();
        expect(savedRule.id).toBe('generated');
        done();
      }
    );
  });

  it('updates a rule with an id', done => {
    service.updateRule.and.returnValue(of(resource));
    let savedRule: Rule;
    run(
      new CollectionsAction.UpsertRule({collectionId: 'r1', rule: rule('existing'), onSuccess: r => (savedRule = r)}),
      actions => {
        expect(service.updateRule).toHaveBeenCalledWith(
          'r1',
          'existing',
          jasmine.objectContaining({name: 'rule'}),
          undefined
        );
        expect(service.createRule).not.toHaveBeenCalled();
        (<CommonAction.ExecuteCallback>actions[1]).payload.callback();
        expect(savedRule.id).toBe('existing');
        done();
      }
    );
  });

  it('deletes a rule through its own endpoint', done => {
    service.deleteRule.and.returnValue(of(resource));
    effects.deleteRule$.pipe(toArray()).subscribe(actions => {
      expect(service.deleteRule).toHaveBeenCalledWith('r1', 'existing', undefined);
      expect(actions.length).toBe(1);
      expect(actions[0]).toBeInstanceOf(CollectionsAction.DeleteRuleSuccess);
      done();
    });
    actions$.next(new CollectionsAction.DeleteRule({collectionId: 'r1', ruleId: 'existing'}));
    actions$.complete();
  });
});
