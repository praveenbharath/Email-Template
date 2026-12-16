# Drag-and-Drop Email Template Editor

A Mailchimp-inspired, single-page email template editor built with **React + TypeScript only**
(no plain JavaScript source files, no backend). It loads the supplied
`user_templates.json`, lets you edit templates visually or through HTML/CSS, keeps a live
preview in sync with both editing modes, and exports back to the same JSON schema.

## Setup and run

```bash
npm install
npm start       # dev server at http://localhost:3000
npm test        # unit tests (CRA/Jest, runs headless with CI=true)
npm run build   # production bundle in build/
```

Node 16+ recommended (Create React App 5 / TypeScript 4.9 toolchain).

### Loading the supplied data

The bundled sample data lives in two places:

- `src/data/userTemplates.json` — imported at startup; the app always boots with these 10 templates.
- `public/user_templates.json` — byte-identical copy for reference and re-import.

To load a different file, use **Import JSON…** in the toolbar and pick any JSON file shaped
like the supplied one (a template array, or a single template object). Imported templates are
validated and normalized, then appended to the list and selected.

## Features

- Template selector with search/filter and **Create new template** (name, description, category, org id).
- Drag-and-drop canvas: drag palette blocks in, reorder blocks by dragging, duplicate, remove.
- Palette with Header, Paragraph, Image, Button, Divider, Column, and Raw HTML.
- Properties inspector: text for header/paragraph/column, source URL + alt text for images,
  label + destination URL for buttons (stored as `Label|URL`), markup for raw HTML, plus
  template metadata (name, description, status, category, tags).
- HTML/CSS editing mode with Apply actions that write back into template state.
- Live preview rendered in a sandboxed iframe, with desktop (600px) / mobile (375px) widths
  and a toggle that resolves `{{firstName}}`-style placeholders with sample variables.
- Undo/redo (50-step history), notices/warnings strip, and export actions:
  download the current template, download the whole collection, or copy JSON to the clipboard.

## Architecture and key decisions

```
src/
  types/template.ts        typed domain model (EmailTemplate, TemplateBlock, metadata, Mongo wrappers)
  data/userTemplates.json  bundled copy of the supplied JSON
  lib/
    normalize.ts           untrusted JSON -> EmailTemplate[]; never throws, collects notices
    blocks.ts              block factories, block <-> HTML mapping (both directions), button parsing
    render.ts              preview document builder (table-based email wrapper + CSS)
    cssScope.ts            scopes template CSS to .canvas-scope so editor UI is unaffected
    sanitize.ts            HTML/CSS sanitization (tags, event handlers, javascript: URLs, CSS escapes)
    clipboard.ts           clipboard copy with hidden-textarea fallback for non-secure contexts
    exportTemplate.ts      template -> supplied JSON schema, version bump, downloads
  state/editorStore.ts     single typed reducer + undo/redo history
  components/
    TemplateSelector.tsx   list, search, create-from-scratch form
    BlockPalette.tsx       draggable block cards (HTML5 drag sources)
    EmailCanvas.tsx        canvas: drop targets, reorder, duplicate/remove, scoped-CSS rendering
    Inspector.tsx          template + block property editors
    CodeEditor.tsx         HTML/CSS tabs with Apply
    PreviewPane.tsx        sandboxed iframe preview, desktop/mobile, variable resolution
    Toolbar.tsx            undo/redo, import/export/copy actions
    JsonViewer.tsx         modal showing the exact export payload
    Notices.tsx            warnings/errors from load/import/apply
```

Decisions worth calling out:

- **One state store.** A single reducer owns templates, selection, and history. Visual edits,
  code edits, and export all read/write that store, which is what makes the three views consistent
  by construction rather than by coordination code.
- **No drag-and-drop dependency.** The interaction uses the native HTML5 drag-and-drop API with
  typed data-transfer payload keys. This keeps the runtime dependency list unchanged and works
  with the CRA toolchain as-is.
- **Preview fidelity over editor fidelity.** The preview renders a complete HTML document with the
  template's CSS as written (sanitized), wrapped in the classic table-based email layout, so what
  you see approximates what an email client receives. The canvas renders the same block markup but
  inside editor chrome.

## How visual blocks map to the JSON schema

Every block in the supplied data is `{ "type": ..., "text": ... }`. The editor keeps that wire
format and adds only what it needs internally:

| Block type | JSON representation | Editor fields |
| --- | --- | --- |
| header | `{ type: "header", text: "Title" }` | text |
| paragraph | `{ type: "paragraph", text: "Copy" }` | text (newlines render as `<br />`) |
| image | `{ type: "image", text: "<url>" }` | source URL, alt text |
| button | `{ type: "button", text: "Label|URL" }` | label, destination URL |
| divider | `{ type: "divider", text: "" }` | none |
| column | `{ type: "column", text: "Cell copy" }` | text |
| rawHtml | `{ type: "rawHtml", text: "<div>…</div>" }` | HTML source |

Internally each block also carries an `id` used for selection, drag payloads, and React keys;
`id` is dropped on export. Image blocks may carry `alt`, which is preserved on export because the
schema tolerates extra keys. Consecutive `column` blocks are grouped into a `.columns` container
when rendering, so the supplied stylesheet's `.column { width:50% }` two-up layout works as intended.
Unknown block types from imported data survive a load/export round trip and render as escaped text.

On export (`templateToWireJson`), blocks are written back as `{ type, text }` (+ `alt` for images),
`version.$numberLong` is incremented, `updatedAt` timestamps are refreshed, and every modeled
metadata field (`category`, `tags`, `ownership`, timestamps) plus passthrough fields (`_class`,
`assetId`, `folderId`, `orgId`) are preserved.

## Synchronization: visual editor, code editor, preview, and JSON

1. **Visual edit → state.** Palette drops, canvas drags, duplicate/remove, and inspector edits all
   dispatch typed reducer actions that mutate the selected template's `blocks`/`styles`/metadata.
2. **Code edit → state.** The HTML tab shows the template's body markup generated from its blocks.
   Apply HTML parses that markup with `DOMParser` and maps recognized nodes (`h1`, `p`, `img`,
   `a.button`, `div.divider`, `.columns`/`.column` groups) back into typed blocks; unrecognized
   nodes become rawHtml blocks so no content is lost. Apply CSS commits the stylesheet string.
   Both actions push onto the undo stack like any visual edit.
3. **State → preview.** The preview iframe's document is regenerated from template state on every
   render (blocks + sanitized CSS), so canvas and code changes are reflected immediately. The code
   editors re-seed from state whenever the template changes and the textarea is not focused, which
   is the visual → code direction of the sync.
4. **State → JSON.** Export/clipboard actions serialize the current templates, so the JSON always
   matches what the editors show. The View JSON modal displays the exact payload being copied or
   downloaded.

## Creating a template from scratch

Create new template opens a small form (name, description, category, org id). Submitting builds a
template with a fresh `_id`, `status: "DRAFT"`, `version: { $numberLong: "1" }`, empty blocks, an
email-appropriate default stylesheet (typography, `a.button`, `.divider`, `.footer`, `.columns`),
and current timestamps for `createdAt`/`updatedAt` plus ownership metadata. The new template is
selected immediately; blocks are then added by dragging from the palette.

## Security approach for rawHtml and CSS

Untrusted content is handled with layered defenses:

- **Sandboxed preview.** The preview renders in an `<iframe sandbox="">`, which disables script
  execution, forms, popups, and same-origin access. Even markup that evaded sanitization could not
  run script or touch the editor's origin.
- **HTML sanitization.** `sanitizeHtml` parses raw fragments with `DOMParser`, removes
  script-capable elements (`script`, `iframe`, `object`, `embed`, `link`, `meta`, `base`, `form`
  and friends), strips `on*` inline event handlers and `srcdoc`, and rewrites `href`/`src` values
  that use `javascript:`/`vbscript:`/non-image `data:` URLs to `#`. Button destinations are
  normalized to real http(s) links before rendering anchors.
- **CSS sanitization and scoping.** Stylesheets are stripped of `</style` breakouts,
  `expression(`, `behavior:`, and `-moz-binding`. For the canvas only, every selector is rewritten
  under `.canvas-scope` (with `body`/`html` mapped to the canvas body container), so a template's
  `body { ... }` or `p { ... }` rules cannot restyle or disrupt the editor UI. The preview iframe
  receives the sanitized CSS verbatim, matching real email rendering.
- **No eval-style sinks.** User markup reaches the DOM only through the sanitizers above or inside
  the sandboxed iframe; the app never executes imported strings.

## Data handling and malformed input

`parseTemplatesJson` accepts a JSON array, a single template object, or an object with a
`templates` array. Parsing failures, non-object entries, blocks missing `type`, blocks that are
not objects, missing `blocks` arrays, and unknown block types never throw; templates and blocks
that cannot be salvaged are skipped, everything recoverable is coerced (missing names get
placeholder names, missing styles default to empty strings), and each problem is surfaced as a
dismissible notice in the UI. Extra fields on templates and metadata pass through load/export
unchanged.

## Limitations and trade-offs

- Drag-and-drop uses the native HTML5 API; fine for desktop, but touch drag support is not
  implemented, so tablets get the click-to-append fallback rather than finger dragging.
- The HTML editor edits the template's body markup only (the block-generated representation),
  not a full email document; document-level wrappers are intentionally owned by the renderer.
- Round-tripping authored HTML is best-effort: recognized structures become typed blocks, anything
  else becomes rawHtml, which preserves content but loses per-block editing for that markup.
- Button state is a single `Label|URL` string, matching the supplied schema; richer per-block
  styling properties would require extending that schema.
- Undo history is capped at 50 snapshots and is not persisted; reloading the page resets state,
  since there is no backend and persistence is limited to JSON import/export.
- CSS scoping uses a small purpose-built rewriter rather than a full CSSOM pass; exotic stylesheets
  are preserved verbatim (sanitized) rather than perfectly rewritten.
- Email-client compatibility uses table-based wrapping and the template's own CSS; full CSS
  inlining (e.g., for Gmail) is not performed.
