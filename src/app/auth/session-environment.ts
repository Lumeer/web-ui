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

import Cookies from 'js-cookie';

/** the script-readable cookies the previous version of the application kept the tokens in */
const LEGACY_ACCESS_TOKEN_KEY = 'auth_access_token';
const LEGACY_REFRESH_TOKEN_KEY = 'auth_refresh_token';
const LEGACY_EXPIRES_AT_KEY = 'auth_expires_at';
const LEGACY_REDIRECT_KEY = 'auth_login_redirect';
const LEGACY_HANDLED_KEY = 'auth_legacy_handled';

const CHANNEL_NAME = 'lumeer-auth';
const LOCK_NAME = 'lumeer-auth-refresh';

export interface SessionChannel {
  post(message: any): void;
  listen(listener: (message: any) => void): void;
  close(): void;
}

/**
 * Everything the session coordinator needs from the browser, in one place so that tests can replace it.
 */
@Injectable({
  providedIn: 'root',
})
export class SessionEnvironment {
  constructor(private ngZone: NgZone) {}

  public now(): number {
    return Date.now();
  }

  /** timers run outside of the Angular zone, a waiting refresh must not keep the application unstable */
  public setTimeout(callback: () => void, millis: number): any {
    return this.ngZone.runOutsideAngular(() => window.setTimeout(callback, millis));
  }

  public clearTimeout(timer: any) {
    window.clearTimeout(timer);
  }

  /**
   * @return whether the application runs in a frame of a page from another origin. Such an instance gets no
   *     login session: the cookie is not sent there, and the embedding page must not be able to obtain a token.
   */
  public isForeignFrame(): boolean {
    try {
      return window.self !== window.top && window.top.location.origin !== window.location.origin;
    } catch (e) {
      return true;
    }
  }

  /**
   * @return the channel to the other tabs of this browser, null when the browser has none.
   */
  public openChannel(): SessionChannel {
    if (typeof BroadcastChannel === 'undefined') {
      return null;
    }

    const channel = new BroadcastChannel(CHANNEL_NAME);
    return {
      post: message => channel.postMessage(message),
      listen: listener => (channel.onmessage = event => listener(event.data)),
      close: () => channel.close(),
    };
  }

  /**
   * Runs the task while no other tab of this browser runs one. Without the Web Locks API the task runs at once.
   */
  public withLock<T>(task: () => Promise<T>): Promise<T> {
    const locks = (navigator as any)?.locks;
    if (!locks?.request) {
      return task();
    }
    return locks.request(LOCK_NAME, () => task());
  }

  public legacyRefreshToken(): string {
    return Cookies.get(LEGACY_REFRESH_TOKEN_KEY);
  }

  public hasLegacyCookies(): boolean {
    return !!(Cookies.get(LEGACY_REFRESH_TOKEN_KEY) || Cookies.get(LEGACY_ACCESS_TOKEN_KEY));
  }

  public removeLegacyCookies() {
    [LEGACY_ACCESS_TOKEN_KEY, LEGACY_REFRESH_TOKEN_KEY, LEGACY_EXPIRES_AT_KEY, LEGACY_REDIRECT_KEY].forEach(key =>
      Cookies.remove(key)
    );
  }

  /** the digest of the legacy refresh token that was already revoked */
  public legacyMarker(): string {
    try {
      return window.localStorage.getItem(LEGACY_HANDLED_KEY);
    } catch (e) {
      return null;
    }
  }

  public setLegacyMarker(digest: string) {
    try {
      window.localStorage.setItem(LEGACY_HANDLED_KEY, digest);
    } catch (e) {
      // without the storage the token is revoked again next time, which is harmless
    }
  }

  public reload() {
    window.location.reload();
  }

  public reportError(message: string) {
    console.error(message);
  }
}
