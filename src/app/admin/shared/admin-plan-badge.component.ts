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
import {ChangeDetectionStrategy, Component, Input} from '@angular/core';

import {ServiceLevelType} from '../../core/dto/service-level-type';

@Component({
  selector: 'admin-plan-badge',
  template: `
    <span
      *ngIf="serviceLevel === levels.CORPORATE"
      class="badge rounded-pill bg-primary p-2"
      i18n="@@admin.plan.corporate"
      >Corporate</span
    >
    <span
      *ngIf="serviceLevel === levels.BASIC"
      class="badge rounded-pill bg-success p-2"
      i18n="@@organizations.tab.detail.payments.business"
      >Business</span
    >
    <span
      *ngIf="serviceLevel !== levels.BASIC && serviceLevel !== levels.CORPORATE"
      class="badge rounded-pill bg-danger p-2"
      i18n="@@organizations.tab.detail.payments.trial"
      >Free</span
    >
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminPlanBadgeComponent {
  @Input()
  public serviceLevel: ServiceLevelType;

  public readonly levels = ServiceLevelType;
}
