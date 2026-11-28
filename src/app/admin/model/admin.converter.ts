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
import {OrganizationDto} from '../../core/dto';
import {ServiceLevelType, serviceLevelMap} from '../../core/dto/service-level-type';
import {ServiceLimitsDto} from '../../core/dto/service-limits.dto';
import {OrganizationConverter} from '../../core/store/organizations/organization.converter';
import {convertServiceLimitsDtoToModel} from '../../core/store/organizations/service-limits/service-limits.converter';
import {
  AdminOrganization,
  AdminOrganizationDetail,
  AdminOrganizationDto,
  License,
  LicenseDto,
  LicenseParam,
  LicenseParams,
  LicenseState,
  numericLicenseParams,
} from './admin';

export function convertAdminOrganizationDtoToModel(dto: AdminOrganizationDto): AdminOrganization {
  return {
    id: dto.id,
    code: dto.code,
    name: dto.name,
    icon: dto.icon,
    color: dto.color,
    description: dto.description,
    creationDate: toDate(dto.creationDate),
    usersCount: dto.usersCount,
    projectsCount: dto.projectsCount,
    lastLogin: toDate(dto.lastLogin),
    serviceLevel: serviceLevelMap[dto.serviceLevel] || ServiceLevelType.FREE,
    validUntil: toDate(dto.validUntil),
  };
}

export function convertAdminOrganizationDetailDtoToModel(dto: {
  organization: OrganizationDto;
  info: AdminOrganizationDto;
  serviceLimits: ServiceLimitsDto;
}): AdminOrganizationDetail {
  return {
    organization: OrganizationConverter.fromDto(dto.organization),
    info: convertAdminOrganizationDtoToModel(dto.info),
    serviceLimits: convertServiceLimitsDtoToModel(dto.organization.id, dto.serviceLimits),
  };
}

export function convertLicenseDtoToModel(dto: LicenseDto): License {
  return {
    id: dto.id,
    date: toDate(dto.date),
    amount: dto.amount,
    paymentId: dto.paymentId,
    start: toDate(dto.start),
    validUntil: toDate(dto.validUntil),
    state: dto.state as LicenseState,
    serviceLevel: serviceLevelMap[dto.serviceLevel] || ServiceLevelType.FREE,
    users: dto.users,
    language: dto.language,
    currency: dto.currency,
    params: convertLicenseParams(dto.params),
  };
}

export function convertLicenseModelToDto(license: License): LicenseDto {
  return {
    id: license.id,
    date: license.date?.getTime(),
    amount: license.amount,
    paymentId: license.paymentId,
    start: license.start.getTime(),
    validUntil: license.validUntil.getTime(),
    state: license.state,
    serviceLevel: license.serviceLevel,
    users: license.users,
    language: license.language,
    currency: license.currency,
    params: {...license.params},
  };
}

function convertLicenseParams(params: Record<string, any>): LicenseParams {
  const result: LicenseParams = {};
  for (const param of numericLicenseParams) {
    const value = Number(params?.[param]);
    if (params?.[param] !== null && params?.[param] !== undefined && params?.[param] !== '' && !isNaN(value)) {
      result[param] = value;
    }
  }
  const groups = params?.[LicenseParam.Groups];
  if (groups !== null && groups !== undefined) {
    result[LicenseParam.Groups] = groups === true || groups === 'true';
  }
  return result;
}

function toDate(value: number): Date {
  return value || value === 0 ? new Date(value) : undefined;
}
