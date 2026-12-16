import { useEffect } from 'react';
import type { ReactElement } from 'react';
import rawUserTemplates from './data/userTemplates.json';
import './App.css';

import { BlockPalette } from './components/BlockPalette';
import { CodeEditor } from './components/CodeEditor';
import { EmailCanvas } from './components/EmailCanvas';
import { Inspector } from './components/Inspector';
import { Notices } from './components/Notices';
import { PreviewPane } from './components/PreviewPane';
import { TemplateSelector } from './components/TemplateSelector';
import { Toolbar } from './components/Toolbar';
import { parseTemplatesJson } from './lib/normalize';
import {
  selectCurrentBlock,
  selectCurrentTemplate,
  useEditorReducer,
} from './state/editorStore';

/**
 * Layout: toolbar on top; left column = template selector + block palette;
 * centre = drag-and-drop canvas; right column = inspector, HTML/CSS editor,
 * and the sandboxed live preview. All panels read the same reducer state.
 */
export default function App(): ReactElement {
  const [state, dispatch] = useEditorReducer();

  // Bootstrap from the bundled copy of the supplied user_templates.json.
  useEffect(() => {
    const { templates, notices } = parseTemplatesJson(JSON.stringify(rawUserTemplates));
    dispatch({ kind: 'bootstrap', templates, notices });
  }, [dispatch]);

  const currentTemplate = selectCurrentTemplate(state);
  const currentBlock = selectCurrentBlock(state);

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Email Template Editor</h1>
        <p className="app-subtitle">
          Drag-and-drop email builder — visual editing, HTML/CSS editing, and a sandboxed live
          preview kept in sync from one typed state store.
        </p>
      </header>

      <Toolbar state={state} currentTemplate={currentTemplate} dispatch={dispatch} />
      <Notices notices={state.notices} onDismiss={(noticeId) => dispatch({ kind: 'dismissNotice', noticeId })} />

      <main className="app-workspace">
        <div className="workspace-left">
          <TemplateSelector
            templates={state.templates}
            selectedTemplateId={state.selectedTemplateId}
            onSelect={(templateId) => dispatch({ kind: 'selectTemplate', templateId })}
            onCreate={(template) => dispatch({ kind: 'createTemplate', template })}
          />
          <BlockPalette
            onAddBlock={(type) =>
              dispatch({
                kind: 'addBlock',
                blockType: type,
                index: currentTemplate ? currentTemplate.blocks.length : 0,
              })
            }
          />
        </div>

        <EmailCanvas
          template={currentTemplate}
          selectedBlockId={state.selectedBlockId}
          dispatch={dispatch}
        />

        <div className="workspace-right">
          <Inspector template={currentTemplate} selectedBlock={currentBlock} dispatch={dispatch} />
          <CodeEditor template={currentTemplate} dispatch={dispatch} />
          <PreviewPane template={currentTemplate} />
        </div>
      </main>

      <footer className="app-footer">
        TypeScript + React · bundled sample data: <code>src/data/userTemplates.json</code> (also at{' '}
        <code>public/user_templates.json</code>) · export writes the supplied JSON schema.
      </footer>
    </div>
  );
}
