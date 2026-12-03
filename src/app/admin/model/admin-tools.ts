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
import {EMPTY, Observable, timer} from 'rxjs';
import {catchError, switchMap, takeUntil, takeWhile} from 'rxjs/operators';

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

export enum AdminJobState {
  None = 'NONE',
  Running = 'RUNNING',
  Finished = 'FINISHED',
  Failed = 'FAILED',
  Interrupted = 'INTERRUPTED',
}

export enum AdminJobPhase {
  FindingOrganizations = 'FINDING_ORGANIZATIONS',
  DeletingOrganizations = 'DELETING_ORGANIZATIONS',
  FindingOrphans = 'FINDING_ORPHANS',
  RemovingOrphans = 'REMOVING_ORPHANS',
  RemovingMissingOrganizations = 'REMOVING_MISSING_ORGANIZATIONS',
  FindingUsers = 'FINDING_USERS',
  DeletingUsers = 'DELETING_USERS',
}

/** Name of the job that deletes users without an organization. */
export const ADMIN_JOB_USERS_CLEANUP = 'usersCleanup';

export enum OrphanKind {
  Organization = 'ORGANIZATION',
  Project = 'PROJECT',
  TableData = 'TABLE_DATA',
  LinkData = 'LINK_DATA',
  Notifications = 'NOTIFICATIONS',
  ScheduledActions = 'SCHEDULED_ACTIONS',
  FileAttachments = 'FILE_ATTACHMENTS',
}

export interface AdminJobDto {
  name: string;
  state: AdminJobState;
  phase?: AdminJobPhase;
  dryRun?: boolean;
  organizations?: number;
  organizationsDeleted?: number;
  orphans?: number;
  orphansRemoved?: number;
  failed?: number;
  orphanKinds?: Record<string, number>;
  usersUpdated?: number;
  userCandidates?: number;
  usersDeleted?: number;
  usersSkipped?: number;
  usersReturned?: number;
  identitiesRemoved?: number;
  identitiesFailed?: number;
  identitiesSkipped?: number;
  usersWithoutIdentity?: number;
  startedAt?: number;
  updatedAt?: number;
  finishedAt?: number;
  message?: string;
}

export interface AdminJob {
  name: string;
  state: AdminJobState;
  phase?: AdminJobPhase;
  dryRun: boolean;
  organizations: number;
  organizationsDeleted: number;
  orphans: number;
  orphansRemoved: number;
  failed: number;
  orphanKinds: Record<string, number>;
  // users changed by removing the organizations that no longer exist
  usersUpdated: number;
  // users found for deletion
  userCandidates: number;
  usersDeleted: number;
  // candidates that stopped being candidates before their turn
  usersSkipped: number;
  // deleted users who signed up again during the run, their identity was kept
  usersReturned: number;
  // identities removed from Auth0 or not there at all
  identitiesRemoved: number;
  identitiesFailed: number;
  // identities kept, because the removal from Auth0 is switched off
  identitiesSkipped: number;
  usersWithoutIdentity: number;
  startedAt?: Date;
  finishedAt?: Date;
  message?: string;
}

export interface OrphanKindCount {
  kind: OrphanKind;
  count: number;
}

export const ADMIN_JOB_POLL_MILLIS = 3000;

export function convertAdminJobDtoToModel(dto: AdminJobDto): AdminJob {
  return {
    name: dto.name,
    state: dto.state || AdminJobState.None,
    phase: dto.phase || undefined,
    dryRun: !!dto.dryRun,
    organizations: dto.organizations || 0,
    organizationsDeleted: dto.organizationsDeleted || 0,
    orphans: dto.orphans || 0,
    orphansRemoved: dto.orphansRemoved || 0,
    failed: dto.failed || 0,
    orphanKinds: {...(dto.orphanKinds || {})},
    usersUpdated: dto.usersUpdated || 0,
    userCandidates: dto.userCandidates || 0,
    usersDeleted: dto.usersDeleted || 0,
    usersSkipped: dto.usersSkipped || 0,
    usersReturned: dto.usersReturned || 0,
    identitiesRemoved: dto.identitiesRemoved || 0,
    identitiesFailed: dto.identitiesFailed || 0,
    identitiesSkipped: dto.identitiesSkipped || 0,
    usersWithoutIdentity: dto.usersWithoutIdentity || 0,
    startedAt: dto.startedAt ? new Date(dto.startedAt) : undefined,
    finishedAt: dto.finishedAt ? new Date(dto.finishedAt) : undefined,
    message: dto.message || undefined,
  };
}

export function isAdminJobRunning(job: AdminJob): boolean {
  return job?.state === AdminJobState.Running;
}

// percent done of the current phase, null while the job only searches and the total is not known
export function adminJobProgress(job: AdminJob): number {
  if (!isAdminJobRunning(job)) {
    return null;
  }
  if (job.phase === AdminJobPhase.DeletingOrganizations) {
    return percent(job.organizationsDeleted + job.failed, job.organizations);
  }
  if (job.phase === AdminJobPhase.RemovingOrphans) {
    return percent(job.orphansRemoved, job.orphans);
  }
  if (job.phase === AdminJobPhase.DeletingUsers) {
    return percent(job.usersDeleted + job.usersSkipped + job.failed, job.userCandidates);
  }
  return null;
}

function percent(done: number, total: number): number {
  return total > 0 ? Math.min(100, Math.floor((100 * done) / total)) : 100;
}

// reads the job again and again until it stops running, the last value is the result
export function pollAdminJob(
  read: () => Observable<AdminJob>,
  stop$: Observable<any>,
  period = ADMIN_JOB_POLL_MILLIS
): Observable<AdminJob> {
  return timer(period, period).pipe(
    // a failed read is skipped, the next one tries again
    switchMap(() => read().pipe(catchError(() => EMPTY))),
    takeWhile(job => isAdminJobRunning(job), true),
    takeUntil(stop$)
  );
}

// all kinds in a fixed order, also those the engine did not find
export function orphanKindCounts(job: AdminJob): OrphanKindCount[] {
  return Object.values(OrphanKind).map(kind => ({kind, count: job?.orphanKinds?.[kind] || 0}));
}
