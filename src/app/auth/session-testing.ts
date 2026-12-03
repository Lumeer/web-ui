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
import {SessionChannel, SessionEnvironment} from './session-environment';
import {SessionOutcome, SessionToken} from './session-token';

/**
 * A browser for the tests of the login session: a clock moved by hand, a channel and a lock shared by its tabs,
 * and the cookies of the previous version of the application.
 */
export class FakeBrowser {
  public time = 1_000_000;
  public messages: any[] = [];
  public errors: string[] = [];
  public legacyCookies: Record<string, string> = {};
  public legacyMarker: string = null;
  public reloads = 0;

  private timers: {id: number; at: number; callback: () => void}[] = [];
  private nextTimerId = 1;
  private listeners: {tab: object; listener: (message: any) => void}[] = [];
  private lockQueue: Promise<any> = Promise.resolve();

  public tab(options: {framed?: boolean; locks?: boolean; channel?: boolean} = {}): SessionEnvironment {
    const tab = {};
    const environment = {
      now: () => this.time,
      setTimeout: (callback: () => void, millis: number) => {
        const id = this.nextTimerId++;
        this.timers.push({id, at: this.time + millis, callback});
        return id;
      },
      clearTimeout: (id: number) => {
        this.timers = this.timers.filter(timer => timer.id !== id);
      },
      isForeignFrame: () => !!options.framed,
      openChannel: (): SessionChannel => {
        if (options.channel === false) {
          return null;
        }
        return {
          post: message => {
            this.messages.push(message);
            const copy = JSON.parse(JSON.stringify(message));
            this.listeners
              .filter(entry => entry.tab !== tab)
              .forEach(entry => void Promise.resolve().then(() => entry.listener(copy)));
          },
          listen: listener => this.listeners.push({tab, listener}),
          close: () => (this.listeners = this.listeners.filter(entry => entry.tab !== tab)),
        };
      },
      withLock: <T>(task: () => Promise<T>): Promise<T> => {
        if (options.locks === false) {
          return task();
        }
        const result = this.lockQueue.then(() => task());
        this.lockQueue = result.catch(() => null);
        return result;
      },
      legacyRefreshToken: () => this.legacyCookies['auth_refresh_token'],
      hasLegacyCookies: () => !!(this.legacyCookies['auth_refresh_token'] || this.legacyCookies['auth_access_token']),
      removeLegacyCookies: () => (this.legacyCookies = {}),
      legacyMarker: () => this.legacyMarker,
      setLegacyMarker: (digest: string) => (this.legacyMarker = digest),
      reload: () => this.reloads++,
      reportError: (message: string) => this.errors.push(message),
    };
    return environment as unknown as SessionEnvironment;
  }

  /**
   * Lets everything that is already due happen, without moving the clock.
   */
  public async settle(): Promise<void> {
    for (let i = 0; i < 6; i++) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  /**
   * Moves the clock, running the timers that come due on the way in their order.
   */
  public async advance(millis: number): Promise<void> {
    const target = this.time + millis;
    await this.settle();
    while (true) {
      const due = this.timers.filter(timer => timer.at <= target).sort((a, b) => a.at - b.at)[0];
      if (!due) {
        break;
      }
      this.timers = this.timers.filter(timer => timer !== due);
      this.time = Math.max(this.time, due.at);
      due.callback();
      await this.settle();
    }
    this.time = target;
    await this.settle();
  }
}

export function fakeAccessToken(subject: string, serial: number | string = 1): string {
  return `header.${btoa(JSON.stringify({sub: subject, serial}))}.signature`;
}

export function fakeToken(
  browser: FakeBrowser,
  subject = 'user1',
  serial: number | string = 1,
  options: {lifetimeMinutes?: number; persistent?: boolean} = {}
): SessionToken {
  return {
    accessToken: fakeAccessToken(subject, serial),
    expiresAt: browser.time + (options.lifetimeMinutes ?? 60) * 60 * 1000,
    persistent: options.persistent ?? true,
  };
}

export function okOutcome(token: SessionToken): SessionOutcome {
  return {kind: 'ok', token};
}
