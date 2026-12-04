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
import {NgZone} from '@angular/core';

import {ConfigurationService} from '../configuration/configuration.service';
import {AuthService} from './auth.service';
import {SessionCoordinatorService} from './session-coordinator.service';
import {SessionService} from './session.service';
import {UserActivityService} from './user-activity.service';

describe('SessionService', () => {
  const TIMEOUT_MINUTES = 30;

  let coordinator: jasmine.SpyObj<SessionCoordinatorService>;
  let authService: jasmine.SpyObj<AuthService>;
  let lastActivity: number;
  let service: SessionService;

  beforeEach(() => {
    coordinator = jasmine.createSpyObj<SessionCoordinatorService>('SessionCoordinatorService', [
      'isSignedIn',
      'isPersistent',
    ]);
    coordinator.isSignedIn.and.returnValue(true);
    coordinator.isPersistent.and.returnValue(false);
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['showInactivityPage', 'endSessionByInactivity']);
    authService.endSessionByInactivity.and.resolveTo();
    authService.showInactivityPage.and.returnValue(true);
    lastActivity = Date.now();

    service = new SessionService(
      {runOutsideAngular: (task: () => any) => task(), run: (task: () => any) => task()} as NgZone,
      coordinator,
      {getLastActivity: () => lastActivity} as UserActivityService,
      {getConfiguration: () => ({auth: true, sessionTimeout: TIMEOUT_MINUTES})} as ConfigurationService,
      authService
    );
  });

  it('should end the session of a user inactive past the limit', async () => {
    lastActivity = Date.now() - (TIMEOUT_MINUTES + 1) * 60 * 1000;

    expect(await service.check()).toBeTrue();
    expect(authService.endSessionByInactivity).toHaveBeenCalledTimes(1);
    expect(authService.showInactivityPage).not.toHaveBeenCalled();
  });

  it('should leave the session of an active user alone', async () => {
    lastActivity = Date.now() - (TIMEOUT_MINUTES - 1) * 60 * 1000;

    expect(await service.check()).toBeFalse();
    expect(authService.endSessionByInactivity).not.toHaveBeenCalled();
  });

  it('should only cover the application of an inactive user with a persistent session', async () => {
    coordinator.isPersistent.and.returnValue(true);
    lastActivity = Date.now() - 24 * 60 * 60 * 1000;

    expect(await service.check()).toBeTrue();
    expect(authService.showInactivityPage).toHaveBeenCalledTimes(1);
    expect(authService.endSessionByInactivity).not.toHaveBeenCalled();
  });

  it('should leave an active user with a persistent session alone', async () => {
    coordinator.isPersistent.and.returnValue(true);
    lastActivity = Date.now() - (TIMEOUT_MINUTES - 1) * 60 * 1000;

    expect(await service.check()).toBeFalse();
    expect(authService.showInactivityPage).not.toHaveBeenCalled();
  });

  it('should do nothing when nobody is signed in', async () => {
    coordinator.isSignedIn.and.returnValue(false);
    lastActivity = Date.now() - 24 * 60 * 60 * 1000;

    expect(await service.check()).toBeFalse();
    expect(authService.endSessionByInactivity).not.toHaveBeenCalled();
  });
});
