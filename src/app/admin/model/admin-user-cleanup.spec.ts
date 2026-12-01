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
import {AdminJobState} from './admin-tools';
import {
  LeftoverIdentity,
  LeftoverIdentityState,
  UserCleanupCandidate,
  UserCleanupStartCheck,
  UserProtectionReason,
  adminErrorMessage,
  canStartUserCleanup,
  candidatesCsv,
  convertLeftoverIdentityDtoToModel,
  convertUserCleanupPreviewDtoToModel,
  csvCell,
  exportableLeftovers,
  isPreviewCurrent,
  isPreviewRequestCurrent,
  leftoverAuthIds,
  leftoversClipboardText,
  leftoversCsv,
  protectionReasonCounts,
} from './admin-user-cleanup';

describe('admin user cleanup', () => {
  function leftover(other?: Partial<LeftoverIdentity>): LeftoverIdentity {
    return {
      authId: 'auth0|1',
      userId: 'u1',
      email: 'alice@example.com',
      state: LeftoverIdentityState.Failed,
      error: 'Auth0 answered 500',
      createdAt: new Date(Date.UTC(2026, 10, 30, 10)),
      updatedAt: new Date(Date.UTC(2026, 10, 30, 10, 1)),
      inUse: false,
      ...other,
    };
  }

  describe('preview', () => {
    it('should convert a preview', () => {
      const preview = convertUserCleanupPreviewDtoToModel({
        months: 12,
        usersCount: 3,
        membersCount: 1,
        withoutOrganizationCount: 2,
        protectedCount: 1,
        protectedCounts: {RECENT_LOGIN: 1, NEW_ACCOUNT: 0},
        candidatesCount: 1,
        candidates: [{id: 'u1', email: 'alice@example.com', lastLogin: 1700000000000, createdAt: null}],
      });

      expect(preview.months).toBe(12);
      expect(preview.usersCount).toBe(3);
      expect(preview.membersCount).toBe(1);
      expect(preview.withoutOrganizationCount).toBe(2);
      expect(preview.protectedCount).toBe(1);
      expect(preview.candidatesCount).toBe(1);
      expect(preview.candidates).toEqual([
        {id: 'u1', email: 'alice@example.com', lastLogin: new Date(1700000000000), createdAt: undefined},
      ]);
    });

    it('should convert a preview without candidates', () => {
      const preview = convertUserCleanupPreviewDtoToModel({months: 9} as any);

      expect(preview.usersCount).toBe(0);
      expect(preview.candidatesCount).toBe(0);
      expect(preview.candidates).toEqual([]);
      expect(preview.protectedCounts).toEqual({});
    });

    it('should list all reasons of protection in a fixed order', () => {
      const preview = convertUserCleanupPreviewDtoToModel({
        months: 12,
        usersCount: 9,
        membersCount: 0,
        withoutOrganizationCount: 9,
        protectedCount: 9,
        protectedCounts: {RECENT_LOGIN: 5, ADMINISTRATOR: 4},
        candidatesCount: 0,
        candidates: [],
      });

      const counts = protectionReasonCounts(preview);

      expect(counts.map(count => count.reason)).toEqual(Object.values(UserProtectionReason));
      expect(counts.length).toBe(8);
      expect(counts.find(count => count.reason === UserProtectionReason.RecentLogin).count).toBe(5);
      expect(counts.find(count => count.reason === UserProtectionReason.Administrator).count).toBe(4);
      expect(counts.find(count => count.reason === UserProtectionReason.NoEmail).count).toBe(0);
      expect(protectionReasonCounts(null).every(count => count.count === 0)).toBeTrue();
    });

    it('should know whether the preview belongs to the entered months', () => {
      const preview = convertUserCleanupPreviewDtoToModel({months: 12} as any);

      expect(isPreviewCurrent(preview, 12)).toBeTrue();
      expect(isPreviewCurrent(preview, '12')).toBeTrue();
      expect(isPreviewCurrent(preview, 13)).toBeFalse();
      expect(isPreviewCurrent(null, 12)).toBeFalse();
      // the engine raises a shorter period to its minimum and so does the preview
      expect(isPreviewCurrent(convertUserCleanupPreviewDtoToModel({months: 9} as any), 3)).toBeTrue();
    });

    it('should take a response only for the months which are still entered', () => {
      expect(isPreviewRequestCurrent(12, 12)).toBeTrue();
      expect(isPreviewRequestCurrent(12, '12')).toBeTrue();
      expect(isPreviewRequestCurrent(12, 13)).toBeFalse();
      expect(isPreviewRequestCurrent(12, null)).toBeFalse();
      // a shorter period is asked for as the minimum
      expect(isPreviewRequestCurrent(9, 3)).toBeTrue();
      expect(isPreviewRequestCurrent(9, 10)).toBeFalse();
    });
  });

  describe('start', () => {
    const confirmedPreview = convertUserCleanupPreviewDtoToModel({months: 12} as any);

    function check(other?: Partial<UserCleanupStartCheck>): UserCleanupStartCheck {
      return {confirmed: true, preview: confirmedPreview, confirmedPreview, months: 12, job: null, ...other};
    }

    it('should start from the confirmed preview of the entered months', () => {
      expect(canStartUserCleanup(check())).toBeTrue();
      expect(canStartUserCleanup(check({months: '12'}))).toBeTrue();
      expect(canStartUserCleanup(check({job: {state: AdminJobState.Finished} as any}))).toBeTrue();
      expect(canStartUserCleanup(check({job: {state: AdminJobState.None} as any}))).toBeTrue();
    });

    it('should not start when the months changed after the confirmation opened', () => {
      expect(canStartUserCleanup(check({months: 24}))).toBeFalse();
    });

    it('should not start when the preview was cleared', () => {
      expect(canStartUserCleanup(check({preview: null}))).toBeFalse();
      expect(canStartUserCleanup(check({preview: null, confirmedPreview: null}))).toBeFalse();
    });

    it('should not start when another preview was loaded', () => {
      const other = convertUserCleanupPreviewDtoToModel({months: 12} as any);

      expect(canStartUserCleanup(check({preview: other}))).toBeFalse();
    });

    it('should not start while a job runs', () => {
      expect(canStartUserCleanup(check({job: {state: AdminJobState.Running} as any}))).toBeFalse();
    });

    it('should not start when the checkbox is not ticked', () => {
      expect(canStartUserCleanup(check({confirmed: false}))).toBeFalse();
    });
  });

  describe('leftover identities', () => {
    it('should convert a leftover identity', () => {
      const converted = convertLeftoverIdentityDtoToModel({
        authId: 'auth0|1',
        userId: 'u1',
        email: 'alice@example.com',
        state: LeftoverIdentityState.Failed,
        error: 'Auth0 answered 500',
        createdAt: 1700000000000,
        updatedAt: 1700000060000,
        inUse: false,
      });

      expect(converted).toEqual({
        authId: 'auth0|1',
        userId: 'u1',
        email: 'alice@example.com',
        state: LeftoverIdentityState.Failed,
        error: 'Auth0 answered 500',
        createdAt: new Date(1700000000000),
        updatedAt: new Date(1700000060000),
        inUse: false,
      });
    });

    it('should convert a leftover identity which was not attempted', () => {
      const converted = convertLeftoverIdentityDtoToModel({
        authId: 'auth0|1',
        userId: null,
        email: null,
        state: LeftoverIdentityState.NotAttempted,
        error: null,
        createdAt: null,
        updatedAt: null,
        inUse: true,
      });

      expect(converted.email).toBeUndefined();
      expect(converted.error).toBeUndefined();
      expect(converted.createdAt).toBeUndefined();
      expect(converted.inUse).toBeTrue();
    });

    it('should offer for manual removal only what nobody uses and the job does not work on', () => {
      const leftovers = [
        leftover({authId: 'auth0|1'}),
        leftover({authId: 'auth0|2', inUse: true}),
        leftover({authId: 'auth0|3', state: LeftoverIdentityState.Pending}),
        leftover({authId: 'auth0|4', state: LeftoverIdentityState.NotAttempted}),
      ];

      expect(exportableLeftovers(leftovers).map(identity => identity.authId)).toEqual(['auth0|1', 'auth0|4']);
      expect(exportableLeftovers(null)).toEqual([]);
    });

    it('should copy the ids of the identities, one on a line', () => {
      const leftovers = [
        leftover({authId: 'auth0|1'}),
        leftover({authId: 'auth0|2', inUse: true}),
        leftover({authId: 'google-oauth2|3', state: LeftoverIdentityState.NotAttempted}),
        leftover({authId: 'auth0|4', state: LeftoverIdentityState.Pending}),
      ];

      expect(leftoversClipboardText(leftovers)).toBe('auth0|1\ngoogle-oauth2|3');
      expect(leftoversClipboardText([])).toBe('');
    });

    it('should remove from the list exactly the shown identities, each once', () => {
      const leftovers = [
        leftover({authId: 'auth0|1'}),
        leftover({authId: 'auth0|2', inUse: true}),
        leftover({authId: 'auth0|1'}),
        leftover({authId: ''}),
        leftover({authId: 'google-oauth2|3', state: LeftoverIdentityState.NotAttempted}),
      ];

      expect(leftoverAuthIds(leftovers)).toEqual(['auth0|1', 'auth0|2', 'google-oauth2|3']);
      expect(leftoverAuthIds([])).toEqual([]);
      expect(leftoverAuthIds(null)).toEqual([]);
    });
  });

  describe('csv', () => {
    function candidate(other?: Partial<UserCleanupCandidate>): UserCleanupCandidate {
      return {
        id: 'u1',
        email: 'alice@example.com',
        lastLogin: new Date(Date.UTC(2025, 0, 15, 10, 30)),
        createdAt: new Date(Date.UTC(2020, 5, 1)),
        ...other,
      };
    }

    it('should have a header and one quoted row per user', () => {
      const csv = candidatesCsv([candidate(), candidate({id: 'u2', email: 'bob@example.com', lastLogin: undefined})]);

      expect(csv).toBe(
        '"id","email","lastLogin","createdAt"\r\n' +
          '"u1","alice@example.com","2025-01-15T10:30:00.000Z","2020-06-01T00:00:00.000Z"\r\n' +
          '"u2","bob@example.com","","2020-06-01T00:00:00.000Z"\r\n'
      );
    });

    it('should give a header only for an empty list', () => {
      expect(candidatesCsv([])).toBe('"id","email","lastLogin","createdAt"\r\n');
      expect(candidatesCsv(null)).toBe('"id","email","lastLogin","createdAt"\r\n');
      expect(leftoversCsv([])).toBe('"authId","email","userId","state","error","createdAt","updatedAt"\r\n');
    });

    it('should escape a comma, a quote and a line break', () => {
      expect(csvCell('Doe, John')).toBe('"Doe, John"');
      expect(csvCell('say "hi"')).toBe('"say ""hi"""');
      expect(csvCell('first\nsecond')).toBe('"first\nsecond"');
      expect(csvCell('first\r\nsecond')).toBe('"first\r\nsecond"');

      const csv = candidatesCsv([candidate({email: '"a,b"\n@example.com'})]);

      expect(csv.split('\r\n')[1]).toBe(
        '"u1","""a,b""\n@example.com","2025-01-15T10:30:00.000Z","2020-06-01T00:00:00.000Z"'
      );
    });

    it('should neutralize a cell that a spreadsheet would run as a formula', () => {
      expect(csvCell('=1+1')).toBe('"\'=1+1"');
      expect(csvCell('+1')).toBe('"\'+1"');
      expect(csvCell('-1')).toBe('"\'-1"');
      expect(csvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
      expect(csvCell('  =HYPERLINK("http://example.com")')).toBe('"\'  =HYPERLINK(""http://example.com"")"');
      expect(csvCell('\t=1')).toBe('"\'\t=1"');
      expect(csvCell('\r\n=1')).toBe('"\'\r\n=1"');
      expect(csvCell('a=b')).toBe('"a=b"');
      expect(csvCell('alice@example.com')).toBe('"alice@example.com"');
    });

    it('should write an empty cell for a missing value', () => {
      expect(csvCell(null)).toBe('""');
      expect(csvCell(undefined)).toBe('""');
      expect(csvCell('')).toBe('""');
      expect(csvCell(new Date(NaN))).toBe('""');
      expect(csvCell(0)).toBe('"0"');
    });

    it('should export the leftover identities without those in use and those the job works on', () => {
      const csv = leftoversCsv([
        leftover({authId: 'auth0|1'}),
        leftover({authId: 'auth0|2', inUse: true}),
        leftover({authId: 'auth0|3', state: LeftoverIdentityState.Pending}),
        leftover({
          authId: 'auth0|4',
          state: LeftoverIdentityState.NotAttempted,
          error: undefined,
          email: '=cmd@example.com',
        }),
      ]);

      expect(csv).toBe(
        '"authId","email","userId","state","error","createdAt","updatedAt"\r\n' +
          '"auth0|1","alice@example.com","u1","FAILED","Auth0 answered 500","2026-11-30T10:00:00.000Z","2026-11-30T10:01:00.000Z"\r\n' +
          '"auth0|4","\'=cmd@example.com","u1","NOT_ATTEMPTED","","2026-11-30T10:00:00.000Z","2026-11-30T10:01:00.000Z"\r\n'
      );
    });
  });

  describe('errors', () => {
    it('should show the message the engine sent', () => {
      expect(adminErrorMessage({status: 400, error: 'Another administration job is running.'}, 'Failed')).toBe(
        'Another administration job is running.'
      );
      expect(adminErrorMessage({status: 400, error: '  Auth0 refused the request. \n'}, 'Failed')).toBe(
        'Auth0 refused the request.'
      );
    });

    it('should fall back when the engine sent no message', () => {
      expect(adminErrorMessage({status: 400, error: ''}, 'Failed')).toBe('Failed');
      expect(adminErrorMessage({status: 500, error: {message: 'Internal'}}, 'Failed')).toBe('Failed');
      expect(adminErrorMessage({status: 0, error: new ProgressEvent('error')}, 'Failed')).toBe('Failed');
      expect(adminErrorMessage(null, 'Failed')).toBe('Failed');
    });

    it('should show only the message of a refused request', () => {
      expect(adminErrorMessage({status: 502, error: '<html><body>Bad Gateway</body></html>'}, 'Failed')).toBe('Failed');
      expect(adminErrorMessage({status: 403, error: 'Forbidden'}, 'Failed')).toBe('Failed');
    });

    it('should not show a page instead of a message', () => {
      expect(adminErrorMessage({status: 400, error: '<html><body>Bad Request</body></html>'}, 'Failed')).toBe('Failed');
      expect(adminErrorMessage({status: 400, error: '\n  <!DOCTYPE html><html></html>'}, 'Failed')).toBe('Failed');
      expect(adminErrorMessage({status: 400, error: 'Months < 9 are raised.'}, 'Failed')).toBe(
        'Months < 9 are raised.'
      );
    });

    it('should not show a text which is too long for a message', () => {
      expect(adminErrorMessage({status: 400, error: 'a'.repeat(500)}, 'Failed')).toBe('a'.repeat(500));
      expect(adminErrorMessage({status: 400, error: 'a'.repeat(501)}, 'Failed')).toBe('Failed');
      expect(adminErrorMessage({status: 400, error: ` ${'a'.repeat(500)} `}, 'Failed')).toBe('a'.repeat(500));
    });
  });
});
