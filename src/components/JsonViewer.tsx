import { useEffect } from 'react';
import type { ReactElement } from 'react';
import { templateToWireJsonText } from '../lib/exportTemplate';
import { copyTextToClipboard } from '../lib/clipboard';
import { EmailTemplate } from '../types/template';

interface JsonViewerProps {
  template: EmailTemplate | null;
  onClose: () => void;
  onNotice: (message: string, kind: 'info' | 'warning') => void;
}

/**
 * Read-only JSON inspector showing exactly the payload that Copy JSON puts on
 * the clipboard and that export writes to disk, so a save can be verified
 * without leaving the editor.
 */
export function JsonViewer({ template, onClose, onNotice }: JsonViewerProps): ReactElement | null {
  const templateId = template?._id ?? null;

  // Close on Escape, and lock background scroll while open.
  useEffect(() => {
    if (!templateId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [templateId, onClose]);

  if (!template) return null;
  const jsonText = templateToWireJsonText(template);

  const copy = async () => {
    const outcome = await copyTextToClipboard(jsonText);
    onNotice(
      outcome === 'failed'
        ? 'Clipboard copy was blocked; the JSON is still shown below for manual selection.'
        : 'JSON copied to the clipboard.',
      outcome === 'failed' ? 'warning' : 'info'
    );
  };

  return (
    <div
      className="json-viewer-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Template JSON"
      onClick={(event) => {
        // Only a click on the backdrop itself closes; clicks inside the panel
        // (text selection, Copy button) must not.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="json-viewer">
        <div className="json-viewer-header">
          <h2 className="panel-title">Exported JSON · {template.name}</h2>
          <div className="json-viewer-actions">
            <button type="button" className="btn btn-primary" onClick={copy}>
              Copy JSON
            </button>
            <button
              type="button"
              className="btn json-close-btn"
              aria-label="Close JSON viewer (Esc)"
              title="Close (Esc)"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </div>
        <pre className="json-viewer-body">{jsonText}</pre>
        <div className="json-viewer-footer">
          <span className="panel-hint">
            Close with the × button, the Esc key, or a click on the dark area around the box.
          </span>
        </div>
      </div>
    </div>
  );
}
