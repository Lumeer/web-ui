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

import {BehaviorSubject, Observable, combineLatest} from 'rxjs';
import {map} from 'rxjs/operators';

import {NotificationService} from '../../core/notifications/notification.service';
import {
  MigrationItem,
  MigrationProject,
  MigrationReport,
  MigrationStatus,
  groupMigrationItems,
  mergeMigratedProject,
  migrationItemTitle,
} from '../model/admin-tools';
import {AdminApiService} from '../service/admin-api.service';

function projectKey(project: {organizationId: string; projectId: string}): string {
  return `${project.organizationId}/${project.projectId}`;
}

@Component({
  selector: 'admin-migration',
  templateUrl: './admin-migration.component.html',
  styleUrls: ['./admin-migration.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AdminMigrationComponent {
  public readonly status = MigrationStatus;

  // null until the first dry run
  public report$ = new BehaviorSubject<MigrationReport>(null);
  public filter$ = new BehaviorSubject<string>('');
  public expanded$ = new BehaviorSubject<string[]>([]);
  public migrating$ = new BehaviorSubject<string[]>([]);
  public loading$ = new BehaviorSubject<boolean>(false);

  public projects$: Observable<MigrationProject[]>;

  constructor(
    private api: AdminApiService,
    private notificationService: NotificationService
  ) {
    this.projects$ = combineLatest([this.report$, this.filter$]).pipe(
      map(([report, filter]) => {
        const text = (filter || '').trim().toLowerCase();
        return groupMigrationItems(report?.items).filter(
          project =>
            !text || project.organization.toLowerCase().includes(text) || project.project.toLowerCase().includes(text)
        );
      })
    );
  }

  public onDryRun() {
    this.loading$.next(true);
    this.api.migrationDryRun().subscribe({
      next: report => {
        this.report$.next(report);
        this.expanded$.next([]);
        this.loading$.next(false);
      },
      error: () => {
        this.loading$.next(false);
        this.notificationService.error($localize`:@@admin.migration.dryRun.fail:The dry run failed`);
      },
    });
  }

  public onToggle(project: MigrationProject) {
    const key = projectKey(project);
    const expanded = this.expanded$.getValue();
    this.expanded$.next(expanded.includes(key) ? expanded.filter(other => other !== key) : [...expanded, key]);
  }

  public onMigrate(project: MigrationProject) {
    const message = $localize`:@@admin.migration.migrate.message:Do you want to rewrite the stored code of ${project.toMigrate}:count: automations and functions in project ${project.organization}:organization:/${project.project}:project:? Review the changes first, the rewrite cannot be undone from here.`;
    const title = $localize`:@@admin.migration.migrate.title:Migrate project?`;
    this.notificationService.confirmYesOrNo(message, title, 'warning', () => this.migrate(project));
  }

  private migrate(project: MigrationProject) {
    const key = projectKey(project);
    this.migrating$.next([...this.migrating$.getValue(), key]);
    this.api.migrateProject(project.organizationId, project.projectId).subscribe({
      next: result => {
        this.migrating$.next(this.migrating$.getValue().filter(other => other !== key));
        const report = this.report$.getValue();
        if (report) {
          this.report$.next({
            ...report,
            items: mergeMigratedProject(report.items, project.organizationId, project.projectId, result.items),
            errors: [...(report.errors || []), ...(result.errors || [])],
          });
        }
        if (!this.expanded$.getValue().includes(key)) {
          this.expanded$.next([...this.expanded$.getValue(), key]);
        }
        if (result.errors?.length) {
          this.notificationService.error(result.errors[0].message);
        } else {
          this.notificationService.success(
            $localize`:@@admin.migration.migrated:Project ${project.project}:project: migrated, changes: ${result.changes}:count:`
          );
        }
      },
      error: () => {
        this.migrating$.next(this.migrating$.getValue().filter(other => other !== key));
        this.notificationService.error($localize`:@@admin.migration.migrate.fail:The migration of the project failed`);
      },
    });
  }

  public key(project: MigrationProject): string {
    return projectKey(project);
  }

  public title(item: MigrationItem): string {
    return migrationItemTitle(item);
  }

  public trackByProject(index: number, project: MigrationProject): string {
    return projectKey(project);
  }

  public trackByItem(index: number, item: MigrationItem): string {
    return `${item.collectionId || item.linkTypeId}/${item.ruleId || item.attributeId}`;
  }

  public trackByIndex(index: number): number {
    return index;
  }
}
