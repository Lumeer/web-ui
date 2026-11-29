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
/*
 * Membership is decided and stored by the engine only. After a change made in the administration,
 * the application reads the affected data again the regular way, it never derives them on its own.
 */

export enum MembershipChange {
  Add = 'add',
  Remove = 'remove',
  Roles = 'roles',
}

export interface MembershipContext {
  change: MembershipChange;
  organizationId: string;
  userId: string;
  currentUserId: string;
  /* the organization whose users the application currently holds */
  usersLoadedForOrganizationId: string;
  /* the application holds the organization */
  organizationStored: boolean;
}

export interface MembershipRefresh {
  /* read the users of the organization again */
  users: boolean;
  /* read the current user again */
  currentUser: boolean;
  /* read the organization again */
  organization: boolean;
  /* the current user has lost the organization, the engine would refuse to return it */
  dropOrganization: boolean;
}

export function membershipRefresh(context: MembershipContext): MembershipRefresh {
  const self = !!context.userId && context.userId === context.currentUserId;
  const lost = self && context.change === MembershipChange.Remove;
  const usersChanged = context.change !== MembershipChange.Roles;

  return {
    users: usersChanged && !lost && context.usersLoadedForOrganizationId === context.organizationId,
    currentUser: usersChanged && self,
    organization: !lost && (context.organizationStored || (self && context.change === MembershipChange.Add)),
    dropOrganization: lost && context.organizationStored,
  };
}
