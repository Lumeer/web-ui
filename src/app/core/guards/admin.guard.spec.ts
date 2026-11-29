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
import {of} from 'rxjs';

import {NotificationsActionType} from '../store/notifications/notifications.action';
import {User} from '../store/users/user';
import {AdminGuard, userIsSystemAdmin} from './admin.guard';

describe('AdminGuard', () => {
  function createGuard(currentUser: User) {
    const router = {navigate: jasmine.createSpy('navigate')};
    const store$ = Object.assign(of({users: {currentUser}}), {dispatch: jasmine.createSpy('dispatch')});
    const guard = new AdminGuard(router as any, store$ as any);
    return {guard, router, store$};
  }

  it('should let an administrator in', done => {
    const {guard, router, store$} = createGuard({id: '1', email: 'admin@lumeer.io', admin: true});

    guard.canActivate().subscribe(result => {
      expect(result).toBe(true);
      expect(router.navigate).not.toHaveBeenCalled();
      expect(store$.dispatch).not.toHaveBeenCalled();
      done();
    });
  });

  it('should send other users home with an error', done => {
    const {guard, router, store$} = createGuard({id: '2', email: 'user@lumeer.io', admin: false});

    guard.canActivate().subscribe(result => {
      expect(result).toBe(false);
      expect(router.navigate).toHaveBeenCalledWith(['/']);
      expect(store$.dispatch).toHaveBeenCalledTimes(1);
      expect(store$.dispatch.calls.mostRecent().args[0].type).toBe(NotificationsActionType.ERROR);
      done();
    });
  });

  it('should not trust a user without the flag from the server', done => {
    const {guard} = createGuard({id: '3', email: 'user@lumeer.io'});

    guard.canActivate().subscribe(result => {
      expect(result).toBe(false);
      done();
    });
  });
});

describe('userIsSystemAdmin', () => {
  it('should accept only the explicit admin flag', () => {
    expect(userIsSystemAdmin({email: 'a@lumeer.io', admin: true})).toBe(true);
    expect(userIsSystemAdmin({email: 'a@lumeer.io', admin: false})).toBe(false);
    expect(userIsSystemAdmin({email: 'a@lumeer.io'})).toBe(false);
    expect(userIsSystemAdmin({email: 'a@lumeer.io', admin: 'true' as any})).toBe(false);
    expect(userIsSystemAdmin(null)).toBe(false);
    expect(userIsSystemAdmin(undefined)).toBe(false);
  });
});
