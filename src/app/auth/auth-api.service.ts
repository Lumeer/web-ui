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
import {HttpClient, HttpErrorResponse, HttpHeaders} from '@angular/common/http';
import {Injectable} from '@angular/core';

import {firstValueFrom} from 'rxjs';

import {ConfigurationService} from '../configuration/configuration.service';
import {SessionOutcome, SessionToken} from './session-token';

/** marks the calls of the cookie-based endpoints, a page of another site cannot add it without a CORS preflight */
export const AUTH_HEADER = 'X-Lumeer-Auth';
export const BUILD_HEADER = 'X-Lumeer-Build';

interface TokenDto {
  accessToken: string;
  expiresIn: number;
  persistent: boolean;
}

/**
 * The cookie-based auth endpoints of the engine. The refresh token stays in an HttpOnly cookie the page
 * cannot read, the answers carry only an access token.
 */
@Injectable({
  providedIn: 'root',
})
export class AuthApiService {
  constructor(
    private httpClient: HttpClient,
    private configurationService: ConfigurationService
  ) {}

  public exchangeCode(code: string, codeVerifier: string): Promise<SessionOutcome> {
    return this.tokenCall('exchange-code', {code, codeVerifier});
  }

  public refresh(): Promise<SessionOutcome> {
    return this.tokenCall('refresh', {});
  }

  /**
   * Changes the lifetime of the login session.
   *
   * @return the new value, null when the call did not succeed.
   */
  public setSessionType(persistent: boolean): Promise<boolean | null> {
    return this.post<{persistent: boolean}>('session-type', {persistent})
      .then(response => !!response?.persistent)
      .catch(() => null);
  }

  /**
   * Revokes the login session and removes its cookie.
   *
   * @return whether the engine confirmed it.
   */
  public logout(): Promise<boolean> {
    return this.post('logout', {})
      .then(() => true)
      .catch(() => false);
  }

  /**
   * Revokes a refresh token left in the browser by the previous version of the application.
   *
   * @return ok when the engine confirmed it, unavailable when it is worth trying again, refused otherwise.
   */
  public revokeLegacy(token: string): Promise<'ok' | 'unavailable' | 'refused'> {
    return this.post('revoke-legacy', {token})
      .then(() => 'ok' as const)
      .catch(error => {
        const outcome = classifyError(error);
        return outcome.kind === 'unavailable' && !outcome.unexpected ? 'unavailable' : 'refused';
      });
  }

  private tokenCall(endpoint: string, body: any): Promise<SessionOutcome> {
    const requestedAt = Date.now();
    return this.post<TokenDto>(endpoint, body)
      .then(response => toOutcome(response, requestedAt))
      .catch(error => classifyError(error));
  }

  private post<T>(endpoint: string, body: any): Promise<T> {
    const configuration = this.configurationService.getConfiguration();
    let headers = new HttpHeaders({[AUTH_HEADER]: '1'});
    if (configuration.buildNumber) {
      headers = headers.set(BUILD_HEADER, String(configuration.buildNumber));
    }

    return firstValueFrom(
      this.httpClient.post<T>(`${configuration.apiUrl}/rest/auth/${endpoint}`, body, {headers, withCredentials: true})
    );
  }
}

function toOutcome(response: TokenDto, requestedAt: number): SessionOutcome {
  if (!response?.accessToken || !(response.expiresIn > 0)) {
    return {kind: 'unavailable', unexpected: true, status: 200};
  }
  const token: SessionToken = {
    accessToken: response.accessToken,
    // counted from the request, so that the token is never taken for valid longer than it is
    expiresAt: requestedAt + response.expiresIn * 1000,
    persistent: !!response.persistent,
  };
  return {kind: 'ok', token};
}

export function classifyError(error: any): SessionOutcome {
  if (!(error instanceof HttpErrorResponse)) {
    return {kind: 'unavailable', unexpected: true};
  }

  const code = error.error?.code;
  if (error.status === 401 && code === 'no_session') {
    return {kind: 'no_session'};
  }
  if (error.status === 401 && code === 'session_invalid') {
    return {kind: 'session_invalid'};
  }
  if (error.status === 400 && code === 'exchange_failed') {
    return {kind: 'rejected'};
  }

  // the engine or the identity provider is away, or a proxy answers in its place
  const temporary = [0, 502, 503, 504].includes(error.status);
  return {kind: 'unavailable', unexpected: !temporary, status: error.status};
}
