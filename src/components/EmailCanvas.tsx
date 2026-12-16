import { useMemo, useRef, useState } from 'react';
import type { Dispatch, DragEvent, ReactElement } from 'react';
import { MOVE_BLOCK_MIME, NEW_BLOCK_MIME } from './BlockPalette';
import { BASE_CANVAS_CSS, parseButtonValue } from '../lib/blocks';
import { scopeCssForCanvas } from '../lib/cssScope';
import { safeHref, sanitizeHtml } from '../lib/sanitize';
import {
  EmailTemplate,
  KnownBlockType,
  TemplateBlock,
} from '../types/template';
import { EditorAction } from '../state/editorStore';

interface EmailCanvasProps {
  template: EmailTemplate | null;
  selectedBlockId: string | null;
  dispatch: Dispatch<EditorAction>;
}

interface BlockRow {
  block: TemplateBlock;
}

interface ColumnGroupRow {
  group: TemplateBlock[];
}

type CanvasRow = BlockRow | ColumnGroupRow;

/**
 * Visual canvas.
 *
 * Rendering mirrors lib/blocks.ts so what you edit here is what the preview
 * and the exported HTML show. Template CSS is injected after being scoped to
 * `.canvas-scope` (see lib/cssScope.ts), so `body { ... }` or `p { ... }`
 * rules style the canvas copy without leaking into the editor chrome.
 *
 * Drag-and-drop uses the native HTML5 API: palette cards carry the new block
 * type, canvas blocks carry their id, and the container computes the insertion
 * index from the pointer position relative to each block's midpoint.
 */
export function EmailCanvas({ template, selectedBlockId, dispatch }: EmailCanvasProps): ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const scopedCss = useMemo(
    () => `${BASE_CANVAS_CSS}\n${template ? scopeCssForCanvas(template.styles) : ''}`,
    [template?.styles] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const rows = useMemo<CanvasRow[]>(() => {
    if (!template) return [];
    const result: CanvasRow[] = [];
    let columnRun: TemplateBlock[] = [];
    const flush = () => {
      if (columnRun.length > 0) {
        result.push({ group: columnRun });
        columnRun = [];
      }
    };
    template.blocks.forEach((block) => {
      if (block.type === 'column') {
        columnRun.push(block);
        return;
      }
      flush();
      result.push({ block });
    });
    flush();
    return result;
  }, [template?.blocks]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Sanitizing rawHtml parses a full DOM per block; doing it on every render
   * for every block is the canvas's main hot spot, so results are memoized
   * per block id and only recomputed when the block list changes.
   */
  const sanitizedRawHtml = useMemo(() => {
    const map = new Map<string, string>();
    template?.blocks.forEach((block) => {
      if (block.type === 'rawHtml') {
        map.set(block.id, sanitizeHtml(block.text));
      }
    });
    return map;
  }, [template?.blocks]); // eslint-disable-line react-hooks/exhaustive-deps

  const insertionIndexFromEvent = (event: DragEvent<HTMLDivElement>): number => {
    const container = containerRef.current;
    if (!container || !template) return template?.blocks.length ?? 0;
    const elements = Array.from(
      container.querySelectorAll<HTMLElement>('[data-block-id]')
    );
    let index = template.blocks.length;
    elements.forEach((element) => {
      const bounds = element.getBoundingClientRect();
      if (event.clientY < bounds.top + bounds.height / 2) {
        const blockIndex = template.blocks.findIndex(
          (block) => block.id === element.dataset.blockId
        );
        if (blockIndex !== -1 && blockIndex < index) {
          index = blockIndex;
        }
      }
    });
    return index;
  };

  if (!template) {
    return (
      <section className="panel canvas-panel" aria-label="Email canvas">
        <h2 className="panel-title">Canvas</h2>
        <p className="panel-hint">Select or create a template to start editing.</p>
      </section>
    );
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes(NEW_BLOCK_MIME) && !event.dataTransfer.types.includes(MOVE_BLOCK_MIME)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDropIndex(insertionIndexFromEvent(event));
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const index = insertionIndexFromEvent(event);
    setDropIndex(null);

    const newType = event.dataTransfer.getData(NEW_BLOCK_MIME);
    const movedId = event.dataTransfer.getData(MOVE_BLOCK_MIME);
    if (newType) {
      dispatch({ kind: 'addBlock', blockType: newType as KnownBlockType, index });
      return;
    }
    if (movedId) {
      const from = template.blocks.findIndex((block) => block.id === movedId);
      // Dropping a block onto its own slot should not move it.
      const adjusted = from !== -1 && from < index ? index - 1 : index;
      dispatch({ kind: 'moveBlock', blockId: movedId, index: adjusted });
    }
  };

  const renderBlockBody = (block: TemplateBlock): ReactElement => {
    switch (block.type) {
      case 'header':
        return <h1>{block.text}</h1>;
      case 'paragraph':
        return <p>{block.text}</p>;
      case 'image':
        return <img src={safeHref(block.text)} alt={block.alt ?? ''} />;
      case 'button': {
        const { label } = parseButtonValue(block.text);
        return (
          <div className="button-row">
            <a
              className="button"
              href="#"
              onClick={(event) => event.preventDefault()}
            >
              {label}
            </a>
          </div>
        );
      }
      case 'divider':
        return <div className="divider" />;
      case 'column':
        return <p>{block.text}</p>;
      case 'rawHtml':
        return (
          <div
            className="raw-html-host"
            // Sanitized once per block-list revision (memoized above).
            dangerouslySetInnerHTML={{ __html: sanitizedRawHtml.get(block.id) ?? '' }}
          />
        );
      default:
        return <div className="unknown-block-host">{block.text}</div>;
    }
  };

  const renderBlockShell = (block: TemplateBlock): ReactElement => {
    const isSelected = block.id === selectedBlockId;
    const label =
      block.type === 'rawHtml'
        ? 'Raw HTML'
        : block.type.charAt(0).toUpperCase() + block.type.slice(1);
    return (
      <div
        key={block.id}
        data-block-id={block.id}
        className={`block-shell${isSelected ? ' is-selected' : ''}`}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData(MOVE_BLOCK_MIME, block.id);
          event.dataTransfer.setData('text/plain', block.id);
          event.dataTransfer.effectAllowed = 'move';
        }}
        onClick={() => dispatch({ kind: 'selectBlock', blockId: block.id })}
      >
        <div className="block-shell-bar">
          <span className="block-shell-label">{label}</span>
          <span className="block-shell-actions">
            <button
              type="button"
              className="btn btn-mini"
              title="Duplicate block"
              onClick={(event) => {
                event.stopPropagation();
                dispatch({ kind: 'duplicateBlock', blockId: block.id });
              }}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="btn btn-mini btn-danger"
              title="Remove block"
              onClick={(event) => {
                event.stopPropagation();
                dispatch({ kind: 'removeBlock', blockId: block.id });
              }}
            >
              Remove
            </button>
          </span>
        </div>
        <div className="block-shell-body">{renderBlockBody(block)}</div>
      </div>
    );
  };

  const dropIndicatorBefore = (blockIndex: number): boolean =>
    dropIndex !== null && dropIndex === blockIndex;

  let renderedIndex = 0;

  return (
    <section className="panel canvas-panel" aria-label="Email canvas">
      <h2 className="panel-title">
        Canvas · {template.name}
      </h2>
      <style dangerouslySetInnerHTML={{ __html: scopedCss }} />
      <div
        className="canvas-drop-zone canvas-scope"
        ref={containerRef}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onDragLeave={() => setDropIndex(null)}
      >
        <div className="canvas-body">
          {rows.map((row) => {
            const currentIndex = renderedIndex;
            if ('group' in row) {
              renderedIndex += row.group.length;
              return (
                <div key={row.group[0].id} className="columns columns-host">
                  {row.group.map((block, offset) => (
                    <div key={block.id} className="column column-host">
                      {renderBlockShell(block)}
                    </div>
                  ))}
                </div>
              );
            }
            renderedIndex += 1;
            return (
              <div key={row.block.id} className="canvas-row">
                {dropIndicatorBefore(currentIndex) && <div className="drop-indicator" />}
                {renderBlockShell(row.block)}
              </div>
            );
          })}
          {dropIndicatorBefore(template.blocks.length) && <div className="drop-indicator" />}
          {template.blocks.length === 0 && (
            <p className="canvas-empty">
              This template has no blocks yet. Drag a component from the palette on the left, or
              click one to append it.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
