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
import {SessionCoordinatorService} from './session-coordinator.service';
import {UserActivityService} from './user-activity.service';

const CHECK_INTERVAL = 3000; // millis

/**
 * Ends the login session of an inactive user. It applies only to the sessions that are not persistent
 * ("stay logged in" was not chosen): the engine revokes the session, so continuing means logging in again.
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
    private configurationService: ConfigurationService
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
   * Ends the session when the user has been inactive for too long.
   *
   * @return whether the session was ended.
   */
  public async check(): Promise<boolean> {
    if (!this.coordinator.isSignedIn() || this.coordinator.isPersistent()) {
      return false;
    }

    const inactiveMillis = Date.now() - this.activityService.getLastActivity();
    if (inactiveMillis <= this.timeoutMinutes * 60 * 1000) {
      return false;
    }

    // the page shown afterwards follows from the change of the session state
    await this.coordinator.endByTimeout();
    return true;
  }
}
