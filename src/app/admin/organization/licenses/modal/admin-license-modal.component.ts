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
import {ChangeDetectionStrategy, Component, HostListener, OnInit} from '@angular/core';

import {BsModalRef} from 'ngx-bootstrap/modal';
import {BehaviorSubject, Observable} from 'rxjs';

import {ServiceLevelType} from '../../../../core/dto/service-level-type';
import {NotificationService} from '../../../../core/notifications/notification.service';
import {KeyCode, keyboardEventCode} from '../../../../shared/key-code';
import {DialogType} from '../../../../shared/modal/dialog-type';
import {License, LicenseParam, LicenseState, numericLicenseParams} from '../../../model/admin';
import {
  LICENSE_CURRENCIES,
  LicenseFormError,
  LicenseFormValue,
  formValueToLicense,
  licenseToFormValue,
  validateLicenseForm,
} from '../license-form';

@Component({
  selector: 'admin-license-modal',
  templateUrl: './admin-license-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminLicenseModalComponent implements OnInit {
  // set through the initial state of the modal
  public license: License;
  public save: (license: License) => Observable<License>;

  public readonly dialogType = DialogType;
  public readonly levels = [ServiceLevelType.BASIC, ServiceLevelType.CORPORATE];
  public readonly level = ServiceLevelType;
  public readonly states = [LicenseState.Paid, LicenseState.Created, LicenseState.Canceled];
  public readonly state = LicenseState;
  public readonly currencies = LICENSE_CURRENCIES;
  public readonly params = numericLicenseParams;
  public readonly param = LicenseParam;
  public readonly error = LicenseFormError;

  public value: LicenseFormValue;
  public errors: LicenseFormError[] = [];
  public performingAction$ = new BehaviorSubject(false);

  constructor(
    private bsRef: BsModalRef,
    private notificationService: NotificationService
  ) {}

  public ngOnInit() {
    this.value = licenseToFormValue(this.license);
    this.validate();
  }

  public validate() {
    this.errors = validateLicenseForm(this.value);
  }

  public onSubmit() {
    this.validate();
    if (this.errors.length || !this.save) {
      return;
    }

    this.performingAction$.next(true);
    this.save(formValueToLicense(this.value, this.license)).subscribe({
      next: () => {
        this.notificationService.success($localize`:@@admin.license.saved:License saved`);
        this.hideDialog();
      },
      error: error => {
        this.performingAction$.next(false);
        const message = typeof error?.error === 'string' && error.error ? error.error : '';
        this.notificationService.error(message || $localize`:@@admin.license.save.fail:Could not save the license`);
      },
    });
  }

  public hideDialog() {
    this.bsRef.hide();
  }

  public trackByValue(index: number, value: string): string {
    return value;
  }

  @HostListener('document:keydown', ['$event'])
  public onKeyDown(event: KeyboardEvent) {
    if (keyboardEventCode(event) === KeyCode.Escape && !this.performingAction$.getValue()) {
      this.hideDialog();
    }
  }
}
