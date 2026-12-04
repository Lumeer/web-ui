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
import {Injectable, NgZone} from '@angular/core';

import {ConfigurationService} from '../configuration/configuration.service';
import {AuthService} from './auth.service';
import {SessionCoordinatorService} from './session-coordinator.service';
import {UserActivityService} from './user-activity.service';

const CHECK_INTERVAL = 3000; // millis

/**
 * Hides the application from an inactive user. A session that is not persistent ("stay logged in" was not chosen)
 * ends as well, at the engine and at the identity provider, so continuing means logging in again. A persistent one stays, the page only
 * covers the data until the user continues.
 */
@Injectable({
  providedIn: 'root',
})
export class SessionService {
  private timerId: number;
  private readonly timeoutMinutes: number;

  public constructor(
    private ngZone: NgZone,
    private coordinator: SessionCoordinatorService,
    private activityService: UserActivityService,
    private configurationService: ConfigurationService,
    private authService: AuthService
  ) {
    this.timeoutMinutes = this.configurationService.getConfiguration().sessionTimeout;
  }

  public init() {
    if (this.configurationService.getConfiguration().auth && !this.timerId) {
      this.ngZone.runOutsideAngular(() => {
        this.timerId = window.setInterval(() => void this.check(), CHECK_INTERVAL);
      });
    }
  }

  /**
   * Hides the application when the user has been inactive for too long, and ends a session that is not persistent.
   *
   * @return whether the application was hidden.
   */
  public async check(): Promise<boolean> {
    if (!this.coordinator.isSignedIn()) {
      return false;
    }

    const inactiveMillis = Date.now() - this.activityService.getLastActivity();
    if (inactiveMillis <= this.timeoutMinutes * 60 * 1000) {
      return false;
    }

    if (this.coordinator.isPersistent()) {
      // the timer runs outside of the zone
      return this.ngZone.run(() => this.authService.showInactivityPage());
    }

    // the page shown afterwards follows from the change of the session state
    await this.authService.endSessionByInactivity();
    return true;
  }
}
