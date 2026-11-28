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
import {ServiceLevelType} from '../../../core/dto/service-level-type';
import {
  License,
  LicenseParam,
  LicenseParams,
  LicenseState,
  numericLicenseParams,
  unlimitedLicenseParams,
} from '../../model/admin';

/**
 * Raw values of the license form. Dates are in the yyyy-MM-dd format of a date input,
 * limit overrides are texts where an empty text means "use the default of the plan".
 */
export interface LicenseFormValue {
  start: string;
  validUntil: string;
  serviceLevel: ServiceLevelType;
  state: LicenseState;
  users: number;
  amount: number;
  currency: string;
  params: Partial<Record<LicenseParam, string>>;
}

export enum LicenseFormError {
  Dates = 'dates',
  Users = 'users',
  Amount = 'amount',
  Params = 'params',
}

export const DEFAULT_LICENSE_USERS = 10;
export const DEFAULT_LICENSE_CURRENCY = 'EUR';
export const LICENSE_CURRENCIES = ['EUR', 'USD', 'CZK'];
export const UNLIMITED = -1;

export function dateToInputValue(date: Date): string {
  if (!date || isNaN(date.getTime())) {
    return '';
  }
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${month}-${day}`;
}

export function inputValueToDate(value: string, endOfDay?: boolean): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) {
    return null;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = endOfDay ? new Date(year, month - 1, day, 23, 59, 59, 999) : new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null; // e.g. February 30
  }
  return date;
}

export function licenseToFormValue(license?: License, now: Date = new Date()): LicenseFormValue {
  if (!license) {
    const nextYear = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
    return {
      start: dateToInputValue(now),
      validUntil: dateToInputValue(nextYear),
      serviceLevel: ServiceLevelType.BASIC,
      state: LicenseState.Paid,
      users: DEFAULT_LICENSE_USERS,
      amount: 0,
      currency: DEFAULT_LICENSE_CURRENCY,
      params: {},
    };
  }

  const params: Partial<Record<LicenseParam, string>> = {};
  Object.entries(license.params || {}).forEach(([param, value]) => {
    if (value !== null && value !== undefined) {
      params[param] = String(value);
    }
  });

  return {
    start: dateToInputValue(license.start),
    validUntil: dateToInputValue(license.validUntil),
    serviceLevel: license.serviceLevel,
    state: license.state,
    users: license.users,
    amount: license.amount,
    currency: license.currency || DEFAULT_LICENSE_CURRENCY,
    params,
  };
}

export function validateLicenseForm(value: LicenseFormValue): LicenseFormError[] {
  const errors: LicenseFormError[] = [];

  const start = inputValueToDate(value?.start);
  const validUntil = inputValueToDate(value?.validUntil, true);
  if (!start || !validUntil || start.getTime() >= validUntil.getTime()) {
    errors.push(LicenseFormError.Dates);
  }
  if (!Number.isInteger(Number(value?.users)) || Number(value?.users) < 1) {
    errors.push(LicenseFormError.Users);
  }
  if (isNaN(Number(value?.amount)) || Number(value?.amount) < 0) {
    errors.push(LicenseFormError.Amount);
  }
  if (numericLicenseParams.some(param => !isValidLimit(param, value?.params?.[param]))) {
    errors.push(LicenseFormError.Params);
  }

  return errors;
}

/**
 * A limit is either left empty, or it is a positive whole number. Limits which can be switched off also accept -1 for unlimited.
 */
export function isValidLimit(param: LicenseParam, text: string | number): boolean {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) {
    return true;
  }
  if (trimmed === String(UNLIMITED)) {
    return unlimitedLicenseParams.includes(param);
  }
  return /^[1-9]\d*$/.test(trimmed);
}

export function formValueToLicense(value: LicenseFormValue, original?: License): License {
  const params: LicenseParams = {};
  numericLicenseParams.forEach(param => {
    const text = String(value.params?.[param] ?? '').trim();
    if (text) {
      params[param] = Number(text);
    }
  });
  const groups = String(value.params?.[LicenseParam.Groups] ?? '').trim();
  if (groups) {
    params[LicenseParam.Groups] = groups === 'true';
  }

  return {
    ...original,
    // keeps the exact time of an existing license when its day has not been changed
    start: keepOriginalDate(original?.start, value.start) || inputValueToDate(value.start),
    validUntil: keepOriginalDate(original?.validUntil, value.validUntil) || inputValueToDate(value.validUntil, true),
    serviceLevel: value.serviceLevel,
    state: value.state,
    users: Number(value.users),
    amount: Number(value.amount) || 0,
    currency: value.currency || DEFAULT_LICENSE_CURRENCY,
    params,
  };
}

function keepOriginalDate(original: Date, value: string): Date {
  return original && dateToInputValue(original) === value ? original : null;
}

export function licenseIsActive(license: License, now: Date = new Date()): boolean {
  return (
    license?.state === LicenseState.Paid &&
    license.start?.getTime() <= now.getTime() &&
    license.validUntil?.getTime() >= now.getTime()
  );
}
