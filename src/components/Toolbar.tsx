import { useRef, useState } from 'react';
import type { Dispatch, ReactElement } from 'react';
import { JsonViewer } from './JsonViewer';
import {
  downloadJson,
  slugifyFilename,
  templateToWireJsonText,
  templatesToWireJson,
} from '../lib/exportTemplate';
import { parseTemplatesJson } from '../lib/normalize';
import { copyTextToClipboard } from '../lib/clipboard';
import { EmailTemplate } from '../types/template';
import { EditorAction, EditorState } from '../state/editorStore';

interface ToolbarProps {
  state: EditorState;
  currentTemplate: EmailTemplate | null;
  dispatch: Dispatch<EditorAction>;
}

/**
 * Global actions: undo/redo, import JSON (validated + normalized on load),
 * export the current template or the whole collection in the supplied schema,
 * and copy the current template's JSON to the clipboard.
 */
export function Toolbar({ state, currentTemplate, dispatch }: ToolbarProps): ReactElement {
  const importInputRef = useRef<HTMLInputElement>(null);
  const [jsonOpen, setJsonOpen] = useState(false);

  const pushNotice = (message: string, kind: 'info' | 'warning') =>
    dispatch({ kind: 'pushNotice', notice: { kind, message } });

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const { templates, notices } = parseTemplatesJson(text);
      if (templates.length > 0) {
        dispatch({ kind: 'importTemplates', templates, notices, replaceExisting: false });
      } else {
        dispatch({
          kind: 'pushNotice',
          notice: { kind: 'error', message: 'The selected file contained no valid templates.' },
        });
      }
    } catch (error) {
      dispatch({
        kind: 'pushNotice',
        notice: {
          kind: 'error',
          message: `Could not read file: ${error instanceof Error ? error.message : String(error)}`,
        },
      });
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const exportCurrent = () => {
    if (!currentTemplate) return;
    downloadJson(
      `${slugifyFilename(currentTemplate.name)}.json`,
      templateToWireJsonText(currentTemplate)
    );
  };

  const exportAll = () => {
    downloadJson('user_templates_export.json', templatesToWireJson(state.templates));
  };

  const copyCurrent = async () => {
    if (!currentTemplate) return;
    const jsonText = templateToWireJsonText(currentTemplate);
    const outcome = await copyTextToClipboard(jsonText);
    if (outcome === 'failed') {
      dispatch({
        kind: 'pushNotice',
        notice: {
          kind: 'warning',
          message:
            'Clipboard copy was blocked by the browser. Use "Export template JSON" to download the file instead.',
        },
      });
      return;
    }
    dispatch({
      kind: 'pushNotice',
      notice: {
        kind: 'info',
        message: `Template JSON copied (${jsonText.length.toLocaleString()} characters). Paste it anywhere with Ctrl+V.`,
      },
    });
  };

  return (
    <div className="toolbar" role="toolbar" aria-label="Editor actions">
      <button
        type="button"
        className="btn"
        disabled={state.past.length === 0}
        onClick={() => dispatch({ kind: 'undo' })}
        title="Undo the last change"
      >
        ↶ Undo
      </button>
      <button
        type="button"
        className="btn"
        disabled={state.future.length === 0}
        onClick={() => dispatch({ kind: 'redo' })}
        title="Redo"
      >
        ↷ Redo
      </button>
      <span className="toolbar-separator" />
      <button type="button" className="btn" onClick={() => importInputRef.current?.click()}>
        Import JSON…
      </button>
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          void handleImportFile(file);
        }}
      />
      <button type="button" className="btn" onClick={() => setJsonOpen(true)} disabled={!currentTemplate}>
        View JSON
      </button>
      <button type="button" className="btn" onClick={copyCurrent} disabled={!currentTemplate}>
        Copy JSON
      </button>
      <button type="button" className="btn" onClick={exportCurrent} disabled={!currentTemplate}>
        Export template JSON
      </button>
      <button type="button" className="btn" onClick={exportAll} disabled={state.templates.length === 0}>
        Export all templates
      </button>
      <span className="toolbar-separator" />
      <span className="toolbar-status">
        {state.templates.length} templates loaded · undo steps: {state.past.length}
      </span>
      {jsonOpen && (
        <JsonViewer
          template={currentTemplate}
          onClose={() => setJsonOpen(false)}
          onNotice={pushNotice}
        />
      )}
    </div>
  );
}
