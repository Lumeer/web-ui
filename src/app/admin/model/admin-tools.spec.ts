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
import {
  MigrationItem,
  MigrationStatus,
  cleanupMonths,
  convertInactiveOrganizationDtoToModel,
  groupMigrationItems,
  mergeMigratedProject,
  migrationItemTitle,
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
