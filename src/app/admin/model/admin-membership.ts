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
import {Organization} from '../../core/store/organizations/organization';
import {User} from '../../core/store/users/user';

/*
 * Membership is linked from both sides: the organization holds the rights of the user
 * and the user holds the ids of the organizations. The application shows only what is linked from both.
 */

export function addUserOrganization(user: User, organizationId: string): User {
  const organizations = user?.organizations || [];
  if (!user || !organizationId || organizations.includes(organizationId)) {
    return user;
  }
  return {...user, organizations: [...organizations, organizationId]};
}

export function removeUserOrganization(user: User, organizationId: string): User {
  if (!user?.organizations?.includes(organizationId)) {
    return user;
  }
  return {...user, organizations: user.organizations.filter(id => id !== organizationId)};
}

export function setUserOrganization(user: User, organizationId: string, member: boolean): User {
  return member ? addUserOrganization(user, organizationId) : removeUserOrganization(user, organizationId);
}

export function organizationHasUser(organization: Organization, userId: string): boolean {
  return !!userId && (organization?.permissions?.users || []).some(permission => permission.id === userId);
}

/**
 * Takes the rights from the administered organization and keeps the rest of the organization as the application knows it.
 */
export function mergeOrganizationPermissions(stored: Organization, administered: Organization): Organization {
  return {
    ...stored,
    permissions: administered.permissions || stored.permissions,
    version: administered.version || stored.version,
  };
}
