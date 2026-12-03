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
import {Injectable, OnDestroy} from '@angular/core';

import {BehaviorSubject, Observable} from 'rxjs';
import {distinctUntilChanged, map} from 'rxjs/operators';

import {AuthApiService} from './auth-api.service';
import {sha256Hex} from './login-transaction';
import {SessionChannel, SessionEnvironment} from './session-environment';
import {SessionOutcome, SessionToken, tokenSubject} from './session-token';

/**
 *  - unknown: not found out yet (the application starts, or the engine cannot be reached),
 *  - signedIn: there is a login session and an access token,
 *  - signedOut: there is no login session,
 *  - expired: the login session this tab had has ended,
 *  - framed: the application runs in a frame of a foreign page and gets no login session.
 */
export type SessionState = 'unknown' | 'signedIn' | 'signedOut' | 'expired' | 'framed';
export type SessionEndReason = 'timeout' | 'other';

/** a token must be valid at least this long to be used or handed over to another tab */
export const TOKEN_FRESH_MILLIS = 60 * 1000;
/** the token is refreshed this long before it expires */
export const REFRESH_AHEAD_MILLIS = 2 * 60 * 1000;
/** how long a tab waits for a token from the other tabs before it refreshes on its own */
export const ASK_TABS_MILLIS = 300;
export const RETRY_MIN_MILLIS = 2 * 1000;
export const RETRY_MAX_MILLIS = 60 * 1000;
const INACTIVE_RECHECK_MILLIS = 30 * 1000;
const MIN_REFRESH_DELAY_MILLIS = 5 * 1000;
const LOGOUT_ATTEMPTS = 3;

const MESSAGE_TOKEN_REQUEST = 'token-request';
const MESSAGE_TOKEN = 'token';
const MESSAGE_LOGOUT = 'logout';
const MESSAGE_EXPIRED = 'expired';

/**
 * The only owner of the access token. It finds out at start whether the browser has a login session, keeps the
 * token fresh, tells a temporary failure from an ended session, and coordinates with the other tabs of the
 * browser: one refresh serves all of them and a sign-out reaches all of them.
 *
 * The token is held in memory only. The refresh token is in an HttpOnly cookie that only the engine reads.
 */
@Injectable({
  providedIn: 'root',
})
export class SessionCoordinatorService implements OnDestroy {
  private readonly stateSubject$ = new BehaviorSubject<SessionState>('unknown');
  private readonly connectionProblemSubject$ = new BehaviorSubject<boolean>(false);

  private token: SessionToken;
  private subject: string;
  private endReason: SessionEndReason = 'other';

  // grows with every end of the session, an answer that belongs to an older one is thrown away
  private epoch = 0;
  private pending: Promise<SessionState> = null;
  // grows with every token taken over from a login or from another tab
  private adoptions = 0;
  private endingByTimeout = false;
  private refreshTimer: any;
  private retryDelay = RETRY_MIN_MILLIS;
  private errorReported = false;
  private legacyChecked = false;
  private tokenArrived: () => void;
  private destroyed = false;

  private readonly channel: SessionChannel;
  private userActive: () => boolean = () => true;

  constructor(
    private api: AuthApiService,
    private environment: SessionEnvironment
  ) {
    if (this.environment.isForeignFrame()) {
      this.stateSubject$.next('framed');
    } else {
      this.channel = this.environment.openChannel();
      this.channel?.listen(message => this.onMessage(message));
    }
  }

  public ngOnDestroy() {
    this.destroyed = true;
    this.environment.clearTimeout(this.refreshTimer);
    this.channel?.close();
  }

  public get state$(): Observable<SessionState> {
    return this.stateSubject$.asObservable();
  }

  public get state(): SessionState {
    return this.stateSubject$.value;
  }

  public get signedIn$(): Observable<boolean> {
    return this.stateSubject$.pipe(
      map(state => state === 'signedIn'),
      distinctUntilChanged()
    );
  }

  /** the engine or the identity provider cannot be reached, the session is kept and the call is repeated */
  public get connectionProblem$(): Observable<boolean> {
    return this.connectionProblemSubject$.pipe(distinctUntilChanged());
  }

  public isSignedIn(): boolean {
    return this.state === 'signedIn';
  }

  public isPersistent(): boolean {
    return !!this.token?.persistent;
  }

  public getEndReason(): SessionEndReason {
    return this.endReason;
  }

  public getAccessToken(): string {
    return this.token?.accessToken || null;
  }

  /**
   * @param userActive
   *     tells whether the user has been working lately. A session that is not persistent is refreshed
   *     only then, so that it really ends by inactivity.
   */
  public setActivityProbe(userActive: () => boolean) {
    this.userActive = userActive;
  }

  /**
   * Finds out whether the browser is signed in. It waits as long as the answer is not known: a failing network
   * or engine never makes it answer that the user is signed out.
   */
  public ensureSession(): Promise<SessionState> {
    const state = this.state;
    if (state === 'framed' || state === 'signedOut' || state === 'expired') {
      return Promise.resolve(state);
    }
    if (state === 'signedIn' && this.hasFreshToken()) {
      return Promise.resolve(state);
    }
    return this.acquire(false);
  }

  /**
   * Looks for the login session again after it has ended in this tab (the user may have signed in elsewhere).
   */
  public restart(): Promise<SessionState> {
    if (this.state === 'signedOut' || this.state === 'expired') {
      this.stateSubject$.next('unknown');
    }
    return this.ensureSession();
  }

  /**
   * @return the token for an API call, null when the user is not signed in.
   */
  public async tokenForRequest(): Promise<string> {
    const state = await this.ensureSession();
    return state === 'signedIn' ? this.getAccessToken() : null;
  }

  /**
   * The engine refused the token. Gets another one, once.
   *
   * @return a token different from the refused one, null when there is none.
   */
  public async refreshAfterUnauthorized(refusedToken: string): Promise<string> {
    if (!this.isSignedIn()) {
      return null;
    }
    if (this.getAccessToken() === refusedToken) {
      await this.acquire(true, refusedToken);
    }
    const token = this.getAccessToken();
    return this.isSignedIn() && token && token !== refusedToken ? token : null;
  }

  /**
   * Takes over the token of a login that has just finished in this tab.
   */
  public adoptLogin(token: SessionToken) {
    this.subject = undefined;
    this.adoptions++;
    this.setToken(token, true);
  }

  /**
   * Changes "stay signed in" of the current login session.
   */
  public async setPersistent(persistent: boolean): Promise<boolean> {
    const result = await this.api.setSessionType(persistent);
    if (result === null) {
      return false;
    }
    if (this.token) {
      this.token = {...this.token, persistent: result};
      this.broadcastToken();
    }
    return true;
  }

  /**
   * Signs the browser out: the engine revokes the login session and removes its cookie, then all tabs are told.
   *
   * @return false when the engine did not confirm it. Nothing changes then, the user is still signed in.
   */
  public async logout(): Promise<boolean> {
    if (this.state === 'framed') {
      return false;
    }

    const confirmed = await this.environment.withLock(() => this.callLogout(LOGOUT_ATTEMPTS));
    if (!confirmed) {
      return false;
    }

    this.end('signedOut', 'other');
    this.channel?.post({type: MESSAGE_LOGOUT});
    return true;
  }

  /**
   * Ends the session because of inactivity. The session ends in this browser even when the engine cannot be
   * reached, the engine applies the same limit on its own.
   */
  public async endByTimeout(): Promise<void> {
    if (!this.isSignedIn() || this.endingByTimeout) {
      return;
    }

    this.endingByTimeout = true;
    try {
      const epoch = this.epoch;
      // the session may have ended while waiting for the lock, the cookie of a newer one is not touched
      await this.environment.withLock(() => (epoch === this.epoch ? this.callLogout(1) : Promise.resolve(false)));
      if (epoch !== this.epoch) {
        return;
      }

      this.end('expired', 'timeout');
      this.channel?.post({type: MESSAGE_EXPIRED, reason: 'timeout'});
    } finally {
      this.endingByTimeout = false;
    }
  }

  private async callLogout(attempts: number): Promise<boolean> {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      if (await this.api.logout()) {
        return true;
      }
      if (attempt < attempts) {
        await this.delay(1000 * attempt);
      }
    }
    return false;
  }

  private acquire(force: boolean, refusedToken?: string): Promise<SessionState> {
    if (this.pending === null) {
      const run = this.run(force, refusedToken).finally(() => {
        // a run made stale by the end of the session has been replaced already
        if (this.pending === run) {
          this.pending = null;
        }
      });
      this.pending = run;
    }
    return this.pending;
  }

  private async run(force: boolean, refusedToken: string): Promise<SessionState> {
    if (!this.legacyChecked) {
      if (await this.revokeLegacySession()) {
        return this.state;
      }
      this.legacyChecked = true;
    }

    const epoch = this.epoch;
    const hadToken = !!this.token;

    while (!this.destroyed) {
      if (epoch !== this.epoch) {
        return this.afterStaleRun();
      }

      const adoptions = this.adoptions;
      const outcome = await this.environment.withLock<SessionOutcome | 'current'>(async () => {
        if (epoch !== this.epoch || this.hasOtherFreshToken(refusedToken)) {
          return 'current';
        }
        // the tab that held the lock before us has most likely refreshed for all, its token may still be on the way
        await this.askOtherTabs();
        if (epoch !== this.epoch || this.hasOtherFreshToken(refusedToken)) {
          return 'current';
        }

        const answer = await this.api.refresh();
        if (answer.kind === 'ok' && epoch === this.epoch) {
          // published before the lock is released, so that the next tab in the queue finds it
          this.onRefreshed(answer.token);
          return 'current';
        }
        return answer;
      });

      if (epoch !== this.epoch) {
        // the session ended while the answer was on the way, the answer must not bring it back
        return this.afterStaleRun();
      }
      if (outcome === 'current') {
        return this.state;
      }
      if (adoptions !== this.adoptions && (outcome.kind === 'no_session' || outcome.kind === 'session_invalid')) {
        // a login finished meanwhile; the answer belongs to the session before it
        continue;
      }

      switch (outcome.kind) {
        case 'ok':
          return this.onRefreshed(outcome.token);
        case 'no_session':
          if (hadToken) {
            this.end('expired', 'other');
          } else {
            this.end('signedOut', 'other');
          }
          return this.state;
        case 'session_invalid':
          this.end('expired', 'other');
          this.channel?.post({type: MESSAGE_EXPIRED, reason: 'other'});
          return this.state;
        default:
          this.onUnavailable(outcome.kind === 'rejected' || outcome.unexpected, (outcome as any).status);
          if (this.hasValidToken()) {
            // keep working with the current token, the refresh is tried again later
            this.scheduleRefresh(this.nextRetryDelay());
            return this.state;
          }
          await this.delay(this.nextRetryDelay());
      }
    }

    return this.state;
  }

  // the callers of a run overtaken by the end of the session get what is true now, never "unknown"
  private afterStaleRun(): Promise<SessionState> | SessionState {
    return this.destroyed ? this.state : this.ensureSession();
  }

  private hasOtherFreshToken(refusedToken: string): boolean {
    return this.hasFreshToken() && this.getAccessToken() !== refusedToken;
  }

  private onRefreshed(token: SessionToken): SessionState {
    const subject = tokenSubject(token.accessToken);
    if (this.subject && subject && this.subject !== subject) {
      // somebody else has signed in in this browser, the data on the page belong to the previous user
      if (this.isSignedIn()) {
        this.end('expired', 'other');
      } else {
        // the session of this tab had ended already: the page starts again for the new user
        this.environment.reload();
      }
      return this.state;
    }

    this.setToken(token, true);
    return this.state;
  }

  private onUnavailable(unexpected: boolean, status: number) {
    this.connectionProblemSubject$.next(true);
    if (unexpected && !this.errorReported) {
      this.errorReported = true;
      this.environment.reportError(`Unexpected answer of the login session refresh (status ${status ?? 'unknown'}).`);
    }
  }

  private nextRetryDelay(): number {
    const delay = this.retryDelay;
    this.retryDelay = Math.min(this.retryDelay * 2, RETRY_MAX_MILLIS);
    return delay;
  }

  /**
   * The previous version of the application kept the tokens in cookies readable by scripts. The refresh token
   * found there is revoked, the cookies are removed and the user signs in again.
   *
   * @return whether a legacy session was ended, the user is signed out then.
   */
  private async revokeLegacySession(): Promise<boolean> {
    if (!this.environment.hasLegacyCookies()) {
      return false;
    }

    const refreshToken = this.environment.legacyRefreshToken();
    if (!refreshToken) {
      this.environment.removeLegacyCookies();
      return false;
    }

    const digest = await sha256Hex(refreshToken);
    if (this.environment.legacyMarker() === digest) {
      // already revoked; the cookie came back (or was planted), it is only removed
      this.environment.removeLegacyCookies();
      return false;
    }

    // an engine that cannot be reached is waited for, the token must not stay valid behind our back
    let result = await this.api.revokeLegacy(refreshToken);
    while (result === 'unavailable' && !this.destroyed) {
      this.connectionProblemSubject$.next(true);
      await this.delay(this.nextRetryDelay());
      result = await this.api.revokeLegacy(refreshToken);
    }
    if (this.destroyed) {
      return true;
    }

    if (result === 'ok') {
      this.environment.setLegacyMarker(digest);
    } else {
      this.environment.reportError('The login session of the previous version was refused for revocation.');
    }
    // removes the HttpOnly cookie in case there is one, a failure only means there was none to remove
    await this.api.logout();
    this.environment.removeLegacyCookies();
    this.legacyChecked = true;
    this.end('signedOut', 'other');
    return true;
  }

  private askOtherTabs(): Promise<void> {
    if (!this.channel) {
      return Promise.resolve();
    }

    return new Promise(resolve => {
      const timer = this.environment.setTimeout(() => {
        this.tokenArrived = null;
        resolve();
      }, ASK_TABS_MILLIS);
      this.tokenArrived = () => {
        this.tokenArrived = null;
        this.environment.clearTimeout(timer);
        resolve();
      };
      this.channel.post({type: MESSAGE_TOKEN_REQUEST});
    });
  }

  private onMessage(message: any) {
    switch (message?.type) {
      case MESSAGE_TOKEN_REQUEST:
        // only a signed in tab answers
        if (this.isSignedIn() && this.hasFreshToken()) {
          this.broadcastToken();
        }
        break;
      case MESSAGE_TOKEN:
        this.onTokenMessage(message.token);
        break;
      case MESSAGE_LOGOUT:
        this.end('signedOut', 'other');
        break;
      case MESSAGE_EXPIRED:
        if (this.state === 'signedIn') {
          this.end('expired', message.reason === 'timeout' ? 'timeout' : 'other');
        }
        break;
    }
  }

  private onTokenMessage(token: SessionToken) {
    if (
      typeof token?.accessToken !== 'string' ||
      !token.accessToken ||
      typeof token.expiresAt !== 'number' ||
      token.expiresAt - this.environment.now() < TOKEN_FRESH_MILLIS
    ) {
      return;
    }

    if (this.state !== 'unknown' && this.state !== 'signedIn') {
      // a tab whose session has ended looks for a new one only when the user asks it to
      return;
    }

    const subject = tokenSubject(token.accessToken);
    if (this.subject && subject && this.subject !== subject) {
      // a token of another user is never taken over, the own refresh decides what happens to this tab
      return;
    }
    if (this.token && this.token.expiresAt >= token.expiresAt) {
      // nothing newer than what this tab has
      this.tokenArrived?.();
      return;
    }

    this.adoptions++;
    this.setToken({accessToken: token.accessToken, expiresAt: token.expiresAt, persistent: !!token.persistent}, false);
    this.tokenArrived?.();
  }

  private setToken(token: SessionToken, broadcast: boolean) {
    this.token = token;
    this.subject = tokenSubject(token.accessToken) || this.subject;
    this.resetConnectionProblem();
    this.scheduleRefresh(
      Math.max(token.expiresAt - this.environment.now() - REFRESH_AHEAD_MILLIS, MIN_REFRESH_DELAY_MILLIS)
    );

    if (broadcast) {
      this.broadcastToken();
    }
    if (this.state !== 'signedIn') {
      this.stateSubject$.next('signedIn');
    }
  }

  private broadcastToken() {
    if (this.token) {
      this.channel?.post({type: MESSAGE_TOKEN, token: this.token});
    }
  }

  private resetConnectionProblem() {
    this.retryDelay = RETRY_MIN_MILLIS;
    this.errorReported = false;
    this.connectionProblemSubject$.next(false);
  }

  private scheduleRefresh(delay: number) {
    this.environment.clearTimeout(this.refreshTimer);
    this.refreshTimer = this.environment.setTimeout(() => this.onRefreshTimer(), delay);
  }

  private onRefreshTimer() {
    if (!this.isSignedIn() || this.destroyed) {
      return;
    }
    if (!this.token.persistent && !this.userActive()) {
      // an abandoned session is left to end; when the user comes back in time, it goes on
      this.scheduleRefresh(INACTIVE_RECHECK_MILLIS);
      return;
    }
    if (this.token.expiresAt - this.environment.now() > REFRESH_AHEAD_MILLIS) {
      // another tab has refreshed in the meantime
      this.scheduleRefresh(this.token.expiresAt - this.environment.now() - REFRESH_AHEAD_MILLIS);
      return;
    }

    this.acquire(true, this.getAccessToken());
  }

  private end(state: 'signedOut' | 'expired', reason: SessionEndReason) {
    this.epoch++;
    this.token = null;
    this.pending = null;
    // the subject stays: the page still shows the data of that user
    this.endReason = reason;
    this.environment.clearTimeout(this.refreshTimer);
    this.resetConnectionProblem();
    if (this.state !== state) {
      this.stateSubject$.next(state);
    }
  }

  private hasFreshToken(): boolean {
    return !!this.token && this.token.expiresAt - this.environment.now() >= TOKEN_FRESH_MILLIS;
  }

  private hasValidToken(): boolean {
    return !!this.token && this.token.expiresAt > this.environment.now();
  }

  private delay(millis: number): Promise<void> {
    return new Promise(resolve => this.environment.setTimeout(resolve, millis));
  }
}
