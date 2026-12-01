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
import {ChangeDetectionStrategy, Component, Input, OnChanges} from '@angular/core';

import {ADMIN_JOB_USERS_CLEANUP, AdminJob, AdminJobPhase, AdminJobState, adminJobProgress} from '../model/admin-tools';

@Component({
  selector: 'admin-job-status',
  templateUrl: './admin-job-status.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminJobStatusComponent implements OnChanges {
  @Input()
  public job: AdminJob;

  public readonly state = AdminJobState;
  public readonly phase = AdminJobPhase;

  public progress: number = null;
  // the user cleanup removes no orphaned data, it has its own counters
  public usersCleanup = false;

  public ngOnChanges() {
    this.usersCleanup = this.job?.name === ADMIN_JOB_USERS_CLEANUP;
    this.progress = adminJobProgress(this.job);
  }
}
