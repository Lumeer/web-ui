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
import {HttpClient} from '@angular/common/http';
import {Injectable} from '@angular/core';

import {Store, select} from '@ngrx/store';

import {Observable, of} from 'rxjs';
import {map, mergeMap, take} from 'rxjs/operators';

import {ConfigurationService} from '../../../configuration/configuration.service';
import {generateId} from '../../../shared/utils/resource.utils';
import {DEFAULT_USER} from '../../constants';
import {AttributeDto, CollectionDto} from '../../dto';
import {CollectionPurposeDto} from '../../dto/collection.dto';
import {ImportedCollectionDto} from '../../dto/imported-collection.dto';
import {CreatedRuleDto, RuleDto} from '../../dto/rule.dto';
import {RoleType} from '../../model/role-type';
import {AppState} from '../../store/app.state';
import {collectionRoleTypes} from '../../store/collections/collection';
import {convertCollectionModelToDto} from '../../store/collections/collection.converter';
import {selectCollectionById} from '../../store/collections/collections.state';
import {Workspace} from '../../store/navigation/workspace';
import {selectPublicProject} from '../../store/projects/projects.state';
import {setDefaultUserPermissions} from '../common/public-api-util';
import {PublicPermissionService} from '../common/public-permission.service';
import {CollectionService} from './collection.service';

@Injectable()
export class PublicCollectionService extends PublicPermissionService implements CollectionService {
  constructor(
    protected httpClient: HttpClient,
    protected store$: Store<AppState>,
    private configurationService: ConfigurationService
  ) {
    super(store$);
  }

  public createCollection(collection: CollectionDto): Observable<CollectionDto> {
    return this.isProjectWritable$().pipe(
      map(writable =>
        setCollectionPermissions({...collection, id: generateId(), documentsCount: 0, version: 0}, writable)
      )
    );
  }

  public updateCollection(dto: CollectionDto): Observable<CollectionDto> {
    return this.store$.pipe(
      select(selectCollectionById(dto.id)),
      map(collection => ({...convertCollectionModelToDto(collection), ...dto, version: (collection.version || 0) + 1})),
      take(1),
      mergeMap(collection =>
        this.isProjectWritable$().pipe(map(editable => setCollectionPermissions(collection, editable)))
      )
    );
  }

  public createRule(
    collectionId: string,
    ruleDto: RuleDto,
    workspace?: Workspace
  ): Observable<CreatedRuleDto<CollectionDto>> {
    // a public project is not stored, the rule gets an id here
    const ruleId = generateId();
    return this.updateRule(collectionId, ruleId, ruleDto, workspace).pipe(map(resource => ({ruleId, resource})));
  }

  public deleteRule(collectionId: string, ruleId: string): Observable<CollectionDto> {
    return this.store$.pipe(
      select(selectCollectionById(collectionId)),
      map(collection => {
        const oldCollection = convertCollectionModelToDto(collection);

        const rules = {...oldCollection.rules};
        delete rules[ruleId];

        return {...oldCollection, rules, version: (collection.version || 0) + 1};
      }),
      take(1),
      mergeMap(collection =>
        this.isProjectWritable$().pipe(map(editable => setCollectionPermissions(collection, editable)))
      )
    );
  }

  public updateRule(
    collectionId: string,
    ruleId: string,
    ruleDto: RuleDto,
    workspace?: Workspace
  ): Observable<CollectionDto> {
    return this.store$.pipe(
      select(selectCollectionById(collectionId)),
      map(collection => {
        const oldCollection = convertCollectionModelToDto(collection);

        const rules = {...oldCollection.rules};
        rules[ruleId] = ruleDto;

        return {...oldCollection, rules, version: (collection.version || 0) + 1};
      }),
      take(1),
      mergeMap(collection =>
        this.isProjectWritable$().pipe(map(editable => setCollectionPermissions(collection, editable)))
      )
    );
  }

  public updatePurpose(collectionId: string, purpose: CollectionPurposeDto): Observable<CollectionDto> {
    return this.store$.pipe(
      select(selectCollectionById(collectionId)),
      map(collection => ({
        ...convertCollectionModelToDto(collection),
        purpose,
        version: (collection.version || 0) + 1,
      })),
      take(1),
      mergeMap(collection =>
        this.isProjectWritable$().pipe(map(editable => setCollectionPermissions(collection, editable)))
      )
    );
  }

  public removeCollection(collectionId: string): Observable<string> {
    return of(collectionId);
  }

  public addFavorite(collectionId: string, workspace?: Workspace): Observable<any> {
    return of(true);
  }

  public removeFavorite(collectionId: string, workspace?: Workspace): Observable<any> {
    return of(true);
  }

  public getCollection(collectionId: string): Observable<CollectionDto> {
    return of(null);
  }

  public getCollections(workspace?: Workspace): Observable<CollectionDto[]> {
    return this.httpClient
      .get<CollectionDto[]>(this.apiPrefix(workspace))
      .pipe(
        mergeMap(collections =>
          this.isProjectWritable$().pipe(
            map(editable => collections.map(collection => setCollectionPermissions(collection, editable)))
          )
        )
      );
  }

  private isProjectWritable$(): Observable<boolean> {
    return this.store$.pipe(
      select(selectPublicProject),
      map(project => project?.templateMetadata?.editable),
      take(1)
    );
  }

  public setDefaultAttribute(collectionId: string, attributeId: string): Observable<any> {
    return of(true);
  }

  public createAttribute(collectionId: string, attribute: AttributeDto): Observable<AttributeDto> {
    return of({...attribute, id: generateId()});
  }

  public createAttributes(collectionId: string, attributes: AttributeDto[]): Observable<AttributeDto[]> {
    return of(attributes.map(attribute => ({...attribute, id: generateId()})));
  }

  public updateAttribute(collectionId: string, id: string, attribute: AttributeDto): Observable<AttributeDto> {
    return of(attribute);
  }

  public removeAttribute(collectionId: string, id: string): Observable<any> {
    return of(true);
  }

  public runRule(collectionId: string, ruleName: string): Observable<any> {
    return of(true);
  }

  private apiPrefix(workspace?: Workspace): string {
    const organizationId = this.getOrCurrentOrganizationId(workspace);
    const projectId = this.getOrCurrentProjectId(workspace);

    return `${
      this.configurationService.getConfiguration().apiUrl
    }/rest/p/organizations/${organizationId}/projects/${projectId}/collections`;
  }

  public import(collectionId: string, format: string, dto: ImportedCollectionDto): Observable<CollectionDto> {
    return this.store$.pipe(
      select(selectCollectionById(collectionId)),
      take(1),
      map(collection => convertCollectionModelToDto(collection))
    );
  }
}

function setCollectionPermissions(dto: CollectionDto, editable?: boolean): CollectionDto {
  return setDefaultUserPermissions(dto, DEFAULT_USER, editable ? collectionRoleTypes : [RoleType.Read]);
}
