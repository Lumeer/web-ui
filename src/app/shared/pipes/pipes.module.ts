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
import {CommonModule} from '@angular/common';
import {NgModule} from '@angular/core';

import {AggregationDropdownOptionsPipe} from './aggregation-dropdown-options.pipe';
import {AggregationSelectItemsPipe} from './aggregation-select-items.pipe';
import {AggregationTypeIconPipe} from './aggregation-type-icon.pipe';
import {AggregationTypeNamePipe} from './aggregation-type-name.pipe';
import {AreObjectsEqualPipe} from './are-objects-equal.pipe';
import {ArrayDifferencePipe} from './array/array-difference.pipe';
import {ArrayReversePipe} from './array/array-reverse.pipe';
import {AttributeFunctionDefinedPipe} from './attribute-function-defined.pipe';
import {AttributeLockStatsPipe} from './attribute-lock-stats.pipe';
import {AttributeResourceTypeToResourceTypePipe} from './attribute-resource-type-to-resource-type.pipe';
import {AttributeTitlePipe} from './attribute-title.pipe';
import {AttributesSelectItemsPipe} from './attributes-select-items.pipe';
import {AttributesToDataSuggestionsPipe} from './attributes-to-data-suggestions.pipe';
import {CanActivatePagePipe} from './can-activate-page.pipe';
import {CanChangeRolesPipe} from './can-change-roles.pipe';
import {CanCreateLinksPipe} from './can-create-links.pipe';
import {CanReadLinkDirectlyPipe} from './can-read-link-directly.pipe';
import {CanShowAttributeHintsPipe} from './can-show-attribute-hints.pipe';
import {CleanQueryAttributePipe} from './clean-query-attribute.pipe';
import {CollectionAttributePipe} from './collection-attribute.pipe';
import {CollectionByIdPipe} from './collection-by-id.pipe';
import {ColumnBackgroundPipe} from './collection-column-background.pipe';
import {CollectionLinkTypesPipe} from './collection-link-types.pipe';
import {CollectionsSelectItemsPipe} from './collections-select-items.pipe';
import {ColorsPipe} from './colors.pipe';
import {ConcatPipe} from './concat.pipe';
import {ConstraintTypeIconTitlePipe} from './constraint-type-icon-title.pipe';
import {ConstraintTypeIconPipe} from './constraint-type-icon.pipe';
import {ContainsDeletedQueryItemPipe} from './contains-deleted-query-item.pipe';
import {ContrastColorPipe} from './contrast-color.pipe';
import {DataResourcesPipesModule} from './data-resource/data-resources-pipes.module';
import {DataPipesModule} from './data/data-pipes.module';
import {DefaultAttributePipe} from './default-attribute.pipe';
import {DocumentsByCollectionPipe} from './documents-by-collection.pipe';
import {EmailValidPipe} from './email/email-valid.pipe';
import {UserByEmailPipe} from './email/user-by-email.pipe';
import {EmptyQueryPipe} from './empty-query.pipe';
import {EmptyPipe} from './empty.pipe';
import {FilterNotNullPipe} from './filter-not-null.pipe';
import {FindAttributePipe} from './find-attribute.pipe';
import {FindSelectConstraintItemByIdPipe} from './find-select-constraint-item-by-id.pipe';
import {FormatDatePipe} from './format-date.pipe';
import {FromNowPipe} from './from-now.pipe';
import {HighlightTextPipe} from './highlight-text.pipe';
import {IconsPipe} from './icons.pipe';
import {IdToReferencePipe} from './id-to-reference.pipe';
import {IncludesPipe} from './includes.pipe';
import {IndicesPipe} from './indices.pipe';
import {IsAttributeEditablePipe} from './is-attribute-editable.pipe';
import {IsAttributeEnabledByLockStatsPipe} from './is-attribute-enabled-by-lock-stats.pipe';
import {IsDateValidPipe} from './is-date-valid.pipe';
import {IsNotNullOrUndefinedPipe} from './is-not-null-or-undefined.pipe';
import {IsNullOrUndefinedPipe} from './is-null-or-undefined.pipe';
import {IsOrganizationTypePipe} from './is-organization-type.pipe';
import {IsProjectTypePipe} from './is-project-type.pipe';
import {JoinPipe} from './join.pipe';
import {LengthGreaterThanPipe} from './length-greater-than.pipe';
import {LightenColorPipe} from './lighten-color.pipe';
import {LinkTypeOtherCollectionPipe} from './link-type-other-collection.pipe';
import {LinkTypesSelectItemsPipe} from './link-types-select-items.pipe';
import {LogPipe} from './log.pipe';
import {ModifyAttributeForQueryFilterPipe} from './modify-attribute-for-query-filter.pipe';
import {NativeDatePipe} from './native-date.pipe';
import {PageEndIndexPipe} from './page-end-index.pipe';
import {PageSlicePipe} from './page-slice.pipe';
import {PermissionsPipesModule} from './permissions/permissions-pipes.module';
import {PerspectiveDisplayablePipe} from './perspective-displayable.pipe';
import {PerspectiveIconPipe} from './perspective-icon.pipe';
import {PerspectiveNamePipe} from './perspective-name.pipe';
import {PrefixPipe} from './prefix.pipe';
import {PrintSafeHtmlPipe} from './print-safe-html.pipe';
import {QueryColorPipe} from './query-color.pipe';
import {QueryStemAttributesResourcesPipe} from './query-stem-attributes-resources.pipe';
import {QueryStemAttributesSelectItemsPipe} from './query-stem-attributes-select-items.pipe';
import {QueryStemResourcesSelectItemsPipe} from './query-stem-resources-select-items.pipe';
import {RemoveHtmlCommentsPipe} from './remove-html-comments.pipe';
import {RemoveSuffixPipe} from './remove-last-characters.pipe';
import {ResourceAttributeFormattingStylePipe} from './resource-attribute-formatting-group-style.pipe';
import {ResourceAttributesMapPipe} from './resource-attributes-map.pipe';
import {ResourceIconsColorsPipe} from './resource-icons-colors.pipe';
import {ResourcePermissionTypePipe} from './resource-permission-type.pipe';
import {SafeHtmlPipe} from './safe-html.pipe';
import {SafeStylePipe} from './safe-style.pipe';
import {SanitizeHtmlStringPipe} from './sanitize-html-string.pipe';
import {SingleCollectionQueryPipe} from './single-collection-query.pipe';
import {SortPerspectivesPipe} from './sort-perspectives.pipe';
import {StateListConstraintPipe} from './state-list-constraint.pipe';
import {StateListDataValuePipe} from './state-list-data-value.pipe';
import {StripHtmlPipe} from './strip-html.pipe';
import {TruncatePipe} from './truncate.pipe';
import {UnescapeHtmlPipe} from './unescape-html.pipe';
import {UniqueEntitiesPipe} from './unique-entities.pipe';
import {UserRolesInResourcePipe} from './user-roles-in-resource.pipe';
import {ValueFilterPipe} from './value-filter.pipe';
import {ViewColorPipe} from './view-color.pipe';
import {ViewIconPipe} from './view-icon.pipe';
import {ViewLinkPipe} from './view-link.pipe';
import {ViewWorkspacePipe} from './view-workspace.pipe';
import {ViewsSelectItemsPipe} from './views-select-items.pipe';
import {WorkspaceDefaultUrlPipe} from './workspace-default-url.pipe';
import {WorkspaceSetPipe} from './workspace-set.pipe';

@NgModule({
  imports: [CommonModule, DataPipesModule, DataResourcesPipesModule, PermissionsPipesModule],
  declarations: [
    LightenColorPipe,
    IconsPipe,
    ColorsPipe,
    PrefixPipe,
    NativeDatePipe,
    PerspectiveIconPipe,
    SortPerspectivesPipe,
    EmptyPipe,
    EmptyQueryPipe,
    LengthGreaterThanPipe,
    DefaultAttributePipe,
    PageSlicePipe,
    WorkspaceSetPipe,
    HighlightTextPipe,
    SingleCollectionQueryPipe,
    UserRolesInResourcePipe,
    IncludesPipe,
    CanActivatePagePipe,
    PageEndIndexPipe,
    LogPipe,
    RemoveHtmlCommentsPipe,
    IsOrganizationTypePipe,
    IsProjectTypePipe,
    CanChangeRolesPipe,
    CollectionAttributePipe,
    ContrastColorPipe,
    AttributesSelectItemsPipe,
    LinkTypesSelectItemsPipe,
    CollectionLinkTypesPipe,
    CollectionsSelectItemsPipe,
    CollectionByIdPipe,
    WorkspaceDefaultUrlPipe,
    IsAttributeEditablePipe,
    AttributeLockStatsPipe,
    IsAttributeEnabledByLockStatsPipe,
    ConstraintTypeIconPipe,
    ConstraintTypeIconTitlePipe,
    FormatDatePipe,
    JoinPipe,
    IndicesPipe,
    SafeHtmlPipe,
    SanitizeHtmlStringPipe,
    PrintSafeHtmlPipe,
    EmailValidPipe,
    UserByEmailPipe,
    UniqueEntitiesPipe,
    AggregationSelectItemsPipe,
    FindSelectConstraintItemByIdPipe,
    QueryStemAttributesResourcesPipe,
    ArrayDifferencePipe,
    ConcatPipe,
    PerspectiveDisplayablePipe,
    QueryColorPipe,
    DocumentsByCollectionPipe,
    PerspectiveNamePipe,
    ValueFilterPipe,
    IsNullOrUndefinedPipe,
    AttributesToDataSuggestionsPipe,
    AttributeFunctionDefinedPipe,
    StripHtmlPipe,
    ArrayReversePipe,
    RemoveSuffixPipe,
    SafeStylePipe,
    ContainsDeletedQueryItemPipe,
    ResourceIconsColorsPipe,
    ResourceAttributesMapPipe,
    CleanQueryAttributePipe,
    QueryStemAttributesSelectItemsPipe,
    QueryStemResourcesSelectItemsPipe,
    FilterNotNullPipe,
    UnescapeHtmlPipe,
    IdToReferencePipe,
    FindAttributePipe,
    IsNotNullOrUndefinedPipe,
    ViewsSelectItemsPipe,
    ColumnBackgroundPipe,
    IsDateValidPipe,
    FromNowPipe,
    AttributeResourceTypeToResourceTypePipe,
    LinkTypeOtherCollectionPipe,
    StateListConstraintPipe,
    TruncatePipe,
    AreObjectsEqualPipe,
    AttributeTitlePipe,
    ModifyAttributeForQueryFilterPipe,
    StateListDataValuePipe,
    CanCreateLinksPipe,
    CanReadLinkDirectlyPipe,
    ViewIconPipe,
    ViewColorPipe,
    ViewLinkPipe,
    ViewWorkspacePipe,
    CanShowAttributeHintsPipe,
    ResourceAttributeFormattingStylePipe,
    AggregationDropdownOptionsPipe,
    AggregationTypeIconPipe,
    AggregationTypeNamePipe,
    ResourcePermissionTypePipe,
  ],
  exports: [
    DataPipesModule,
    DataResourcesPipesModule,
    PermissionsPipesModule,
    LightenColorPipe,
    IconsPipe,
    ColorsPipe,
    PrefixPipe,
    NativeDatePipe,
    PerspectiveIconPipe,
    SortPerspectivesPipe,
    EmptyPipe,
    EmptyQueryPipe,
    LengthGreaterThanPipe,
    DefaultAttributePipe,
    PageSlicePipe,
    WorkspaceSetPipe,
    HighlightTextPipe,
    SingleCollectionQueryPipe,
    UserRolesInResourcePipe,
    IncludesPipe,
    CanActivatePagePipe,
    PageEndIndexPipe,
    LogPipe,
    RemoveHtmlCommentsPipe,
    IsOrganizationTypePipe,
    IsProjectTypePipe,
    CanChangeRolesPipe,
    CollectionAttributePipe,
    ContrastColorPipe,
    AttributesSelectItemsPipe,
    LinkTypesSelectItemsPipe,
    CollectionLinkTypesPipe,
    CollectionsSelectItemsPipe,
    CollectionByIdPipe,
    WorkspaceDefaultUrlPipe,
    IsAttributeEditablePipe,
    AttributeLockStatsPipe,
    IsAttributeEnabledByLockStatsPipe,
    ConstraintTypeIconPipe,
    ConstraintTypeIconTitlePipe,
    FormatDatePipe,
    JoinPipe,
    IndicesPipe,
    SafeHtmlPipe,
    SanitizeHtmlStringPipe,
    PrintSafeHtmlPipe,
    EmailValidPipe,
    UserByEmailPipe,
    UniqueEntitiesPipe,
    AggregationSelectItemsPipe,
    FindSelectConstraintItemByIdPipe,
    QueryStemAttributesResourcesPipe,
    ArrayDifferencePipe,
    ConcatPipe,
    PerspectiveDisplayablePipe,
    QueryColorPipe,
    DocumentsByCollectionPipe,
    PerspectiveNamePipe,
    ValueFilterPipe,
    IsNullOrUndefinedPipe,
    AttributesToDataSuggestionsPipe,
    AttributeFunctionDefinedPipe,
    StripHtmlPipe,
    ArrayReversePipe,
    RemoveSuffixPipe,
    SafeStylePipe,
    ContainsDeletedQueryItemPipe,
    ResourceIconsColorsPipe,
    ResourceAttributesMapPipe,
    CleanQueryAttributePipe,
    QueryStemAttributesSelectItemsPipe,
    QueryStemResourcesSelectItemsPipe,
    FilterNotNullPipe,
    UnescapeHtmlPipe,
    IdToReferencePipe,
    FindAttributePipe,
    IsNotNullOrUndefinedPipe,
    ViewsSelectItemsPipe,
    ColumnBackgroundPipe,
    IsDateValidPipe,
    FromNowPipe,
    AttributeResourceTypeToResourceTypePipe,
    LinkTypeOtherCollectionPipe,
    StateListConstraintPipe,
    TruncatePipe,
    AreObjectsEqualPipe,
    AttributeTitlePipe,
    ModifyAttributeForQueryFilterPipe,
    StateListDataValuePipe,
    CanCreateLinksPipe,
    CanReadLinkDirectlyPipe,
    ViewIconPipe,
    ViewColorPipe,
    ViewLinkPipe,
    ViewWorkspacePipe,
    CanShowAttributeHintsPipe,
    ResourceAttributeFormattingStylePipe,
    AggregationDropdownOptionsPipe,
    AggregationTypeIconPipe,
    AggregationTypeNamePipe,
    ResourcePermissionTypePipe,
  ],
})
export class PipesModule {}
