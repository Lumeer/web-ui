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
import {NgZone} from '@angular/core';
import {Router} from '@angular/router';

import {BehaviorSubject, Subject} from 'rxjs';

import {ConfigurationService} from '../configuration/configuration.service';
import {NotificationService} from '../core/notifications/notification.service';
import {Ga4Service} from '../core/service/ga4.service';
import {AuthApiService} from './auth-api.service';
import {AuthService} from './auth.service';
import {AuthStorage} from './auth.storage';
import {SessionType} from './common/session-type';
import {createCodeChallenge, createLoginTransaction, saveLoginTransaction} from './login-transaction';
import {SessionCoordinatorService, SessionState} from './session-coordinator.service';
import {SessionToken} from './session-token';
import {UserActivityService} from './user-activity.service';

const SESSION_KEYS = [
  'auth_recent_logins',
  'auth_login_transaction',
  'auth_login_attempts',
  'auth_return_path',
  'auth_session_type_pending',
  'auth_inactivity_return',
];
const TOKEN: SessionToken = {accessToken: 'access-token', expiresAt: Date.now() + 3600 * 1000, persistent: false};

describe('AuthService', () => {
  let state$: BehaviorSubject<SessionState>;
  let coordinator: jasmine.SpyObj<SessionCoordinatorService>;
  let api: jasmine.SpyObj<AuthApiService>;
  let router: jasmine.SpyObj<Router>;
  let notifications: jasmine.SpyObj<NotificationService>;
  let store: {dispatch: jasmine.Spy; select: jasmine.Spy; pipe: jasmine.Spy};
  let currentUser$: Subject<any>;
  let redirects: string[];
  let service: AuthService;
  let createService: () => AuthService;

  beforeEach(() => {
    SESSION_KEYS.forEach(key => sessionStorage.removeItem(key));
    localStorage.removeItem('auth_login_required');
    AuthStorage.remove('auth_session_handling');

    state$ = new BehaviorSubject<SessionState>('unknown');
    coordinator = jasmine.createSpyObj<SessionCoordinatorService>(
      'SessionCoordinatorService',
      [
        'setActivityProbe',
        'restart',
        'ensureSession',
        'adoptLogin',
        'setPersistent',
        'logout',
        'isSignedIn',
        'getEndReason',
        'endByTimeout',
      ],
      {state$: state$.asObservable(), connectionProblem$: new Subject<boolean>(), signedIn$: new Subject<boolean>()}
    );
    Object.defineProperty(coordinator, 'state', {get: () => state$.value});
    coordinator.restart.and.resolveTo('signedOut');
    coordinator.getEndReason.and.returnValue('other');
    coordinator.setPersistent.and.resolveTo(true);
    coordinator.logout.and.resolveTo(true);

    api = jasmine.createSpyObj<AuthApiService>('AuthApiService', ['exchangeCode']);
    api.exchangeCode.and.resolveTo({kind: 'ok', token: TOKEN});

    router = jasmine.createSpyObj<Router>('Router', ['navigate', 'navigateByUrl'], {url: '/w/ORG/PRJ'});
    notifications = jasmine.createSpyObj<NotificationService>('NotificationService', ['warning', 'error']);
    currentUser$ = new Subject<any>();
    store = {
      dispatch: jasmine.createSpy('dispatch'),
      select: jasmine.createSpy('select').and.returnValue(currentUser$),
      pipe: jasmine.createSpy('pipe').and.returnValue(new Subject()),
    };

    createService = () => {
      const created = new AuthService(
        {prepareExternalUrl: (path: string) => `/ui/${path.replace(/^\//, '')}`} as Location,
        router,
        {getLastActivity: () => Date.now()} as UserActivityService,
        store as any,
        {event: () => null} as unknown as Ga4Service,
        {run: (task: () => any) => task()} as NgZone,
        {
          getConfiguration: () => ({
            auth: true,
            authClientId: 'client-1',
            authDomain: 'login.example.com',
            sessionTimeout: 30,
          }),
        } as ConfigurationService,
        coordinator,
        api,
        notifications
      );
      // not a spy: a spy is removed after the test, and a login still on its way would then leave the test page
      created.redirect = url => redirects.push(url);
      return created;
    };
    redirects = [];
    service = createService();
  });

  afterEach(() => {
    SESSION_KEYS.forEach(key => sessionStorage.removeItem(key));
    localStorage.removeItem('auth_login_required');
    AuthStorage.remove('auth_session_handling');
  });

  function startedLogin(returnPath = '/w/ORG/PRJ/view/table') {
    const transaction = createLoginTransaction(returnPath);
    saveLoginTransaction(transaction);
    return transaction;
  }

  describe('login', () => {
    it('should send the state and the S256 challenge of the stored verifier', async () => {
      await service.login('/w/ORG/PRJ/view/table');

      expect(redirects.length).toEqual(1);
      const url = new URL(redirects[0]);
      const transaction = JSON.parse(sessionStorage.getItem('auth_login_transaction'));
      expect(url.origin + url.pathname).toEqual('https://login.example.com/authorize');
      expect(url.searchParams.get('response_type')).toEqual('code');
      expect(url.searchParams.get('client_id')).toEqual('client-1');
      expect(url.searchParams.get('scope')).toContain('offline_access');
      expect(url.searchParams.get('redirect_uri')).toEqual(`${document.location.origin}/ui/auth`);
      expect(url.searchParams.get('state')).toEqual(transaction.state);
      expect(url.searchParams.get('code_challenge_method')).toEqual('S256');
      expect(url.searchParams.get('code_challenge')).toEqual(await createCodeChallenge(transaction.verifier));
      expect(redirects[0]).not.toContain(transaction.verifier);
      expect(transaction.returnPath).toEqual('/w/ORG/PRJ/view/table');
    });

    it('should not return to a page of the login itself', async () => {
      await service.login('/session-expired?redirectUrl=x');

      expect(JSON.parse(sessionStorage.getItem('auth_login_transaction')).returnPath).toEqual('/');
    });

    it('should stop when logins keep starting without the user', async () => {
      for (let i = 0; i < 3; i++) {
        await service.login('/w/ORG/PRJ');
        (service as any).loggingIn = false;
      }
      expect(redirects.length).toEqual(3);

      await service.login('/w/ORG/PRJ');

      expect(redirects.length).toEqual(3);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'login-error'], {replaceUrl: true});

      // the user decides to try again
      service.retryLogin();
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(redirects.length).toEqual(4);
    });

    it('should start no login inside a foreign frame', async () => {
      state$.next('framed');

      await service.login('/w/ORG/PRJ');

      expect(redirects).toEqual([]);
      expect(sessionStorage.getItem('auth_login_transaction')).toBeNull();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'login-error'], {replaceUrl: true});
      expect(service.getLoginError()).toEqual({code: 'frame'});
    });
  });

  describe('callback', () => {
    it('should exchange the code of its own redirect and ask for the session type', async () => {
      const transaction = startedLogin();

      await service.handleLoginCallback({code: 'code-1', state: transaction.state});

      expect(api.exchangeCode).toHaveBeenCalledOnceWith('code-1', transaction.verifier);
      expect(sessionStorage.getItem('auth_login_transaction')).toBeNull();
      expect(coordinator.adoptLogin).toHaveBeenCalledOnceWith(TOKEN);
      expect(service.isSessionTypePending()).toBeTrue();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'session'], {replaceUrl: true});
    });

    it('should go to the stored return path when the session type is settled', async () => {
      AuthStorage.set('auth_session_handling', SessionType.NeverAsk);
      const transaction = startedLogin('/w/ORG/PRJ/view/table');

      await service.handleLoginCallback({code: 'code-1', state: transaction.state});
      currentUser$.next({id: 'u1'});

      expect(coordinator.setPersistent).not.toHaveBeenCalled();
      expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/w/ORG/PRJ/view/table', {replaceUrl: true});
    });

    it('should make the session persistent for a user who chose to stay logged in', async () => {
      AuthStorage.set('auth_session_handling', SessionType.StayLoggedIn);
      const transaction = startedLogin();

      await service.handleLoginCallback({code: 'code-1', state: transaction.state});

      expect(coordinator.setPersistent).toHaveBeenCalledOnceWith(true);
      expect(router.navigate).not.toHaveBeenCalledWith(['/', 'session'], jasmine.anything());
    });

    it('should show the error of the identity provider and redirect nowhere', async () => {
      const transaction = startedLogin();

      await service.handleLoginCallback({
        error: 'access_denied',
        errorDescription: 'x'.repeat(500),
        state: transaction.state,
      });

      expect(api.exchangeCode).not.toHaveBeenCalled();
      expect(redirects).toEqual([]);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'login-error'], {replaceUrl: true});
      expect(service.getLoginError()).toEqual({code: 'access_denied', description: 'x'.repeat(200)});
      expect(sessionStorage.getItem('auth_login_transaction')).toBeNull();
    });

    it('should not show a description that did not come with its own redirect', async () => {
      await service.handleLoginCallback({error: 'access_denied', errorDescription: 'Call 555-0100', state: 'foreign'});

      expect(service.getLoginError()).toEqual({code: 'access_denied', description: ''});
      expect(redirects).toEqual([]);
    });

    it('should not send the code without a transaction and open the application for a live session', async () => {
      coordinator.restart.and.resolveTo('signedIn');

      await service.handleLoginCallback({code: 'code-1', state: 'whatever'});

      expect(api.exchangeCode).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/'], {replaceUrl: true});
      expect(redirects).toEqual([]);
    });

    it('should restart the login once without a transaction and a session', async () => {
      await service.handleLoginCallback({code: 'code-1', state: 'whatever'});
      await Promise.resolve();
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(api.exchangeCode).not.toHaveBeenCalled();
      expect(redirects.length).toEqual(1);
      expect(redirects[0]).toContain('https://login.example.com/authorize');
    });

    it('should not send the code when the state differs', async () => {
      const transaction = startedLogin();

      await service.handleLoginCallback({code: 'code-1', state: 'another-state'});
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(api.exchangeCode).not.toHaveBeenCalled();
      // the old transaction is gone, the one found now belongs to the restarted login
      expect(sessionStorage.getItem('auth_login_transaction')).not.toContain(transaction.state);
    });

    it('should end on the error page when the exchange fails twice in a row', async () => {
      api.exchangeCode.and.resolveTo({kind: 'rejected'});

      const first = startedLogin();
      await service.handleLoginCallback({code: 'code-1', state: first.state});
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(redirects.length).toEqual(1);
      expect(router.navigate).not.toHaveBeenCalled();

      // the restarted login comes back and fails again
      const second = JSON.parse(sessionStorage.getItem('auth_login_transaction'));
      await service.handleLoginCallback({code: 'code-2', state: second.state});
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(redirects.length).toEqual(1);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'login-error'], {replaceUrl: true});
      expect(coordinator.adoptLogin).not.toHaveBeenCalled();
    });
  });

  describe('user details', () => {
    it('should show a page with a way out when the engine does not give the user', () => {
      service.showUserLoadError('/w/ORG/PRJ/view/table');

      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'login-error'], {replaceUrl: true});
      expect(service.getLoginError()).toEqual({code: 'user', returnPath: '/w/ORG/PRJ/view/table'});
      expect(redirects).toEqual([]);
    });

    it('should start the application again where the user was heading', () => {
      service.reloadApplication('/w/ORG/PRJ/view/table');

      expect(redirects).toEqual([`${document.location.origin}/ui/w/ORG/PRJ/view/table`]);
    });

    it('should end on that page when the user cannot be loaded after a login', async () => {
      AuthStorage.set('auth_session_handling', SessionType.NeverAsk);
      const transaction = startedLogin('/w/ORG/PRJ/view/table');

      await service.handleLoginCallback({code: 'code-1', state: transaction.state});
      const action = store.dispatch.calls.mostRecent().args[0];
      action.payload.onFailure();

      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'login-error'], {replaceUrl: true});
      expect(service.getLoginError().code).toEqual('user');
    });
  });

  describe('session type', () => {
    it('should make the session persistent on "yes"', async () => {
      await service.setSessionType(SessionType.StayLoggedIn);

      expect(coordinator.setPersistent).toHaveBeenCalledOnceWith(true);
      expect(service.shouldShowSessionType()).toBeFalse();
      expect(service.isSessionTypePending()).toBeFalse();
    });

    it('should ask again at the next login when the session could not be made persistent', async () => {
      coordinator.setPersistent.and.resolveTo(false);

      await service.setSessionType(SessionType.StayLoggedIn);

      expect(coordinator.setPersistent).toHaveBeenCalledTimes(2);
      expect(service.shouldShowSessionType()).toBeTrue();
    });

    it('should ask again at the next login on "ask later"', async () => {
      await service.setSessionType(SessionType.AskAgain);

      expect(coordinator.setPersistent).not.toHaveBeenCalled();
      expect(service.shouldShowSessionType()).toBeTrue();
    });

    it('should never ask again on "never"', async () => {
      await service.setSessionType(SessionType.NeverAsk);

      expect(coordinator.setPersistent).not.toHaveBeenCalled();
      expect(service.shouldShowSessionType()).toBeFalse();
    });
  });

  describe('logout', () => {
    it('should go to the identity provider only after the engine confirmed', async () => {
      await service.logout();

      expect(coordinator.logout).toHaveBeenCalledTimes(1);
      expect(redirects.length).toEqual(1);
      expect(redirects[0]).toContain('https://login.example.com/v2/logout');
      expect(notifications.error).not.toHaveBeenCalled();
    });

    it('should not show the session expired page on the way out', async () => {
      state$.next('signedIn');
      coordinator.logout.and.callFake(() => {
        state$.next('signedOut');
        return Promise.resolve(true);
      });

      await service.logout();

      expect(router.navigate).not.toHaveBeenCalled();
      expect(redirects.length).toEqual(1);
    });

    it('should end the login session of the engine before signing in as someone else', async () => {
      await service.switchUser();

      expect(coordinator.logout).toHaveBeenCalledTimes(1);
      expect(redirects.length).toEqual(1);
      expect(redirects[0]).toContain('https://login.example.com/v2/logout');
    });

    it('should tell the user and stay when the engine cannot be reached', async () => {
      coordinator.logout.and.resolveTo(false);

      await service.logout();

      expect(redirects).toEqual([]);
      expect(notifications.error).toHaveBeenCalledTimes(1);
    });
  });

  describe('end of the session', () => {
    it('should show the session expired page keeping the route', () => {
      state$.next('signedIn');
      state$.next('expired');

      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'session-expired'], {
        queryParams: {redirectUrl: '/w/ORG/PRJ'},
      });
    });

    it('should show it when another tab signs out', () => {
      state$.next('signedIn');
      state$.next('signedOut');

      expect(router.navigate).toHaveBeenCalledTimes(1);
    });

    it('should tell the page that inactivity ended the session', () => {
      coordinator.getEndReason.and.returnValue('timeout');
      state$.next('signedIn');
      state$.next('expired');

      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'session-expired'], {
        queryParams: {redirectUrl: '/w/ORG/PRJ', reason: 'timeout'},
      });
    });

    it('should ask for the credentials at every login after inactivity ended the session, until one succeeds', async () => {
      await service.login('/');
      expect(new URL(redirects[0]).searchParams.has('prompt')).toBeFalse();
      sessionStorage.removeItem('auth_login_transaction');

      coordinator.getEndReason.and.returnValue('timeout');
      state$.next('signedIn');
      state$.next('expired');
      expect(service.isLoginRequired()).toBeTrue();

      // also a login started by a reload of the page, not only the one of the session expired page
      const reloaded = createService();
      await reloaded.login('/w/ORG/PRJ');
      expect(new URL(redirects[1]).searchParams.get('prompt')).toEqual('login');

      const transaction = JSON.parse(sessionStorage.getItem('auth_login_transaction'));
      await createService().handleLoginCallback({code: 'code-1', state: transaction.state});
      expect(service.isLoginRequired()).toBeFalse();
    });

    it('should end the session at the identity provider too when inactivity ends it, and return to the page', async () => {
      coordinator.endByTimeout.and.callFake(() => {
        coordinator.getEndReason.and.returnValue('timeout');
        coordinator.isSignedIn.and.returnValue(false);
        return Promise.resolve();
      });

      await service.endSessionByInactivity();

      expect(redirects.length).toEqual(1);
      expect(redirects[0]).toContain('https://login.example.com/v2/logout?');
      expect(redirects[0]).toContain(encodeURIComponent(`${document.location.origin}/ui/logout`));

      // back from the identity provider
      router.navigate.calls.reset();
      expect(createService().finishInactivityLogout()).toBeTrue();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'session-expired'], {
        queryParams: {redirectUrl: '/w/ORG/PRJ', reason: 'timeout'},
        replaceUrl: true,
      });
      expect(service.finishInactivityLogout()).toBeFalse();
    });

    it('should not leave the application without a connection or when the session did not end', async () => {
      coordinator.endByTimeout.and.callFake(() => {
        coordinator.getEndReason.and.returnValue('timeout');
        coordinator.isSignedIn.and.returnValue(false);
        return Promise.resolve();
      });
      service.isOnline = () => false;
      await service.endSessionByInactivity();

      const other = createService();
      coordinator.endByTimeout.and.callFake(() => {
        coordinator.isSignedIn.and.returnValue(true);
        return Promise.resolve();
      });
      await other.endSessionByInactivity();

      expect(redirects).toEqual([]);
      expect(service.finishInactivityLogout()).toBeFalse();
    });

    it('should cover the application of an inactive user who stays signed in', () => {
      expect(service.showInactivityPage()).toBeTrue();

      expect(router.navigate).toHaveBeenCalledOnceWith(['/', 'session-expired'], {
        queryParams: {redirectUrl: '/w/ORG/PRJ', reason: 'inactive'},
      });
      expect(service.isLoginRequired()).toBeFalse();
    });

    it('should not show it for a visitor who was never signed in', () => {
      state$.next('signedOut');

      expect(router.navigate).not.toHaveBeenCalled();
    });
  });
});
