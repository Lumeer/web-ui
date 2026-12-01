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
import {HttpClient} from '@angular/common/http';
import {Injectable} from '@angular/core';

import {Observable} from 'rxjs';
import {map} from 'rxjs/operators';

import {ConfigurationService} from '../../configuration/configuration.service';
import {OrganizationDto} from '../../core/dto';
import {RoleDto} from '../../core/dto/role.dto';
import {ServiceLimitsDto} from '../../core/dto/service-limits.dto';
import {UserDto} from '../../core/dto/user.dto';
import {Organization} from '../../core/store/organizations/organization';
import {OrganizationConverter} from '../../core/store/organizations/organization.converter';
import {Role} from '../../core/store/permissions/permissions';
import {convertRoleModelToDto} from '../../core/store/permissions/permissions.converter';
import {User} from '../../core/store/users/user';
import {convertUserDtoToModel} from '../../core/store/users/user.converter';
import {
  AdminOrganizationDetail,
  AdminOrganizationDto,
  AdminOrganizationsPage,
  License,
  LicenseDto,
} from '../model/admin';
import {
  AdminJob,
  AdminJobDto,
  InactiveOrganization,
  InactiveOrganizationDto,
  MigrationReport,
  convertAdminJobDtoToModel,
  convertInactiveOrganizationDtoToModel,
} from '../model/admin-tools';
import {
  LeftoverIdentity,
  LeftoverIdentityDto,
  UserCleanupPreview,
  UserCleanupPreviewDto,
  convertLeftoverIdentityDtoToModel,
  convertUserCleanupPreviewDtoToModel,
} from '../model/admin-user-cleanup';
import {
  convertAdminOrganizationDetailDtoToModel,
  convertAdminOrganizationDtoToModel,
  convertLicenseDtoToModel,
  convertLicenseModelToDto,
} from '../model/admin.converter';

/**
 * Calls the administration REST API of the engine. Everything here returns 403 to users who are not system administrators.
 */
@Injectable()
export class AdminApiService {
  constructor(
    private httpClient: HttpClient,
    private configurationService: ConfigurationService
  ) {}

  public getOrganizations(search: string, page: number, pageSize: number): Observable<AdminOrganizationsPage> {
    const params = {search: search || '', page: String(page), pageSize: String(pageSize)};
    return this.httpClient
      .get<{organizations: AdminOrganizationDto[]; totalCount: number}>(`${this.apiPrefix()}/organizations`, {params})
      .pipe(
        map(dto => ({
          organizations: (dto.organizations || []).map(organization =>
            convertAdminOrganizationDtoToModel(organization)
          ),
          totalCount: dto.totalCount,
        }))
      );
  }

  public getOrganization(organizationId: string): Observable<AdminOrganizationDetail> {
    return this.httpClient
      .get<{
        organization: OrganizationDto;
        info: AdminOrganizationDto;
        serviceLimits: ServiceLimitsDto;
      }>(this.organizationPrefix(organizationId))
      .pipe(map(dto => convertAdminOrganizationDetailDtoToModel(dto)));
  }

  public getLicenses(organizationId: string): Observable<License[]> {
    return this.httpClient
      .get<LicenseDto[]>(`${this.organizationPrefix(organizationId)}/payments`)
      .pipe(map(dtos => dtos.map(dto => convertLicenseDtoToModel(dto))));
  }

  public createLicense(organizationId: string, license: License): Observable<License> {
    return this.httpClient
      .post<LicenseDto>(`${this.organizationPrefix(organizationId)}/payments`, convertLicenseModelToDto(license))
      .pipe(map(dto => convertLicenseDtoToModel(dto)));
  }

  public updateLicense(organizationId: string, license: License): Observable<License> {
    return this.httpClient
      .put<LicenseDto>(
        `${this.organizationPrefix(organizationId)}/payments/${license.id}`,
        convertLicenseModelToDto(license)
      )
      .pipe(map(dto => convertLicenseDtoToModel(dto)));
  }

  public deleteLicense(organizationId: string, licenseId: string): Observable<any> {
    return this.httpClient.delete(`${this.organizationPrefix(organizationId)}/payments/${licenseId}`, {
      responseType: 'text',
    });
  }

  public getUsers(organizationId: string): Observable<User[]> {
    return this.httpClient
      .get<UserDto[]>(`${this.organizationPrefix(organizationId)}/users`)
      .pipe(map(dtos => dtos.map(dto => convertUserDtoToModel(dto))));
  }

  public searchUsers(search: string): Observable<User[]> {
    return this.httpClient
      .get<UserDto[]>(`${this.apiPrefix()}/users`, {params: {search}})
      .pipe(map(dtos => dtos.map(dto => convertUserDtoToModel(dto))));
  }

  public addUser(organizationId: string, userId: string): Observable<User> {
    return this.httpClient
      .post<UserDto>(`${this.organizationPrefix(organizationId)}/users/${userId}`, {})
      .pipe(map(dto => convertUserDtoToModel(dto)));
  }

  public removeUser(organizationId: string, userId: string): Observable<any> {
    return this.httpClient.delete(`${this.organizationPrefix(organizationId)}/users/${userId}`, {responseType: 'text'});
  }

  public setUserRoles(organizationId: string, userId: string, roles: Role[]): Observable<Organization> {
    const dtos: RoleDto[] = (roles || []).map(role => convertRoleModelToDto(role));
    return this.httpClient
      .put<OrganizationDto>(`${this.organizationPrefix(organizationId)}/users/${userId}/roles`, dtos)
      .pipe(map(dto => OrganizationConverter.fromDto(dto)));
  }

  /* cleanup of organizations without a recent login */

  public getInactiveOrganizations(months: number): Observable<InactiveOrganization[]> {
    return this.httpClient
      .get<InactiveOrganizationDto[]>(`${this.restPrefix()}/userLogins/delete`, {
        params: {monthsOld: String(months), descending: 'false'},
      })
      .pipe(map(dtos => (dtos || []).map(dto => convertInactiveOrganizationDtoToModel(dto))));
  }

  // the deletion runs in the engine in background, its progress is read with getOrganizationsCleanup
  public startOrganizationsCleanup(months: number): Observable<AdminJob> {
    return this.httpClient
      .post<AdminJobDto>(`${this.apiPrefix()}/cleanup/organizations`, {}, {params: {monthsOld: String(months)}})
      .pipe(map(dto => convertAdminJobDtoToModel(dto)));
  }

  public getOrganizationsCleanup(): Observable<AdminJob> {
    return this.httpClient
      .get<AdminJobDto>(`${this.apiPrefix()}/cleanup/organizations`)
      .pipe(map(dto => convertAdminJobDtoToModel(dto)));
  }

  /* data left behind by deleted organizations, projects, tables and link types */

  public startOrphans(remove: boolean): Observable<AdminJob> {
    return this.httpClient
      .post<AdminJobDto>(`${this.apiPrefix()}/cleanup/orphans`, {}, {params: {remove: String(remove)}})
      .pipe(map(dto => convertAdminJobDtoToModel(dto)));
  }

  public getOrphans(): Observable<AdminJob> {
    return this.httpClient
      .get<AdminJobDto>(`${this.apiPrefix()}/cleanup/orphans`)
      .pipe(map(dto => convertAdminJobDtoToModel(dto)));
  }

  /* users without an organization and their Auth0 identities */

  // changes nothing, the engine answers 400 with a message when the data cannot be trusted
  public getUsersCleanupPreview(months: number): Observable<UserCleanupPreview> {
    return this.httpClient
      .get<UserCleanupPreviewDto>(`${this.apiPrefix()}/cleanup/users/preview`, {params: {monthsOld: String(months)}})
      .pipe(map(dto => convertUserCleanupPreviewDtoToModel(dto)));
  }

  // the engine answers 400 with a message when Auth0 is not ready or another job is running
  public startUsersCleanup(months: number): Observable<AdminJob> {
    return this.httpClient
      .post<AdminJobDto>(`${this.apiPrefix()}/cleanup/users`, {}, {params: {monthsOld: String(months)}})
      .pipe(map(dto => convertAdminJobDtoToModel(dto)));
  }

  public getUsersCleanup(): Observable<AdminJob> {
    return this.httpClient
      .get<AdminJobDto>(`${this.apiPrefix()}/cleanup/users`)
      .pipe(map(dto => convertAdminJobDtoToModel(dto)));
  }

  // Auth0 identities of deleted users which were not removed from Auth0, the oldest first
  public getLeftoverIdentities(): Observable<LeftoverIdentity[]> {
    return this.httpClient
      .get<LeftoverIdentityDto[]>(`${this.apiPrefix()}/cleanup/users/identities`)
      .pipe(map(dtos => (dtos || []).map(dto => convertLeftoverIdentityDtoToModel(dto))));
  }

  // removes only the entry of the list, nothing in Auth0
  public removeLeftoverIdentity(authId: string): Observable<any> {
    return this.httpClient.delete(`${this.apiPrefix()}/cleanup/users/identities`, {
      params: {authId},
      responseType: 'text',
    });
  }

  public deleteOrganization(organizationId: string): Observable<any> {
    return this.httpClient.delete(`${this.restPrefix()}/organizations/${organizationId}`, {responseType: 'text'});
  }

  /* migration of stored automation code */

  public migrationDryRun(organizationId?: string, projectId?: string): Observable<MigrationReport> {
    const params: Record<string, string> = {};
    if (organizationId) {
      params.organizationId = organizationId;
    }
    if (organizationId && projectId) {
      params.projectId = projectId;
    }
    return this.httpClient.get<MigrationReport>(`${this.restPrefix()}/automation-code-migration`, {params});
  }

  public migrateProject(organizationId: string, projectId: string): Observable<MigrationReport> {
    return this.httpClient.post<MigrationReport>(
      `${this.restPrefix()}/automation-code-migration/organizations/${organizationId}/projects/${projectId}`,
      {}
    );
  }

  private organizationPrefix(organizationId: string): string {
    return `${this.apiPrefix()}/organizations/${organizationId}`;
  }

  private apiPrefix(): string {
    return `${this.restPrefix()}/admin`;
  }

  private restPrefix(): string {
    return `${this.configurationService.getConfiguration().apiUrl}/rest`;
  }
}
