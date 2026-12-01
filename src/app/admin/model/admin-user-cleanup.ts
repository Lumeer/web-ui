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
import {AdminJob, cleanupMonths, isAdminJobRunning} from './admin-tools';

/**
 * Why a user without an organization is kept, see UserCleanupSelection in the engine.
 */
export enum UserProtectionReason {
  IncompleteData = 'INCOMPLETE_DATA',
  NoEmail = 'NO_EMAIL',
  Administrator = 'ADMINISTRATOR',
  WhitelistedEmail = 'WHITELISTED_EMAIL',
  WhitelistedDomain = 'WHITELISTED_DOMAIN',
  RecentLogin = 'RECENT_LOGIN',
  NewAccount = 'NEW_ACCOUNT',
  UnknownAge = 'UNKNOWN_AGE',
}

export interface UserCleanupCandidateDto {
  id: string;
  email: string;
  lastLogin?: number;
  createdAt?: number;
}

export interface UserCleanupCandidate {
  id: string;
  email: string;
  lastLogin?: Date;
  createdAt?: Date;
}

export interface UserCleanupPreviewDto {
  months: number;
  usersCount: number;
  membersCount: number;
  withoutOrganizationCount: number;
  protectedCount: number;
  protectedCounts: Record<string, number>;
  candidatesCount: number;
  candidates: UserCleanupCandidateDto[];
}

/**
 * What the user cleanup would delete right now. The job does not take the list from here, it selects the users again.
 */
export interface UserCleanupPreview {
  // the months really used, the engine raises a shorter period to its minimum
  months: number;
  usersCount: number;
  membersCount: number;
  withoutOrganizationCount: number;
  protectedCount: number;
  protectedCounts: Record<string, number>;
  candidatesCount: number;
  candidates: UserCleanupCandidate[];
}

export interface ProtectionReasonCount {
  reason: UserProtectionReason;
  count: number;
}

/** The table shows only the first candidates, the export has them all. */
export const USER_CLEANUP_CANDIDATES_SHOWN = 200;

export enum LeftoverIdentityState {
  Failed = 'FAILED',
  NotAttempted = 'NOT_ATTEMPTED',
  // only while the job runs, it may be working on the identity
  Pending = 'PENDING',
}

export interface LeftoverIdentityDto {
  authId: string;
  userId?: string;
  email?: string;
  state: LeftoverIdentityState;
  error?: string;
  createdAt?: number;
  updatedAt?: number;
  inUse?: boolean;
}

/**
 * An Auth0 identity of a deleted user which is still in Auth0 and has to be removed by hand.
 */
export interface LeftoverIdentity {
  authId: string;
  userId?: string;
  email?: string;
  state: LeftoverIdentityState;
  error?: string;
  createdAt?: Date;
  updatedAt?: Date;
  // a user holds the identity or the email again, it must stay in Auth0
  inUse: boolean;
}

export function convertUserCleanupPreviewDtoToModel(dto: UserCleanupPreviewDto): UserCleanupPreview {
  return {
    months: dto.months,
    usersCount: dto.usersCount || 0,
    membersCount: dto.membersCount || 0,
    withoutOrganizationCount: dto.withoutOrganizationCount || 0,
    protectedCount: dto.protectedCount || 0,
    protectedCounts: {...(dto.protectedCounts || {})},
    candidatesCount: dto.candidatesCount || 0,
    candidates: (dto.candidates || []).map(candidate => ({
      id: candidate.id,
      email: candidate.email,
      lastLogin: toDate(candidate.lastLogin),
      createdAt: toDate(candidate.createdAt),
    })),
  };
}

export function convertLeftoverIdentityDtoToModel(dto: LeftoverIdentityDto): LeftoverIdentity {
  return {
    authId: dto.authId,
    userId: dto.userId || undefined,
    email: dto.email || undefined,
    state: dto.state,
    error: dto.error || undefined,
    createdAt: toDate(dto.createdAt),
    updatedAt: toDate(dto.updatedAt),
    inUse: !!dto.inUse,
  };
}

function toDate(millis: number): Date {
  return millis ? new Date(millis) : undefined;
}

// all reasons in a fixed order, also those which protect nobody
export function protectionReasonCounts(preview: UserCleanupPreview): ProtectionReasonCount[] {
  return Object.values(UserProtectionReason).map(reason => ({reason, count: preview?.protectedCounts?.[reason] || 0}));
}

// the job may be started only from a preview of the months that are entered now
export function isPreviewCurrent(preview: UserCleanupPreview, months: any): boolean {
  return !!preview && preview.months === cleanupMonths(months);
}

// a late response must not replace the months which were entered in the meantime
export function isPreviewRequestCurrent(requestedMonths: number, months: any): boolean {
  return months !== null && months !== undefined && cleanupMonths(months) === requestedMonths;
}

export interface UserCleanupStartCheck {
  // the checkbox
  confirmed: boolean;
  // the preview shown now
  preview: UserCleanupPreview;
  // the preview the administrator was asked about
  confirmedPreview: UserCleanupPreview;
  // the months entered now
  months: any;
  job: AdminJob;
}

// the confirmation stays open, so the same holds when it is opened and when it is answered
export function canStartUserCleanup(check: UserCleanupStartCheck): boolean {
  return (
    !!check.confirmed &&
    !!check.preview &&
    check.preview === check.confirmedPreview &&
    isPreviewCurrent(check.preview, check.months) &&
    !isAdminJobRunning(check.job)
  );
}

// what "remove all" takes off the list: the entries which were shown, nothing that appeared later
export function leftoverAuthIds(leftovers: LeftoverIdentity[]): string[] {
  return [...new Set((leftovers || []).map(leftover => leftover.authId).filter(authId => !!authId))];
}

// identities to remove from Auth0 by hand: not those somebody uses again and not those the running job may work on
export function exportableLeftovers(leftovers: LeftoverIdentity[]): LeftoverIdentity[] {
  return (leftovers || []).filter(leftover => !leftover.inUse && leftover.state !== LeftoverIdentityState.Pending);
}

export function leftoversClipboardText(leftovers: LeftoverIdentity[]): string {
  return exportableLeftovers(leftovers)
    .map(leftover => leftover.authId)
    .join('\n');
}

export function candidatesCsv(candidates: UserCleanupCandidate[]): string {
  return buildCsv(
    ['id', 'email', 'lastLogin', 'createdAt'],
    (candidates || []).map(candidate => [candidate.id, candidate.email, candidate.lastLogin, candidate.createdAt])
  );
}

export function leftoversCsv(leftovers: LeftoverIdentity[]): string {
  return buildCsv(
    ['authId', 'email', 'userId', 'state', 'error', 'createdAt', 'updatedAt'],
    exportableLeftovers(leftovers).map(leftover => [
      leftover.authId,
      leftover.email,
      leftover.userId,
      leftover.state,
      leftover.error,
      leftover.createdAt,
      leftover.updatedAt,
    ])
  );
}

const CSV_LINE_END = '\r\n';
// a spreadsheet runs a cell which starts like this as a formula, also after white space
const CSV_FORMULA_START = /^\s*[=+\-@]/;

function buildCsv(header: string[], rows: any[][]): string {
  return [header, ...rows].map(row => row.map(value => csvCell(value)).join(',') + CSV_LINE_END).join('');
}

// every value is quoted, dates are written in ISO 8601
export function csvCell(value: any): string {
  const text = csvText(value);
  const safe = CSV_FORMULA_START.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

function csvText(value: any): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? '' : value.toISOString();
  }
  return String(value);
}

const ERROR_MESSAGE_MAX_LENGTH = 500;

// the engine explains a refused request in the plain text body of the response 400,
// a page of a proxy or a text too long for a notification is not such an explanation
export function adminErrorMessage(error: any, fallback: string): string {
  const message = error?.status === 400 && typeof error.error === 'string' ? error.error.trim() : '';
  const usable = !!message && !message.startsWith('<') && message.length <= ERROR_MESSAGE_MAX_LENGTH;
  return usable ? message : fallback;
}
