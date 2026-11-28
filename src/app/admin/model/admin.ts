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
import {ServiceLevelType} from '../../core/dto/service-level-type';
import {Organization} from '../../core/store/organizations/organization';
import {ServiceLimits} from '../../core/store/organizations/service-limits/service.limits';

export interface AdminOrganization {
  id: string;
  code: string;
  name: string;
  icon: string;
  color: string;
  description?: string;
  creationDate?: Date;
  usersCount: number;
  projectsCount?: number;
  lastLogin?: Date;
  serviceLevel: ServiceLevelType;
  validUntil?: Date;
}

export interface AdminOrganizationsPage {
  organizations: AdminOrganization[];
  totalCount: number;
}

export interface AdminOrganizationDetail {
  organization: Organization;
  info: AdminOrganization;
  serviceLimits: ServiceLimits;
}

export enum LicenseState {
  Created = 'CREATED',
  PaymentMethodChosen = 'PAYMENT_METHOD_CHOSEN',
  Authorized = 'AUTHORIZED',
  Paid = 'PAID',
  Canceled = 'CANCELED',
  Timeouted = 'TIMEOUTED',
  Refunded = 'REFUNDED',
}

/**
 * Limits which a license can override. The keys are the names used by the engine.
 */
export enum LicenseParam {
  Projects = 'projects',
  Files = 'files',
  Documents = 'documents',
  RulesPerCollection = 'rulesPerCollection',
  FunctionsPerCollection = 'functionsPerCollection',
  Groups = 'groups',
  FileSizeMb = 'fileSizeMb',
  AuditDays = 'auditDays',
  MaxCreatedRecords = 'maxCreatedRecords',
  MaxViewReadRecords = 'maxViewReadRecords',
  AutomationTimeout = 'automationTimeout',
}

export const numericLicenseParams: LicenseParam[] = [
  LicenseParam.Projects,
  LicenseParam.Files,
  LicenseParam.Documents,
  LicenseParam.RulesPerCollection,
  LicenseParam.FunctionsPerCollection,
  LicenseParam.FileSizeMb,
  LicenseParam.AuditDays,
  LicenseParam.MaxCreatedRecords,
  LicenseParam.MaxViewReadRecords,
  LicenseParam.AutomationTimeout,
];

/**
 * Limits where a value below one means that there is no limit at all.
 */
export const unlimitedLicenseParams: LicenseParam[] = [
  LicenseParam.Projects,
  LicenseParam.Files,
  LicenseParam.Documents,
  LicenseParam.RulesPerCollection,
  LicenseParam.FunctionsPerCollection,
];

export type LicenseParams = Partial<Record<LicenseParam, number | boolean>>;

export interface License {
  id?: string;
  date?: Date;
  amount: number;
  paymentId?: string;
  start: Date;
  validUntil: Date;
  state: LicenseState;
  serviceLevel: ServiceLevelType;
  users: number;
  language?: string;
  currency: string;
  params: LicenseParams;
}

export interface LicenseDto {
  id?: string;
  date?: number;
  amount: number;
  paymentId?: string;
  start: number;
  validUntil: number;
  state: string;
  serviceLevel: string;
  users: number;
  language?: string;
  currency: string;
  gwUrl?: string;
  params?: Record<string, any>;
}

export interface AdminOrganizationDto {
  id: string;
  code: string;
  name: string;
  icon: string;
  color: string;
  description?: string;
  creationDate?: number;
  usersCount: number;
  projectsCount?: number;
  lastLogin?: number;
  serviceLevel: string;
  validUntil?: number;
}
