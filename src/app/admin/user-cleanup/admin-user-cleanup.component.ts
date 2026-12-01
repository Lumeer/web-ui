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

import {saveAs} from 'file-saver';
import {BehaviorSubject, Subject, Subscription, from, of} from 'rxjs';
import {catchError, concatMap, switchMap, takeUntil} from 'rxjs/operators';

import {NotificationService} from '../../core/notifications/notification.service';
import {ClipboardService} from '../../core/service/clipboard.service';
import {
  AdminJob,
  AdminJobState,
  CLEANUP_DEFAULT_MONTHS,
  CLEANUP_MIN_MONTHS,
  cleanupMonths,
  isAdminJobRunning,
  pollAdminJob,
} from '../model/admin-tools';
import {
  LeftoverIdentity,
  LeftoverIdentityState,
  ProtectionReasonCount,
  USER_CLEANUP_CANDIDATES_SHOWN,
  UserCleanupCandidate,
  UserCleanupPreview,
  UserProtectionReason,
  adminErrorMessage,
  canStartUserCleanup,
  candidatesCsv,
  exportableLeftovers,
  isPreviewRequestCurrent,
  leftoverAuthIds,
  leftoversClipboardText,
  leftoversCsv,
  protectionReasonCounts,
} from '../model/admin-user-cleanup';
import {AdminApiService} from '../service/admin-api.service';

/**
 * Users who belong to no organization and have not logged in for long. The engine deletes them in background
 * together with their Auth0 identities, this component shows who would be deleted, starts the job and lists
 * the identities that stayed in Auth0 and have to be removed by hand.
 */
@Component({
  selector: 'admin-user-cleanup',
  templateUrl: './admin-user-cleanup.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminUserCleanupComponent implements OnInit, OnDestroy {
  public readonly minMonths = CLEANUP_MIN_MONTHS;
  public readonly candidatesShown = USER_CLEANUP_CANDIDATES_SHOWN;
  public readonly state = AdminJobState;
  public readonly reason = UserProtectionReason;
  public readonly leftoverState = LeftoverIdentityState;

  public months = CLEANUP_DEFAULT_MONTHS;
  public confirmed = false;

  // null until the first preview, after a change of the months and after a job
  public preview$ = new BehaviorSubject<UserCleanupPreview>(null);
  public loading$ = new BehaviorSubject<boolean>(false);
  public job$ = new BehaviorSubject<AdminJob>(null);
  public leftovers$ = new BehaviorSubject<LeftoverIdentity[]>([]);
  public removing$ = new BehaviorSubject<boolean>(false);

  private destroy$ = new Subject<void>();
  private reloadLeftovers$ = new Subject<void>();
  // what waits for the list to be read again from the engine
  private leftoversActions: ((leftovers: LeftoverIdentity[]) => void)[] = [];
  private previewSubscription: Subscription;

  constructor(
    private api: AdminApiService,
    private notificationService: NotificationService,
    private clipboardService: ClipboardService
  ) {}

  public ngOnInit() {
    // a newer reload of the list replaces the one which is still on its way, null stands for a failed read
    this.reloadLeftovers$
      .pipe(
        switchMap(() => this.api.getLeftoverIdentities().pipe(catchError(() => of(null as LeftoverIdentity[])))),
        takeUntil(this.destroy$)
      )
      .subscribe(leftovers => (leftovers ? this.onLeftoversLoaded(leftovers) : this.onLeftoversFailed()));

    this.api
      .getUsersCleanup()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: job => {
          this.job$.next(job);
          if (isAdminJobRunning(job)) {
            this.watch();
          }
        },
        // the state is only informative here, starting the job reports its own errors
        error: () => this.job$.next(null),
      });
    this.loadLeftovers();
  }

  public ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public onMonthsChange() {
    // a preview of other months says nothing about what the job would delete, neither does the one on its way
    if (this.previewSubscription && !this.previewSubscription.closed) {
      this.previewSubscription.unsubscribe();
      this.loading$.next(false);
    }
    this.clearPreview();
  }

  public onPreview() {
    const months = cleanupMonths(this.months);
    this.months = months;
    this.clearPreview();
    this.previewSubscription?.unsubscribe();
    this.loading$.next(true);
    this.previewSubscription = this.api
      .getUsersCleanupPreview(months)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: preview => {
          this.loading$.next(false);
          if (isPreviewRequestCurrent(months, this.months)) {
            // the engine may have raised a shorter period
            this.months = preview.months;
            this.preview$.next(preview);
          }
        },
        error: error => {
          this.loading$.next(false);
          this.notificationService.error(
            adminErrorMessage(
              error,
              $localize`:@@admin.userCleanup.preview.fail:Could not load the preview of the user cleanup`
            )
          );
        },
      });
  }

  public onExportCandidates() {
    const preview = this.preview$.getValue();
    if (preview) {
      this.saveCsv(candidatesCsv(preview.candidates), 'user-cleanup-candidates.csv');
    }
  }

  public onStart() {
    const preview = this.preview$.getValue();
    if (!this.canStart(preview)) {
      return;
    }

    const message = $localize`:@@admin.userCleanup.start.message:Do you want to permanently delete users without an organization who have not logged in for ${preview.months}:months: months? The preview lists ${preview.candidatesCount}:count: of them, the job selects the users again when it starts. Their Auth0 identities are removed as well. This cannot be undone.`;
    const title = $localize`:@@admin.userCleanup.start.title:Delete users without an organization?`;
    this.notificationService.confirmYesOrNo(message, title, 'danger', () => {
      // the confirmation stays open while the months, the preview and the job change
      if (this.canStart(preview)) {
        this.start(preview.months);
      } else {
        this.notificationService.warning(
          $localize`:@@admin.userCleanup.start.changed:This confirmation is no longer valid, because the preview has changed or a job is running. Nothing was started.`
        );
      }
    });
  }

  public onCopyLeftovers() {
    if (isAdminJobRunning(this.job$.getValue())) {
      return;
    }
    this.loadLeftovers(leftovers => {
      if (this.hasExportable(leftovers)) {
        this.copyToClipboard(leftoversClipboardText(leftovers));
      }
    });
  }

  public onExportLeftovers() {
    if (isAdminJobRunning(this.job$.getValue())) {
      return;
    }
    this.loadLeftovers(leftovers => {
      if (this.hasExportable(leftovers)) {
        this.saveCsv(leftoversCsv(leftovers), 'user-cleanup-auth0-identities.csv');
      }
    });
  }

  public onRemoveLeftover(leftover: LeftoverIdentity) {
    this.removing$.next(true);
    this.api
      .removeLeftoverIdentity(leftover.authId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => this.onLeftoversRemoved(),
        error: error => this.onRemoveError(error),
      });
  }

  public onRemoveAllLeftovers() {
    // only what is shown now, the list on the server may have got new entries
    const authIds = leftoverAuthIds(this.leftovers$.getValue());
    if (!authIds.length) {
      return;
    }

    const message = $localize`:@@admin.userCleanup.leftovers.removeAll.message:Do you want to remove all ${authIds.length}:count: shown identities from this list? Nothing is deleted in Auth0. Identities which are still in Auth0 will not be listed anywhere anymore.`;
    const title = $localize`:@@admin.userCleanup.leftovers.removeAll.title:Remove all identities from the list?`;
    this.notificationService.confirmYesOrNo(message, title, 'danger', () => this.removeLeftovers(authIds));
  }

  public reasonCounts(preview: UserCleanupPreview): ProtectionReasonCount[] {
    return protectionReasonCounts(preview);
  }

  public shownCandidates(preview: UserCleanupPreview): UserCleanupCandidate[] {
    return preview.candidates.slice(0, USER_CLEANUP_CANDIDATES_SHOWN);
  }

  public exportableCount(leftovers: LeftoverIdentity[]): number {
    return exportableLeftovers(leftovers).length;
  }

  public trackByReason(index: number, count: ProtectionReasonCount): string {
    return count.reason;
  }

  public trackByUserId(index: number, candidate: UserCleanupCandidate): string {
    return candidate.id;
  }

  public trackByAuthId(index: number, leftover: LeftoverIdentity): string {
    return leftover.authId;
  }

  private canStart(confirmedPreview: UserCleanupPreview): boolean {
    return canStartUserCleanup({
      confirmed: this.confirmed,
      preview: this.preview$.getValue(),
      confirmedPreview,
      months: this.months,
      job: this.job$.getValue(),
    });
  }

  private start(months: number) {
    this.confirmed = false;
    this.loading$.next(true);
    this.api
      .startUsersCleanup(months)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: job => {
          this.loading$.next(false);
          this.job$.next(job);
          this.watch();
          // the identities the job may work on are shown as pending from now on
          this.loadLeftovers();
        },
        error: error => {
          this.loading$.next(false);
          this.notificationService.error(
            adminErrorMessage(
              error,
              $localize`:@@admin.job.start.fail:The job could not be started. Another administration job may be running.`
            )
          );
        },
      });
  }

  private watch() {
    pollAdminJob(() => this.api.getUsersCleanup(), this.destroy$).subscribe(job => {
      this.job$.next(job);
      if (!isAdminJobRunning(job)) {
        // the preview shows users who are gone now
        this.clearPreview();
        this.loadLeftovers();
        if (job.state === AdminJobState.Finished) {
          this.notificationService.success(
            $localize`:@@admin.userCleanup.deleted:Deleted users: ${job.usersDeleted}:count:`
          );
        }
      }
    });
  }

  // the action gets the list as the engine has it now, it is dropped when the list cannot be read
  private loadLeftovers(action?: (leftovers: LeftoverIdentity[]) => void) {
    if (action) {
      this.leftoversActions.push(action);
    }
    this.reloadLeftovers$.next();
  }

  private onLeftoversLoaded(leftovers: LeftoverIdentity[]) {
    const actions = this.leftoversActions;
    this.leftoversActions = [];
    this.leftovers$.next(leftovers);
    actions.forEach(action => action(leftovers));
  }

  private onLeftoversFailed() {
    this.leftoversActions = [];
    this.notificationService.error(
      $localize`:@@admin.userCleanup.leftovers.fail:Could not load the Auth0 identities that were not removed`
    );
  }

  private hasExportable(leftovers: LeftoverIdentity[]): boolean {
    if (exportableLeftovers(leftovers).length) {
      return true;
    }
    this.notificationService.info(
      $localize`:@@admin.userCleanup.leftovers.nothing:The list has changed, no identity is left to copy or export.`
    );
    return false;
  }

  private copyToClipboard(text: string) {
    const copied = () =>
      this.notificationService.success(
        $localize`:@@admin.userCleanup.leftovers.copied:The Auth0 ids were copied to the clipboard`
      );
    if (navigator.clipboard?.writeText) {
      // the list was read again first, the browser may refuse to copy that long after the click
      navigator.clipboard
        .writeText(text)
        .then(copied, () =>
          this.notificationService.error(
            $localize`:@@admin.userCleanup.leftovers.copy.fail:The browser did not allow copying to the clipboard, use the export instead.`
          )
        );
    } else {
      this.clipboardService.copy(text);
      copied();
    }
  }

  // one request per identity and one after another, the first failure stops the rest
  private removeLeftovers(authIds: string[]) {
    if (this.removing$.getValue()) {
      return;
    }
    if (isAdminJobRunning(this.job$.getValue())) {
      this.notificationService.warning(
        $localize`:@@admin.userCleanup.leftovers.running:The list cannot be changed, copied or exported while the user cleanup runs.`
      );
      return;
    }

    let removed = 0;
    this.removing$.next(true);
    from(authIds)
      .pipe(
        concatMap(authId => this.api.removeLeftoverIdentity(authId)),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: () => removed++,
        error: error => {
          this.onRemoveError(error);
          if (removed) {
            this.notifyRemoved(removed);
          }
        },
        complete: () => {
          // leaving the page completes it as well
          if (removed === authIds.length) {
            this.onLeftoversRemoved();
            this.notifyRemoved(removed);
          }
        },
      });
  }

  private notifyRemoved(count: number) {
    this.notificationService.success(
      $localize`:@@admin.userCleanup.leftovers.removed:Identities removed from the list: ${count}:count:`
    );
  }

  private onLeftoversRemoved() {
    this.removing$.next(false);
    this.loadLeftovers();
  }

  private onRemoveError(error: any) {
    this.removing$.next(false);
    this.notificationService.error(
      adminErrorMessage(
        error,
        $localize`:@@admin.userCleanup.leftovers.remove.fail:Could not remove the identity from the list`
      )
    );
    // the list may have changed in the meantime
    this.loadLeftovers();
  }

  private clearPreview() {
    this.confirmed = false;
    this.preview$.next(null);
  }

  private saveCsv(csv: string, fileName: string) {
    saveAs(new Blob([csv], {type: 'text/csv;charset=utf-8'}), fileName);
  }
}
