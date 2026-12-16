/**
 * Editor state: one typed reducer with undo/redo history.
 *
 * The single source of truth is `templates` (plus selection and notices).
 * Every mutation goes through an action, so visual edits, code edits, and
 * preview all read the same state and can never drift apart. Undo/redo is
 * implemented with past/future snapshot stacks (capped) taken before each
 * mutating action.
 */

import { useReducer } from 'react';
import { makeId } from '../lib/id';
import {
  EmailTemplate,
  KnownBlockType,
  LoadNotice,
  TemplateBlock,
} from '../types/template';

export interface EditorState {
  templates: EmailTemplate[];
  selectedTemplateId: string | null;
  selectedBlockId: string | null;
  past: EditorSnapshot[];
  future: EditorSnapshot[];
  notices: LoadNotice[];
}

interface EditorSnapshot {
  templates: EmailTemplate[];
  selectedTemplateId: string | null;
  selectedBlockId: string | null;
}

export type EditorAction =
  | { kind: 'bootstrap'; templates: EmailTemplate[]; notices: LoadNotice[] }
  | { kind: 'selectTemplate'; templateId: string | null }
  | { kind: 'selectBlock'; blockId: string | null }
  | { kind: 'createTemplate'; template: EmailTemplate }
  | { kind: 'importTemplates'; templates: EmailTemplate[]; notices: LoadNotice[]; replaceExisting: boolean }
  | { kind: 'addBlock'; blockType: KnownBlockType; index: number }
  | { kind: 'moveBlock'; blockId: string; index: number }
  | { kind: 'duplicateBlock'; blockId: string }
  | { kind: 'removeBlock'; blockId: string }
  | { kind: 'updateBlock'; blockId: string; patch: Partial<TemplateBlock> }
  | { kind: 'updateTemplate'; patch: Partial<EmailTemplate> }
  | { kind: 'updateMetadata'; patch: Record<string, unknown> }
  | { kind: 'applyStyles'; styles: string }
  | { kind: 'applyBodyHtml'; blocks: TemplateBlock[]; warnings: string[] }
  | { kind: 'undo' }
  | { kind: 'redo' }
  | { kind: 'pushNotice'; notice: Omit<LoadNotice, 'id'> }
  | { kind: 'dismissNotice'; noticeId: string };

const HISTORY_LIMIT = 50;

function cloneSnapshot(state: EditorState): EditorSnapshot {
  return {
    templates: JSON.parse(JSON.stringify(state.templates)) as EmailTemplate[],
    selectedTemplateId: state.selectedTemplateId,
    selectedBlockId: state.selectedBlockId,
  };
}

function restoreSnapshot(state: EditorState, snapshot: EditorSnapshot): EditorState {
  return {
    ...state,
    templates: snapshot.templates,
    selectedTemplateId: snapshot.selectedTemplateId,
    selectedBlockId: snapshot.selectedBlockId,
  };
}

function notice(kind: LoadNotice['kind'], message: string): LoadNotice {
  return { id: makeId('note'), kind, message };
}

/** Apply an edit to the currently selected template, leaving others untouched. */
function editSelected(
  state: EditorState,
  edit: (template: EmailTemplate) => EmailTemplate
): EditorState {
  if (state.selectedTemplateId === null) return state;
  const templates = state.templates.map((template) =>
    template._id === state.selectedTemplateId ? edit(template) : template
  );
  return { ...state, templates };
}

/** Wrap a mutating reducer branch with history bookkeeping. */
function withHistory(state: EditorState, mutate: (current: EditorState) => EditorState): EditorState {
  const next = mutate(state);
  return {
    ...next,
    past: [...state.past, cloneSnapshot(state)].slice(-HISTORY_LIMIT),
    future: [],
  };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.kind) {
    case 'bootstrap': {
      const selectedId = action.templates[0]?._id ?? null;
      return {
        ...state,
        templates: action.templates,
        selectedTemplateId: selectedId,
        selectedBlockId: action.templates[0]?.blocks[0]?.id ?? null,
        notices: action.notices,
        past: [],
        future: [],
      };
    }
    case 'selectTemplate': {
      const template = state.templates.find((entry) => entry._id === action.templateId) ?? null;
      return {
        ...state,
        selectedTemplateId: template ? template._id : null,
        selectedBlockId: template?.blocks[0]?.id ?? null,
      };
    }
    case 'selectBlock':
      return { ...state, selectedBlockId: action.blockId };
    case 'createTemplate':
      return withHistory(state, (current) => ({
        ...current,
        templates: [...current.templates, action.template],
        selectedTemplateId: action.template._id,
        selectedBlockId: null,
      }));
    case 'importTemplates':
      return withHistory(state, (current) => ({
        ...current,
        templates: action.replaceExisting
          ? action.templates
          : [...current.templates, ...action.templates],
        selectedTemplateId: action.templates[0]?._id ?? current.selectedTemplateId,
        selectedBlockId: null,
        notices: [...current.notices, ...action.notices],
      }));
    case 'addBlock': {
      const created = makeBlockForType(action.blockType);
      return withHistory(state, (current) => {
        const edited = editSelected(current, (template) => {
          const blocks = [...template.blocks];
          const insertAt = Math.max(0, Math.min(action.index, blocks.length));
          blocks.splice(insertAt, 0, created);
          return { ...template, blocks };
        });
        return setSelectedBlock(edited, created.id);
      });
    }
    case 'moveBlock':
      return withHistory(state, (current) =>
        editSelected(current, (template) => {
          const from = template.blocks.findIndex((block) => block.id === action.blockId);
          if (from === -1) return template;
          const blocks = [...template.blocks];
          const [moved] = blocks.splice(from, 1);
          const insertAt = Math.max(0, Math.min(action.index, blocks.length));
          blocks.splice(insertAt, 0, moved);
          return { ...template, blocks };
        })
      );
    case 'duplicateBlock':
      return withHistory(state, (current) =>
        editSelected(current, (template) => {
          const index = template.blocks.findIndex((block) => block.id === action.blockId);
          if (index === -1) return template;
          const source = template.blocks[index];
          const copy: TemplateBlock = {
            ...JSON.parse(JSON.stringify(source)) as TemplateBlock,
            id: makeId('blk'),
          };
          const blocks = [...template.blocks];
          blocks.splice(index + 1, 0, copy);
          return { ...template, blocks };
        })
      );
    case 'removeBlock': {
      const selectedGone = state.selectedBlockId === action.blockId;
      const next = editSelected(state, (template) => ({
        ...template,
        blocks: template.blocks.filter((block) => block.id !== action.blockId),
      }));
      return withHistory(state, () => ({
        ...next,
        selectedBlockId: selectedGone ? null : next.selectedBlockId,
      }));
    }
    case 'updateBlock':
      return withHistory(state, (current) =>
        editSelected(current, (template) => ({
          ...template,
          blocks: template.blocks.map((block) =>
            block.id === action.blockId ? { ...block, ...action.patch, id: block.id } : block
          ),
        }))
      );
    case 'updateTemplate':
      return withHistory(state, (current) => ({
        ...editSelected(current, (template) => ({ ...template, ...action.patch })),
      }));
    case 'updateMetadata':
      return withHistory(state, (current) =>
        editSelected(current, (template) => ({
          ...template,
          metadata: { ...template.metadata, ...action.patch },
        }))
      );
    case 'applyStyles':
      return withHistory(state, (current) =>
        editSelected(current, (template) => ({ ...template, styles: action.styles }))
      );
    case 'applyBodyHtml': {
      const next = editSelected(state, (template) => ({ ...template, blocks: action.blocks }));
      return withHistory(state, () => ({
        ...next,
        notices: [
          ...next.notices,
          ...action.warnings.map((message) => notice('warning', message)),
        ],
      }));
    }

    case 'undo': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        ...state,
        ...restoreSnapshot(state, previous),
        past: state.past.slice(0, -1),
        future: [cloneSnapshot(state), ...state.future].slice(0, HISTORY_LIMIT),
      };
    }
    case 'redo': {
      if (state.future.length === 0) return state;
      const nextSnapshot = state.future[0];
      return {
        ...state,
        ...restoreSnapshot(state, nextSnapshot),
        past: [...state.past, cloneSnapshot(state)].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
      };
    }
    case 'pushNotice':
      return {
        ...state,
        notices: [...state.notices, { ...action.notice, id: makeId('note') }],
      };
    case 'dismissNotice':
      return { ...state, notices: state.notices.filter((entry) => entry.id !== action.noticeId) };
    default:
      return state;
  }
}

function setSelectedBlock(state: EditorState, blockId: string): EditorState {
  return { ...state, selectedBlockId: blockId };
}

function makeBlockForType(type: KnownBlockType): TemplateBlock {
  // Local factory duplicated from lib/blocks to keep the reducer dependency-free.
  const defaults: Record<KnownBlockType, Omit<TemplateBlock, 'id'>> = {
    header: { type: 'header', text: 'New heading' },
    paragraph: { type: 'paragraph', text: 'New paragraph text.' },
    image: {
      type: 'image',
      text: 'https://placehold.co/600x200/1a73e8/ffffff?text=Hero+Image',
      alt: 'Placeholder image',
    },
    button: { type: 'button', text: 'Click Me|https://www.example.com' },
    divider: { type: 'divider', text: '' },
    column: { type: 'column', text: 'Column content.' },
    rawHtml: { type: 'rawHtml', text: '<div class="footer">© 2026 Example Company</div>' },
  };
  return { id: makeId('blk'), ...defaults[type] };
}

export function createInitialEditorState(): EditorState {
  return {
    templates: [],
    selectedTemplateId: null,
    selectedBlockId: null,
    past: [],
    future: [],
    notices: [],
  };
}

export function selectCurrentTemplate(state: EditorState): EmailTemplate | null {
  if (state.selectedTemplateId === null) return null;
  return state.templates.find((template) => template._id === state.selectedTemplateId) ?? null;
}

export function selectCurrentBlock(state: EditorState): TemplateBlock | null {
  const template = selectCurrentTemplate(state);
  if (!template || state.selectedBlockId === null) return null;
  return template.blocks.find((block) => block.id === state.selectedBlockId) ?? null;
}

/** Thin hook wrapper; App owns the reducer instance. */
export function useEditorReducer() {
  return useReducer(editorReducer, undefined, createInitialEditorState);
}
