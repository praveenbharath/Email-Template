/**
 * CSS scoping for the visual canvas.
 *
 * Template stylesheets target real email selectors (`body`, `h1`, `p`,
 * `.footer`, ...) and must not leak into the editor UI. This module rewrites
 * every selector so it only matches nodes inside `.canvas-scope`, mapping
 * `body`/`html` tokens to the canvas body container. The preview iframe keeps
 * the original CSS untouched (it is a separate document).
 *
 * The parser is intentionally small: it walks the stylesheet tracking strings,
 * comments, and brace nesting, which is sufficient for author-written email
 * CSS. Anything it cannot parse is emitted verbatim after sanitization, never
 * thrown away.
 */

import { sanitizeCss } from './sanitize';

const SCOPE_CLASS = 'canvas-scope';
const CANVAS_BODY_CLASS = 'canvas-body';

function scopeSelectorList(selectorList: string): string {
  return selectorList
    .split(',')
    .map((rawSelector) => {
      const selector = rawSelector.trim();
      if (!selector) return '';
      const mapped = selector.replace(/\b(body|html)\b/gi, (_match, token: string) =>
        token.toLowerCase() === 'body' ? `.${CANVAS_BODY_CLASS}` : `.${SCOPE_CLASS}`
      );
      if (mapped.startsWith(`.${SCOPE_CLASS}`) || mapped.startsWith(`.${CANVAS_BODY_CLASS}`)) {
        return `.${SCOPE_CLASS} ${mapped}`;
      }
      return `.${SCOPE_CLASS} ${mapped}`;
    })
    .filter((entry) => entry.length > 0)
    .join(', ');
}

export function scopeCssForCanvas(css: string): string {
  const safe = sanitizeCss(css);
  return rewrite(safe, '');

  function rewrite(source: string, indent: string): string {
    let output = '';
    let index = 0;

    while (index < source.length) {
      const char = source[index];

      if (/\s/.test(char)) {
        output += char;
        index += 1;
        continue;
      }
      if (source.startsWith('/*', index)) {
        const end = source.indexOf('*/', index + 2);
        const stop = end === -1 ? source.length : end + 2;
        output += source.slice(index, stop);
        index = stop;
        continue;
      }
      // Selector or at-rule prelude runs until '{'.
      let prelude = '';
      while (index < source.length && source[index] !== '{') {
        if (source.startsWith('/*', index)) {
          const end = source.indexOf('*/', index + 2);
          const stop = end === -1 ? source.length : end + 2;
          index = stop;
          continue;
        }
        if (source[index] === '"' || source[index] === "'") {
          const quote = source[index];
          prelude += quote;
          index += 1;
          while (index < source.length && source[index] !== quote) {
            prelude += source[index];
            index += 1;
          }
          prelude += quote;
          index += 1;
          continue;
        }
        prelude += source[index];
        index += 1;
      }
      if (index >= source.length) {
        output += prelude;
        break;
      }
      // Read the block, honoring one nesting level for @media-style rules.
      index += 1; // consume '{'
      let depth = 1;
      let block = '';
      while (index < source.length && depth > 0) {
        const blockChar = source[index];
        if (blockChar === '{') depth += 1;
        if (blockChar === '}') depth -= 1;
        if (depth === 0) {
          index += 1;
          break;
        }
        block += blockChar;
        index += 1;
      }

      const trimmedPrelude = prelude.trim();
      if (trimmedPrelude.startsWith('@')) {
        if (/^@(media|supports)\b/i.test(trimmedPrelude)) {
          output += `${indent}${trimmedPrelude} {\n${rewrite(block, `${indent}  `)}${indent}}\n`;
        } else {
          // Declarations-only at-rules (@font-face, @keyframes, ...): keep as-is.
          output += `${indent}${trimmedPrelude} {${block}}\n`;
        }
      } else {
        output += `${indent}${scopeSelectorList(trimmedPrelude)} {${block}}\n`;
      }
    }

    return output;
  }
}
