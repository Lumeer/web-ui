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
  OrphanKind,
  OrphanKindCount,
  isAdminJobRunning,
  orphanKindCounts,
  pollAdminJob,
} from '../model/admin-tools';
import {AdminApiService} from '../service/admin-api.service';

/**
 * Data and files left behind by deleted organizations, projects, tables and link types. The engine looks for it
 * and removes it in background, this component starts the job and shows its state.
 */
@Component({
  selector: 'admin-orphans',
  templateUrl: './admin-orphans.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminOrphansComponent implements OnInit, OnDestroy {
  public readonly state = AdminJobState;
  public readonly kind = OrphanKind;

  public confirmed = false;

  public job$ = new BehaviorSubject<AdminJob>(null);
  public starting$ = new BehaviorSubject<boolean>(false);

  private destroy$ = new Subject<void>();

  constructor(
    private api: AdminApiService,
    private notificationService: NotificationService
  ) {}

  public ngOnInit() {
    this.api.getOrphans().subscribe({
      next: job => {
        this.job$.next(job);
        if (isAdminJobRunning(job)) {
          this.watch();
        }
      },
      // the state is only informative here, starting a job reports its own errors
      error: () => this.job$.next(null),
    });
  }

  public ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public onFind() {
    this.start(false);
  }

  public onRemove() {
    const job = this.job$.getValue();
    if (!this.confirmed || !job?.orphans) {
      return;
    }

    const message = $localize`:@@admin.orphans.remove.message:Do you want to permanently remove all orphaned data? The search runs again and everything it finds is removed. This cannot be undone.`;
    const title = $localize`:@@admin.orphans.remove.title:Remove orphaned data?`;
    this.notificationService.confirmYesOrNo(message, title, 'danger', () => this.start(true));
  }

  public counts(job: AdminJob): OrphanKindCount[] {
    return orphanKindCounts(job);
  }

  public trackByKind(index: number, count: OrphanKindCount): string {
    return count.kind;
  }

  private start(remove: boolean) {
    this.confirmed = false;
    this.starting$.next(true);
    this.api.startOrphans(remove).subscribe({
      next: job => {
        this.starting$.next(false);
        this.job$.next(job);
        this.watch();
      },
      error: () => {
        this.starting$.next(false);
        this.notificationService.error(
          $localize`:@@admin.job.start.fail:The job could not be started. Another administration job may be running.`
        );
      },
    });
  }

  private watch() {
    pollAdminJob(() => this.api.getOrphans(), this.destroy$).subscribe(job => this.job$.next(job));
  }
}
