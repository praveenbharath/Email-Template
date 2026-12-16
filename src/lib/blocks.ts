/**
 * Block factories and the bidirectional block <-> HTML mapping.
 *
 * `blocksToBodyHtml` produces the template's HTML/content representation shown
 * in the code editor; `bodyHtmlToBlocks` reverses it so edits made in HTML mode
 * become typed blocks again. The mapping is deliberately conservative: top-level
 * nodes we recognize map to typed blocks, anything else becomes a rawHtml
 * block that keeps the markup verbatim, so no content is lost in a round trip.
 */

import { makeId } from './id';
import { escapeHtml, safeHref, sanitizeHtml } from './sanitize';
import { BlockType, KnownBlockType, TemplateBlock } from '../types/template';

export interface BlockDefinition {
  type: KnownBlockType;
  label: string;
  hint: string;
  factory: () => TemplateBlock;
}

const PLACEHOLDER_IMAGE =
  'https://placehold.co/600x200/1a73e8/ffffff?text=Hero+Image';

export const BLOCK_DEFINITIONS: BlockDefinition[] = [
  {
    type: 'header',
    label: 'Header',
    hint: 'Big title text',
    factory: () => ({ id: makeId('blk'), type: 'header', text: 'New heading' }),
  },
  {
    type: 'paragraph',
    label: 'Paragraph',
    hint: 'Body copy',
    factory: () => ({ id: makeId('blk'), type: 'paragraph', text: 'New paragraph text.' }),
  },
  {
    type: 'image',
    label: 'Image',
    hint: 'Image URL + alt',
    factory: () => ({
      id: makeId('blk'),
      type: 'image',
      text: PLACEHOLDER_IMAGE,
      alt: 'Placeholder image',
    }),
  },
  {
    type: 'button',
    label: 'Button',
    hint: 'Label | URL',
    factory: () => ({
      id: makeId('blk'),
      type: 'button',
      text: 'Click Me|https://www.example.com',
    }),
  },
  {
    type: 'divider',
    label: 'Divider',
    hint: 'Horizontal rule',
    factory: () => ({ id: makeId('blk'), type: 'divider', text: '' }),
  },
  {
    type: 'column',
    label: 'Column',
    hint: 'Side-by-side cell',
    factory: () => ({ id: makeId('blk'), type: 'column', text: 'Column content.' }),
  },
  {
    type: 'rawHtml',
    label: 'Raw HTML',
    hint: 'Custom markup',
    factory: () => ({
      id: makeId('blk'),
      type: 'rawHtml',
      text: '<div class="footer">© 2026 Example Company</div>',
    }),
  },
];

export function createBlock(type: KnownBlockType): TemplateBlock {
  const definition = BLOCK_DEFINITIONS.find((entry) => entry.type === type);
  if (!definition) throw new Error(`Unknown block type: ${type}`);
  return definition.factory();
}

/** Parse "Label|URL" button text into its two parts. */
export function parseButtonValue(text: string): { label: string; url: string } {
  const separator = text.indexOf('|');
  if (separator === -1) return { label: text, url: '' };
  return {
    label: text.slice(0, separator),
    url: text.slice(separator + 1),
  };
}

export function formatButtonValue(label: string, url: string): string {
  return `${label}|${url}`;
}

interface RenderBlockOptions {
  /** Substitute {{placeholders}} with sample variable values. */
  resolveVariables: boolean;
  variables: Record<string, string>;
}

export function resolvePlaceholders(
  text: string,
  options: Pick<RenderBlockOptions, 'resolveVariables' | 'variables'>
): string {
  if (!options.resolveVariables) return text;
  return text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (match, key: string) => {
    if (options.variables[key] !== undefined) return options.variables[key];
    return `<span class="ph">${escapeHtml(key)}</span>`;
  });
}

/** HTML fragment for a single block, used by preview and HTML export/render. */
/**
 * Baseline email CSS (see render.ts BASE_EMAIL_CSS) is applied to the canvas
 * with the same low precedence as in the preview: template rules come later
 * and win wherever they conflict.
 */
export const BASE_CANVAS_CSS = [
  '.canvas-body h1 { font-size: 24px; line-height: 1.3; margin: 12px 8px; }',
  '.canvas-body p { font-size: 16px; line-height: 1.55; margin: 8px; }',
  '.canvas-body img { display: block; max-width: 100%; height: auto; margin: 12px auto; }',
  '.canvas-body .button-row { text-align: center; padding: 6px 0 10px; }',
  [
    '.canvas-body a.button {',
    'display: inline-block;',
    'min-height: 24px;',
    'padding: 14px 34px;',
    'font-size: 16px;',
    'font-weight: 600;',
    'line-height: 1.4;',
    'border-radius: 8px;',
    'background: #1a73e8;',
    'color: #ffffff;',
    'text-decoration: none;',
    'cursor: default;',
    'box-sizing: border-box;',
    'max-width: 100%;',
    '}',
  ].join(' '),
  '.canvas-body .divider { border-top: 1px solid #cccccc; margin: 18px 0; }',
  '.canvas-body .column p { margin: 4px 6px; }',
].join('\n');

export function blockToHtml(block: TemplateBlock, options: RenderBlockOptions): string {
  const text = resolvePlaceholders(block.text, options);
  switch (block.type) {
    case 'header':
      return `<h1>${escapeHtml(text)}</h1>`;
    case 'paragraph':
      return `<p>${escapeHtml(text).replace(/\n/g, '<br />')}</p>`;
    case 'image':
      return `<img src="${escapeHtml(safeHref(block.text))}" alt="${escapeHtml(
        block.alt ?? ''
      )}" />`;
    case 'button': {
      const { label, url } = parseButtonValue(block.text);
      const anchor = `<a class="button" href="${escapeHtml(
        safeHref(url)
      )}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
      // Centered wrapper so CTA buttons align center regardless of the
      // surrounding text-align rules in the template stylesheet.
      return `<div class="button-row">${anchor}</div>`;
    }
    case 'divider':
      return '<div class="divider"></div>';
    case 'column':
      return `<div class="column"><p>${escapeHtml(text)}</p></div>`;
    case 'rawHtml':
      return sanitizeHtml(text);
    default:
      // Unknown block type from imported data: render its text as-is, escaped.
      return `<div class="unknown-block"><p>${escapeHtml(text)}</p></div>`;
  }
}

/**
 * Render the full body HTML for the template. Consecutive `column` blocks are
 * grouped into a `.columns` container so the supplied stylesheet (which styles
 * .columns/.column as a two-up layout) applies exactly as in the source data.
 */
export function blocksToBodyHtml(
  blocks: TemplateBlock[],
  options: RenderBlockOptions
): string {
  const parts: string[] = [];
  let columnRun: TemplateBlock[] = [];

  const flushColumns = () => {
    if (columnRun.length === 0) return;
    const cells = columnRun.map((block) => blockToHtml(block, options)).join('\n');
    parts.push(`<div class="columns">\n${cells}\n</div>`);
    columnRun = [];
  };

  blocks.forEach((block) => {
    if (block.type === 'column') {
      columnRun.push(block);
      return;
    }
    flushColumns();
    parts.push(blockToHtml(block, options));
  });
  flushColumns();

  return parts.join('\n');
}

/**
 * Reverse mapping: parse edited HTML back into typed blocks.
 *
 * Recognized top-level nodes map to their block type; anything unrecognized
 * (including grouped `.columns` wrappers, whose children are re-detected as
 * column cells) is preserved either as a typed block when its class/id matches
 * our own markup, or as a rawHtml block carrying the node's outerHTML.
 */
export function bodyHtmlToBlocks(html: string): { blocks: TemplateBlock[]; warnings: string[] } {
  const warnings: string[] = [];
  if (!html.trim()) return { blocks: [], warnings };

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks: TemplateBlock[] = [];

  const pushRaw = (element: Element) => {
    blocks.push({ id: makeId('blk'), type: 'rawHtml', text: element.outerHTML });
  };

  const consume = (element: Element) => {
    const tag = element.tagName.toLowerCase();
    const classAttr = element.getAttribute('class') ?? '';

    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      blocks.push({ id: makeId('blk'), type: 'header', text: element.textContent ?? '' });
      return;
    }
    if (tag === 'p' && !classAttr.includes('column')) {
      blocks.push({
        id: makeId('blk'),
        type: 'paragraph',
        text: (element.textContent ?? '').replace(/\s*\n\s*/g, '\n'),
      });
      return;
    }
    if (tag === 'img') {
      const block: TemplateBlock = {
        id: makeId('blk'),
        type: 'image',
        text: element.getAttribute('src') ?? '',
      };
      const alt = element.getAttribute('alt');
      if (alt) block.alt = alt;
      blocks.push(block);
      return;
    }
    if (tag === 'a' && (classAttr.includes('button') || element.hasAttribute('href'))) {
      blocks.push({
        id: makeId('blk'),
        type: 'button',
        text: formatButtonValue(
          element.textContent ?? '',
          element.getAttribute('href') ?? ''
        ),
      });
      return;
    }
    if (tag === 'hr' || classAttr.includes('divider')) {
      blocks.push({ id: makeId('blk'), type: 'divider', text: '' });
      return;
    }
    if (classAttr.includes('columns')) {
      // Unwrap a column group: each descendant column cell becomes its block.
      const cells = Array.from(element.querySelectorAll('.column'));
      if (cells.length === 0) {
        pushRaw(element);
        return;
      }
      cells.forEach((cell) => {
        blocks.push({
          id: makeId('blk'),
          type: 'column',
          text: (cell.textContent ?? '').trim(),
        });
      });
      return;
    }
    if (classAttr.includes('column')) {
      blocks.push({
        id: makeId('blk'),
        type: 'column',
        text: (element.textContent ?? '').trim(),
      });
      return;
    }
    pushRaw(element);
  };

  Array.from(doc.body.children).forEach((element) => {
    consume(element);
  });

  if (blocks.length === 0) {
    warnings.push(
      'The edited HTML did not contain any recognizable blocks; the template body was not changed.'
    );
  }

  return { blocks, warnings };
}

export function describeBlockType(type: BlockType): string {
  const definition = BLOCK_DEFINITIONS.find((entry) => entry.type === type);
  return definition ? definition.label : `Unknown (${type})`;
}
