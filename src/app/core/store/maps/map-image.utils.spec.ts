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
import {parseSvgImageSize} from './map-image.utils';

describe('parseSvgImageSize', () => {
  const svg = (attributes: string, content = '') =>
    `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${content}</svg>`;

  it('should read width and height', () => {
    expect(parseSvgImageSize(svg('width="640" height="480"', '<rect width="10" height="10"/>'))).toEqual({
      width: 640,
      height: 480,
    });
  });

  it('should read a file with XML declaration and doctype', () => {
    const text =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n' +
      '<!-- comment -->\n' +
      svg('width="20.5" height="10"');

    expect(parseSvgImageSize(text)).toEqual({width: 20.5, height: 10});
  });

  it('should prefer width and height over viewBox', () => {
    expect(parseSvgImageSize(svg('width="640" height="480" viewBox="0 0 64 48"'))).toEqual({width: 640, height: 480});
  });

  it('should derive the size from viewBox', () => {
    expect(parseSvgImageSize(svg('viewBox="0 0 300 150"'))).toEqual({width: 300, height: 150});
    expect(parseSvgImageSize(svg('viewBox="-10,-10,200.5,100"'))).toEqual({width: 200.5, height: 100});
  });

  it('should derive a missing side from viewBox ratio', () => {
    expect(parseSvgImageSize(svg('width="600" viewBox="0 0 300 150"'))).toEqual({width: 600, height: 300});
    expect(parseSvgImageSize(svg('height="75" viewBox="0 0 300 150"'))).toEqual({width: 150, height: 75});
  });

  it('should use viewBox when width and height are relative', () => {
    expect(parseSvgImageSize(svg('width="100%" height="100%" viewBox="0 0 300 150"'))).toEqual({
      width: 300,
      height: 150,
    });
  });

  it('should handle units', () => {
    expect(parseSvgImageSize(svg('width="640px" height="480PX"'))).toEqual({width: 640, height: 480});
    expect(parseSvgImageSize(svg('width="2in" height="72pt"'))).toEqual({width: 192, height: 96});
    expect(parseSvgImageSize(svg('width=" 10 " height="1e2"'))).toEqual({width: 10, height: 100});
  });

  it('should return null when there is no usable size', () => {
    expect(parseSvgImageSize(svg(''))).toBeNull();
    expect(parseSvgImageSize(svg('width="640"'))).toBeNull();
    expect(parseSvgImageSize(svg('width="0" height="0"'))).toBeNull();
    expect(parseSvgImageSize(svg('width="-5" height="10"'))).toBeNull();
    expect(parseSvgImageSize(svg('width="100%" height="50em"'))).toBeNull();
    expect(parseSvgImageSize(svg('width="abc" height="10"'))).toBeNull();
    expect(parseSvgImageSize(svg('viewBox="0 0 0 100"'))).toBeNull();
    expect(parseSvgImageSize(svg('viewBox="0 0 100"'))).toBeNull();
    expect(parseSvgImageSize(svg('width="Infinity" height="10"'))).toBeNull();
  });

  it('should return null for text which is not well-formed XML', () => {
    expect(parseSvgImageSize('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect></svg>')).toBeNull();
    expect(parseSvgImageSize('<svg width="10" height="10">')).toBeNull();
    expect(parseSvgImageSize('not an image')).toBeNull();
  });

  it('should return null for empty or non-text input', () => {
    expect(parseSvgImageSize('')).toBeNull();
    expect(parseSvgImageSize(null)).toBeNull();
    expect(parseSvgImageSize(undefined)).toBeNull();
    expect(parseSvgImageSize({} as any)).toBeNull();
  });

  it('should return null when the root is not an SVG element', () => {
    expect(parseSvgImageSize('<html xmlns="http://www.w3.org/1999/xhtml" width="10" height="10"></html>')).toBeNull();
    expect(parseSvgImageSize('<svg width="10" height="10"></svg>')).toBeNull();
  });

  it('should not let any node of the file into the document', () => {
    (window as any).__mapSvgExecuted = false;
    const text = svg(
      'id="map-svg-test-root" width="100" height="50" onload="window.__mapSvgExecuted = true"',
      '<script id="map-svg-test-script">window.__mapSvgExecuted = true</script>' +
        '<style id="map-svg-test-style">body { display: none }</style>' +
        '<image id="map-svg-test-image" href="https://example.invalid/a.png" onerror="window.__mapSvgExecuted = true"/>' +
        '<foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" id="map-svg-test-frame" src="javascript:void(0)"></iframe></foreignObject>'
    );
    const nodesBefore = document.querySelectorAll('*').length;

    const size = parseSvgImageSize(text);

    expect(size).toEqual({width: 100, height: 50});
    expect(document.querySelector('[id^="map-svg-test-"]')).toBeNull();
    expect(document.querySelectorAll('*').length).toBe(nodesBefore);
    expect((window as any).__mapSvgExecuted).toBeFalse();
    expect(getComputedStyle(document.body).display).not.toBe('none');
    delete (window as any).__mapSvgExecuted;
  });
});
