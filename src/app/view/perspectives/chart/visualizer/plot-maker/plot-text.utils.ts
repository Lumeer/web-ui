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
import {isNullOrUndefined} from '@lumeer/utils';

const PLOT_TEXT_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
};

/**
 * Plotly reads every text (trace name, label, tick, hover text, annotation) as its own pseudo-HTML: tags like b, i,
 * br or a are interpreted and the entities are decoded. Stored text therefore has to be escaped right before it is
 * handed over, so a user sees exactly the characters which were typed and no link or style is created from data.
 * The input has to be plain text. Use it only for display strings, never for values used to match data.
 */
export function escapePlotText(text: any): string {
  if (isNullOrUndefined(text)) {
    return '';
  }
  return String(text).replace(/[&<>]/g, char => PLOT_TEXT_ENTITIES[char]);
}
