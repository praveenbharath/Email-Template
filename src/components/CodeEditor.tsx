import { useEffect, useRef, useState } from 'react';
import type { Dispatch, ReactElement } from 'react';
import { bodyHtmlToBlocks } from '../lib/blocks';
import { renderBodyHtml } from '../lib/render';
import { EmailTemplate } from '../types/template';
import { EditorAction } from '../state/editorStore';

interface CodeEditorProps {
  template: EmailTemplate | null;
  dispatch: Dispatch<EditorAction>;
}

type CodeTab = 'html' | 'css';

/**
 * HTML/CSS editing mode.
 *
 * The textareas are seeded from the current template state and re-seed whenever
 * the template (or its blocks/styles) changes while the user is not editing —
 * that is the visual-editor -> code-editor direction of the sync. Applying an
 * edit parses the markup back into typed blocks (lib/blocks.ts bodyHtmlToBlocks)
 * or commits the CSS string, which is the code-editor -> state/preview
 * direction. One state store backs both modes, so they can never disagree.
 */
export function CodeEditor({ template, dispatch }: CodeEditorProps): ReactElement {
  const [tab, setTab] = useState<CodeTab>('html');
  const [htmlText, setHtmlText] = useState('');
  const [cssText, setCssText] = useState('');
  const focusedRef = useRef(false);

  // Re-seed the editors from template state only when the template object
  // itself changes (every reducer mutation produces a new object) and the user
  // is not typing. Depending on the template reference avoids rebuilding a
  // per-block key string on every render, which was pure overhead.
  useEffect(() => {
    if (focusedRef.current || !template) return;
    setHtmlText(renderBodyHtml(template, { resolveVariables: false, variables: {} }));
    setCssText(template.styles);
  }, [template]);

  if (!template) {
    return (
      <section className="panel code-panel" aria-label="HTML and CSS editor">
        <h2 className="panel-title">HTML / CSS</h2>
        <p className="panel-hint">No template selected.</p>
      </section>
    );
  }

  const applyHtml = () => {
    const { blocks, warnings } = bodyHtmlToBlocks(htmlText);
    if (blocks.length === 0 && htmlText.trim().length > 0) {
      dispatch({
        kind: 'pushNotice',
        notice: { kind: 'warning', message: warnings[0] ?? 'Nothing recognizable to apply from the HTML.' },
      });
      return;
    }
    dispatch({ kind: 'applyBodyHtml', blocks, warnings });
    dispatch({
      kind: 'pushNotice',
      notice: { kind: 'info', message: 'HTML applied; canvas, preview, and export updated.' },
    });
  };

  const applyCss = () => {
    dispatch({ kind: 'applyStyles', styles: cssText });
    dispatch({
      kind: 'pushNotice',
      notice: { kind: 'info', message: 'CSS applied; canvas and preview updated.' },
    });
  };

  return (
    <section className="panel code-panel" aria-label="HTML and CSS editor">
      <div className="code-tabs">
        <button
          type="button"
          className={`btn tab-btn${tab === 'html' ? ' is-active' : ''}`}
          onClick={() => setTab('html')}
        >
          HTML
        </button>
        <button
          type="button"
          className={`btn tab-btn${tab === 'css' ? ' is-active' : ''}`}
          onClick={() => setTab('css')}
        >
          CSS
        </button>
      </div>

      {tab === 'html' ? (
        <>
          <p className="panel-hint">
            Edit the template body markup. Recognized nodes (h1, p, img, a.button, div.divider,
            .column groups) map back to visual blocks; anything else is preserved as a Raw HTML
            block.
          </p>
          <textarea
            className="text-area text-area-code"
            spellCheck={false}
            value={htmlText}
            onFocus={() => (focusedRef.current = true)}
            onBlur={() => (focusedRef.current = false)}
            onChange={(event) => setHtmlText(event.target.value)}
            aria-label="Template HTML"
          />
          <div className="code-actions">
            <button type="button" className="btn btn-primary" onClick={applyHtml}>
              Apply HTML
            </button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                setHtmlText(renderBodyHtml(template, { resolveVariables: false, variables: {} }))
              }
            >
              Reset from canvas
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="panel-hint">
            Template-level CSS (the `styles` field). It is sanitized and scoped for the canvas, and
            used verbatim (sanitized) inside the preview iframe.
          </p>
          <textarea
            className="text-area text-area-code"
            spellCheck={false}
            value={cssText}
            onFocus={() => (focusedRef.current = true)}
            onBlur={() => (focusedRef.current = false)}
            onChange={(event) => setCssText(event.target.value)}
            aria-label="Template CSS"
          />
          <div className="code-actions">
            <button type="button" className="btn btn-primary" onClick={applyCss}>
              Apply CSS
            </button>
            <button type="button" className="btn" onClick={() => setCssText(template.styles)}>
              Reset from canvas
            </button>
          </div>
        </>
      )}
    </section>
  );
}
