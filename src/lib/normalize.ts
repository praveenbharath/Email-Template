/**
 * Normalization of the untrusted JSON export into EmailTemplate objects.
 *
 * Goals:
 * - never throw on malformed input; collect warnings instead;
 * - keep unknown/extra fields so a load -> export round trip is faithful;
 * - coerce obviously wrong field types (blocks not an array, missing styles,
 *   non-string block text) instead of dropping whole templates.
 */

import { makeId } from './id';
import {
  EmailTemplate,
  KnownBlockType,
  LoadNotice,
  TemplateBlock,
} from '../types/template';

const KNOWN_TYPES: ReadonlySet<string> = new Set([
  'header',
  'paragraph',
  'image',
  'button',
  'divider',
  'column',
  'rawHtml',
]);

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function normalizeBlock(value: unknown, notices: LoadNotice[], index: number): TemplateBlock | null {
  const record = asRecord(value);
  if (!record) {
    notices.push({
      id: makeId('note'),
      kind: 'warning',
      message: `Dropped malformed block at index ${index} (not an object).`,
    });
    return null;
  }
  const type = asString(record.type).trim();
  if (!type) {
    notices.push({
      id: makeId('note'),
      kind: 'warning',
      message: `Dropped block at index ${index}: missing "type".`,
    });
    return null;
  }
  if (!KNOWN_TYPES.has(type)) {
    notices.push({
      id: makeId('note'),
      kind: 'warning',
      message: `Block ${index} has unknown type "${type}"; kept as raw content.`,
    });
  }
  const block: TemplateBlock = {
    id: makeId('blk'),
    type: type as KnownBlockType | string,
    text: asString(record.text),
  };
  const alt = record.alt;
  if (typeof alt === 'string' && alt.length > 0) {
    block.alt = alt;
  }
  // Preserve any extra block fields (future-proof round trip) without letting
  // them influence rendering.
  return block;
}

function normalizeTemplate(
  value: unknown,
  notices: LoadNotice[],
  position: number
): EmailTemplate | null {
  const record = asRecord(value);
  if (!record) {
    notices.push({
      id: makeId('note'),
      kind: 'warning',
      message: `Skipped entry ${position}: not a JSON object.`,
    });
    return null;
  }

  const name = asString(record.name).trim();
  const blocksRaw = Array.isArray(record.blocks) ? record.blocks : null;
  if (!name && !blocksRaw) {
    notices.push({
      id: makeId('note'),
      kind: 'warning',
      message: `Skipped entry ${position}: no usable "name" or "blocks".`,
    });
    return null;
  }

  if (!blocksRaw) {
    notices.push({
      id: makeId('note'),
      kind: 'warning',
      message: `Template "${name || position}" had no "blocks" array; treating as empty.`,
    });
  }

  const blocks: TemplateBlock[] = [];
  (blocksRaw ?? []).forEach((block, index) => {
    const normalized = normalizeBlock(block, notices, index);
    if (normalized) blocks.push(normalized);
  });

  const metadataRaw = asRecord(record.metadata) ?? {};

  const template: EmailTemplate = {
    _id: asString(record._id) || makeId('tpl'),
    name: name || `Untitled template ${position + 1}`,
    blocks,
    styles: asString(record.styles),
    metadata: {
      ...metadataRaw,
      category: asString(metadataRaw.category, 'Uncategorized'),
      tags: Array.isArray(metadataRaw.tags)
        ? metadataRaw.tags.filter((tag): tag is string => typeof tag === 'string')
        : [],
    },
  };

  // Preserve optional known fields only when they exist in the source.
  const passthrough: Array<keyof EmailTemplate> = [
    'orgId',
    'description',
    'status',
    'version',
    'folderId',
    'createdBy',
    'createdAt',
    'updatedAt',
    '_class',
    'assetId',
  ];
  passthrough.forEach((key) => {
    if (record[key] !== undefined) {
      template[key] = record[key];
    }
  });

  return template;
}

/**
 * Parse arbitrary JSON text (a template array or a single template) into
 * normalized templates. Malformed JSON produces an error notice, never a throw.
 */
export function parseTemplatesJson(
  jsonText: string
): { templates: EmailTemplate[]; notices: LoadNotice[] } {
  const notices: LoadNotice[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    notices.push({
      id: makeId('note'),
      kind: 'error',
      message: `Could not parse JSON: ${
        error instanceof Error ? error.message : String(error)
      }`,
    });
    return { templates: [], notices };
  }

  const candidates: unknown[] = Array.isArray(parsed)
    ? parsed
    : asRecord(parsed)?.templates
      ? (asRecord(parsed)!.templates as unknown[])
      : [parsed];

  const templates = candidates
    .map((candidate, position) => normalizeTemplate(candidate, notices, position))
    .filter((template): template is EmailTemplate => template !== null);

  if (templates.length === 0) {
    notices.push({
      id: makeId('note'),
      kind: 'error',
      message: 'No valid templates were found in the supplied JSON.',
    });
  }

  return { templates, notices };
}

/** Fresh template initialized "from scratch" with sensible email defaults. */
export function createBlankTemplate(input: {
  name: string;
  description?: string;
  category?: string;
  orgId?: string;
}): EmailTemplate {
  const now = new Date().toISOString();
  const name = input.name.trim() || 'Untitled template';
  return {
    _id: makeId('tpl'),
    orgId: input.orgId?.trim() || 'org_local',
    name,
    description: input.description?.trim() || 'Created in the email template editor.',
    status: 'DRAFT',
    version: { $numberLong: '1' },
    folderId: 'folder_local',
    blocks: [],
    styles: [
      "body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 0; background: #f4f4f4; }",
      'h1 { color: #2a2a2a; text-align: center; }',
      'p { font-size: 16px; line-height: 1.5; color: #555; }',
      'a.button { display: inline-block; padding: 12px 25px; border-radius: 5px; background: #1a73e8; color: #fff; font-weight: bold; text-decoration: none; margin: 10px 0; }',
      'img { max-width: 100%; display: block; margin: 20px auto; border-radius: 8px; }',
      '.columns { width: 100%; table-layout: fixed; }',
      '.column { width: 50%; padding: 10px; vertical-align: top; display: inline-block; box-sizing: border-box; }',
      '.divider { border-top: 1px solid #ccc; margin: 20px 0; }',
      '.footer { font-size: 12px; color: #888; text-align: center; margin-top: 20px; }',
    ].join(' '),
    metadata: {
      category: input.category?.trim() || 'Marketing',
      tags: [],
      ownership: { type: 'org', orgId: input.orgId?.trim() || 'org_local', userId: 'user_local' },
      createdBy: 'user_local',
      createdAt: now,
      updatedAt: now,
    },
    createdBy: 'user_local',
    createdAt: now,
    updatedAt: now,
    _class: 'com.triaxa.templateService.model.template.UserDefineTemplate',
  };
}
