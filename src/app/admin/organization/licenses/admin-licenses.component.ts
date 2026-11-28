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

import {NotificationService} from '../../../core/notifications/notification.service';
import {ModalService} from '../../../shared/modal/modal.service';
import {License, LicenseParam, LicenseState} from '../../model/admin';
import {AdminOrganizationStore} from '../../service/admin-organization.store';
import {licenseIsActive} from './license-form';
import {AdminLicenseModalComponent} from './modal/admin-license-modal.component';

@Component({
  selector: 'admin-licenses',
  templateUrl: './admin-licenses.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminLicensesComponent {
  public readonly state = LicenseState;
  public readonly now = new Date();

  constructor(
    public store: AdminOrganizationStore,
    private modalService: ModalService,
    private notificationService: NotificationService
  ) {}

  public onAdd() {
    this.showModal(null);
  }

  public onEdit(license: License) {
    this.showModal(license);
  }

  public onSetState(license: License, state: LicenseState) {
    this.store.saveLicense({...license, state}).subscribe({
      next: () => this.notificationService.success($localize`:@@admin.license.saved:License saved`),
      error: error => this.onError(error),
    });
  }

  public onDelete(license: License) {
    const message = $localize`:@@admin.license.delete.message:Do you want to permanently delete this license? The limits of the organization change immediately.`;
    const title = $localize`:@@admin.license.delete.title:Delete license?`;
    this.notificationService.confirmYesOrNo(message, title, 'danger', () =>
      this.store.deleteLicense(license).subscribe({
        next: () => this.notificationService.success($localize`:@@admin.license.deleted:License deleted`),
        error: error => this.onError(error),
      })
    );
  }

  public isActive(license: License): boolean {
    return licenseIsActive(license, this.now);
  }

  public paramsCount(license: License): number {
    return Object.keys(license.params || {}).length;
  }

  public paramsTitle(license: License): string {
    return Object.entries(license.params || {})
      .map(([param, value]) => `${param as LicenseParam}: ${value}`)
      .join('\n');
  }

  public trackById(index: number, license: License): string {
    return license.id;
  }

  private showModal(license: License) {
    const initialState = {
      license,
      save: (newLicense: License) => this.store.saveLicense(newLicense),
    };
    this.modalService.show(AdminLicenseModalComponent, {
      initialState,
      keyboard: true,
      backdrop: 'static',
      class: 'modal-lg',
    });
  }

  private onError(error: any) {
    const message = typeof error?.error === 'string' && error.error ? error.error : '';
    this.notificationService.error(message || $localize`:@@admin.license.save.fail:Could not save the license`);
  }
}
