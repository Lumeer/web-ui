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
import {Router} from '@angular/router';

import {Store, select} from '@ngrx/store';

import {Observable} from 'rxjs';
import {filter, first, map} from 'rxjs/operators';

import {AppState} from '../store/app.state';
import {NotificationsAction} from '../store/notifications/notifications.action';
import {User} from '../store/users/user';
import {selectCurrentUser} from '../store/users/users.state';

/**
 * The server decides who is an administrator, see the admin flag of the current user.
 */
export function userIsSystemAdmin(user: User): boolean {
  return user?.admin === true;
}

@Injectable()
export class AdminGuard {
  public constructor(
    private router: Router,
    private store$: Store<AppState>
  ) {}

  public canActivate(): Observable<boolean> {
    return this.store$.pipe(
      select(selectCurrentUser),
      filter(user => !!user),
      first(),
      map(user => {
        if (userIsSystemAdmin(user)) {
          return true;
        }

        const message = $localize`:@@admin.permission.missing:You do not have permission to access the administration`;
        this.router.navigate(['/']);
        this.store$.dispatch(new NotificationsAction.Error({message}));
        return false;
      })
    );
  }
}
