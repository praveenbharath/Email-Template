import { useEffect, useRef, useState } from 'react';
import type { Dispatch, ReactElement } from 'react';
import { formatButtonValue, parseButtonValue } from '../lib/blocks';
import { EmailTemplate, TemplateBlock } from '../types/template';
import { EditorAction } from '../state/editorStore';

interface InspectorProps {
  template: EmailTemplate | null;
  selectedBlock: TemplateBlock | null;
  dispatch: Dispatch<EditorAction>;
}

/**
 * Draft-commit hook.
 *
 * Text edits used to dispatch on every keystroke; each dispatch clones the
 * whole template list into the undo history, so fast typing caused a burst of
 * full-state clones and re-renders. Drafts now commit debounced (and on blur),
 * which keeps the preview effectively live while collapsing keystrokes into a
 * single state mutation per pause.
 */
function useDraftCommit(
  value: string,
  commit: (next: string) => void,
  delayMs = 350
): [string, (next: string) => void, () => void] {
  const [draft, setDraft] = useState(value);
  const commitRef = useRef(commit);
  commitRef.current = commit;

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (draft === value) return;
    const timer = window.setTimeout(() => commitRef.current(draft), delayMs);
    return () => window.clearTimeout(timer);
  }, [draft, value, delayMs]);

  const flush = () => {
    if (draft !== value) commitRef.current(draft);
  };

  return [draft, setDraft, flush];
}

function tagsToText(tags: string[]): string {
  return tags.join(', ');
}

function textToTags(text: string): string[] {
  return text
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
}

function TextField({
  label,
  value,
  rows,
  commit,
  code = false,
}: {
  label: string;
  value: string;
  rows?: number;
  commit: (next: string) => void;
  code?: boolean;
}): ReactElement {
  const [draft, setDraft, flush] = useDraftCommit(value, commit);
  return (
    <label className="field">
      <span>{label}</span>
      <textarea
        className={`text-area${code ? ' text-area-code' : ''}`}
        rows={rows ?? 4}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={flush}
      />
    </label>
  );
}

function TextInputField({
  label,
  value,
  commit,
}: {
  label: string;
  value: string;
  commit: (next: string) => void;
}): ReactElement {
  const [draft, setDraft, flush] = useDraftCommit(value, commit);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        className="text-input"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={flush}
      />
    </label>
  );
}

/**
 * Right-hand inspector: template metadata plus per-block property editors for
 * the block types defined in the assignment (text for header/paragraph, URL +
 * alt for images, label|URL for buttons, markup for raw HTML).
 */
export function Inspector({ template, selectedBlock, dispatch }: InspectorProps): ReactElement {
  if (!template) {
    return (
      <section className="panel inspector-panel" aria-label="Inspector">
        <h2 className="panel-title">Properties</h2>
        <p className="panel-hint">No template selected.</p>
      </section>
    );
  }

  const updateBlock = (patch: Partial<TemplateBlock>) => {
    if (!selectedBlock) return;
    dispatch({ kind: 'updateBlock', blockId: selectedBlock.id, patch });
  };

  const buttonParts = selectedBlock ? parseButtonValue(selectedBlock.text) : null;

  return (
    <section className="panel inspector-panel" aria-label="Inspector">
      <h2 className="panel-title">Template properties</h2>
      <TextInputField
        label="Name"
        value={template.name}
        commit={(name) => dispatch({ kind: 'updateTemplate', patch: { name } })}
      />
      <TextInputField
        label="Description"
        value={template.description ?? ''}
        commit={(description) => dispatch({ kind: 'updateTemplate', patch: { description } })}
      />
      <label className="field">
        <span>Status</span>
        <select
          className="text-input"
          value={template.status ?? 'DRAFT'}
          onChange={(event) => dispatch({ kind: 'updateTemplate', patch: { status: event.target.value } })}
        >
          {['DRAFT', 'PUBLISHED', 'ARCHIVED'].map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </label>
      <TextInputField
        label="Category"
        value={template.metadata?.category ?? ''}
        commit={(category) => dispatch({ kind: 'updateMetadata', patch: { category } })}
      />
      <TextInputField
        label="Tags (comma separated)"
        value={tagsToText(template.metadata?.tags ?? [])}
        commit={(text) => dispatch({ kind: 'updateMetadata', patch: { tags: textToTags(text) } })}
      />

      <h2 className="panel-title">Block properties</h2>
      {!selectedBlock && (
        <p className="panel-hint">Select a block on the canvas to edit its properties.</p>
      )}
      {selectedBlock && (
        <div className="block-editor">
          <p className="panel-hint">
            Editing <strong>{selectedBlock.type}</strong> block.
          </p>

          {(selectedBlock.type === 'header' ||
            selectedBlock.type === 'paragraph' ||
            selectedBlock.type === 'column') && (
            <TextField
              label="Text"
              rows={selectedBlock.type === 'header' ? 2 : 5}
              value={selectedBlock.text}
              commit={(text) => updateBlock({ text })}
            />
          )}

          {selectedBlock.type === 'image' && (
            <>
              <TextInputField
                label="Image source URL"
                value={selectedBlock.text}
                commit={(text) => updateBlock({ text })}
              />
              <TextInputField
                label="Alt text"
                value={selectedBlock.alt ?? ''}
                commit={(alt) => updateBlock({ alt })}
              />
              <img
                className="image-preview-thumb"
                src={selectedBlock.text}
                alt={selectedBlock.alt ?? ''}
              />
            </>
          )}

          {selectedBlock.type === 'button' && buttonParts && (
            <>
              <TextInputField
                label="Label"
                value={buttonParts.label}
                commit={(label) => updateBlock({ text: formatButtonValue(label, buttonParts.url) })}
              />
              <TextInputField
                label="Destination URL"
                value={buttonParts.url}
                commit={(url) => updateBlock({ text: formatButtonValue(buttonParts.label, url) })}
              />
            </>
          )}

          {selectedBlock.type === 'rawHtml' && (
            <TextField
              label="HTML content (sanitized before preview)"
              rows={10}
              code
              value={selectedBlock.text}
              commit={(text) => updateBlock({ text })}
            />
          )}

          {selectedBlock.type === 'divider' && (
            <p className="panel-hint">A divider has no editable properties.</p>
          )}
        </div>
      )}
    </section>
  );
}
