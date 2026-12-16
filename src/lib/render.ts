/**
 * Rendering helpers that turn a template into the email preview document.
 *
 * The preview is a complete HTML document rendered inside a sandboxed iframe.
 * Body content is emitted inside a table-based wrapper (the classic email
 * layout pattern) so desktop/mobile widths behave like a real email client,
 * and the template-level CSS is included verbatim — after sanitization.
 */

import { blocksToBodyHtml } from './blocks';
import { sanitizeCss } from './sanitize';
import { EmailTemplate, PreviewVariables } from '../types/template';

export const DEFAULT_PREVIEW_VARIABLES: PreviewVariables = {
  firstName: 'Alex',
  lastName: 'Taylor',
  company: 'Example Company',
  email: 'alex@example.com',
};

/**
 * Baseline email CSS, emitted before the template's own stylesheet so
 * template rules override these defaults wherever they specify something.
 * It guarantees centered, sensibly sized CTA buttons and readable type even
 * for templates whose CSS omits those rules (one supplied template styles
 * bare `a` but no `a.button`).
 */
export const BASE_EMAIL_CSS = [
  'body { margin: 0; padding: 0; }',
  '.email-container td { text-align: left; }',
  'h1 { font-size: 24px; line-height: 1.3; margin: 18px 12px; }',
  'p { font-size: 16px; line-height: 1.55; margin: 10px 12px; }',
  'img { display: block; max-width: 100%; height: auto; margin: 16px auto; }',
  '.button-row { text-align: center; padding: 8px 0 16px; }',
  [
    'a.button {',
    'display: inline-block;',
    'min-height: 24px;',
    'padding: 14px 34px;',
    'font-size: 16px;',
    'font-weight: 600;',
    'line-height: 1.4;',
    'letter-spacing: 0.02em;',
    'border-radius: 8px;',
    'background: #1a73e8;',
    'color: #ffffff;',
    'text-decoration: none;',
    'margin: 10px auto;',
    'box-sizing: border-box;',
    'max-width: 100%;',
    '}',
  ].join(' '),
  '.divider { border-top: 1px solid #cccccc; margin: 20px 0; }',
  '.footer { font-size: 12px; color: #888888; text-align: center; margin-top: 20px; }',
  '.columns { width: 100%; }',
  '.column { display: inline-block; width: 50%; vertical-align: top; box-sizing: border-box; padding: 10px; }',
  // Mobile baseline: mirrors what a responsive email template should do on
  // a ~375px viewport. Emitted before the template CSS, so a template that
  // ships its own media queries still wins.
  [
    '@media (max-width: 480px) {',
    '.email-container { width: 100% !important; max-width: 100% !important; }',
    '.column { display: block !important; width: 100% !important; padding: 6px 0 !important; }',
    'h1 { font-size: 20px !important; }',
    'p { font-size: 15px !important; }',
    'a.button { display: block !important; width: 84% !important; padding: 14px 16px !important; margin: 12px auto !important; }',
    'img { width: 100% !important; max-width: 100% !important; }',
    '}',
  ].join(' '),
].join('\n');

export interface PreviewRenderOptions {
  resolveVariables: boolean;
  variables: PreviewVariables;
}

/** HTML body markup for the template (also feeds the HTML code editor). */
export function renderBodyHtml(template: EmailTemplate, options: PreviewRenderOptions): string {
  return blocksToBodyHtml(template.blocks, {
    resolveVariables: options.resolveVariables,
    variables: options.variables,
  });
}

/**
 * Full preview document. Table-based outer structure keeps the preview honest
 * about how email clients lay content out, while the user's CSS still styles
 * body/h1/p/a.button/img/.footer as it does in the source data.
 */
export function renderPreviewDocument(
  template: EmailTemplate,
  options: PreviewRenderOptions
): string {
  const bodyHtml = renderBodyHtml(template, options);
  const css = sanitizeCss(template.styles);
  return [
    '<!DOCTYPE html>',
    '<html>',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<base target="_blank" />',
    `<style>${BASE_EMAIL_CSS}</style>`,
    `<style>${css}</style>`,
    '</head>',
    '<body>',
    '<table role="presentation" class="email-root" width="100%" cellpadding="0" cellspacing="0" border="0">',
    '<tr><td align="center" style="padding: 0;">',
    '<table role="presentation" class="email-container" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; width: 100%;">',
    `<tr><td>${bodyHtml}</td></tr>`,
    '</table>',
    '</td></tr>',
    '</table>',
    '</body>',
    '</html>',
  ].join('\n');
}
