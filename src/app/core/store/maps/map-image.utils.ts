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
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const SVG_LENGTH_PATTERN = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px|in|cm|mm|pt|pc|q)?$/i;
const PIXELS_PER_UNIT: Record<string, number> = {
  px: 1,
  in: 96,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
  q: 96 / 101.6,
  pt: 96 / 72,
  pc: 16,
};

export interface SvgImageSize {
  width: number;
  height: number;
}

/**
 * Reads the size of an SVG image from its text. The text is parsed into a separate document which is never attached
 * to the page, so nothing from the file is loaded or executed.
 * Returns null when the text is not a well-formed SVG file or has no usable size.
 */
export function parseSvgImageSize(text: string): SvgImageSize | null {
  if (!text || typeof text !== 'string') {
    return null;
  }

  let root: Element;
  try {
    const parsed = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (parsed.getElementsByTagName('parsererror').length > 0) {
      return null;
    }
    root = parsed.documentElement;
  } catch (e) {
    return null;
  }

  if (!root || root.localName !== 'svg' || root.namespaceURI !== SVG_NAMESPACE) {
    return null;
  }

  const width = parseSvgLength(root.getAttribute('width'));
  const height = parseSvgLength(root.getAttribute('height'));
  if (width && height) {
    return {width, height};
  }

  const viewBox = parseSvgViewBox(root.getAttribute('viewBox'));
  if (!viewBox) {
    return null;
  }
  if (width) {
    return {width, height: (width * viewBox.height) / viewBox.width};
  }
  if (height) {
    return {width: (height * viewBox.width) / viewBox.height, height};
  }
  return viewBox;
}

function parseSvgLength(value: string): number | null {
  const match = (value || '').trim().match(SVG_LENGTH_PATTERN);
  if (!match) {
    return null;
  }
  const pixels = Number(match[1]) * PIXELS_PER_UNIT[(match[2] || 'px').toLowerCase()];
  return isPositiveNumber(pixels) ? pixels : null;
}

function parseSvgViewBox(value: string): SvgImageSize | null {
  const parts = (value || '')
    .trim()
    .split(/[\s,]+/)
    .filter(part => part !== '')
    .map(part => Number(part));
  if (parts.length !== 4 || parts.some(part => !Number.isFinite(part))) {
    return null;
  }
  const [, , width, height] = parts;
  return isPositiveNumber(width) && isPositiveNumber(height) ? {width, height} : null;
}

function isPositiveNumber(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}
