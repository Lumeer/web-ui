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
/**
 * The access token as the page holds it: in memory only, never in a cookie or in the web storage.
 */
export interface SessionToken {
  accessToken: string;
  /** epoch millis */
  expiresAt: number;
  /** "stay signed in": the login session survives a browser restart */
  persistent: boolean;
}

/**
 * How the engine answered a call of its cookie-based auth endpoints.
 *  - ok: an access token was issued,
 *  - no_session: the browser has no login session,
 *  - session_invalid: the login session ended (revoked, expired, lifetime reached),
 *  - rejected: the request itself was refused for good (a code that cannot be exchanged),
 *  - unavailable: nothing is known about the session - the engine or the identity provider cannot be reached,
 *    or the answer is one the page does not understand (unexpected); never a reason to sign the user out.
 */
export type SessionOutcome =
  | {kind: 'ok'; token: SessionToken}
  | {kind: 'no_session'}
  | {kind: 'session_invalid'}
  | {kind: 'rejected'}
  | {kind: 'unavailable'; unexpected: boolean; status?: number};

/**
 * @return the subject (user) the JWT access token was issued for, undefined when it cannot be read.
 */
export function tokenSubject(accessToken: string): string {
  try {
    const payload = accessToken.split('.')[1];
    const json = decodeURIComponent(
      atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
        .split('')
        .map(char => '%' + char.charCodeAt(0).toString(16).padStart(2, '0'))
        .join('')
    );
    const subject = JSON.parse(json)?.sub;
    return typeof subject === 'string' && subject ? subject : undefined;
  } catch (e) {
    return undefined;
  }
}
