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
import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges} from '@angular/core';

import {DeviceDetectorService} from 'ngx-device-detector';

import {Constraint, ConstraintType, DataValue} from '@lumeer/data-filters';

import {Workspace} from '../../core/store/navigation/workspace';
import {KeyCode} from '../key-code';
import {DataCursor} from './data-cursor';
import {DataInputConfiguration} from './data-input-configuration';
import {DataInputSaveAction} from './data-input-save-action';
import {DataSuggestion} from './data-suggestion';

@Component({
  selector: 'data-input',
  templateUrl: './data-input.component.html',
  styleUrls: ['./data-input.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class DataInputComponent implements OnChanges {
  @Input()
  public constraint: Constraint;

  @Input()
  public cursor: DataCursor;

  @Input()
  public dataValue: DataValue;

  @Input()
  public focus: boolean;

  @Input()
  public readonly: boolean;

  @Input()
  public configuration: DataInputConfiguration;

  @Input()
  public placeholder: string;

  @Input()
  public suggestions: DataSuggestion[];

  @Input()
  public preventEventBubble: boolean;

  @Input()
  public editableInReadonly: boolean;

  @Input()
  public workspace: Workspace;

  @Input()
  public fontColor: string;

  @Input()
  public backgroundColor: string;

  @Output()
  public valueChange = new EventEmitter<DataValue>();

  @Output()
  public save = new EventEmitter<DataValue>();

  @Output()
  public saveAction = new EventEmitter<{action?: DataInputSaveAction; dataValue: DataValue}>();

  @Output()
  public cancel = new EventEmitter();

  @Output()
  public enterInvalid = new EventEmitter();

  public readonly constraintType = ConstraintType;
  public readonly isMobile: boolean;

  public notNullConstraintType: ConstraintType;

  constructor(private deviceService: DeviceDetectorService) {
    this.isMobile = deviceService.isMobile();
  }

  public ngOnChanges(changes: SimpleChanges) {
    if (changes.constraint || changes.configuration) {
      this.notNullConstraintType = this.createConstraintType();
    }
    if (changes.dataValue) {
      this.dataValue = this.dataValue || this.constraint?.createDataValue('');
    }
  }

  private createConstraintType(): ConstraintType {
    if (!this.constraint) {
      return ConstraintType.Unknown;
    }
    if (this.constraint.type === ConstraintType.Text) {
      if (this.configuration?.common?.allowRichText) {
        return ConstraintType.Text;
      }
      return ConstraintType.Unknown;
    }

    return this.constraint.type;
  }

  public onSaveValue(dataValue: DataValue) {
    this.saveValue(dataValue);
    this.saveAction.emit({dataValue});
  }

  private saveValue(dataValue: DataValue) {
    this.save.emit(dataValue);
  }

  public onSaveValueWithAction(data: {action: DataInputSaveAction; dataValue: DataValue}) {
    this.saveValue(data.dataValue);
    this.saveAction.emit(data);
  }

  public onValueChange(dataValue: DataValue) {
    this.valueChange.emit(dataValue);
  }

  public onCancel() {
    this.cancel.emit();
  }

  public onDataKeyDown(event: KeyboardEvent) {
    if (this.preventEventBubble && event.key === KeyCode.Escape && !this.readonly) {
      event.stopPropagation();
      // event.stopImmediatePropagation();
    }
  }
}
