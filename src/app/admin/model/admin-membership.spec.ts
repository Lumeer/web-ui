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
import {RoleType} from '../../core/model/role-type';
import {Organization} from '../../core/store/organizations/organization';
import {User} from '../../core/store/users/user';
import {
  addUserOrganization,
  mergeOrganizationPermissions,
  organizationHasUser,
  removeUserOrganization,
  setUserOrganization,
} from './admin-membership';

describe('admin membership', () => {
  const user: User = {id: 'u1', email: 'user@lumeer.io', organizations: ['o1']};

  it('should add the organization to the user', () => {
    expect(addUserOrganization(user, 'o2').organizations).toEqual(['o1', 'o2']);
    expect(addUserOrganization({id: 'u2', email: 'new@lumeer.io'}, 'o2').organizations).toEqual(['o2']);
    expect(user.organizations).toEqual(['o1']);
  });

  it('should not add the organization twice', () => {
    expect(addUserOrganization(user, 'o1')).toBe(user);
    expect(addUserOrganization(user, null)).toBe(user);
    expect(addUserOrganization(null, 'o1')).toBeNull();
  });

  it('should remove the organization from the user', () => {
    expect(removeUserOrganization({...user, organizations: ['o1', 'o2']}, 'o1').organizations).toEqual(['o2']);
    expect(removeUserOrganization(user, 'o1').organizations).toEqual([]);
    expect(removeUserOrganization(user, 'o2')).toBe(user);
    expect(removeUserOrganization({id: 'u2', email: 'new@lumeer.io'}, 'o1').organizations).toBeUndefined();
    expect(removeUserOrganization(null, 'o1')).toBeNull();
  });

  it('should set the organization by the membership', () => {
    expect(setUserOrganization(user, 'o2', true).organizations).toEqual(['o1', 'o2']);
    expect(setUserOrganization(user, 'o1', false).organizations).toEqual([]);
  });

  it('should find the user in the rights of the organization', () => {
    const organization: Organization = {
      id: 'o1',
      permissions: {users: [{id: 'u1', roles: [{type: RoleType.Read}]}], groups: []},
    };
    expect(organizationHasUser(organization, 'u1')).toBeTrue();
    expect(organizationHasUser(organization, 'u2')).toBeFalse();
    expect(organizationHasUser(organization, null)).toBeFalse();
    expect(organizationHasUser({id: 'o2'}, 'u1')).toBeFalse();
    expect(organizationHasUser(null, 'u1')).toBeFalse();
  });

  it('should merge only the rights to the known organization', () => {
    const stored: Organization = {
      id: 'o1',
      code: 'ORG',
      name: 'Known name',
      version: 2,
      permissions: {users: [{id: 'u1', roles: [{type: RoleType.Read}]}], groups: []},
    };
    const administered: Organization = {
      id: 'o1',
      code: 'ORG',
      name: 'Other name',
      version: 3,
      permissions: {users: [], groups: []},
    };

    const merged = mergeOrganizationPermissions(stored, administered);
    expect(merged.name).toBe('Known name');
    expect(merged.version).toBe(3);
    expect(merged.permissions.users).toEqual([]);
    expect(mergeOrganizationPermissions(stored, {id: 'o1'}).permissions).toEqual(stored.permissions);
    expect(mergeOrganizationPermissions(stored, {id: 'o1'}).version).toBe(2);
  });
});
