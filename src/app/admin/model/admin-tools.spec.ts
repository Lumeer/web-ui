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
import {fakeAsync, tick} from '@angular/core/testing';

import {Subject, of, throwError} from 'rxjs';

import {
  AdminJob,
  AdminJobPhase,
  AdminJobState,
  MigrationItem,
  MigrationStatus,
  OrphanKind,
  adminJobProgress,
  cleanupMonths,
  convertAdminJobDtoToModel,
  convertInactiveOrganizationDtoToModel,
  groupMigrationItems,
  mergeMigratedProject,
  migrationItemTitle,
  orphanKindCounts,
  pollAdminJob,
} from './admin-tools';

describe('admin tools', () => {
  describe('cleanup', () => {
    it('should never go below the shortest period of the engine', () => {
      expect(cleanupMonths(12)).toBe(12);
      expect(cleanupMonths('24')).toBe(24);
      expect(cleanupMonths(3)).toBe(9);
      expect(cleanupMonths(0)).toBe(9);
      expect(cleanupMonths(-5)).toBe(9);
      expect(cleanupMonths(12.9)).toBe(12);
      expect(cleanupMonths(null)).toBe(9);
      expect(cleanupMonths('many')).toBe(12);
      expect(cleanupMonths(undefined)).toBe(12);
    });

    it('should convert an inactive organization', () => {
      const organization = convertInactiveOrganizationDtoToModel({
        organizationId: 'o1',
        organizationCode: 'ACME',
        usersCount: 3,
        projectsCount: 2,
        projectsCodes: ['SALES', 'HR'],
        lastLogin: '2025-01-15T10:30:00Z',
      });

      expect(organization.id).toBe('o1');
      expect(organization.code).toBe('ACME');
      expect(organization.projectsCodes).toEqual(['HR', 'SALES']);
      expect(organization.lastLogin.toISOString()).toBe('2025-01-15T10:30:00.000Z');
    });

    it('should accept an organization where nobody has ever logged in', () => {
      const organization = convertInactiveOrganizationDtoToModel({
        organizationId: 'o1',
        organizationCode: 'ACME',
        usersCount: 0,
        projectsCount: 0,
      });

      expect(organization.lastLogin).toBeUndefined();
      expect(organization.projectsCodes).toEqual([]);
    });
  });

  describe('jobs', () => {
    function job(other?: Partial<AdminJob>): AdminJob {
      return {
        name: 'orphans',
        state: AdminJobState.Running,
        dryRun: false,
        organizations: 0,
        organizationsDeleted: 0,
        orphans: 0,
        orphansRemoved: 0,
        failed: 0,
        orphanKinds: {},
        ...other,
      };
    }

    it('should convert a job that has never run', () => {
      const converted = convertAdminJobDtoToModel({name: 'orphans', state: AdminJobState.None});

      expect(converted).toEqual({
        name: 'orphans',
        state: AdminJobState.None,
        phase: undefined,
        dryRun: false,
        organizations: 0,
        organizationsDeleted: 0,
        orphans: 0,
        orphansRemoved: 0,
        failed: 0,
        orphanKinds: {},
        startedAt: undefined,
        finishedAt: undefined,
        message: undefined,
      });
    });

    it('should convert a finished job', () => {
      const converted = convertAdminJobDtoToModel({
        name: 'organizationsCleanup',
        state: AdminJobState.Finished,
        phase: AdminJobPhase.RemovingOrphans,
        dryRun: false,
        organizations: 5000,
        organizationsDeleted: 4998,
        orphans: 120000,
        orphansRemoved: 119999,
        failed: 3,
        orphanKinds: {TABLE_DATA: 100000, PROJECT: 20000},
        startedAt: Date.UTC(2026, 10, 30, 10),
        updatedAt: Date.UTC(2026, 10, 30, 11),
        finishedAt: Date.UTC(2026, 10, 30, 11),
      });

      expect(converted.organizationsDeleted).toBe(4998);
      expect(converted.orphanKinds).toEqual({TABLE_DATA: 100000, PROJECT: 20000});
      expect(converted.startedAt.toISOString()).toBe('2026-11-30T10:00:00.000Z');
      expect(converted.finishedAt.toISOString()).toBe('2026-11-30T11:00:00.000Z');
    });

    it('should know the progress only when the total is known', () => {
      expect(adminJobProgress(job({phase: AdminJobPhase.FindingOrganizations}))).toBeNull();
      expect(adminJobProgress(job({phase: AdminJobPhase.FindingOrphans}))).toBeNull();
      expect(adminJobProgress(job({state: AdminJobState.Finished, phase: AdminJobPhase.RemovingOrphans}))).toBeNull();
      expect(adminJobProgress(null)).toBeNull();
    });

    it('should count failed organizations as processed', () => {
      const deleting = job({phase: AdminJobPhase.DeletingOrganizations, organizations: 200});

      expect(adminJobProgress({...deleting, organizationsDeleted: 0})).toBe(0);
      expect(adminJobProgress({...deleting, organizationsDeleted: 49, failed: 1})).toBe(25);
      expect(adminJobProgress({...deleting, organizationsDeleted: 199})).toBe(99);
      expect(adminJobProgress({...deleting, organizationsDeleted: 200})).toBe(100);
    });

    it('should show the progress of removing orphans', () => {
      const removing = job({phase: AdminJobPhase.RemovingOrphans, orphans: 3});

      expect(adminJobProgress({...removing, orphansRemoved: 1})).toBe(33);
      expect(adminJobProgress({...removing, orphansRemoved: 5})).toBe(100);
      expect(adminJobProgress({...removing, orphans: 0})).toBe(100);
    });

    it('should list all kinds of orphans in a fixed order', () => {
      const counts = orphanKindCounts(job({orphanKinds: {LINK_DATA: 2, ORGANIZATION: 7, UNKNOWN: 1}}));

      expect(counts.map(count => count.kind)).toEqual([
        OrphanKind.Organization,
        OrphanKind.Project,
        OrphanKind.TableData,
        OrphanKind.LinkData,
        OrphanKind.Notifications,
        OrphanKind.ScheduledActions,
        OrphanKind.FileAttachments,
      ]);
      expect(counts.map(count => count.count)).toEqual([7, 0, 0, 2, 0, 0, 0]);
      expect(orphanKindCounts(null).every(count => count.count === 0)).toBe(true);
    });

    it('should read the job until it stops running', fakeAsync(() => {
      const states = [AdminJobState.Running, AdminJobState.Running, AdminJobState.Finished, AdminJobState.Finished];
      let reads = 0;
      const seen: AdminJobState[] = [];
      let completed = false;

      pollAdminJob(() => of(job({state: states[reads++]})), new Subject(), 1000).subscribe({
        next: read => seen.push(read.state),
        complete: () => (completed = true),
      });

      expect(reads).toBe(0);
      tick(3500);

      expect(seen).toEqual([AdminJobState.Running, AdminJobState.Running, AdminJobState.Finished]);
      expect(completed).toBe(true);
      tick(5000);
      expect(reads).toBe(3);
    }));

    it('should keep reading after a failed read', fakeAsync(() => {
      let reads = 0;
      const seen: AdminJobState[] = [];

      pollAdminJob(
        () => (reads++ === 0 ? throwError(() => new Error('offline')) : of(job({state: AdminJobState.Failed}))),
        new Subject(),
        1000
      ).subscribe(read => seen.push(read.state));
      tick(2500);

      expect(seen).toEqual([AdminJobState.Failed]);
    }));

    it('should stop reading when the page is left', fakeAsync(() => {
      const stop$ = new Subject<void>();
      let reads = 0;

      pollAdminJob(
        () => {
          reads++;
          return of(job());
        },
        stop$,
        1000
      ).subscribe();
      tick(2500);
      stop$.next();
      tick(5000);

      expect(reads).toBe(2);
    }));
  });

  describe('migration', () => {
    function item(
      project: string,
      status: MigrationStatus,
      changes: number,
      left: number,
      other?: Partial<MigrationItem>
    ) {
      return {
        organizationId: 'o1',
        organization: 'ACME',
        projectId: project,
        project: project.toUpperCase(),
        status,
        replacements: Array.from({length: changes}, (_, i) => ({before: `old${i}`, after: `new${i}`})),
        legacyCallsLeft: Array.from({length: left}, (_, i) => `call${i}`),
        ...other,
      } as MigrationItem;
    }

    it('should group items by project with totals', () => {
      const projects = groupMigrationItems([
        item('p1', MigrationStatus.WouldMigrate, 2, 0),
        item('p1', MigrationStatus.WouldMigrate, 1, 1),
        item('p1', MigrationStatus.Invalid, 3, 2),
        item('p1', MigrationStatus.NotMigrated, 0, 4),
      ]);

      expect(projects.length).toBe(1);
      expect(projects[0].items.length).toBe(4);
      expect(projects[0].toMigrate).toBe(2);
      // changes of an invalid result are not written
      expect(projects[0].changes).toBe(3);
      expect(projects[0].legacyCallsLeft).toBe(7);
      expect(projects[0].problems).toBe(1);
    });

    it('should put projects with something to migrate first', () => {
      const projects = groupMigrationItems([
        item('a', MigrationStatus.NotMigrated, 0, 1),
        item('c', MigrationStatus.WouldMigrate, 1, 0),
        item('b', MigrationStatus.WouldMigrate, 1, 0),
        item('d', MigrationStatus.Migrated, 1, 0),
      ]);

      expect(projects.map(project => project.projectId)).toEqual(['b', 'c', 'a', 'd']);
    });

    it('should keep projects of the same code in different organizations apart', () => {
      const projects = groupMigrationItems([
        item('p1', MigrationStatus.WouldMigrate, 1, 0),
        item('p1', MigrationStatus.WouldMigrate, 1, 0, {organizationId: 'o2', organization: 'BETA'}),
      ]);

      expect(projects.map(project => project.organization)).toEqual(['ACME', 'BETA']);
    });

    it('should handle an empty report', () => {
      expect(groupMigrationItems([])).toEqual([]);
      expect(groupMigrationItems(null)).toEqual([]);
    });

    it('should replace only the migrated project in the report', () => {
      const items = [
        item('p1', MigrationStatus.WouldMigrate, 2, 0),
        item('p2', MigrationStatus.WouldMigrate, 1, 0),
        item('p1', MigrationStatus.WouldMigrate, 1, 0, {organizationId: 'o2'}),
      ];
      const merged = mergeMigratedProject(items, 'o1', 'p1', [item('p1', MigrationStatus.Migrated, 2, 0)]);

      expect(merged.length).toBe(3);
      expect(merged.filter(i => i.status === MigrationStatus.Migrated).length).toBe(1);
      expect(merged.find(i => i.projectId === 'p2').status).toBe(MigrationStatus.WouldMigrate);
      expect(merged.find(i => i.organizationId === 'o2').status).toBe(MigrationStatus.WouldMigrate);

      const projects = groupMigrationItems(merged);
      expect(projects.find(p => p.organizationId === 'o1' && p.projectId === 'p1').toMigrate).toBe(0);
    });

    it('should drop a project which has nothing left after the migration', () => {
      const merged = mergeMigratedProject([item('p1', MigrationStatus.WouldMigrate, 1, 0)], 'o1', 'p1', []);

      expect(merged).toEqual([]);
    });

    it('should name an item by its table or link type and its rule or attribute', () => {
      expect(migrationItemTitle(item('p', MigrationStatus.Migrated, 0, 0, {collection: 'Tasks', rule: 'Notify'}))).toBe(
        'Tasks / Notify'
      );
      expect(
        migrationItemTitle(item('p', MigrationStatus.Migrated, 0, 0, {linkType: 'Task Owner', attribute: 'Total'}))
      ).toBe('Task Owner / Total');
      expect(migrationItemTitle(item('p', MigrationStatus.Migrated, 0, 0, {collection: 'Tasks', ruleId: 'r1'}))).toBe(
        'Tasks / r1'
      );
      expect(migrationItemTitle(item('p', MigrationStatus.Migrated, 0, 0, {attributeId: 'a1'}))).toBe('a1');
    });
  });
});
