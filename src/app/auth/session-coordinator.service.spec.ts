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
import {AuthApiService} from './auth-api.service';
import {sha256Hex} from './login-transaction';
import {ASK_TABS_MILLIS, SessionCoordinatorService} from './session-coordinator.service';
import {FakeBrowser, fakeAccessToken, fakeToken, okOutcome} from './session-testing';
import {SessionOutcome} from './session-token';

describe('SessionCoordinatorService', () => {
  let browser: FakeBrowser;
  let api: jasmine.SpyObj<AuthApiService>;
  let coordinators: SessionCoordinatorService[];
  let serial: number;

  beforeEach(() => {
    browser = new FakeBrowser();
    api = jasmine.createSpyObj<AuthApiService>('AuthApiService', [
      'refresh',
      'logout',
      'revokeLegacy',
      'setSessionType',
      'exchangeCode',
    ]);
    serial = 0;
    // every refresh gives a new token good for an hour
    api.refresh.and.callFake(() => Promise.resolve(okOutcome(fakeToken(browser, 'user1', ++serial))));
    api.logout.and.resolveTo(true);
    api.revokeLegacy.and.resolveTo('ok');
    api.setSessionType.and.callFake(persistent => Promise.resolve(persistent));
    coordinators = [];
  });

  afterEach(() => coordinators.forEach(coordinator => coordinator.ngOnDestroy()));

  function openTab(options: {framed?: boolean; locks?: boolean; channel?: boolean} = {}): SessionCoordinatorService {
    const coordinator = new SessionCoordinatorService(api, browser.tab(options));
    coordinators.push(coordinator);
    return coordinator;
  }

  async function signedInTab(options: {locks?: boolean; channel?: boolean} = {}): Promise<SessionCoordinatorService> {
    const coordinator = openTab(options);
    const session = coordinator.ensureSession();
    await browser.advance(ASK_TABS_MILLIS);
    expect(await session).toEqual('signedIn');
    return coordinator;
  }

  function answerRefresh(...outcomes: SessionOutcome[]) {
    api.refresh.and.returnValues(...outcomes.map(outcome => Promise.resolve(outcome)));
  }

  describe('start', () => {
    it('should sign ten restored tabs in with one refresh', async () => {
      const tabs = Array.from({length: 10}, () => openTab());

      const sessions = tabs.map(tab => tab.ensureSession());
      await browser.advance(ASK_TABS_MILLIS);

      expect(await Promise.all(sessions)).toEqual(Array(10).fill('signedIn'));
      expect(api.refresh).toHaveBeenCalledTimes(1);
      tabs.forEach(tab => expect(tab.getAccessToken()).toEqual(fakeAccessToken('user1', 1)));
    });

    it('should take the token from an open tab without asking the engine', async () => {
      const first = await signedInTab();
      api.refresh.calls.reset();

      const second = openTab();
      const session = second.ensureSession();
      await browser.settle();

      expect(await session).toEqual('signedIn');
      expect(second.getAccessToken()).toEqual(first.getAccessToken());
      expect(api.refresh).not.toHaveBeenCalled();
    });

    it('should be signed out when the browser has no login session', async () => {
      answerRefresh({kind: 'no_session'});
      const tab = openTab();

      const session = tab.ensureSession();
      await browser.advance(ASK_TABS_MILLIS);

      expect(await session).toEqual('signedOut');
      expect(tab.getAccessToken()).toBeNull();
    });

    it('should report an ended login session', async () => {
      answerRefresh({kind: 'session_invalid'});
      const tab = openTab();

      const session = tab.ensureSession();
      await browser.advance(ASK_TABS_MILLIS);

      expect(await session).toEqual('expired');
    });

    it('should hold a request issued at start until the token arrives', async () => {
      const tab = openTab();
      let token: string;
      tab.tokenForRequest().then(result => (token = result));

      await browser.settle();
      expect(token).toBeUndefined();

      await browser.advance(ASK_TABS_MILLIS);
      expect(token).toEqual(fakeAccessToken('user1', 1));
    });

    it('should wait for the engine and never answer signed out while it cannot be reached', async () => {
      answerRefresh(
        {kind: 'unavailable', unexpected: false, status: 503},
        {kind: 'unavailable', unexpected: false, status: 0},
        okOutcome(fakeToken(browser, 'user1', 7))
      );
      const tab = openTab();
      const problems: boolean[] = [];
      tab.connectionProblem$.subscribe(problem => problems.push(problem));
      let session: string;
      tab.ensureSession().then(result => (session = result));

      await browser.advance(ASK_TABS_MILLIS);
      expect(session).toBeUndefined();
      expect(tab.state).toEqual('unknown');

      await browser.advance(60 * 1000);
      expect(session).toEqual('signedIn');
      expect(api.refresh).toHaveBeenCalledTimes(3);
      expect(problems).toEqual([false, true, false]);
    });

    it('should keep no token in cookies or in the web storage', async () => {
      const tab = await signedInTab();
      const token = tab.getAccessToken();

      expect(document.cookie).not.toContain(token);
      expect(JSON.stringify({...localStorage})).not.toContain(token);
      expect(JSON.stringify({...sessionStorage})).not.toContain(token);
    });
  });

  describe('refresh', () => {
    it('should refresh ahead of the expiry and share the token with the other tabs', async () => {
      const first = await signedInTab();
      const second = await signedInTab();
      api.refresh.calls.reset();

      await browser.advance(59 * 60 * 1000);

      expect(api.refresh).toHaveBeenCalledTimes(1);
      expect(first.getAccessToken()).toEqual(fakeAccessToken('user1', 2));
      expect(second.getAccessToken()).toEqual(fakeAccessToken('user1', 2));
    });

    it('should not tell the listeners of the session about a refreshed token', async () => {
      const tab = await signedInTab();
      const emissions: boolean[] = [];
      tab.signedIn$.subscribe(signedIn => emissions.push(signedIn));
      const firstToken = tab.getAccessToken();

      await browser.advance(59 * 60 * 1000);

      // the Pusher client is rebuilt on every emission; it reads the current token by itself
      expect(tab.getAccessToken()).not.toEqual(firstToken);
      expect(emissions).toEqual([true]);
    });

    it('should keep the token and retry when the engine answers 503', async () => {
      const tab = await signedInTab();
      const states: string[] = [];
      tab.state$.subscribe(state => states.push(state));
      answerRefresh(
        {kind: 'unavailable', unexpected: false, status: 503},
        okOutcome(fakeToken(browser, 'user1', 5, {lifetimeMinutes: 120}))
      );
      api.refresh.calls.reset();

      await browser.advance(58 * 60 * 1000 + 1000);
      expect(api.refresh).toHaveBeenCalledTimes(1);
      expect(tab.getAccessToken()).toEqual(fakeAccessToken('user1', 1));

      await browser.advance(10 * 1000);
      expect(api.refresh).toHaveBeenCalledTimes(2);
      expect(tab.getAccessToken()).toEqual(fakeAccessToken('user1', 5));
      expect(states).toEqual(['signedIn']);
    });

    it('should treat 403 as a temporary failure and report it', async () => {
      const tab = await signedInTab();
      answerRefresh({kind: 'unavailable', unexpected: true, status: 403});

      await browser.advance(58 * 60 * 1000 + 1000);

      expect(tab.state).toEqual('signedIn');
      expect(tab.getAccessToken()).toEqual(fakeAccessToken('user1', 1));
      expect(browser.errors.length).toEqual(1);
      expect(browser.errors[0]).toContain('403');
    });

    it('should not refresh an abandoned session that is not persistent', async () => {
      api.refresh.and.callFake(() =>
        Promise.resolve(okOutcome(fakeToken(browser, 'user1', ++serial, {persistent: false})))
      );
      const tab = await signedInTab();
      let active = false;
      tab.setActivityProbe(() => active);
      api.refresh.calls.reset();

      await browser.advance(59 * 60 * 1000);
      expect(api.refresh).not.toHaveBeenCalled();

      active = true;
      await browser.advance(31 * 1000);
      expect(api.refresh).toHaveBeenCalledTimes(1);
    });

    it('should end the session when the engine says it has ended and tell the other tabs', async () => {
      const first = await signedInTab();
      const second = await signedInTab();
      answerRefresh({kind: 'session_invalid'});

      await browser.advance(59 * 60 * 1000);

      expect(first.state).toEqual('expired');
      expect(second.state).toEqual('expired');
      expect(first.getAccessToken()).toBeNull();
    });

    it('should take a lost cookie in the middle of work for an ended session', async () => {
      const tab = await signedInTab();
      answerRefresh({kind: 'no_session'});

      await browser.advance(59 * 60 * 1000);

      expect(tab.state).toEqual('expired');
    });

    it('should make one call for two triggers in a tab without the Web Locks API', async () => {
      const tab = openTab({locks: false, channel: false});

      const sessions = [tab.ensureSession(), tab.ensureSession(), tab.tokenForRequest()];
      await browser.settle();

      expect(await Promise.all(sessions)).toEqual(['signedIn', 'signedIn', fakeAccessToken('user1', 1)]);
      expect(api.refresh).toHaveBeenCalledTimes(1);
    });

    it('should get a new token once after the engine refused the current one', async () => {
      const tab = await signedInTab();
      const refused = tab.getAccessToken();
      api.refresh.calls.reset();

      const retried = tab.refreshAfterUnauthorized(refused);
      await browser.advance(ASK_TABS_MILLIS);
      expect(await retried).toEqual(fakeAccessToken('user1', 2));
      expect(api.refresh).toHaveBeenCalledTimes(1);

      // somebody has refreshed meanwhile, the newer token is used without another call
      expect(await tab.refreshAfterUnauthorized(refused)).toEqual(fakeAccessToken('user1', 2));
      expect(api.refresh).toHaveBeenCalledTimes(1);
    });

    it('should have no other token when the refresh after a refusal fails', async () => {
      const tab = await signedInTab();
      answerRefresh({kind: 'unavailable', unexpected: false, status: 503});

      const retried = tab.refreshAfterUnauthorized(tab.getAccessToken());
      await browser.advance(ASK_TABS_MILLIS);
      expect(await retried).toBeNull();
      expect(tab.state).toEqual('signedIn');
    });
  });

  describe('other users', () => {
    it('should refuse a token of another user sent by another tab', async () => {
      const tab = await signedInTab();
      const intruder = openTab();

      intruder.adoptLogin(fakeToken(browser, 'user2', 'x', {lifetimeMinutes: 600}));
      await browser.settle();

      expect(tab.getAccessToken()).toEqual(fakeAccessToken('user1', 1));
      expect(tab.state).toEqual('signedIn');
    });

    it('should end the session when the refresh returns a token of another user', async () => {
      const tab = await signedInTab();
      answerRefresh(okOutcome(fakeToken(browser, 'user2', 2)));

      await browser.advance(59 * 60 * 1000);

      expect(tab.state).toEqual('expired');
      expect(tab.getAccessToken()).toBeNull();
    });
  });

  describe('after the end of the session', () => {
    it('should not be signed in again by a token another tab sends', async () => {
      const first = await signedInTab();
      const second = await signedInTab();
      await first.logout();
      await browser.settle();

      // somebody signs in in another tab
      second.adoptLogin(fakeToken(browser, 'user1', 50));
      await browser.settle();

      expect(first.state).toEqual('signedOut');
      expect(first.getAccessToken()).toBeNull();
    });

    it('should start the page again when the browser belongs to another user now', async () => {
      const tab = await signedInTab();
      await tab.logout();
      answerRefresh(okOutcome(fakeToken(browser, 'user2', 3)));

      const session = tab.restart();
      await browser.advance(ASK_TABS_MILLIS);

      expect(await session).not.toEqual('signedIn');
      expect(tab.getAccessToken()).toBeNull();
      expect(browser.reloads).toEqual(1);
    });

    it('should answer what is true now to those who waited for an overtaken refresh', async () => {
      const tab = await signedInTab({locks: false});
      let finishRefresh: (outcome: SessionOutcome) => void;
      api.refresh.and.returnValue(new Promise(resolve => (finishRefresh = resolve)));
      const waiting = tab.refreshAfterUnauthorized(tab.getAccessToken());
      await browser.advance(ASK_TABS_MILLIS);

      // the session ends by inactivity and the user continues at once
      await tab.endByTimeout();
      api.refresh.and.callFake(() => Promise.resolve(okOutcome(fakeToken(browser, 'user1', 70))));
      const restarted = tab.restart();
      await browser.advance(ASK_TABS_MILLIS);
      finishRefresh({kind: 'unavailable', unexpected: false, status: 503});

      expect(await restarted).toEqual('signedIn');
      expect(await waiting).toEqual(fakeAccessToken('user1', 70));
      expect(tab.state).toEqual('signedIn');
    });

    it('should not be ended by an answer that is older than the login', async () => {
      let finishRefresh: (outcome: SessionOutcome) => void;
      api.refresh.and.returnValue(new Promise(resolve => (finishRefresh = resolve)));
      const tab = openTab();
      const session = tab.ensureSession();
      await browser.advance(ASK_TABS_MILLIS);

      // the login finishes in this tab while the answer "no session" is on its way
      tab.adoptLogin(fakeToken(browser, 'user1', 5));
      finishRefresh({kind: 'no_session'});
      await browser.advance(ASK_TABS_MILLIS);

      expect(await session).toEqual('signedIn');
      expect(tab.state).toEqual('signedIn');
      expect(tab.getAccessToken()).toEqual(fakeAccessToken('user1', 5));
    });

    it('should call the engine once when the inactivity check fires again before the answer', async () => {
      const tab = await signedInTab();
      let finishLogout: (confirmed: boolean) => void;
      api.logout.and.returnValue(new Promise(resolve => (finishLogout = resolve)));

      const first = tab.endByTimeout();
      const second = tab.endByTimeout();
      await browser.settle();
      finishLogout(true);
      await Promise.all([first, second]);

      expect(api.logout).toHaveBeenCalledTimes(1);
      expect(tab.state).toEqual('expired');
    });
  });

  describe('frame', () => {
    it('should neither ask nor answer nor refresh inside a foreign frame', async () => {
      const tab = await signedInTab();
      browser.messages = [];
      api.refresh.calls.reset();

      const framed = openTab({framed: true});
      const session = framed.ensureSession();
      await browser.advance(ASK_TABS_MILLIS);

      expect(await session).toEqual('framed');
      expect(await framed.tokenForRequest()).toBeNull();
      expect(framed.getAccessToken()).toBeNull();
      expect(browser.messages).toEqual([]);
      expect(api.refresh).not.toHaveBeenCalled();
      expect(await framed.logout()).toBeFalse();

      // and it hears nothing of what the tabs say
      tab.adoptLogin(fakeToken(browser, 'user1', 9));
      await browser.settle();
      expect(framed.getAccessToken()).toBeNull();
    });
  });

  describe('logout', () => {
    it('should revoke the session and sign all tabs out', async () => {
      const first = await signedInTab();
      const second = await signedInTab();

      expect(await first.logout()).toBeTrue();
      await browser.settle();

      expect(api.logout).toHaveBeenCalledTimes(1);
      expect(first.state).toEqual('signedOut');
      expect(second.state).toEqual('signedOut');
      expect(second.getAccessToken()).toBeNull();
    });

    it('should stay signed in when the engine does not confirm the logout', async () => {
      const first = await signedInTab();
      const second = await signedInTab();
      api.logout.and.resolveTo(false);

      let confirmed: boolean;
      first.logout().then(result => (confirmed = result));
      await browser.advance(10 * 1000);

      expect(confirmed).toBeFalse();
      expect(api.logout).toHaveBeenCalledTimes(3);
      expect(first.state).toEqual('signedIn');
      expect(second.state).toEqual('signedIn');
    });

    it('should not come back to life by a refresh that finishes after the logout', async () => {
      const first = await signedInTab({locks: false});
      const second = await signedInTab({locks: false});
      let finishRefresh: (outcome: SessionOutcome) => void;
      api.refresh.and.returnValue(new Promise(resolve => (finishRefresh = resolve)));

      // the refresh of the first tab is on its way
      const refreshed = first.refreshAfterUnauthorized(first.getAccessToken());
      await browser.settle();
      await second.logout();
      await browser.settle();
      finishRefresh(okOutcome(fakeToken(browser, 'user1', 99)));

      expect(await refreshed).toBeNull();
      expect(first.state).toEqual('signedOut');
      expect(first.getAccessToken()).toBeNull();
    });

    it('should look for the session again only when asked to', async () => {
      const tab = await signedInTab();
      await tab.logout();
      api.refresh.calls.reset();

      expect(await tab.ensureSession()).toEqual('signedOut');
      expect(api.refresh).not.toHaveBeenCalled();

      const session = tab.restart();
      await browser.advance(ASK_TABS_MILLIS);
      expect(await session).toEqual('signedIn');
    });

    it('should end the session of an inactive user in all tabs', async () => {
      const first = await signedInTab();
      const second = await signedInTab();

      await first.endByTimeout();
      await browser.settle();

      expect(api.logout).toHaveBeenCalledTimes(1);
      expect(first.state).toEqual('expired');
      expect(first.getEndReason()).toEqual('timeout');
      expect(second.state).toEqual('expired');
      expect(second.getEndReason()).toEqual('timeout');
    });

    it('should end the session of an inactive user even when the engine cannot be reached', async () => {
      const tab = await signedInTab();
      api.logout.and.resolveTo(false);

      await tab.endByTimeout();

      expect(tab.state).toEqual('expired');
    });
  });

  describe('session type', () => {
    it('should change the session to a persistent one', async () => {
      const tab = openTab();
      tab.adoptLogin(fakeToken(browser, 'user1', 1, {persistent: false}));
      expect(tab.isPersistent()).toBeFalse();

      expect(await tab.setPersistent(true)).toBeTrue();

      expect(api.setSessionType).toHaveBeenCalledWith(true);
      expect(tab.isPersistent()).toBeTrue();
    });

    it('should leave the session as it is when the engine does not confirm', async () => {
      const tab = openTab();
      tab.adoptLogin(fakeToken(browser, 'user1', 1, {persistent: false}));
      api.setSessionType.and.resolveTo(null);

      expect(await tab.setPersistent(true)).toBeFalse();
      expect(tab.isPersistent()).toBeFalse();
    });
  });

  describe('tokens of the previous version', () => {
    it('should revoke the token, remove the cookies and sign the user out', async () => {
      browser.legacyCookies = {auth_refresh_token: 'legacy-token', auth_access_token: 'a', auth_expires_at: '1'};
      const tab = openTab();

      const session = tab.ensureSession();
      await browser.advance(ASK_TABS_MILLIS);

      expect(await session).toEqual('signedOut');
      expect(api.revokeLegacy).toHaveBeenCalledOnceWith('legacy-token');
      expect(api.logout).toHaveBeenCalledTimes(1);
      expect(browser.legacyCookies).toEqual({});
      expect(browser.legacyMarker).toEqual(await sha256Hex('legacy-token'));
      expect(api.refresh).not.toHaveBeenCalled();
    });

    it('should only remove a cookie whose token was revoked already', async () => {
      browser.legacyCookies = {auth_refresh_token: 'legacy-token'};
      browser.legacyMarker = await sha256Hex('legacy-token');
      const tab = openTab();

      const session = tab.ensureSession();
      await browser.advance(ASK_TABS_MILLIS);

      expect(await session).toEqual('signedIn');
      expect(api.revokeLegacy).not.toHaveBeenCalled();
      expect(api.logout).not.toHaveBeenCalled();
      expect(browser.legacyCookies).toEqual({});
    });

    it('should revoke again a token with another value', async () => {
      browser.legacyCookies = {auth_refresh_token: 'token-after-rollback'};
      browser.legacyMarker = await sha256Hex('legacy-token');
      const tab = openTab();

      const session = tab.ensureSession();
      await browser.advance(ASK_TABS_MILLIS);

      expect(await session).toEqual('signedOut');
      expect(api.revokeLegacy).toHaveBeenCalledOnceWith('token-after-rollback');
      expect(api.refresh).not.toHaveBeenCalled();
      expect(browser.legacyMarker).toEqual(await sha256Hex('token-after-rollback'));
    });

    it('should remove cookies without a refresh token and go on', async () => {
      browser.legacyCookies = {auth_access_token: 'a', auth_expires_at: '1'};
      const tab = openTab();

      const session = tab.ensureSession();
      await browser.advance(ASK_TABS_MILLIS);

      expect(await session).toEqual('signedIn');
      expect(api.revokeLegacy).not.toHaveBeenCalled();
      expect(browser.legacyCookies).toEqual({});
    });

    it('should keep the cookie and sign nobody out while the engine cannot be reached', async () => {
      browser.legacyCookies = {auth_refresh_token: 'legacy-token'};
      api.revokeLegacy.and.resolveTo('unavailable');
      const tab = openTab();

      let session: string;
      tab.ensureSession().then(result => (session = result));
      await browser.advance(10 * 60 * 1000);

      expect(session).toBeUndefined();
      expect(tab.state).toEqual('unknown');
      expect(browser.legacyCookies).toEqual({auth_refresh_token: 'legacy-token'});
      expect(browser.legacyMarker).toBeNull();
      expect(api.refresh).not.toHaveBeenCalled();
    });

    it('should remove a token the engine refuses to revoke without marking it as revoked', async () => {
      browser.legacyCookies = {auth_refresh_token: 'legacy-token'};
      api.revokeLegacy.and.resolveTo('refused');
      const tab = openTab();

      const session = tab.ensureSession();
      await browser.advance(ASK_TABS_MILLIS);

      expect(await session).toEqual('signedOut');
      expect(browser.legacyCookies).toEqual({});
      expect(browser.legacyMarker).toBeNull();
      expect(browser.errors.length).toEqual(1);
    });

    it('should wait for the engine before it gives the revocation up', async () => {
      browser.legacyCookies = {auth_refresh_token: 'legacy-token'};
      api.revokeLegacy.and.returnValues(Promise.resolve('unavailable'), Promise.resolve('ok'));
      const tab = openTab();

      let session: string;
      tab.ensureSession().then(result => (session = result));
      await browser.settle();
      expect(session).toBeUndefined();
      expect(browser.legacyCookies).not.toEqual({});

      await browser.advance(5 * 1000);
      expect(session).toEqual('signedOut');
      expect(api.revokeLegacy).toHaveBeenCalledTimes(2);
      expect(browser.legacyCookies).toEqual({});
    });
  });
});
