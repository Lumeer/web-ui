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
import {CommonModule} from '@angular/common';
import {NgModule} from '@angular/core';
import {FormsModule} from '@angular/forms';

import {ModalWrapperModule} from '../shared/modal/wrapper/modal-wrapper.module';
import {PipesModule} from '../shared/pipes/pipes.module';
import {ResourceModule} from '../shared/resource/resource.module';
import {TopPanelModule} from '../shared/top-panel/top-panel.module';
import {UsersModule} from '../shared/users/users.module';
import {AdminRoutingModule} from './admin-routing.module';
import {AdminComponent} from './admin.component';
import {AdminCleanupComponent} from './cleanup/admin-cleanup.component';
import {AdminMigrationComponent} from './migration/admin-migration.component';
import {AdminOrganizationComponent} from './organization/admin-organization.component';
import {AdminLicensesComponent} from './organization/licenses/admin-licenses.component';
import {AdminLicenseModalComponent} from './organization/licenses/modal/admin-license-modal.component';
import {AdminLimitsComponent} from './organization/limits/admin-limits.component';
import {AdminUsersComponent} from './organization/users/admin-users.component';
import {AdminOrganizationsComponent} from './organizations/admin-organizations.component';
import {AdminOrphansComponent} from './orphans/admin-orphans.component';
import {AdminApiService} from './service/admin-api.service';
import {AdminJobStatusComponent} from './shared/admin-job-status.component';
import {AdminLimitDefaultPipe, AdminLimitNamePipe, AdminLimitValuePipe} from './shared/admin-limit.pipes';
import {AdminPlanBadgeComponent} from './shared/admin-plan-badge.component';
import {AdminUserCleanupComponent} from './user-cleanup/admin-user-cleanup.component';

/**
 * Administration of all organizations for the users listed in admin_user_emails of the engine. Loaded lazily.
 */
@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    AdminRoutingModule,
    TopPanelModule,
    ResourceModule,
    UsersModule,
    PipesModule,
    ModalWrapperModule,
  ],
  declarations: [
    AdminComponent,
    AdminCleanupComponent,
    AdminOrphansComponent,
    AdminUserCleanupComponent,
    AdminJobStatusComponent,
    AdminMigrationComponent,
    AdminOrganizationsComponent,
    AdminOrganizationComponent,
    AdminLicensesComponent,
    AdminLicenseModalComponent,
    AdminLimitsComponent,
    AdminUsersComponent,
    AdminPlanBadgeComponent,
    AdminLimitNamePipe,
    AdminLimitValuePipe,
    AdminLimitDefaultPipe,
  ],
  providers: [AdminApiService],
})
export class AdminModule {}
