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
import DOMPurify from 'dompurify';

/*
 * Markup the rich text editor (Quill) produces, plus what the application's own pipes add in front of the
 * sanitiser (search highlight, link values, mentions). Everything else is removed.
 */
const RICH_TEXT_TAGS = [
  'a',
  'b',
  'blockquote',
  'br',
  'cite',
  'code',
  'del',
  'div',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'i',
  'img',
  'li',
  'ol',
  'p',
  'pre',
  's',
  'span',
  'strike',
  'strong',
  'sub',
  'sup',
  'u',
  'ul',
];
const RICH_TEXT_ATTRIBUTES = [
  'alt',
  'class',
  'contenteditable',
  'height',
  'href',
  'rel',
  'src',
  'style',
  'target',
  'width',
];
const RICH_TEXT_STYLE_PROPERTIES = ['color', 'background-color'];
const RICH_TEXT_CLASS_PATTERN =
  /^(?:ql-(?:align|bg|color|direction|font|indent|size)-[a-z0-9]+|ql-code-block|ql-code-block-container|ql-syntax|ql-ui|mention|text-success)$/;
const RASTER_DATA_IMAGE_PATTERN = /^data:image\/(?:png|jpe?g|gif|webp|bmp);base64,[a-z0-9+/=\s]+$/i;

const PRINT_FORBIDDEN_TAGS = [
  'button',
  'datalist',
  'fieldset',
  'form',
  'input',
  'optgroup',
  'option',
  'output',
  'select',
  'textarea',
];
const CSS_RESOURCE_PATTERN = /(?:url|src|image-set|image)\(/i;
const CSS_URL_PATTERN = /url\(\s*(["']?)([^"')]*)\1\s*\)/gi;

const richTextPurifier = createRichTextPurifier();
const printPurifier = createPrintPurifier();

/**
 * Sanitises an HTML string coming from stored data before it is written into the page.
 * Use for values which are HTML by design (rich text, link values). Plain text belongs into a text sink instead.
 */
export function sanitizeHtml(value: any): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  return richTextPurifier.sanitize(String(value));
}

/**
 * Sanitises content of the print view. It is authored by automations and uses tables, classes and style elements,
 * so the configuration is wider than the one for rich text values.
 */
export function sanitizePrintHtml(value: any): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  return printPurifier.sanitize(String(value));
}

function createRichTextPurifier() {
  const purifier = DOMPurify(window);
  // the configuration is set once, so it is not parsed again on every call
  purifier.setConfig({ALLOWED_TAGS: RICH_TEXT_TAGS, ALLOWED_ATTR: RICH_TEXT_ATTRIBUTES, ALLOW_ARIA_ATTR: false});

  purifier.addHook('uponSanitizeElement', (node, data) => {
    if (data.tagName === 'img' && !RASTER_DATA_IMAGE_PATTERN.test((node as Element).getAttribute?.('src') || '')) {
      node.parentNode?.removeChild(node);
    }
  });

  purifier.addHook('afterSanitizeAttributes', node => {
    if (!(node instanceof Element)) {
      return;
    }
    keepAllowedClasses(node);
    keepAllowedStyles(node);
    if (node.hasAttribute('contenteditable') && node.getAttribute('contenteditable') !== 'false') {
      node.removeAttribute('contenteditable');
    }
    secureLink(node);
  });

  return purifier;
}

function createPrintPurifier() {
  const purifier = DOMPurify(window);
  purifier.setConfig({FORCE_BODY: true, FORBID_TAGS: PRINT_FORBIDDEN_TAGS});

  purifier.addHook('uponSanitizeElement', (node, data) => {
    if (data.tagName === 'style') {
      node.textContent = sanitizeStyleSheet(node.textContent);
    }
  });

  purifier.addHook('afterSanitizeAttributes', node => {
    if (!(node instanceof Element)) {
      return;
    }
    const style = (node as HTMLElement).style;
    if (node.hasAttribute('style') && style) {
      removeRemoteResources(style);
      if (!style.length) {
        node.removeAttribute('style');
      }
    }
    secureLink(node);
  });

  return purifier;
}

function keepAllowedClasses(node: Element) {
  if (!node.hasAttribute('class')) {
    return;
  }
  const classes = (node.getAttribute('class') || '').split(/\s+/).filter(name => RICH_TEXT_CLASS_PATTERN.test(name));
  if (classes.length) {
    node.setAttribute('class', classes.join(' '));
  } else {
    node.removeAttribute('class');
  }
}

function keepAllowedStyles(node: Element) {
  if (!node.hasAttribute('style')) {
    return;
  }
  const style = (node as HTMLElement).style;
  const declarations = RICH_TEXT_STYLE_PROPERTIES.map(property => ({
    property,
    value: style?.getPropertyValue(property),
  }))
    .filter(({value}) => value && !CSS_RESOURCE_PATTERN.test(value))
    .map(({property, value}) => `${property}: ${value};`);
  if (declarations.length) {
    node.setAttribute('style', declarations.join(' '));
  } else {
    node.removeAttribute('style');
  }
}

function secureLink(node: Element) {
  if (node.nodeName !== 'A') {
    return;
  }
  if (node.hasAttribute('href')) {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  } else {
    node.removeAttribute('target');
    node.removeAttribute('rel');
  }
}

/*
 * The text is parsed by the browser, so escapes and comments cannot hide anything from the checks below.
 * A constructed style sheet drops @import rules on its own.
 */
function sanitizeStyleSheet(css: string): string {
  if (!css?.trim()) {
    return '';
  }
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    return serializeRules(sheet.cssRules);
  } catch (e) {
    return '';
  }
}

function serializeRules(rules: CSSRuleList): string {
  return Array.from(rules)
    .filter(rule => isAllowedRule(rule))
    .map(rule => {
      cleanRule(rule);
      return rule.cssText;
    })
    .join('\n');
}

/*
 * Only rules which are fully checked by cleanRule are kept. Other at-rules can carry values outside of a style
 * declaration (for example the initial value of @property), where a remote resource would stay unnoticed.
 */
function isAllowedRule(rule: CSSRule): boolean {
  const allowedTypes = [
    window.CSSStyleRule,
    window.CSSMediaRule,
    window.CSSSupportsRule,
    window.CSSPageRule,
    window.CSSKeyframesRule,
    window.CSSKeyframeRule,
  ];
  return allowedTypes.some(type => !!type && rule instanceof type);
}

function cleanRule(rule: CSSRule) {
  const style = (rule as CSSStyleRule).style;
  if (style) {
    removeRemoteResources(style);
  }
  const parent = rule as CSSGroupingRule;
  for (let index = (parent.cssRules?.length || 0) - 1; index >= 0; index--) {
    const child = parent.cssRules[index];
    if (isAllowedRule(child)) {
      cleanRule(child);
    } else {
      parent.deleteRule(index);
    }
  }
}

function removeRemoteResources(style: CSSStyleDeclaration) {
  Array.from(style)
    .filter(property => referencesRemoteResource(style.getPropertyValue(property)))
    .forEach(property => style.removeProperty(property));
}

function referencesRemoteResource(value: string): boolean {
  if (!value || !CSS_RESOURCE_PATTERN.test(value)) {
    return false;
  }
  const withoutDataUrls = value.replace(CSS_URL_PATTERN, (match, quote, url) =>
    String(url).trim().toLowerCase().startsWith('data:') ? '' : match
  );
  return CSS_RESOURCE_PATTERN.test(withoutDataUrls);
}
