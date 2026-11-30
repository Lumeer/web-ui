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
import {APIRequestContext, expect} from '@playwright/test';
import {readFileSync} from 'fs';
import {homedir} from 'os';
import {join} from 'path';

/**
 * The tests sign a new user up, mark their email as verified and remove them at the end. The engine does not do
 * that for them: there it takes a system administrator with an already verified email. So the tests go to the
 * Auth0 Management API themselves, with the same application the engine under test uses.
 */

interface Auth0Config {
  domain: string;
  clientId: string;
  clientSecret: string;
}

// the engine started by playwright-scripts/start-engine.sh
const ENGINE_WEB_XML = join(homedir(), '.engine', 'war', 'src', 'main', 'webapp', 'WEB-INF', 'web.xml');

export function parseContextParam(webXml: string, name: string): string {
  const escaped = name.replace(/\./g, '\\.');
  const match = new RegExp(`<param-name>\\s*${escaped}\\s*</param-name>\\s*<param-value>([^<]*)</param-value>`).exec(
    webXml
  );
  return match ? match[1].trim() : '';
}

function readAuth0Config(): Auth0Config {
  let config: Auth0Config = {
    domain: process.env.TEST_AUTH0_DOMAIN ?? '',
    clientId: process.env.TEST_AUTH0_CLIENT_ID ?? '',
    clientSecret: process.env.TEST_AUTH0_CLIENT_SECRET ?? '',
  };

  if (!config.domain || !config.clientId || !config.clientSecret) {
    const webXml = readFileSync(process.env.TEST_ENGINE_WEB_XML ?? ENGINE_WEB_XML, 'utf8');
    config = {
      domain: parseContextParam(webXml, 'com.auth0.domain'),
      clientId: parseContextParam(webXml, 'com.auth0.backend.clientId'),
      clientSecret: parseContextParam(webXml, 'com.auth0.backend.clientSecret'),
    };
  }

  if (!config.domain || !config.clientId || !config.clientSecret) {
    throw new Error('Auth0 settings of the engine were not found');
  }
  return config;
}

// the id of the user in Auth0 is the subject of their access token
export function userIdFromAccessToken(accessToken: string): string {
  const payload = (accessToken ?? '').split('.')[1];
  if (!payload) {
    return '';
  }
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))['sub'] ?? '';
  } catch (e) {
    return '';
  }
}

async function managementToken(request: APIRequestContext, config: Auth0Config): Promise<string> {
  const response = await request.post(`https://${config.domain}/oauth/token`, {
    data: {
      grant_type: 'client_credentials',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      audience: `https://${config.domain}/api/v2/`,
    },
  });
  expect(response.ok(), 'token of the Auth0 Management API').toBeTruthy();

  return (await response.json())['access_token'];
}

function userUrl(config: Auth0Config, userId: string): string {
  return `https://${config.domain}/api/v2/users/${encodeURIComponent(userId)}`;
}

export async function verifyUserEmail(request: APIRequestContext, accessToken: string) {
  const config = readAuth0Config();
  const userId = userIdFromAccessToken(accessToken);
  expect(userId, 'id of the user in the access token').toBeTruthy();

  const response = await request.patch(userUrl(config, userId), {
    headers: {Authorization: `Bearer ${await managementToken(request, config)}`},
    data: {email_verified: true},
  });
  expect(response.ok(), 'email marked as verified in Auth0').toBeTruthy();
}

export async function removeUser(request: APIRequestContext, accessToken: string) {
  const config = readAuth0Config();
  const userId = userIdFromAccessToken(accessToken);
  expect(userId, 'id of the user in the access token').toBeTruthy();

  const response = await request.delete(userUrl(config, userId), {
    headers: {Authorization: `Bearer ${await managementToken(request, config)}`},
  });
  expect(response.ok(), 'user removed from Auth0').toBeTruthy();
}
