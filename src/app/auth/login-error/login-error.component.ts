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
import {Component, OnInit} from '@angular/core';

import {Store} from '@ngrx/store';

import {AppState} from '../../core/store/app.state';
import {ModalsAction} from '../../core/store/modals/modals.action';
import {AuthService} from '../auth.service';

/**
 * Where a login that cannot be finished ends. Nothing is retried from here on its own: the user decides.
 */
@Component({
  selector: 'login-error',
  templateUrl: './login-error.component.html',
  styleUrls: ['../common/auth-styles.scss', './login-error.component.scss'],
  standalone: false,
})
export class LoginErrorComponent implements OnInit {
  public framed: boolean;
  public accessDenied: boolean;
  public description: string;
  public redirecting: boolean;

  private userNotLoaded: boolean;
  private returnPath: string;
  public applicationUrl: string;

  public constructor(
    private authService: AuthService,
    private store$: Store<AppState>
  ) {}

  public ngOnInit() {
    this.store$.dispatch(new ModalsAction.Hide());

    const error = this.authService.getLoginError();
    this.framed = error.code === 'frame';
    this.accessDenied = error.code === 'access_denied' || error.code === 'unauthorized';
    this.description = error.description;
    this.userNotLoaded = error.code === 'user';
    this.returnPath = error.returnPath;
    this.applicationUrl = window.location.origin + window.location.pathname.replace(/login-error\/?$/, '');
  }

  public onTryAgain() {
    this.redirecting = true;
    if (this.userNotLoaded) {
      // the login session is fine, the application only starts again
      this.authService.reloadApplication(this.returnPath);
    } else {
      this.authService.retryLogin();
    }
  }

  public onSwitchUser() {
    this.redirecting = true;
    // signs out at the identity provider too, the login offered afterwards asks for the account again
    this.authService.switchUser();
  }
}
