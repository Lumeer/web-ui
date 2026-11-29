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
import {Injectable} from '@angular/core';

import {Store, select} from '@ngrx/store';

import {BehaviorSubject, Observable, forkJoin} from 'rxjs';
import {take, tap} from 'rxjs/operators';

import {NotificationService} from '../../core/notifications/notification.service';
import {AppState} from '../../core/store/app.state';
import {Organization} from '../../core/store/organizations/organization';
import {OrganizationsAction} from '../../core/store/organizations/organizations.action';
import {selectOrganizationsDictionary} from '../../core/store/organizations/organizations.state';
import {User} from '../../core/store/users/user';
import {UsersAction} from '../../core/store/users/users.action';
import {selectUsersState} from '../../core/store/users/users.state';
import {AdminOrganizationDetail, License} from '../model/admin';
import {mergeOrganizationPermissions, organizationHasUser, setUserOrganization} from '../model/admin-membership';
import {AdminApiService} from './admin-api.service';

/**
 * State of one administered organization shared by the tabs of its detail.
 * It lives next to the detail component because the application store holds data of the current workspace only.
 */
@Injectable()
export class AdminOrganizationStore {
  public readonly detail$ = new BehaviorSubject<AdminOrganizationDetail>(null);
  public readonly licenses$ = new BehaviorSubject<License[]>([]);
  public readonly users$ = new BehaviorSubject<User[]>([]);
  public readonly loading$ = new BehaviorSubject<boolean>(false);
  public readonly notFound$ = new BehaviorSubject<boolean>(false);

  private organizationId: string;

  constructor(
    private api: AdminApiService,
    private notificationService: NotificationService,
    private appStore$: Store<AppState>
  ) {}

  public load(organizationId: string) {
    this.organizationId = organizationId;
    this.detail$.next(null);
    this.licenses$.next([]);
    this.users$.next([]);
    this.notFound$.next(false);
    this.loading$.next(true);

    forkJoin([
      this.api.getOrganization(organizationId),
      this.api.getLicenses(organizationId),
      this.api.getUsers(organizationId),
    ]).subscribe({
      next: ([detail, licenses, users]) => {
        if (this.organizationId !== organizationId) {
          return;
        }
        this.detail$.next(detail);
        this.licenses$.next(licenses);
        this.users$.next(users);
        this.loading$.next(false);
      },
      error: () => {
        this.loading$.next(false);
        this.notFound$.next(true);
      },
    });
  }

  public saveLicense(license: License): Observable<License> {
    const request = license.id
      ? this.api.updateLicense(this.organizationId, license)
      : this.api.createLicense(this.organizationId, license);
    return request.pipe(tap(() => this.reloadLicenses()));
  }

  public deleteLicense(license: License): Observable<any> {
    return this.api.deleteLicense(this.organizationId, license.id).pipe(tap(() => this.reloadLicenses()));
  }

  public addUser(user: User): Observable<User> {
    const organizationId = this.organizationId;
    return this.api.addUser(organizationId, user.id).pipe(
      tap(added => {
        this.syncUser(added || user, organizationId, true);
        this.reloadUsers();
      })
    );
  }

  public removeUser(user: User): Observable<any> {
    const organizationId = this.organizationId;
    return this.api.removeUser(organizationId, user.id).pipe(
      tap(() => {
        this.syncUser(user, organizationId, false);
        this.reloadUsers();
      })
    );
  }

  public setUserRoles(user: User, roles: any[]): Observable<Organization> {
    return this.api
      .setUserRoles(this.organizationId, user.id, roles)
      .pipe(tap(organization => this.patchOrganization(organization)));
  }

  /* licenses change the limits and the plan of the organization */
  private reloadLicenses() {
    const organizationId = this.organizationId;
    forkJoin([this.api.getOrganization(organizationId), this.api.getLicenses(organizationId)]).subscribe({
      next: ([detail, licenses]) => {
        if (this.organizationId === organizationId) {
          this.detail$.next(detail);
          this.licenses$.next(licenses);
        }
      },
      error: () => this.onReloadError(),
    });
  }

  /* membership changes the rights and the number of users of the organization */
  private reloadUsers() {
    const organizationId = this.organizationId;
    forkJoin([this.api.getOrganization(organizationId), this.api.getUsers(organizationId)]).subscribe({
      next: ([detail, users]) => {
        if (this.organizationId === organizationId) {
          this.detail$.next(detail);
          this.users$.next(users);
          this.syncOrganization(detail?.organization);
        }
      },
      error: () => this.onReloadError(),
    });
  }

  private patchOrganization(organization: Organization) {
    const detail = this.detail$.getValue();
    if (detail && detail.organization.id === organization.id) {
      this.detail$.next({...detail, organization});
    }
    this.syncOrganization(organization);
  }

  /*
   * The application store links the user and the organization from both sides, the same as the engine does.
   * It needs the organization id in the user, otherwise the member is not shown out of the administration.
   */
  private syncUser(user: User, organizationId: string, member: boolean) {
    this.appStore$.pipe(select(selectUsersState), take(1)).subscribe(state => {
      const currentUser = state.currentUser?.id === user.id ? state.currentUser : null;
      const storedUser = state.entities[user.id];

      if (currentUser) {
        const updatedUser = setUserOrganization(currentUser, organizationId, member);
        this.appStore$.dispatch(new UsersAction.GetCurrentUserSuccess({user: updatedUser}));
        if (!member) {
          this.appStore$.dispatch(new OrganizationsAction.DeleteSuccess({organizationId}));
        }
      } else if (storedUser) {
        const updatedUser = setUserOrganization(storedUser, organizationId, member);
        this.appStore$.dispatch(new UsersAction.UpdateSuccess({user: updatedUser}));
      } else if (member && state.loadedForOrganizationId === organizationId) {
        const updatedUser = setUserOrganization(user, organizationId, member);
        this.appStore$.dispatch(new UsersAction.UpdateSuccess({user: updatedUser}));
      }
    });
  }

  private syncOrganization(organization: Organization) {
    if (!organization) {
      return;
    }

    let currentUserId: string;
    this.appStore$.pipe(select(selectUsersState), take(1)).subscribe(state => (currentUserId = state.currentUser?.id));

    this.appStore$.pipe(select(selectOrganizationsDictionary), take(1)).subscribe(organizations => {
      const storedOrganization = organizations?.[organization.id];
      if (storedOrganization) {
        const updated = mergeOrganizationPermissions(storedOrganization, organization);
        this.appStore$.dispatch(new OrganizationsAction.UpdateSuccess({organization: updated}));
      } else if (organizationHasUser(organization, currentUserId)) {
        // the administrator has just become a member, the organization is read the regular way
        this.appStore$.dispatch(new OrganizationsAction.GetOne({organizationId: organization.id}));
      }
    });
  }

  private onReloadError() {
    this.notificationService.error($localize`:@@admin.reload.fail:Could not reload the organization`);
  }
}
