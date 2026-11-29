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
import {BlocklyRule, Rule, RuleTiming, RuleType} from '../../model/rule';
import {convertRulesToDto} from './store.utils';

describe('convertRulesToDto', () => {
  const rule = (id?: string): Rule =>
    ({
      id,
      name: 'rule',
      type: RuleType.Blockly,
      timing: RuleTiming.Create,
      configuration: {blocklyXml: '<xml/>', blocklyJs: '', blocklyDryRun: false},
    }) as BlocklyRule;

  it('keeps the ids of the rules', () => {
    const dto = convertRulesToDto([rule('1732870000000a1b2c3d4ea'), rule('1609919287010:0.04789023169553741')]);
    expect(Object.keys(dto)).toEqual(['1732870000000a1b2c3d4ea', '1609919287010:0.04789023169553741']);
  });

  it('gives a rule without an id an id without a dot', () => {
    const ids = Object.keys(convertRulesToDto([rule(), rule()]));
    expect(ids.length).toBe(2);
    ids.forEach(id => {
      expect(id).not.toContain('.');
      expect(id.startsWith('$')).toBeFalse();
    });
  });
});
