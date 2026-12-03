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
import {HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest} from '@angular/common/http';
import {Injectable} from '@angular/core';

import {EMPTY, Observable, from, mergeMap, throwError} from 'rxjs';
import {catchError} from 'rxjs/operators';

import {SessionCoordinatorService} from '../../../auth/session-coordinator.service';
import {ConfigurationService} from '../../../configuration/configuration.service';
import {isApiUrl, isAuthUrl} from '../../api/api.utils';

/**
 * Adds the access token to the calls of the engine of this environment, and to no other call: neither the
 * production engine (public templates) nor any other address gets it. The auth endpoints are left alone,
 * they work with the cookie of the login session.
 */
@Injectable()
export class AuthHttpInterceptor implements HttpInterceptor {
  public constructor(
    private coordinator: SessionCoordinatorService,
    private configurationService: ConfigurationService
  ) {}

  public intercept(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const configuration = this.configurationService.getConfiguration();
    if (!configuration.auth || !isApiUrl(request.url, configuration) || isAuthUrl(request.url, configuration)) {
      return next.handle(request);
    }

    // a request issued while the session is being found out waits for the token
    return from(this.coordinator.tokenForRequest()).pipe(
      mergeMap(token => {
        if (!token) {
          return this.withoutSession(request);
        }

        return next.handle(withToken(request, token)).pipe(
          catchError(error => {
            if (error instanceof HttpErrorResponse && error.status === 401) {
              return this.retryWithNewToken(request, next, token, error);
            }
            return throwError(() => error);
          })
        );
      })
    );
  }

  // one refresh and one retry; the error goes to the caller when there is no other token or the retry fails too
  private retryWithNewToken(
    request: HttpRequest<any>,
    next: HttpHandler,
    refusedToken: string,
    error: HttpErrorResponse
  ): Observable<HttpEvent<any>> {
    return from(this.coordinator.refreshAfterUnauthorized(refusedToken)).pipe(
      mergeMap(token => {
        if (token) {
          return next.handle(withToken(request, token));
        }
        // the caller must learn about it; a request that silently never answers leaves the page waiting forever
        return throwError(() => error);
      })
    );
  }

  // the user is not signed in, the request is never sent with an empty token
  private withoutSession(request: HttpRequest<any>): Observable<HttpEvent<any>> {
    if (isSessionCheck(request.url)) {
      return throwError(() => new HttpErrorResponse({status: 401, url: request.url}));
    }
    return EMPTY;
  }
}

function withToken(request: HttpRequest<any>, token: string): HttpRequest<any> {
  return request.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`,
    },
    // the engine keeps the verified token in its own session
    withCredentials: true,
  });
}

function isSessionCheck(url: string): boolean {
  return url.endsWith('/users/check');
}
