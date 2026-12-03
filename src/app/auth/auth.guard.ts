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
import {ActivatedRouteSnapshot, RouterStateSnapshot} from '@angular/router';

import {ConfigurationService} from '../configuration/configuration.service';
import {AuthService} from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class AuthGuard {
  public constructor(
    private authService: AuthService,
    private configurationService: ConfigurationService
  ) {}

  public canActivate(next: ActivatedRouteSnapshot, state: RouterStateSnapshot): Promise<boolean> {
    return this.isAuthenticated(state);
  }

  public canActivateChild(childRoute: ActivatedRouteSnapshot, state: RouterStateSnapshot): Promise<boolean> {
    return this.isAuthenticated(state);
  }

  private async isAuthenticated(state: RouterStateSnapshot): Promise<boolean> {
    if (!this.configurationService.getConfiguration().auth) {
      return true;
    }

    // waits until it is known, an engine that cannot be reached never sends the user to the login
    const session = await this.authService.ensureSession();
    if (session === 'signedIn') {
      return true;
    }

    if (session !== 'expired' || !this.authService.navigateToSessionExpiredPage(state.url)) {
      this.authService.login(state.url);
    }
    return false;
  }
}
