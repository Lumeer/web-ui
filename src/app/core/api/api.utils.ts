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

/**
 * Tells whether the url points to the given engine: the same origin and a path inside the base path.
 * A plain prefix test is not enough, a host or a path that merely starts with the engine's would pass it.
 */
export function isUrlWithin(url: string, baseUrl: string): boolean {
  const parsedUrl = parseUrl(url);
  const parsedBase = parseUrl(baseUrl);
  if (!parsedUrl || !parsedBase || parsedUrl.origin !== parsedBase.origin) {
    return false;
  }

  const basePath = parsedBase.pathname.replace(/\/+$/, '');
  return parsedUrl.pathname === basePath || parsedUrl.pathname.startsWith(`${basePath}/`);
}

function parseUrl(url: string): URL {
  if (!url) {
    return null;
  }
  try {
    return new URL(url, document.baseURI);
  } catch (e) {
    return null;
  }
}

/**
 * The engine of this environment, the only one that gets the access token.
 */
export function isApiUrl(url: string, configuration: Configuration): boolean {
  return isUrlWithin(url, configuration.apiUrl);
}

/**
 * The engine of this environment or the production one (public templates). Both get the informative headers,
 * the production engine never gets the access token.
 */
export function isBackendUrl(url: string, configuration: Configuration): boolean {
  return isApiUrl(url, configuration) || isUrlWithin(url, configuration.apiProdUrl);
}

export function isAuthUrl(url: string, configuration: Configuration): boolean {
  return isUrlWithin(url, `${configuration.apiUrl}/rest/auth`);
}
