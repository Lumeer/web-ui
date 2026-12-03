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
import {HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';

import {SessionCoordinatorService} from '../../../auth/session-coordinator.service';
import {ConfigurationService} from '../../../configuration/configuration.service';
import {AuthHttpInterceptor} from './auth.http-interceptor';

const API = 'https://app.example.com/lumeer-engine';
const PROD_API = 'https://prod.example.com/lumeer-engine';

describe('AuthHttpInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let coordinator: jasmine.SpyObj<SessionCoordinatorService>;
  let configuration: {auth: boolean; apiUrl: string; apiProdUrl: string};

  beforeEach(() => {
    configuration = {auth: true, apiUrl: API, apiProdUrl: PROD_API};
    coordinator = jasmine.createSpyObj<SessionCoordinatorService>('SessionCoordinatorService', [
      'tokenForRequest',
      'refreshAfterUnauthorized',
    ]);
    coordinator.tokenForRequest.and.resolveTo('token-1');
    coordinator.refreshAfterUnauthorized.and.resolveTo('token-2');

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        {provide: HTTP_INTERCEPTORS, useClass: AuthHttpInterceptor, multi: true},
        {provide: SessionCoordinatorService, useValue: coordinator},
        {provide: ConfigurationService, useValue: {getConfiguration: () => configuration}},
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  // lets the promise of the coordinator turn into the request
  async function settle() {
    for (let i = 0; i < 5; i++) {
      await Promise.resolve();
    }
  }

  it('should send the token to the engine of the environment', async () => {
    http.get(`${API}/rest/users/current`).subscribe();
    await settle();

    const request = backend.expectOne(`${API}/rest/users/current`).request;
    expect(request.headers.get('Authorization')).toEqual('Bearer token-1');
    expect(request.withCredentials).toBeTrue();
  });

  it('should send a request issued at start only after the token arrives', async () => {
    let giveToken: (token: string) => void;
    coordinator.tokenForRequest.and.returnValue(new Promise(resolve => (giveToken = resolve)));

    http.get(`${API}/rest/users/current`).subscribe();
    await settle();
    backend.expectNone(`${API}/rest/users/current`);

    giveToken('token-late');
    await settle();
    const request = backend.expectOne(`${API}/rest/users/current`).request;
    expect(request.headers.get('Authorization')).toEqual('Bearer token-late');
  });

  it('should never send a request with an empty token', async () => {
    coordinator.tokenForRequest.and.resolveTo(null);
    let completed = false;
    let value: any;

    http
      .get(`${API}/rest/organizations`)
      .subscribe({next: result => (value = result), complete: () => (completed = true)});
    await settle();

    backend.expectNone(`${API}/rest/organizations`);
    expect(completed).toBeTrue();
    expect(value).toBeUndefined();
  });

  it('should send neither the token nor credentials to the production engine', async () => {
    http.get(`${PROD_API}/rest/templates/`).subscribe();
    await settle();

    const request = backend.expectOne(`${PROD_API}/rest/templates/`).request;
    expect(request.headers.has('Authorization')).toBeFalse();
    expect(request.withCredentials).toBeFalse();
    expect(coordinator.tokenForRequest).not.toHaveBeenCalled();
  });

  it('should send no token to a host or a path that only starts like the engine', async () => {
    const lookAlikes = [
      'https://app.example.com.evil.test/lumeer-engine/rest/users',
      'https://app.example.com/lumeer-engine-files/map.svg',
      'https://app.example.com@evil.test/lumeer-engine/rest/users',
    ];

    for (const url of lookAlikes) {
      http.get(url).subscribe();
      await settle();

      const request = backend.expectOne(url).request;
      expect(request.headers.has('Authorization')).toBeFalse();
      expect(request.withCredentials).toBeFalse();
    }
    expect(coordinator.tokenForRequest).not.toHaveBeenCalled();
  });

  it('should leave the auth endpoints alone', async () => {
    http.post(`${API}/rest/auth/refresh`, {}).subscribe({error: () => null});
    await settle();

    const call = backend.expectOne(`${API}/rest/auth/refresh`);
    expect(call.request.headers.has('Authorization')).toBeFalse();

    call.flush({code: 'no_session'}, {status: 401, statusText: 'Unauthorized'});
    await settle();
    expect(coordinator.tokenForRequest).not.toHaveBeenCalled();
    expect(coordinator.refreshAfterUnauthorized).not.toHaveBeenCalled();
  });

  it('should refresh once and retry once after a 401', async () => {
    let result: any;
    http.get(`${API}/rest/organizations`).subscribe(value => (result = value));
    await settle();

    backend.expectOne(`${API}/rest/organizations`).flush(null, {status: 401, statusText: 'Unauthorized'});
    await settle();

    const retry = backend.expectOne(`${API}/rest/organizations`);
    expect(retry.request.headers.get('Authorization')).toEqual('Bearer token-2');
    expect(coordinator.refreshAfterUnauthorized).toHaveBeenCalledOnceWith('token-1');

    retry.flush([{id: 'o1'}]);
    expect(result).toEqual([{id: 'o1'}]);
  });

  it('should pass a second 401 to the caller without another refresh', async () => {
    let status: number;
    http.get(`${API}/rest/organizations`).subscribe({error: error => (status = error.status)});
    await settle();

    backend.expectOne(`${API}/rest/organizations`).flush(null, {status: 401, statusText: 'Unauthorized'});
    await settle();
    backend.expectOne(`${API}/rest/organizations`).flush(null, {status: 401, statusText: 'Unauthorized'});
    await settle();

    expect(status).toEqual(401);
    expect(coordinator.refreshAfterUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('should pass the 401 to the caller when there is no other token', async () => {
    coordinator.refreshAfterUnauthorized.and.resolveTo(null);
    let status: number;
    http.get(`${API}/rest/users/current`).subscribe({error: error => (status = error.status)});
    await settle();

    backend.expectOne(`${API}/rest/users/current`).flush(null, {status: 401, statusText: 'Unauthorized'});
    await settle();

    // a request that never answers would leave the page waiting for the user forever
    backend.expectNone(`${API}/rest/users/current`);
    expect(status).toEqual(401);
  });

  it('should pass other errors on', async () => {
    let status: number;
    http.get(`${API}/rest/organizations`).subscribe({error: error => (status = error.status)});
    await settle();

    backend.expectOne(`${API}/rest/organizations`).flush(null, {status: 500, statusText: 'Server Error'});

    expect(status).toEqual(500);
    expect(coordinator.refreshAfterUnauthorized).not.toHaveBeenCalled();
  });

  it('should do nothing when the authentication is switched off', async () => {
    configuration.auth = false;

    http.get(`${API}/rest/organizations`).subscribe();
    await settle();

    expect(backend.expectOne(`${API}/rest/organizations`).request.headers.has('Authorization')).toBeFalse();
  });
});
