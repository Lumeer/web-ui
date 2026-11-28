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
import {Router} from '@angular/router';

import {BehaviorSubject, Subject, Subscription, of} from 'rxjs';
import {catchError, debounceTime, distinctUntilChanged, switchMap, tap} from 'rxjs/operators';

import {ServiceLevelType} from '../../core/dto/service-level-type';
import {NotificationService} from '../../core/notifications/notification.service';
import {AdminOrganization} from '../model/admin';
import {AdminApiService} from '../service/admin-api.service';

export const ADMIN_ORGANIZATIONS_PAGE_SIZE = 50;

@Component({
  selector: 'admin-organizations',
  templateUrl: './admin-organizations.component.html',
  styleUrls: ['./admin-organizations.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminOrganizationsComponent implements OnInit, OnDestroy {
  public readonly serviceLevel = ServiceLevelType;
  public readonly now = new Date();

  public organizations$ = new BehaviorSubject<AdminOrganization[]>([]);
  public totalCount$ = new BehaviorSubject<number>(null);
  public loading$ = new BehaviorSubject<boolean>(true);

  public search = '';

  private search$ = new Subject<string>();
  private page = 0;
  private subscriptions = new Subscription();

  constructor(
    private api: AdminApiService,
    private router: Router,
    private notificationService: NotificationService
  ) {}

  public ngOnInit() {
    this.subscriptions.add(
      this.search$
        .pipe(
          debounceTime(300),
          distinctUntilChanged(),
          tap(() => this.loading$.next(true)),
          switchMap(search => this.loadPage(search, 0))
        )
        .subscribe(page => {
          this.page = 0;
          this.organizations$.next(page?.organizations || []);
          this.totalCount$.next(page?.totalCount ?? 0);
          this.loading$.next(false);
        })
    );

    this.subscriptions.add(
      this.loadPage('', 0).subscribe(page => {
        this.organizations$.next(page?.organizations || []);
        this.totalCount$.next(page?.totalCount ?? 0);
        this.loading$.next(false);
      })
    );
  }

  public onSearch(search: string) {
    this.search = search;
    this.search$.next((search || '').trim());
  }

  public onLoadMore() {
    const nextPage = this.page + 1;
    this.loading$.next(true);
    this.subscriptions.add(
      this.loadPage((this.search || '').trim(), nextPage).subscribe(page => {
        if (page) {
          this.page = nextPage;
          this.organizations$.next([...this.organizations$.getValue(), ...page.organizations]);
          this.totalCount$.next(page.totalCount);
        }
        this.loading$.next(false);
      })
    );
  }

  public onOrganization(organization: AdminOrganization) {
    this.router.navigate(['/admin', 'o', organization.id]);
  }

  public trackById(index: number, organization: AdminOrganization): string {
    return organization.id;
  }

  private loadPage(search: string, page: number) {
    return this.api.getOrganizations(search, page, ADMIN_ORGANIZATIONS_PAGE_SIZE).pipe(
      catchError(() => {
        this.notificationService.error($localize`:@@admin.organizations.fail:Could not load organizations`);
        return of(null);
      })
    );
  }

  public ngOnDestroy() {
    this.subscriptions.unsubscribe();
  }
}
