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
import {MembershipChange, MembershipContext, membershipRefresh} from './admin-membership';

describe('admin membership', () => {
  const context: MembershipContext = {
    change: MembershipChange.Add,
    organizationId: 'o1',
    userId: 'u1',
    currentUserId: 'admin',
    usersLoadedForOrganizationId: 'o1',
    organizationStored: true,
  };
  const nothing = {users: false, currentUser: false, organization: false, dropOrganization: false};

  it('should read users and the organization after a member is added or removed', () => {
    const expected = {...nothing, users: true, organization: true};
    expect(membershipRefresh(context)).toEqual(expected);
    expect(membershipRefresh({...context, change: MembershipChange.Remove})).toEqual(expected);
  });

  it('should read nothing for an organization the application does not hold', () => {
    const foreign = {...context, usersLoadedForOrganizationId: 'o2', organizationStored: false};
    expect(membershipRefresh(foreign)).toEqual(nothing);
    expect(membershipRefresh({...foreign, change: MembershipChange.Remove})).toEqual(nothing);
    expect(membershipRefresh({...foreign, change: MembershipChange.Roles})).toEqual(nothing);
  });

  it('should not read users of another organization', () => {
    expect(membershipRefresh({...context, usersLoadedForOrganizationId: 'o2'})).toEqual({
      ...nothing,
      organization: true,
    });
  });

  it('should read only the organization after a change of rights', () => {
    expect(membershipRefresh({...context, change: MembershipChange.Roles})).toEqual({...nothing, organization: true});
    expect(membershipRefresh({...context, change: MembershipChange.Roles, userId: 'admin'})).toEqual({
      ...nothing,
      organization: true,
    });
  });

  it('should read the new organization when administrators add themselves', () => {
    const joined = {...context, userId: 'admin', usersLoadedForOrganizationId: 'o2', organizationStored: false};
    expect(membershipRefresh(joined)).toEqual({...nothing, currentUser: true, organization: true});
  });

  it('should drop the organization when administrators remove themselves', () => {
    const left = {...context, change: MembershipChange.Remove, userId: 'admin'};
    expect(membershipRefresh(left)).toEqual({...nothing, currentUser: true, dropOrganization: true});
    expect(membershipRefresh({...left, organizationStored: false})).toEqual({...nothing, currentUser: true});
  });

  it('should not take an unknown user for the current one', () => {
    expect(membershipRefresh({...context, userId: null, currentUserId: null})).toEqual({
      ...nothing,
      users: true,
      organization: true,
    });
  });
});
