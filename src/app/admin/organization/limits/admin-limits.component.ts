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
import {ChangeDetectionStrategy, Component} from '@angular/core';

import {Observable, combineLatest} from 'rxjs';
import {map} from 'rxjs/operators';

import {ServiceLevelType} from '../../../core/dto/service-level-type';
import {ServiceLimits} from '../../../core/store/organizations/service-limits/service.limits';
import {License, LicenseParam} from '../../model/admin';
import {AdminOrganizationStore} from '../../service/admin-organization.store';
import {licenseIsActive} from '../licenses/license-form';

export interface AdminLimitRow {
  param: LicenseParam | string;
  value: number | boolean;
  overridden: boolean;
}

export function createLimitRows(limits: ServiceLimits, activeLicense?: License): AdminLimitRow[] {
  if (!limits) {
    return [];
  }
  const values: [LicenseParam | string, number | boolean][] = [
    ['users', limits.users],
    [LicenseParam.Projects, limits.projects],
    [LicenseParam.Files, limits.files],
    [LicenseParam.Documents, limits.documents],
    [LicenseParam.RulesPerCollection, limits.rulesPerCollection],
    [LicenseParam.FunctionsPerCollection, limits.functionsPerCollection],
    [LicenseParam.Groups, !!limits.groups],
    [LicenseParam.MaxCreatedRecords, limits.maxCreatedRecords],
    [LicenseParam.MaxViewReadRecords, limits.maxViewReadRecords],
    [LicenseParam.AutomationTimeout, limits.automationTimeout],
    [LicenseParam.FileSizeMb, limits.fileSizeMb],
    [LicenseParam.AuditDays, limits.auditDays],
  ];
  return values.map(([param, value]) => ({
    param,
    value,
    overridden: param !== 'users' && activeLicense?.params?.[param] !== undefined,
  }));
}

@Component({
  selector: 'admin-limits',
  templateUrl: './admin-limits.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminLimitsComponent {
  public readonly level = ServiceLevelType;

  public rows$: Observable<AdminLimitRow[]>;

  constructor(public store: AdminOrganizationStore) {
    this.rows$ = combineLatest([this.store.detail$, this.store.licenses$]).pipe(
      map(([detail, licenses]) =>
        createLimitRows(
          detail?.serviceLimits,
          licenses.find(license => licenseIsActive(license))
        )
      )
    );
  }

  public trackByParam(index: number, row: AdminLimitRow): string {
    return row.param;
  }
}
