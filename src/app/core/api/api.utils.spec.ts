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
import {Configuration} from '../../../environments/configuration-type';
import {isApiUrl, isAuthUrl, isBackendUrl} from './api.utils';

describe('api utils', () => {
  const configuration = {
    apiUrl: 'https://app.example.com/lumeer-engine',
    apiProdUrl: 'https://prod.example.com/lumeer-engine',
  } as Configuration;

  it('should recognise the engine of the environment', () => {
    expect(isApiUrl('https://app.example.com/lumeer-engine/rest/users', configuration)).toBeTrue();
    expect(isApiUrl('https://app.example.com/lumeer-engine', configuration)).toBeTrue();
    expect(isApiUrl('https://app.example.com/lumeer-engine?x=1', configuration)).toBeTrue();
  });

  it('should refuse a host that only starts with the engine host', () => {
    expect(isApiUrl('https://app.example.com.evil.test/lumeer-engine/rest/users', configuration)).toBeFalse();
    expect(isApiUrl('https://app.example.com@evil.test/lumeer-engine/rest/users', configuration)).toBeFalse();
    expect(isApiUrl('https://app.example.comevil.test/lumeer-engine/rest', configuration)).toBeFalse();
  });

  it('should refuse a path that only starts with the engine path', () => {
    expect(isApiUrl('https://app.example.com/lumeer-engine-other/rest/users', configuration)).toBeFalse();
    expect(isApiUrl('https://app.example.com/lumeer-enginex', configuration)).toBeFalse();
  });

  it('should refuse another scheme or port', () => {
    expect(isApiUrl('http://app.example.com/lumeer-engine/rest/users', configuration)).toBeFalse();
    expect(isApiUrl('https://app.example.com:8443/lumeer-engine/rest/users', configuration)).toBeFalse();
  });

  it('should not take the production engine for the engine of the environment', () => {
    expect(isApiUrl('https://prod.example.com/lumeer-engine/rest/templates', configuration)).toBeFalse();
    expect(isBackendUrl('https://prod.example.com/lumeer-engine/rest/templates', configuration)).toBeTrue();
    expect(isBackendUrl('https://app.example.com/lumeer-engine/rest/users', configuration)).toBeTrue();
    expect(isBackendUrl('https://other.example.com/lumeer-engine/rest/users', configuration)).toBeFalse();
  });

  it('should recognise the auth endpoints by the real prefix', () => {
    expect(isAuthUrl('https://app.example.com/lumeer-engine/rest/auth/refresh', configuration)).toBeTrue();
    expect(isAuthUrl('https://app.example.com/lumeer-engine/rest/auth', configuration)).toBeTrue();
    expect(isAuthUrl('https://app.example.com/lumeer-engine/rest/authors', configuration)).toBeFalse();
    expect(isAuthUrl('https://app.example.com/lumeer-engine/auth/refresh', configuration)).toBeFalse();
    expect(isAuthUrl('https://prod.example.com/lumeer-engine/rest/auth/refresh', configuration)).toBeFalse();
  });

  it('should survive a missing or broken url', () => {
    expect(isApiUrl(null, configuration)).toBeFalse();
    expect(isApiUrl('http://[', configuration)).toBeFalse();
    expect(
      isBackendUrl('/relative/path', {apiUrl: 'https://app.example.com/x', apiProdUrl: undefined} as Configuration)
    ).toBeFalse();
  });
});
