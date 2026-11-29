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
/**
 * An organization without a recent login, as listed by the cleanup of the engine.
 */
export interface InactiveOrganization {
  id: string;
  code: string;
  usersCount: number;
  projectsCount: number;
  projectsCodes: string[];
  lastLogin?: Date;
}

export interface InactiveOrganizationDto {
  organizationId: string;
  organizationCode: string;
  usersCount: number;
  projectsCount: number;
  projectsCodes?: string[];
  lastLogin?: string;
}

/** The engine never deletes organizations with a login in the last nine months. */
export const CLEANUP_MIN_MONTHS = 9;
export const CLEANUP_DEFAULT_MONTHS = 12;

export function convertInactiveOrganizationDtoToModel(dto: InactiveOrganizationDto): InactiveOrganization {
  const lastLogin = dto.lastLogin ? new Date(dto.lastLogin) : undefined;
  return {
    id: dto.organizationId,
    code: dto.organizationCode,
    usersCount: dto.usersCount || 0,
    projectsCount: dto.projectsCount || 0,
    projectsCodes: [...(dto.projectsCodes || [])].sort(),
    lastLogin: lastLogin && !isNaN(lastLogin.getTime()) ? lastLogin : undefined,
  };
}

export function cleanupMonths(value: any): number {
  const months = Math.floor(Number(value));
  return isNaN(months) ? CLEANUP_DEFAULT_MONTHS : Math.max(months, CLEANUP_MIN_MONTHS);
}

export enum MigrationStatus {
  WouldMigrate = 'WOULD_MIGRATE',
  Migrated = 'MIGRATED',
  Conflict = 'CONFLICT',
  Invalid = 'INVALID',
  NotMigrated = 'NOT_MIGRATED',
}

export interface MigrationReplacement {
  before: string;
  after: string;
}

/**
 * One rule or attribute function with legacy code, see AutomationCodeMigrationReport in the engine.
 */
export interface MigrationItem {
  organizationId: string;
  organization: string;
  projectId: string;
  project: string;
  collectionId?: string;
  collection?: string;
  linkTypeId?: string;
  linkType?: string;
  ruleId?: string;
  rule?: string;
  attributeId?: string;
  attribute?: string;
  status: MigrationStatus;
  replacements: MigrationReplacement[];
  legacyCallsLeft: string[];
  reason?: string;
}

export interface MigrationFailure {
  organizationId: string;
  organization: string;
  projectId?: string;
  project?: string;
  message: string;
}

export interface MigrationReport {
  dryRun: boolean;
  organizations: number;
  projects: number;
  items: MigrationItem[];
  errors: MigrationFailure[];
  projectsWithChanges: number;
  changes: number;
  legacyCallsLeft: number;
}

/**
 * Items of the report which belong to one project, with their totals.
 */
export interface MigrationProject {
  organizationId: string;
  organization: string;
  projectId: string;
  project: string;
  items: MigrationItem[];
  changes: number;
  legacyCallsLeft: number;
  toMigrate: number;
  problems: number;
}

const changedStatuses = [MigrationStatus.WouldMigrate, MigrationStatus.Migrated];
const problemStatuses = [MigrationStatus.Conflict, MigrationStatus.Invalid];

export function groupMigrationItems(items: MigrationItem[]): MigrationProject[] {
  const projects: Record<string, MigrationProject> = {};
  for (const item of items || []) {
    const key = `${item.organizationId}/${item.projectId}`;
    if (!projects[key]) {
      projects[key] = {
        organizationId: item.organizationId,
        organization: item.organization,
        projectId: item.projectId,
        project: item.project,
        items: [],
        changes: 0,
        legacyCallsLeft: 0,
        toMigrate: 0,
        problems: 0,
      };
    }
    const project = projects[key];
    project.items.push(item);
    project.legacyCallsLeft += item.legacyCallsLeft?.length || 0;
    if (changedStatuses.includes(item.status)) {
      project.changes += item.replacements?.length || 0;
    }
    if (item.status === MigrationStatus.WouldMigrate) {
      project.toMigrate++;
    }
    if (problemStatuses.includes(item.status)) {
      project.problems++;
    }
  }

  // projects with something to migrate first, then by name
  return Object.values(projects).sort(
    (a, b) =>
      Number(b.toMigrate > 0) - Number(a.toMigrate > 0) ||
      a.organization.localeCompare(b.organization) ||
      a.project.localeCompare(b.project)
  );
}

/**
 * Replaces the items of one project in a report of a dry run by the result of its migration.
 */
export function mergeMigratedProject(
  items: MigrationItem[],
  organizationId: string,
  projectId: string,
  migrated: MigrationItem[]
): MigrationItem[] {
  const others = (items || []).filter(item => item.organizationId !== organizationId || item.projectId !== projectId);
  return [...others, ...(migrated || [])];
}

export function migrationItemTitle(item: MigrationItem): string {
  const resource = item.collection || item.linkType || '';
  const name = item.rule || item.attribute || item.ruleId || item.attributeId || '';
  return resource ? `${resource} / ${name}` : name;
}
