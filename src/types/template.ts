/**
 * Domain types for the email template editor.
 *
 * The supplied JSON (user_templates.json) is a Mongo-ish export: dates come as
 * { $date: "..." } or { $numberLong: "..." } wrappers, and every block is a
 * flat { type, text } object. These types model that shape faithfully while
 * giving the editor a strict, known core (block types, template fields).
 */

/** Block types that the editor understands natively. */
export type KnownBlockType =
  | 'header'
  | 'paragraph'
  | 'image'
  | 'button'
  | 'divider'
  | 'column'
  | 'rawHtml';

/**
 * A block's `type` is still a string at the data boundary (unknown types must
 * survive a load/save round trip), but code that consumes blocks narrows to
 * KnownBlockType and treats everything else as a passthrough/raw block.
 */
export type BlockType = KnownBlockType | (string & {});

/** Mongo-style wrappers found in the supplied export. */
export interface VersionValue {
  $numberLong?: string;
}

export type DateValue =
  | string
  | number
  | { $date?: string }
  | { $numberLong?: string }
  | null
  | undefined;

export interface Ownership {
  type?: string;
  orgId?: string;
  userId?: string;
}

export interface TemplateMetadata {
  category?: string;
  tags?: string[];
  ownership?: Ownership;
  createdBy?: string;
  createdAt?: DateValue;
  updatedAt?: DateValue;
  /** Passthrough for any other metadata keys present in the source JSON. */
  [key: string]: unknown;
}

/**
 * A content block. The export format only persists { type, text }; `alt` is an
 * editor extension for image accessibility and is dropped on export unless set.
 */
export interface TemplateBlock {
  id: string;
  type: BlockType;
  text: string;
  /** Alt text for image blocks (editor extension). */
  alt?: string;
}

/** The editor's canonical representation of one template. */
export interface EmailTemplate {
  _id: string;
  orgId?: string;
  name: string;
  description?: string;
  status?: string;
  version?: VersionValue;
  folderId?: string;
  blocks: TemplateBlock[];
  styles: string;
  metadata: TemplateMetadata;
  createdBy?: string;
  createdAt?: DateValue;
  updatedAt?: DateValue;
  _class?: string;
  assetId?: string;
  /** Passthrough for fields we do not model explicitly. */
  [key: string]: unknown;
}

/** Raw JSON value before normalization. */
export type UnknownJson = unknown;

export interface LoadNotice {
  id: string;
  kind: 'warning' | 'error' | 'info';
  message: string;
}

/** Sample values used when previewing {{placeholder}} variables. */
export interface PreviewVariables {
  [key: string]: string;
}
