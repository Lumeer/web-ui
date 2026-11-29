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
import {NgModule} from '@angular/core';
import {RouterModule, Routes} from '@angular/router';

import {AdminComponent} from './admin.component';
import {AdminCleanupComponent} from './cleanup/admin-cleanup.component';
import {AdminMigrationComponent} from './migration/admin-migration.component';
import {AdminOrganizationComponent} from './organization/admin-organization.component';
import {AdminLicensesComponent} from './organization/licenses/admin-licenses.component';
import {AdminLimitsComponent} from './organization/limits/admin-limits.component';
import {AdminUsersComponent} from './organization/users/admin-users.component';
import {AdminOrganizationsComponent} from './organizations/admin-organizations.component';

const adminRoutes: Routes = [
  {
    path: 'o/:organizationId',
    component: AdminOrganizationComponent,
    children: [
      {
        path: 'licenses',
        component: AdminLicensesComponent,
      },
      {
        path: 'limits',
        component: AdminLimitsComponent,
      },
      {
        path: 'users',
        component: AdminUsersComponent,
      },
      {
        path: '',
        redirectTo: 'licenses',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: '',
    component: AdminComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        component: AdminOrganizationsComponent,
      },
      {
        path: 'cleanup',
        component: AdminCleanupComponent,
      },
      {
        path: 'migration',
        component: AdminMigrationComponent,
      },
    ],
  },
];

@NgModule({
  imports: [RouterModule.forChild(adminRoutes)],
  exports: [RouterModule],
})
export class AdminRoutingModule {}
