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
import {ChangeDetectionStrategy, Component, OnDestroy, OnInit} from '@angular/core';

import {BehaviorSubject, Subject} from 'rxjs';

import {NotificationService} from '../../core/notifications/notification.service';
import {
  AdminJob,
  AdminJobState,
  CLEANUP_DEFAULT_MONTHS,
  CLEANUP_MIN_MONTHS,
  InactiveOrganization,
  cleanupMonths,
  isAdminJobRunning,
  pollAdminJob,
} from '../model/admin-tools';
import {AdminApiService} from '../service/admin-api.service';

@Component({
  selector: 'admin-cleanup',
  templateUrl: './admin-cleanup.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminCleanupComponent implements OnInit, OnDestroy {
  public readonly minMonths = CLEANUP_MIN_MONTHS;
  public readonly state = AdminJobState;

  public months = CLEANUP_DEFAULT_MONTHS;
  public confirmed = false;

  // null until the first search
  public organizations$ = new BehaviorSubject<InactiveOrganization[]>(null);
  // months the list was loaded for, deleting all uses the same value
  public listedMonths$ = new BehaviorSubject<number>(null);
  public loading$ = new BehaviorSubject<boolean>(false);
  // deletion of all listed organizations, it runs in the engine in background
  public job$ = new BehaviorSubject<AdminJob>(null);

  private destroy$ = new Subject<void>();

  constructor(
    private api: AdminApiService,
    private notificationService: NotificationService
  ) {}

  public ngOnInit() {
    this.api.getOrganizationsCleanup().subscribe({
      next: job => {
        this.job$.next(job);
        if (isAdminJobRunning(job)) {
          this.watch();
        }
      },
      // the state is only informative here, starting the deletion reports its own errors
      error: () => this.job$.next(null),
    });
  }

  public ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public onFind() {
    const months = cleanupMonths(this.months);
    this.months = months;
    this.confirmed = false;
    this.loading$.next(true);
    this.api.getInactiveOrganizations(months).subscribe({
      next: organizations => {
        this.organizations$.next(organizations);
        this.listedMonths$.next(months);
        this.loading$.next(false);
      },
      error: () => {
        this.loading$.next(false);
        this.notificationService.error($localize`:@@admin.cleanup.fail:Could not load inactive organizations`);
      },
    });
  }

  public onDelete(organization: InactiveOrganization) {
    const message = $localize`:@@admin.cleanup.delete.message:Do you want to permanently delete organization ${organization.code}:code: with all its projects and data? This cannot be undone.`;
    const title = $localize`:@@admin.cleanup.delete.title:Delete organization?`;
    this.notificationService.confirmYesOrNo(message, title, 'danger', () => {
      this.loading$.next(true);
      this.api.deleteOrganization(organization.id).subscribe({
        next: () => {
          this.organizations$.next(
            (this.organizations$.getValue() || []).filter(other => other.id !== organization.id)
          );
          this.loading$.next(false);
          this.notificationService.success(
            $localize`:@@admin.cleanup.deleted:Organization ${organization.code}:code: was deleted`
          );
        },
        error: () => this.onDeleteError(),
      });
    });
  }

  public onDeleteAll() {
    const months = this.listedMonths$.getValue();
    const count = (this.organizations$.getValue() || []).length;
    if (!this.confirmed || !months || !count) {
      return;
    }

    const message = $localize`:@@admin.cleanup.deleteAll.message:Do you want to permanently delete all ${count}:count: listed organizations with all their projects and data? This cannot be undone.`;
    const title = $localize`:@@admin.cleanup.deleteAll.title:Delete all inactive organizations?`;
    this.notificationService.confirmYesOrNo(message, title, 'danger', () => {
      this.loading$.next(true);
      this.confirmed = false;
      this.api.startOrganizationsCleanup(months).subscribe({
        next: job => {
          this.loading$.next(false);
          this.job$.next(job);
          this.watch();
        },
        error: () => {
          this.loading$.next(false);
          this.notificationService.error(
            $localize`:@@admin.job.start.fail:The job could not be started. Another administration job may be running.`
          );
        },
      });
    });
  }

  private watch() {
    pollAdminJob(() => this.api.getOrganizationsCleanup(), this.destroy$).subscribe(job => {
      this.job$.next(job);
      if (job.state === AdminJobState.Finished) {
        this.notificationService.success(
          $localize`:@@admin.cleanup.deletedAll:Deleted organizations: ${job.organizationsDeleted}:count:`
        );
        // the list shows what is left, nothing when everything went well
        if (this.listedMonths$.getValue()) {
          this.onFind();
        }
      }
    });
  }

  public trackById(index: number, organization: InactiveOrganization): string {
    return organization.id;
  }

  private onDeleteError() {
    this.loading$.next(false);
    this.notificationService.error($localize`:@@admin.cleanup.delete.fail:Could not delete the organization`);
  }
}
