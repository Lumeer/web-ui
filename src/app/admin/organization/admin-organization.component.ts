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
import {ChangeDetectionStrategy, Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';

import {Subscription} from 'rxjs';
import {distinctUntilChanged, map} from 'rxjs/operators';

import {AllowedPermissions} from '../../core/model/allowed-permissions';
import {ResourceType} from '../../core/model/resource-type';
import {AdminOrganizationStore} from '../service/admin-organization.store';

@Component({
  selector: 'admin-organization',
  templateUrl: './admin-organization.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AdminOrganizationStore],
  standalone: false,
})
export class AdminOrganizationComponent implements OnInit, OnDestroy {
  public readonly organizationType = ResourceType.Organization;
  // the header is read only, organizations are edited by their managers
  public readonly permissions: AllowedPermissions = {roles: {} as any, rolesWithView: {} as any};
  public readonly now = new Date();

  private subscriptions = new Subscription();

  constructor(
    public store: AdminOrganizationStore,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  public ngOnInit() {
    this.subscriptions.add(
      this.route.paramMap
        .pipe(
          map(params => params.get('organizationId')),
          distinctUntilChanged()
        )
        .subscribe(organizationId => this.store.load(organizationId))
    );
  }

  public goBack() {
    this.router.navigate(['/admin']);
  }

  public ngOnDestroy() {
    this.subscriptions.unsubscribe();
  }
}
