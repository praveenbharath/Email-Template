/**
 * Serialization back to the supplied JSON schema.
 *
 * Block-level editor extensions (our internal `id`, and `alt` for images) are
 * mapped back onto the wire format: `id` is dropped, `alt` is kept for image
 * blocks when present (schema-compatible: consumers ignore unknown fields,
 * and alt text was an explicitly allowed extension point). Version is bumped
 * and updatedAt refreshed so exports behave like a real save.
 */

import { EmailTemplate, TemplateBlock } from '../types/template';

interface WireBlock {
  type: string;
  text: string;
  alt?: string;
}

function toWireBlock(block: TemplateBlock): WireBlock {
  const wire: WireBlock = { type: block.type, text: block.text };
  if (block.type === 'image' && typeof block.alt === 'string' && block.alt.length > 0) {
    wire.alt = block.alt;
  }
  return wire;
}

function bumpVersion(template: EmailTemplate): { $numberLong: string } {
  const raw = template.version?.$numberLong;
  const current = typeof raw === 'string' && /^\d+$/.test(raw) ? parseInt(raw, 10) : 1;
  return { $numberLong: String(current + 1) };
}

export function templateToWireJson(template: EmailTemplate): Record<string, unknown> {
  const now = { $date: new Date().toISOString() };
  const wire: Record<string, unknown> = {
    _id: template._id,
    orgId: template.orgId ?? 'org_local',
    name: template.name,
    description: template.description ?? '',
    status: template.status ?? 'DRAFT',
    version: bumpVersion(template),
    folderId: template.folderId ?? 'folder_local',
    blocks: template.blocks.map(toWireBlock),
    styles: template.styles,
    metadata: {
      ...template.metadata,
      updatedAt: now,
    },
    createdBy: template.createdBy ?? 'user_local',
    createdAt: template.createdAt ?? now,
    updatedAt: now,
  };
  if (template._class) wire._class = template._class;
  if (template.assetId) wire.assetId = template.assetId;
  return wire;
}

export function templatesToWireJson(templates: EmailTemplate[]): string {
  const payload = templates.map(templateToWireJson);
  return JSON.stringify(payload, null, 2);
}

export function templateToWireJsonText(template: EmailTemplate): string {
  return JSON.stringify(templateToWireJson(template), null, 2);
}

/** Trigger a client-side download of the JSON text. */
export function downloadJson(filename: string, jsonText: string): void {
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugifyFilename(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return slug || 'template';
}
