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
import {test as base} from '@playwright/test';

export {expect} from '@playwright/test';

export const AUTH_FILE = 'playwright/.auth/user.json';

/**
 * The login session is an HttpOnly cookie of the engine, kept between the tests in the storage state file.
 * Every start of the application refreshes the session and the engine issues the cookie again; where the
 * identity provider rotates refresh tokens, the cookie in the file is then an already used one and the next
 * test would be refused. So every test hands the cookie it ends with over to the next one.
 *
 * The tests therefore run one after another (see workers in playwright.config.ts).
 */
export const test = base.extend<{keepLoginSession: void}>({
  keepLoginSession: [
    async ({context}, use) => {
      await use();

      // a test that lost the session must not take it from the others
      const cookies = await context.cookies().catch(() => []);
      if (cookies.some(cookie => cookie.httpOnly && cookie.domain === 'localhost')) {
        await context.storageState({path: AUTH_FILE});
      }
    },
    {auto: true},
  ],
});
