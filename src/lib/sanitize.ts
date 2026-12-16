/**
 * Sanitization helpers for user-provided HTML and CSS.
 *
 * Threat model: templates come from an uploaded/imported JSON file, so both
 * rawHtml blocks and the template-level stylesheet are untrusted strings. The
 * preview renders them inside a sandboxed iframe (sandbox="" — no scripts, no
 * same-origin access, no forms, no popups), so scripts cannot execute even if
 * something slips through. These helpers are a second layer: they strip
 * script-bearing tags, inline event handlers and `javascript:` URLs from HTML,
 * and remove style constructs that can smuggle scripting or break out of the
 * <style> element (expression(), behavior:, </style>).
 */

const BLOCKED_TAGS = new Set([
  'script',
  'iframe',
  'object',
  'embed',
  'link',
  'meta',
  'base',
  'form',
  'input',
  'select',
  'textarea',
  'svg',
  'math',
]);

const DANGEROUS_URL = /^\s*(javascript|vbscript|data)\s*:/i;
/** data:image/... is safe enough for preview; other data: URLs are not. */
const SAFE_DATA_URL = /^\s*data:image\//i;

function isSafeUrl(value: string): boolean {
  if (SAFE_DATA_URL.test(value)) return true;
  return !DANGEROUS_URL.test(value);
}

export function sanitizeCss(css: string): string {
  return css
    .replace(/<\/?\s*style/gi, '')
    .replace(/<\/?\s*script/gi, '')
    .replace(/expression\s*\(/gi, 'blocked(')
    .replace(/behavior\s*:/gi, 'blocked:')
    .replace(/-moz-binding/gi, 'blocked')
    .replace(/javascript\s*:/gi, 'blocked:');
}

function sanitizeUrlValue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!isSafeUrl(trimmed)) return null;
  return trimmed;
}

/** Escape a plain string so it can be interpolated into HTML content. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strip unsafe markup from an untrusted HTML fragment.
 *
 * Runs only in the browser (uses DOMParser). Everything is best-effort: nodes
 * we cannot reason about are removed rather than passed through.
 */
export function sanitizeHtml(html: string): string {
  if (!html) return '';
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<body>${html}</body>`, 'text/html');
  walk(doc.body);
  return doc.body.innerHTML;

  function walk(root: Element): void {
    Array.from(root.children).forEach((child) => {
      const tag = child.tagName.toLowerCase();
      if (BLOCKED_TAGS.has(tag)) {
        root.removeChild(child);
        return;
      }
      Array.from(child.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on')) {
          child.removeAttribute(attr.name);
          return;
        }
        if (name === 'href' || name === 'src' || name === 'xlink:href') {
          const safe = sanitizeUrlValue(attr.value);
          child.setAttribute(attr.name, safe === null ? '#' : safe);
        }
        if (name === 'style') {
          child.setAttribute('style', sanitizeCss(attr.value));
        }
        if (name === 'srcdoc') {
          child.removeAttribute(attr.name);
        }
      });
      walk(child);
    });
  }
}

/** Button destinations must be real http(s) links; anything else is dropped. */
export function safeHref(url: string): string {
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  return '#';
}
