import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import {
  DEFAULT_PREVIEW_VARIABLES,
  renderPreviewDocument,
} from '../lib/render';
import { EmailTemplate } from '../types/template';

interface PreviewPaneProps {
  template: EmailTemplate | null;
}

type PreviewWidth = 'desktop' | 'mobile';

/**
 * Live preview: a sandboxed iframe (sandbox="" — scripts disabled, no
 * same-origin access) whose document is regenerated from template state on
 * every render. Desktop/mobile widths simulate common client viewports and
 * `{{placeholder}}` variables can be resolved with sample values.
 */
export function PreviewPane({ template }: PreviewPaneProps): ReactElement {
  const [width, setWidth] = useState<PreviewWidth>('desktop');
  const [resolveVariables, setResolveVariables] = useState(false);

  const documentHtml = useMemo(
    () =>
      template
        ? renderPreviewDocument(template, {
          resolveVariables,
          variables: DEFAULT_PREVIEW_VARIABLES,
        })
        : '',
    [template, resolveVariables]
  );

  return (
    <section className="panel preview-panel" aria-label="Email preview">
      <div className="preview-toolbar">
        <h2 className="panel-title">Preview</h2>
        <div className="preview-toolbar-actions">
          <label className="toggle">
            <input
              type="checkbox"
              checked={resolveVariables}
              onChange={(event) => setResolveVariables(event.target.checked)}
            />
            <span>Resolve variables</span>
          </label>
          <button
            type="button"
            className={`btn tab-btn${width === 'desktop' ? ' is-active' : ''}`}
            onClick={() => setWidth('desktop')}
          >
            Desktop
          </button>
          <button
            type="button"
            className={`btn tab-btn${width === 'mobile' ? ' is-active' : ''}`}
            onClick={() => setWidth('mobile')}
          >
            Mobile
          </button>
        </div>
      </div>
      {!template && <p className="panel-hint">No template selected.</p>}
      {template && (
        <>
          <div className={`preview-stage preview-${width}`}>
            <div className={`device-frame device-${width}`}>
              {width === 'desktop' && <div className="device-frame-bar" aria-hidden="true" />}
              <iframe
                className="preview-iframe"
                title={`Email preview for ${template.name}`}
                sandbox=""
                srcDoc={documentHtml}
              />
            </div>
          </div>
          <p className="preview-caption">
            {width === 'desktop'
              ? 'Desktop preview · content width 600px'
              : 'Mobile preview · content width 375px (columns stack, buttons and images go full-width)'}
          </p>
        </>
      )}
    </section>
  );
}
