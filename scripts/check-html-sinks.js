/*
 * Checks raw HTML sinks which ESLint cannot see (see the no-unsanitized rules in .eslintrc.json for the rest):
 *  - DomSanitizer.bypassSecurityTrustHtml may be called only in the pipes which sanitise their input first,
 *  - the DOMPurify library may be imported only by the shared sanitiser,
 *  - quill-view-html trusts its content, so the content has to go through the sanitizeHtmlString pipe.
 *
 * Usage: node scripts/check-html-sinks.js [directory]
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..', 'src'));

const TRUST_HTML_ALLOWED = ['app/shared/pipes/safe-html.pipe.ts', 'app/shared/pipes/print-safe-html.pipe.ts'];
const DOMPURIFY_ALLOWED = ['app/shared/utils/sanitize.utils.ts'];
const SANITIZING_PIPE = 'sanitizeHtmlString';

const errors = [];

function listFiles(directory) {
  return fs.readdirSync(directory, {withFileTypes: true}).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' ? [] : listFiles(file);
    }
    return /\.(ts|js|html)$/.test(entry.name) ? [file] : [];
  });
}

function lineOf(content, index) {
  return content.substring(0, index).split('\n').length;
}

function report(file, content, index, message) {
  errors.push(`${path.relative(process.cwd(), file)}:${lineOf(content, index)} ${message}`);
}

function checkFile(file) {
  const content = fs.readFileSync(file, 'utf8');
  const relative = path.relative(root, file).split(path.sep).join('/');
  const isSpec = /\.spec\.(ts|js)$/.test(file);

  if (!isSpec && !TRUST_HTML_ALLOWED.includes(relative)) {
    for (const match of content.matchAll(/bypassSecurityTrustHtml/g)) {
      report(
        file,
        content,
        match.index,
        'bypassSecurityTrustHtml is allowed only in the safeHtml and printSafeHtml pipes.'
      );
    }
  }

  if (!DOMPURIFY_ALLOWED.includes(relative)) {
    for (const match of content.matchAll(/(?:from|require\()\s*['"]dompurify['"]/g)) {
      report(file, content, match.index, 'Use sanitizeHtml from shared/utils/sanitize.utils instead of DOMPurify.');
    }
  }

  // templates in html files and inline templates in components
  for (const match of content.matchAll(/<quill-view(?:-html)?\b[^>]*>/g)) {
    const tag = match[0];
    const binding = tag.match(/\[content\]\s*=\s*(["'])([\s\S]*?)\1/);
    const sanitized = binding && new RegExp(`\\|\\s*${SANITIZING_PIPE}\\s*$`).test(binding[2]);
    if (!sanitized || /\scontent\s*=/.test(tag)) {
      report(file, content, match.index, `Content of quill-view has to end with the ${SANITIZING_PIPE} pipe.`);
    }
  }
}

listFiles(root).forEach(checkFile);

if (errors.length) {
  console.error(`Unsanitised HTML sinks found:\n${errors.join('\n')}`);
  process.exit(1);
}
console.log('No unsanitised HTML sinks found.');
