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

import {BehaviorSubject, Observable, Subject, Subscription, of} from 'rxjs';
import {catchError, debounceTime, distinctUntilChanged, map, switchMap} from 'rxjs/operators';

import {ResourcePermissionType} from '../../../core/model/resource-permission-type';
import {NotificationService} from '../../../core/notifications/notification.service';
import {Workspace} from '../../../core/store/navigation/workspace';
import {Role} from '../../../core/store/permissions/permissions';
import {Team} from '../../../core/store/teams/team';
import {User} from '../../../core/store/users/user';
import {AdminApiService} from '../../service/admin-api.service';
import {AdminOrganizationStore} from '../../service/admin-organization.store';

export const ADMIN_USER_SEARCH_MIN_LENGTH = 2;

@Component({
  selector: 'admin-users',
  templateUrl: './admin-users.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminUsersComponent implements OnInit, OnDestroy {
  public readonly permissionType = ResourcePermissionType.Organization;
  public readonly minLength = ADMIN_USER_SEARCH_MIN_LENGTH;
  // teams and deleting of accounts are not a part of the administration
  public readonly noTeams: Team[] = [];
  public readonly noUserIds: string[] = [];

  public search = '';
  public foundUsers$ = new BehaviorSubject<User[]>(null);
  public userIds$: Observable<string[]>;
  public workspace$: Observable<Workspace>;

  private search$ = new Subject<string>();
  private subscriptions = new Subscription();

  constructor(
    public store: AdminOrganizationStore,
    private api: AdminApiService,
    private notificationService: NotificationService
  ) {}

  public ngOnInit() {
    this.userIds$ = this.store.users$.pipe(map(users => users.map(user => user.id)));
    this.workspace$ = this.store.detail$.pipe(
      map(detail => ({organizationId: detail?.organization?.id, organizationCode: detail?.organization?.code}))
    );

    this.subscriptions.add(
      this.search$
        .pipe(
          debounceTime(300),
          distinctUntilChanged(),
          switchMap(search =>
            search.length < ADMIN_USER_SEARCH_MIN_LENGTH
              ? of(null)
              : this.api.searchUsers(search).pipe(catchError(() => of([] as User[])))
          )
        )
        .subscribe(users => this.foundUsers$.next(users))
    );
  }

  public onSearch(search: string) {
    this.search = search;
    this.search$.next((search || '').trim());
  }

  public onAdd(user: User) {
    this.store.addUser(user).subscribe({
      next: () => {
        const message = $localize`:@@admin.users.added:User ${user.email}:email: was added to the organization`;
        this.notificationService.success(message);
      },
      error: error => this.onError(error),
    });
  }

  public onRemove(user: User) {
    const message = $localize`:@@admin.users.remove.message:Do you want to remove ${user.email}:email: from this organization? The user account is kept.`;
    const title = $localize`:@@admin.users.remove.title:Remove user from organization?`;
    this.notificationService.confirmYesOrNo(message, title, 'danger', () =>
      this.store.removeUser(user).subscribe({
        next: () =>
          this.notificationService.success(
            $localize`:@@admin.users.removed:User ${user.email}:email: was removed from the organization`
          ),
        error: error => this.onError(error),
      })
    );
  }

  public onRolesChange(data: {user: User; roles: Record<ResourcePermissionType, Role[]>}) {
    const roles = data.roles?.[ResourcePermissionType.Organization] || [];
    this.store.setUserRoles(data.user, roles).subscribe({
      error: error => this.onError(error),
    });
  }

  public trackById(index: number, user: User): string {
    return user.id;
  }

  private onError(error: any) {
    const message = typeof error?.error === 'string' && error.error ? error.error : '';
    this.notificationService.error(
      message || $localize`:@@admin.users.fail:Could not change users of the organization`
    );
  }

  public ngOnDestroy() {
    this.subscriptions.unsubscribe();
  }
}
