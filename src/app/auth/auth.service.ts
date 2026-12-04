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
import {Location} from '@angular/common';
import {Injectable, NgZone} from '@angular/core';
import {Router} from '@angular/router';

import {Store, select} from '@ngrx/store';

import mixpanel from 'mixpanel-browser';
import {Observable, of} from 'rxjs';
import {filter, pairwise, take} from 'rxjs/operators';

import {ConfigurationService} from '../configuration/configuration.service';
import {createLanguageUrl, languageCodeMap} from '../core/model/language';
import {NotificationService} from '../core/notifications/notification.service';
import {Ga4Service} from '../core/service/ga4.service';
import {AppState} from '../core/store/app.state';
import {User} from '../core/store/users/user';
import {UsersAction} from '../core/store/users/users.action';
import {selectCurrentUser} from '../core/store/users/users.state';
import {hashUserId} from '../shared/utils/system.utils';
import {AuthApiService} from './auth-api.service';
import {AuthStorage} from './auth.storage';
import {SessionType} from './common/session-type';
import {
  consumeLoginTransaction,
  consumeReturnPath,
  countLoginRestart,
  countRecentLogins,
  createCodeChallenge,
  createLoginTransaction,
  resetLoginRestarts,
  resetRecentLogins,
  saveLoginTransaction,
  saveReturnPath,
} from './login-transaction';
import {SessionCoordinatorService, SessionState} from './session-coordinator.service';
import {UserActivityService} from './user-activity.service';

const SESSION_HANDLING_KEY = 'auth_session_handling';
const SESSION_TYPE_PENDING_KEY = 'auth_session_type_pending';
/** set when a session ended by inactivity: the next login has to ask for the credentials */
const LOGIN_REQUIRED_KEY = 'auth_login_required';
/** where the user was when inactivity ended the session, kept over the visit of the identity provider */
const INACTIVITY_RETURN_KEY = 'auth_inactivity_return';
const ERROR_DESCRIPTION_LENGTH = 200;
/** logins started without the user within a minute; more of them means the browser goes in circles */
const MAX_AUTOMATIC_LOGINS = 3;

/** 'inactive': the user stays signed in, the page only covers the application; 'timeout': inactivity ended the session */
export type SessionExpiredReason = 'inactive' | 'timeout';

export interface LoginCallbackParams {
  code?: string;
  state?: string;
  error?: string;
  errorDescription?: string;
}

export interface LoginError {
  /**
   * the error code of the identity provider, 'frame' for a foreign frame, 'user' when the user is signed in
   * but the engine does not give their details, empty for another failure of our own
   */
  code?: string;
  /** where the user was heading */
  returnPath?: string;
  /** what the identity provider said, shown as plain text and only for a login this tab has started */
  description?: string;
}

/**
 * Login, logout and the pages around them. The token itself and its refreshing belong to the session coordinator.
 */
@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private loggingIn: boolean;
  private loggingOut: boolean;
  private loginError: LoginError;

  public constructor(
    private location: Location,
    private router: Router,
    private activityService: UserActivityService,
    private store$: Store<AppState>,
    private ga4: Ga4Service,
    private ngZone: NgZone,
    private configurationService: ConfigurationService,
    private coordinator: SessionCoordinatorService,
    private authApi: AuthApiService,
    private notificationService: NotificationService
  ) {
    if (this.configurationService.getConfiguration().auth) {
      this.coordinator.setActivityProbe(() => this.isUserActive());
      this.watchSessionEnd();
      this.watchConnection();
    }
  }

  private isUserActive(): boolean {
    const timeoutMillis = this.configurationService.getConfiguration().sessionTimeout * 60 * 1000;
    return Date.now() - this.activityService.getLastActivity() < timeoutMillis;
  }

  // the session can end at any moment: in another tab, by the refresh, or by inactivity
  private watchSessionEnd() {
    this.coordinator.state$.pipe(pairwise()).subscribe(([previous, current]) => {
      // the user's own logout continues to the identity provider, there is nothing to show
      if (previous === 'signedIn' && (current === 'expired' || current === 'signedOut') && !this.loggingOut) {
        const timedOut = this.coordinator.getEndReason() === 'timeout';
        if (timedOut) {
          // every tab stores it, also the ones that only heard about the timeout
          safeLocalStorage()?.setItem(LOGIN_REQUIRED_KEY, 'true');
        }
        this.ngZone.run(() => this.navigateToSessionExpiredPage(this.router.url, timedOut ? 'timeout' : null));
      }
    });
  }

  private watchConnection() {
    this.coordinator.connectionProblem$.pipe(filter(problem => problem)).subscribe(() =>
      this.ngZone.run(() => {
        const message = $localize`:@@auth.connection.problem:The connection to the server was lost. You stay logged in, we keep trying to reconnect.`;
        this.notificationService.warning(message);
      })
    );
  }

  public shouldShowSessionType(): boolean {
    return !this.getSessionType() || this.getSessionType() === SessionType.AskAgain;
  }

  private getSessionType(): SessionType {
    return <SessionType>AuthStorage.get(SESSION_HANDLING_KEY);
  }

  public isSessionTypePending(): boolean {
    return safeSessionStorage()?.getItem(SESSION_TYPE_PENDING_KEY) === 'true';
  }

  /**
   * Stores the answer of the "stay logged in" question and continues to the application.
   */
  public async setSessionType(type: SessionType): Promise<void> {
    AuthStorage.set(SESSION_HANDLING_KEY, type);
    safeSessionStorage()?.removeItem(SESSION_TYPE_PENDING_KEY);

    if (type === SessionType.StayLoggedIn && !(await this.makePersistent())) {
      // the session stays as it is this time, the question comes again at the next login
      AuthStorage.set(SESSION_HANDLING_KEY, SessionType.AskAgain);
    }
    this.finishLogin();
  }

  private async makePersistent(): Promise<boolean> {
    return (await this.coordinator.setPersistent(true)) || (await this.coordinator.setPersistent(true));
  }

  /**
   * Starts the login at the identity provider. The callback continues in {@link #handleLoginCallback}.
   */
  public async login(redirectPath: string, byUser = false): Promise<void> {
    if (this.loggingIn) {
      return;
    }
    if (this.coordinator.state === 'framed') {
      this.showLoginError({code: 'frame'});
      return;
    }

    const transaction = createLoginTransaction(this.isPathOutsideApp(redirectPath || '') ? '/' : redirectPath);
    // a login that cannot be recognised on its return, or that keeps coming back, would go round forever
    if (!saveLoginTransaction(transaction) || (!byUser && countRecentLogins() > MAX_AUTOMATIC_LOGINS)) {
      this.showLoginError({});
      return;
    }

    this.loggingIn = true;
    const challenge = await createCodeChallenge(transaction.verifier);

    this.trackUserLogin();
    this.redirect(this.getAuthorizeUrl(transaction.state, challenge, this.isLoginRequired()));
  }

  /**
   * @return whether the identity provider has to ask for the credentials, because the last session of this browser
   * ended by inactivity. Without it the provider would sign the user in again on its own.
   */
  public isLoginRequired(): boolean {
    return safeLocalStorage()?.getItem(LOGIN_REQUIRED_KEY) === 'true';
  }

  public getAuthorizeUrl(state: string, codeChallenge: string, askForCredentials = false): string {
    const configuration = this.configurationService.getConfiguration();
    const params = new URLSearchParams({
      client_id: configuration.authClientId,
      response_type: 'code',
      redirect_uri: document.location.origin + this.location.prepareExternalUrl('auth'),
      scope: 'openid profile email offline_access',
      audience: document.location.origin.replace(':7000', ':8080') + '/',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    if (askForCredentials) {
      params.set('prompt', 'login');
    }
    return `https://${configuration.authDomain}/authorize?${params.toString()}`;
  }

  // a seam for tests
  public redirect(url: string) {
    window.location.assign(url);
  }

  private trackUserLogin() {
    if (!this.configurationService.getConfiguration().analytics) {
      return;
    }

    this.ga4.event('user_login');

    if (this.configurationService.getConfiguration().mixpanelKey) {
      mixpanel.track('User Login');
    }
  }

  /**
   * The identity provider has sent the browser back. The code is exchanged only when the state is the one
   * this tab has issued, and every other case ends on a defined page.
   */
  public async handleLoginCallback(params: LoginCallbackParams): Promise<void> {
    const transaction = consumeLoginTransaction();
    const ownRedirect = !!transaction && !!params.state && transaction.state === params.state;

    if (params.error) {
      const description = ownRedirect ? (params.errorDescription || '').slice(0, ERROR_DESCRIPTION_LENGTH) : '';
      this.showLoginError({code: params.error, description});
      return;
    }

    if (!params.code || !ownRedirect) {
      // not a redirect this tab has asked for (Back button, a link from elsewhere): the code is never sent
      const state = await this.coordinator.restart();
      if (state === 'signedIn') {
        this.router.navigate(['/'], {replaceUrl: true});
      } else {
        this.restartLoginOnce('/');
      }
      return;
    }

    const outcome = await this.authApi.exchangeCode(params.code, transaction.verifier);
    if (outcome.kind !== 'ok') {
      this.restartLoginOnce(transaction.returnPath);
      return;
    }

    resetLoginRestarts();
    safeLocalStorage()?.removeItem(LOGIN_REQUIRED_KEY);
    this.coordinator.adoptLogin(outcome.token);
    saveReturnPath(transaction.returnPath);

    if (this.shouldShowSessionType()) {
      safeSessionStorage()?.setItem(SESSION_TYPE_PENDING_KEY, 'true');
      this.router.navigate(['/', 'session'], {replaceUrl: true});
      return;
    }

    if (this.getSessionType() === SessionType.StayLoggedIn) {
      await this.makePersistent();
    }
    this.finishLogin();
  }

  private restartLoginOnce(returnPath: string) {
    if (countLoginRestart() > 1) {
      resetLoginRestarts();
      this.showLoginError({});
    } else {
      this.login(returnPath);
    }
  }

  private showLoginError(error: LoginError) {
    this.loginError = error;
    this.router.navigate(['/', 'login-error'], {replaceUrl: true});
  }

  /**
   * The user is signed in, but the application cannot get their details from the engine. Shows a page with
   * a way out; waiting for the details silently would leave the page blank.
   */
  public showUserLoadError(returnPath: string) {
    this.showLoginError({code: 'user', returnPath: this.isPathOutsideApp(returnPath || '') ? '/' : returnPath});
  }

  /**
   * Starts the application again at the given path, with the login session the browser has.
   */
  public reloadApplication(path: string) {
    this.redirect(document.location.origin + this.location.prepareExternalUrl(path || '/'));
  }

  public getLoginError(): LoginError {
    return this.loginError || {};
  }

  /**
   * Starts the login again on the request of the user.
   */
  public retryLogin() {
    resetLoginRestarts();
    resetRecentLogins();
    this.loggingIn = false;
    this.login('/', true);
  }

  /**
   * Leaves the account the browser is signed in with, so that the next login asks for another one.
   */
  public async switchUser(): Promise<void> {
    // without it the login session of the engine would sign the same user in again
    this.loggingOut = true;
    await this.coordinator.logout();
    resetRecentLogins();
    this.redirect(this.getLogoutUrl());
  }

  private finishLogin() {
    this.selectUserAndNavigateToApp();
    this.trackUserLastLogin();
  }

  private selectUserAndNavigateToApp() {
    this.store$.dispatch(
      new UsersAction.GetCurrentUser({onFailure: () => this.showUserLoadError(consumeReturnPath())})
    );
    this.store$
      .select(selectCurrentUser)
      .pipe(
        filter(user => !!user),
        take(1)
      )
      .subscribe(user => this.navigateToApplication(user));
  }

  private navigateToApplication(user?: User) {
    const path = this.getAndClearLoginRedirectPath();
    if (
      this.configurationService.getConfiguration().languageRedirect &&
      user?.language &&
      languageCodeMap[user.language]
    ) {
      window.location.href = createLanguageUrl(path, user.language?.toLowerCase());
    } else if (path) {
      this.router.navigateByUrl(path, {replaceUrl: true});
    } else {
      this.router.navigate(['/'], {replaceUrl: true});
    }
  }

  private trackUserLastLogin() {
    if (!this.configurationService.getConfiguration().analytics) {
      return;
    }
    this.store$
      .pipe(
        select(selectCurrentUser),
        filter(user => !!user),
        take(1)
      )
      .subscribe((user: User) => {
        const hoursSinceLastLogin: number = (+new Date() - +user.lastLoggedIn) / 1000 / 60 / 60;

        this.ga4.event('user_return', {hoursSinceLastLogin});

        if (this.configurationService.getConfiguration().mixpanelKey) {
          mixpanel.identify(hashUserId(user.id));
          mixpanel.track('User Returned', {
            dau: hoursSinceLastLogin > 1 && hoursSinceLastLogin <= 24,
            wau: hoursSinceLastLogin > 1 && hoursSinceLastLogin <= 24 * 7,
            mau: hoursSinceLastLogin > 1 && hoursSinceLastLogin <= 24 * 30,
            hoursSinceLastLogin: hoursSinceLastLogin,
          });
        }
      });
  }

  /**
   * Signs the browser out, all its tabs included. The login session is revoked by the engine first; when that
   * cannot be confirmed, the user is told and stays signed in.
   */
  public async logout(): Promise<void> {
    if (!this.configurationService.getConfiguration().auth) {
      console.warn('Cannot log out. Authentication is disabled.');
      return;
    }

    this.loggingOut = true;
    const confirmed = await this.coordinator.logout();
    if (!confirmed) {
      this.loggingOut = false;
      this.ngZone.run(() => {
        const message = $localize`:@@auth.logout.failed:We could not log you out, the server cannot be reached. You are still logged in on this device. Please try again.`;
        this.notificationService.error(message);
      });
      return;
    }

    if (this.getSessionType() !== SessionType.NeverAsk) {
      AuthStorage.remove(SESSION_HANDLING_KEY);
    }
    this.redirect(this.getLogoutUrl());
  }

  public getLogoutUrl(): string {
    const returnToUrl = encodeURIComponent(document.location.origin + this.location.prepareExternalUrl('logout'));
    return `https://${
      this.configurationService.getConfiguration().authDomain
    }/v2/logout?returnTo=${returnToUrl}&client_id=${this.configurationService.getConfiguration().authClientId}`;
  }

  public isAuthenticated(): boolean {
    if (this.configurationService.getConfiguration().auth) {
      return this.coordinator.isSignedIn();
    }
    return true;
  }

  public isAuthenticated$(): Observable<boolean> {
    if (this.configurationService.getConfiguration().auth) {
      return this.coordinator.signedIn$;
    }
    return of(true);
  }

  /**
   * Finds out whether the browser is signed in, waiting for the engine when needed.
   */
  public ensureSession(): Promise<SessionState> {
    return this.coordinator.ensureSession();
  }

  /**
   * Looks for a login session again after the one of this tab has ended.
   *
   * @return whether the browser is signed in.
   */
  public async checkToken(): Promise<boolean> {
    return (await this.coordinator.restart()) === 'signedIn';
  }

  /**
   * @return false when the page is not shown, because the user is on a page of the login itself.
   */
  public navigateToSessionExpiredPage(redirectUrl: string = this.router.url, reason?: SessionExpiredReason): boolean {
    if (this.isPathOutsideApp(redirectUrl)) {
      return false;
    }

    this.router.navigate(['/', 'session-expired'], {
      queryParams: reason ? {redirectUrl, reason} : {redirectUrl},
    });
    return true;
  }

  /**
   * Ends the session of an inactive user: at the engine, and at the identity provider as well. Its own session
   * would otherwise sign the user in again without asking, whatever this browser remembers.
   */
  public async endSessionByInactivity(): Promise<void> {
    const returnPath = this.isPathOutsideApp(this.router.url) ? '/' : this.router.url;
    await this.coordinator.endByTimeout();
    if (this.coordinator.isSignedIn() || this.coordinator.getEndReason() !== 'timeout') {
      return;
    }

    // without a connection the browser would end on its own error page; the next login then asks for the
    // credentials (see isLoginRequired), which is all that can be done from here
    if (this.isOnline() && safeSessionStorage()) {
      safeSessionStorage().setItem(INACTIVITY_RETURN_KEY, returnPath);
      this.redirect(this.getLogoutUrl());
    }
  }

  // a seam for tests
  public isOnline(): boolean {
    return window.navigator.onLine !== false;
  }

  /**
   * Shows the session expired page after the identity provider ended its session because of inactivity.
   *
   * @return false when the browser did not come from there.
   */
  public finishInactivityLogout(): boolean {
    const returnPath = safeSessionStorage()?.getItem(INACTIVITY_RETURN_KEY);
    if (!returnPath) {
      return false;
    }

    safeSessionStorage().removeItem(INACTIVITY_RETURN_KEY);
    this.router.navigate(['/', 'session-expired'], {
      queryParams: {redirectUrl: this.isPathOutsideApp(returnPath) ? '/' : returnPath, reason: 'timeout'},
      replaceUrl: true,
    });
    return true;
  }

  /**
   * Covers the application of an inactive user who stays signed in.
   *
   * @return false when the page is not shown, because the user is on a page of the login itself.
   */
  public showInactivityPage(): boolean {
    return this.navigateToSessionExpiredPage(this.router.url, 'inactive');
  }

  public getAndClearLoginRedirectPath(): string {
    return consumeReturnPath();
  }

  public saveLoginRedirectPath(redirectPath: string) {
    if (!this.isPathOutsideApp(redirectPath)) {
      saveReturnPath(redirectPath);
    }
  }

  public isCurrentPathOutsideApp(): boolean {
    return this.isPathOutsideApp(this.router.url);
  }

  public isPathOutsideApp(redirectPath: string): boolean {
    const restrictedPaths = ['/agreement', '/logout', '/auth', '/session-expired', '/session', '/login-error'];
    return restrictedPaths.some(path => {
      const pathWithOrigin = window.location.origin + this.location.prepareExternalUrl(path);
      return redirectPath.startsWith(path) || redirectPath.startsWith(pathWithOrigin);
    });
  }
}

// the storage is not accessible in some embedded contexts
function safeSessionStorage(): Storage {
  try {
    return window.sessionStorage;
  } catch (e) {
    return null;
  }
}

// the storage throws where the browser forbids it, the login then asks for nothing more than usual
function safeLocalStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const run = <T>(task: (storage: Storage) => T): T => {
    try {
      return task(window.localStorage);
    } catch (e) {
      return null;
    }
  };
  return {
    getItem: key => run(storage => storage.getItem(key)),
    setItem: (key, value) => run(storage => storage.setItem(key, value)),
    removeItem: key => run(storage => storage.removeItem(key)),
  };
}
