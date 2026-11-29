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
import {License, LicenseParam, LicenseState} from '../../model/admin';
import {convertLicenseDtoToModel, convertLicenseModelToDto} from '../../model/admin.converter';
import {createLimitRows} from '../limits/admin-limits.component';
import {
  LicenseFormError,
  LicenseFormValue,
  dateToInputValue,
  formValueToLicense,
  inputValueToDate,
  isValidLimit,
  licenseIsActive,
  licenseToFormValue,
  validateLicenseForm,
} from './license-form';

describe('license form', () => {
  const now = new Date(2026, 10, 28, 15, 30);

  function validValue(): LicenseFormValue {
    return licenseToFormValue(null, now);
  }

  describe('dates', () => {
    it('should convert dates to input values in local time', () => {
      expect(dateToInputValue(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
      expect(dateToInputValue(new Date(2026, 11, 31))).toBe('2026-12-31');
      expect(dateToInputValue(null)).toBe('');
      expect(dateToInputValue(new Date(NaN))).toBe('');
    });

    it('should parse input values to the start or the end of the day', () => {
      expect(inputValueToDate('2026-03-01')).toEqual(new Date(2026, 2, 1));
      expect(inputValueToDate('2026-03-01', true)).toEqual(new Date(2026, 2, 1, 23, 59, 59, 999));
    });

    it('should refuse invalid input values', () => {
      expect(inputValueToDate('')).toBeNull();
      expect(inputValueToDate(null)).toBeNull();
      expect(inputValueToDate('2026-02-30')).toBeNull();
      expect(inputValueToDate('28.11.2026')).toBeNull();
    });
  });

  describe('defaults', () => {
    it('should offer a paid Business license for a year', () => {
      const value = validValue();

      expect(value.start).toBe('2026-11-28');
      expect(value.validUntil).toBe('2027-11-28');
      expect(value.serviceLevel).toBe(ServiceLevelType.BASIC);
      expect(value.state).toBe(LicenseState.Paid);
      expect(value.users).toBe(10);
      expect(value.params).toEqual({});
      expect(validateLicenseForm(value)).toEqual([]);
    });
  });

  describe('validation', () => {
    it('should require the start before the end', () => {
      expect(validateLicenseForm({...validValue(), start: '2027-11-29'})).toEqual([LicenseFormError.Dates]);
      expect(validateLicenseForm({...validValue(), validUntil: ''})).toEqual([LicenseFormError.Dates]);
      expect(validateLicenseForm({...validValue(), start: 'yesterday'})).toEqual([LicenseFormError.Dates]);
    });

    it('should accept a license for a single day', () => {
      expect(validateLicenseForm({...validValue(), start: '2026-11-28', validUntil: '2026-11-28'})).toEqual([]);
    });

    it('should require at least one whole user', () => {
      expect(validateLicenseForm({...validValue(), users: 0})).toEqual([LicenseFormError.Users]);
      expect(validateLicenseForm({...validValue(), users: -5})).toEqual([LicenseFormError.Users]);
      expect(validateLicenseForm({...validValue(), users: 2.5})).toEqual([LicenseFormError.Users]);
      expect(validateLicenseForm({...validValue(), users: null})).toEqual([LicenseFormError.Users]);
      expect(validateLicenseForm({...validValue(), users: 150})).toEqual([]);
    });

    it('should refuse a negative price', () => {
      expect(validateLicenseForm({...validValue(), amount: -1})).toEqual([LicenseFormError.Amount]);
      expect(validateLicenseForm({...validValue(), amount: 0})).toEqual([]);
    });

    it('should check the limits', () => {
      expect(validateLicenseForm({...validValue(), params: {[LicenseParam.MaxCreatedRecords]: '1000'}})).toEqual([]);
      expect(validateLicenseForm({...validValue(), params: {[LicenseParam.MaxCreatedRecords]: ''}})).toEqual([]);
      expect(validateLicenseForm({...validValue(), params: {[LicenseParam.MaxCreatedRecords]: '1.5'}})).toEqual([
        LicenseFormError.Params,
      ]);
      expect(validateLicenseForm({...validValue(), params: {[LicenseParam.AutomationTimeout]: 'long'}})).toEqual([
        LicenseFormError.Params,
      ]);
    });

    it('should report all problems at once', () => {
      const value = {...validValue(), start: '', users: 0, amount: -1, params: {[LicenseParam.Projects]: '-2'}};

      expect(validateLicenseForm(value)).toEqual([
        LicenseFormError.Dates,
        LicenseFormError.Users,
        LicenseFormError.Amount,
        LicenseFormError.Params,
      ]);
    });

    it('should allow unlimited only where the engine understands it', () => {
      expect(isValidLimit(LicenseParam.Projects, '-1')).toBe(true);
      expect(isValidLimit(LicenseParam.Documents, -1)).toBe(true);
      expect(isValidLimit(LicenseParam.MaxCreatedRecords, '-1')).toBe(false);
      expect(isValidLimit(LicenseParam.AutomationTimeout, '-1')).toBe(false);
      expect(isValidLimit(LicenseParam.MaxCreatedRecords, '0')).toBe(false);
      expect(isValidLimit(LicenseParam.Projects, '0')).toBe(false);
      expect(isValidLimit(LicenseParam.MaxCreatedRecords, 500)).toBe(true);
      expect(isValidLimit(LicenseParam.MaxCreatedRecords, null)).toBe(true);
      expect(isValidLimit(LicenseParam.MaxCreatedRecords, ' ')).toBe(true);
    });
  });

  describe('conversion', () => {
    it('should create a license covering whole days', () => {
      const license = formValueToLicense({
        ...validValue(),
        serviceLevel: ServiceLevelType.CORPORATE,
        users: 150,
        amount: 1200,
        currency: 'CZK',
        params: {
          [LicenseParam.MaxCreatedRecords]: '1000',
          [LicenseParam.Projects]: '-1',
          [LicenseParam.AutomationTimeout]: ' ',
          [LicenseParam.Groups]: 'false',
        },
      });

      expect(license.id).toBeUndefined();
      expect(license.start).toEqual(new Date(2026, 10, 28));
      expect(license.validUntil).toEqual(new Date(2027, 10, 28, 23, 59, 59, 999));
      expect(license.serviceLevel).toBe(ServiceLevelType.CORPORATE);
      expect(license.users).toBe(150);
      expect(license.amount).toBe(1200);
      expect(license.currency).toBe('CZK');
      expect(license.params).toEqual({
        [LicenseParam.MaxCreatedRecords]: 1000,
        [LicenseParam.Projects]: -1,
        [LicenseParam.Groups]: false,
      });
    });

    it('should keep identity and exact times of an edited license', () => {
      const original: License = {
        id: 'abc',
        paymentId: 'admin-1',
        date: new Date(2026, 5, 1, 10, 0),
        amount: 100,
        start: new Date(2026, 5, 1, 12, 30),
        validUntil: new Date(2027, 5, 1, 12, 30),
        state: LicenseState.Paid,
        serviceLevel: ServiceLevelType.BASIC,
        users: 5,
        currency: 'EUR',
        params: {[LicenseParam.AuditDays]: 30},
      };

      const value = licenseToFormValue(original);
      expect(value.params).toEqual({[LicenseParam.AuditDays]: '30'});

      const unchanged = formValueToLicense(value, original);
      expect(unchanged).toEqual(original);

      const changed = formValueToLicense({...value, validUntil: '2028-01-15', users: 7, params: {}}, original);
      expect(changed.id).toBe('abc');
      expect(changed.paymentId).toBe('admin-1');
      expect(changed.start).toEqual(original.start);
      expect(changed.validUntil).toEqual(new Date(2028, 0, 15, 23, 59, 59, 999));
      expect(changed.users).toBe(7);
      expect(changed.params).toEqual({});
    });

    it('should accept numbers typed into number inputs', () => {
      const license = formValueToLicense({...validValue(), params: {[LicenseParam.FileSizeMb]: 50 as any}});

      expect(license.params).toEqual({[LicenseParam.FileSizeMb]: 50});
    });

    it('should convert a license from and to the engine format', () => {
      const dto = {
        id: 'abc',
        date: 1000,
        amount: 10,
        paymentId: 'admin-1',
        start: 2000,
        validUntil: 3000,
        state: 'PAID',
        serviceLevel: 'CORPORATE',
        users: 120,
        language: 'en',
        currency: 'EUR',
        gwUrl: '',
        params: {maxCreatedRecords: 1000, groups: true, unknown: 5, auditDays: '30'},
      };

      const license = convertLicenseDtoToModel(dto);
      expect(license.serviceLevel).toBe(ServiceLevelType.CORPORATE);
      expect(license.start).toEqual(new Date(2000));
      expect(license.params).toEqual({
        [LicenseParam.MaxCreatedRecords]: 1000,
        [LicenseParam.AuditDays]: 30,
        [LicenseParam.Groups]: true,
      });

      const back = convertLicenseModelToDto(license);
      expect(back.start).toBe(2000);
      expect(back.validUntil).toBe(3000);
      expect(back.serviceLevel).toBe('CORPORATE');
      expect(back.params).toEqual({maxCreatedRecords: 1000, auditDays: 30, groups: true});
    });
  });

  describe('active license', () => {
    const license: License = {
      amount: 0,
      start: new Date(2026, 0, 1),
      validUntil: new Date(2026, 11, 31, 23, 59, 59, 999),
      state: LicenseState.Paid,
      serviceLevel: ServiceLevelType.BASIC,
      users: 5,
      currency: 'EUR',
      params: {[LicenseParam.MaxCreatedRecords]: 1000},
    };

    it('should be paid and within its dates', () => {
      expect(licenseIsActive(license, now)).toBe(true);
      expect(licenseIsActive(license, new Date(2027, 0, 1))).toBe(false);
      expect(licenseIsActive(license, new Date(2025, 11, 31))).toBe(false);
      expect(licenseIsActive({...license, state: LicenseState.Canceled}, now)).toBe(false);
      expect(licenseIsActive({...license, state: LicenseState.Created}, now)).toBe(false);
      expect(licenseIsActive(null, now)).toBe(false);
    });

    it('should mark limits set by the license', () => {
      const rows = createLimitRows(
        {
          organizationId: 'o',
          serviceLevel: ServiceLevelType.BASIC,
          users: 5,
          projects: 99,
          files: -1,
          documents: -1,
          groups: true,
          dbSizeMb: -1,
          fileSizeMb: 10,
          auditDays: 14,
          validUntil: license.validUntil,
          rulesPerCollection: -1,
          functionsPerCollection: -1,
          maxCreatedRecords: 1000,
          maxViewReadRecords: 5000,
          automationTimeout: 5000,
        },
        license
      );

      expect(rows.length).toBe(12);
      expect(rows.find(row => row.param === LicenseParam.MaxCreatedRecords)).toEqual({
        param: LicenseParam.MaxCreatedRecords,
        value: 1000,
        overridden: true,
      });
      expect(rows.filter(row => row.overridden).length).toBe(1);
      expect(rows.find(row => row.param === 'users').value).toBe(5);
      expect(createLimitRows(null)).toEqual([]);
    });
  });
});
