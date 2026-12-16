import { LoadNotice } from '../types/template';
import type { ReactElement } from 'react';

interface NoticesProps {
  notices: LoadNotice[];
  onDismiss: (noticeId: string) => void;
}

/** Inline feedback strip for load/import warnings and errors. */
export function Notices({ notices, onDismiss }: NoticesProps): ReactElement | null {
  if (notices.length === 0) return null;
  return (
    <div className="notices" role="status" aria-live="polite">
      {notices.map((entry) => (
        <div key={entry.id} className={`notice notice-${entry.kind}`}>
          <span>{entry.message}</span>
          <button type="button" className="notice-dismiss" onClick={() => onDismiss(entry.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
