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
import {Pipe, PipeTransform} from '@angular/core';

import {LicenseParam, unlimitedLicenseParams} from '../model/admin';

/**
 * Defaults of the Business plan, see ServiceLimits.BASIC_LIMITS in the engine.
 */
export const businessLimitDefaults: Record<LicenseParam, number | boolean> = {
  [LicenseParam.Projects]: 99,
  [LicenseParam.Files]: -1,
  [LicenseParam.Documents]: -1,
  [LicenseParam.RulesPerCollection]: -1,
  [LicenseParam.FunctionsPerCollection]: -1,
  [LicenseParam.Groups]: true,
  [LicenseParam.FileSizeMb]: 10,
  [LicenseParam.AuditDays]: 14,
  [LicenseParam.MaxCreatedRecords]: 250,
  [LicenseParam.MaxViewReadRecords]: 5000,
  [LicenseParam.AutomationTimeout]: 5000,
};

export function limitName(param: LicenseParam | string): string {
  switch (param) {
    case 'users':
      return $localize`:@@admin.limits.users:Users`;
    case LicenseParam.Projects:
      return $localize`:@@admin.limits.projects:Projects`;
    case LicenseParam.Files:
      return $localize`:@@admin.limits.files:Tables in a project`;
    case LicenseParam.Documents:
      return $localize`:@@admin.limits.documents:Records in a project`;
    case LicenseParam.RulesPerCollection:
      return $localize`:@@admin.limits.rulesPerCollection:Automations in a table`;
    case LicenseParam.FunctionsPerCollection:
      return $localize`:@@admin.limits.functionsPerCollection:Functions in a table`;
    case LicenseParam.Groups:
      return $localize`:@@admin.limits.groups:Teams`;
    case LicenseParam.FileSizeMb:
      return $localize`:@@admin.limits.fileSizeMb:Attachment size in automations (MB)`;
    case LicenseParam.AuditDays:
      return $localize`:@@admin.limits.auditDays:Activity history (days)`;
    case LicenseParam.MaxCreatedRecords:
      return $localize`:@@admin.limits.maxCreatedRecords:Records created or deleted by one automation run`;
    case LicenseParam.MaxViewReadRecords:
      return $localize`:@@admin.limits.maxViewReadRecords:Records read from a view by an automation`;
    case LicenseParam.AutomationTimeout:
      return $localize`:@@admin.limits.automationTimeout:Automation timeout (ms)`;
    default:
      return String(param);
  }
}

export function limitValue(param: LicenseParam | string, value: number | boolean): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'boolean') {
    return value ? $localize`:@@admin.limits.allowed:Allowed` : $localize`:@@admin.limits.notAllowed:Not allowed`;
  }
  if (value < 1 && (param === 'users' || unlimitedLicenseParams.includes(param as LicenseParam))) {
    return $localize`:@@admin.limits.unlimited:Unlimited`;
  }
  return String(value);
}

@Pipe({
  name: 'adminLimitName',
  standalone: false,
})
export class AdminLimitNamePipe implements PipeTransform {
  public transform(param: LicenseParam | string): string {
    return limitName(param);
  }
}

@Pipe({
  name: 'adminLimitValue',
  standalone: false,
})
export class AdminLimitValuePipe implements PipeTransform {
  public transform(value: number | boolean, param: LicenseParam | string): string {
    return limitValue(param, value);
  }
}

@Pipe({
  name: 'adminLimitDefault',
  standalone: false,
})
export class AdminLimitDefaultPipe implements PipeTransform {
  public transform(param: LicenseParam): string {
    return limitValue(param, businessLimitDefaults[param]);
  }
}
