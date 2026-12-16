import { BLOCK_DEFINITIONS } from '../lib/blocks';
import type { ReactElement } from 'react';
import { KnownBlockType } from '../types/template';

export const NEW_BLOCK_MIME = 'application/x-email-new-block';
export const MOVE_BLOCK_MIME = 'application/x-email-move-block';

/** Short glyphs shown on palette cards and reused for canvas labels. */
export const BLOCK_ICONS: Record<string, string> = {
  header: 'H1',
  paragraph: '¶',
  image: 'IMG',
  button: 'BTN',
  divider: '──',
  column: '▤▤',
  rawHtml: '</>',
};

interface BlockPaletteProps {
  onAddBlock: (type: KnownBlockType) => void;
}

/**
 * Component palette. Cards are HTML5 drag sources (payload carries the block
 * type); clicking a card appends the block at the end of the canvas as a
 * keyboard/mouse-friendly fallback.
 */
export function BlockPalette({ onAddBlock }: BlockPaletteProps): ReactElement {
  return (
    <section className="panel palette-panel" aria-label="Content blocks">
      <h2 className="panel-title">Content blocks</h2>
      <p className="panel-hint">Drag onto the canvas, or click to append.</p>
      <ul className="palette-list">
        {BLOCK_DEFINITIONS.map((definition) => (
          <li key={definition.type}>
            <button
              type="button"
              className="palette-card"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData(NEW_BLOCK_MIME, definition.type);
                event.dataTransfer.setData('text/plain', definition.type);
                event.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => onAddBlock(definition.type)}
              title={`Add ${definition.label}`}
            >
              <span className="palette-card-icon" aria-hidden="true">
                {BLOCK_ICONS[definition.type] ?? '●'}
              </span>
              <span className="palette-card-text">
                <span className="palette-card-label">{definition.label}</span>
                <span className="palette-card-hint">{definition.hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
