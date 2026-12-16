# Email Template Editor

This is a small email template builder I built with React and TypeScript. There is no backend
anywhere in the project. All the data comes from the `user_templates.json` file that was given
with the assignment, the whole app runs in the browser, and whatever you edit gets exported back
to the same JSON format.

The idea is simple. You pick a template (or make a new one), you edit it, and you can edit it in
whichever way is comfortable:

- drag blocks around on the canvas
- edit the generated HTML and CSS directly
- just look at the preview and see what changed

All three of those work off the same state, so they never disagree with each other.

## How to run it

You need Node 16 or above. Then:

```
npm install
npm start
```

That opens the app at http://localhost:3000.

Other commands, if you need them:

```
npm test          # runs the tests
npm run build     # creates the production build in build/
```

If you want to run the built version instead of the dev server, any static file server works.
I usually do `npx serve -s build`.

### About the JSON file

The original file is in the repo as `public/user_templates.json`. A copy of it sits at
`src/data/userTemplates.json` and that copy is what the app loads when it starts, so you get all
ten templates on the first screen without doing anything.

If you want to load a different file, there is an **Import JSON…** button in the toolbar. It
accepts an array of templates or a single template object. The file gets checked and cleaned
before the templates are added to the list, and anything odd shows up as a warning message at
the top of the screen instead of the app crashing.

For getting data out, the toolbar has buttons to download the current template, download the
whole collection, copy the JSON to the clipboard, or open a "View JSON" popup that shows the exact
JSON you are about to copy or download. I added that popup mostly for checking my own export
while developing, but it is useful for the demo too.

## What the app looks like

The layout has three columns.

Left side: the template list with a search box, and a palette of blocks you can drag onto the
canvas. The block types are header, paragraph, image, button, divider, column, and raw HTML.

Middle: the canvas. You drag blocks in from the palette, drag them up and down to reorder them,
and duplicate or delete them with small buttons on each block.

Right side: the inspector (edit the selected block's fields, or the template's name, tags and
other metadata), the HTML/CSS editor, and the preview. The preview is an iframe with desktop and
mobile widths and a toggle that fills in `{{firstName}}` type placeholders so you can see what the
email looks like with real values.

Top: undo/redo plus all the import and export buttons mentioned above.

## How the code is organised

```
src/
  types/template.ts        the TypeScript types for templates and blocks
  data/userTemplates.json  bundled copy of the supplied JSON
  state/editorStore.ts     one reducer that holds templates, selection and undo history
  lib/
    normalize.ts           turns imported JSON into templates, collects problems as notices
    blocks.ts              creates blocks, converts blocks to HTML and HTML back to blocks
    render.ts              builds the full HTML document for the preview
    cssScope.ts            rewrites the template's CSS so it stays inside the canvas
    sanitize.ts            strips scripts, on* handlers, javascript: urls etc.
    clipboard.ts           clipboard copy with a fallback
    exportTemplate.ts      writes a template back to the supplied JSON schema
  components/
    TemplateSelector.tsx
    BlockPalette.tsx
    EmailCanvas.tsx
    Inspector.tsx
    CodeEditor.tsx
    PreviewPane.tsx
    Toolbar.tsx
    JsonViewer.tsx
    Notices.tsx
```

## Some decisions I made and why

**One reducer for everything.** Early on it would have been easy to keep canvas state in one
component and editor state somewhere else, and then write code to push changes between them. I
did not want that. Templates, the currently selected block, and the undo history all live in one
store, and every edit, visual or code, goes through it. That is the reason the canvas, the code
tabs and the preview never disagree. There is no syncing code because there is nothing to sync.

**Native drag and drop instead of a library.** The HTML5 drag and drop API was enough here. It
kept the dependency list the same as the default CRA one, which I preferred over pulling in a
DnD library for what is basically "drag this card onto that list".

**The preview renders a real email document.** It is not a div with some styles. The preview
iframe gets a complete HTML page with the template's CSS in it, wrapped in the old table-based
layout that email clients still expect. It is not pixel-perfect for every client, but it is much
closer to reality than rendering the blocks as plain React elements.

**Imported JSON is treated as untrusted.** Nothing in the parser throws. Bad entries are skipped,
anything usable is kept with sensible defaults, and every problem becomes a notice the user can
dismiss. Raw HTML from templates is sanitized before it goes anywhere near the DOM, and the
preview iframe is sandboxed with no permissions, so even if something slipped through the
sanitizer it still could not run script. The template CSS also gets its selectors rewritten under
a canvas class before it is used inside the editor page, otherwise a template with `body {...}`
rules would restyle the whole app.

## How blocks map to the JSON

In the supplied file every block is just `{ "type": ..., "text": ... }`. I kept that exact shape
as the wire format, since round-tripping the file without churn was a requirement.

- header: `text` is the heading
- paragraph: `text` is the copy, newlines become `<br />`
- image: `text` holds the image URL, and there is an optional `alt` next to it
- button: `text` is `Label|URL` in one string, because that is how the file stores buttons
- divider: `text` is empty
- column: `text` is the cell content. Consecutive column blocks are rendered side by side so the
  `.column { width: 50% }` rules from the supplied stylesheet actually do something
- rawHtml: `text` is the HTML source

Inside the app each block also has an `id`, which is needed for selection, dragging and React
keys. The id is stripped out again on export. Block types the app does not know about are not
thrown away, they load and export unchanged.

On export, metadata is preserved the way it came in (`category`, `tags`, `ownership`, `_class`,
`assetId`, `folderId`, `orgId`, timestamps and any other extra fields), the version counter is
bumped and `updatedAt` is refreshed.

## How visual editing, code editing and preview stay in step

Visual edits (dragging, duplicating, inspector fields) dispatch reducer actions that change the
selected template.

The HTML tab is generated from the template's blocks. When you press Apply, the markup is parsed
and mapped back into blocks: headings, paragraphs, images, buttons and columns become the proper
block types again, and anything the parser does not recognise becomes a rawHtml block. That way
nothing gets lost even when the round trip is not clean. Apply CSS just stores the stylesheet
string. Both Apply actions land on the same undo stack as visual edits, so undo behaves the same
no matter where the edit came from.

The preview rebuilds its iframe document from the template state on every render, so a change in
the canvas or the code tab shows up immediately. The code tab refreshes itself from state as long
as you are not typing in it at that moment, otherwise it would fight you mid-edit.

Export reads the same state, so the JSON is always whatever the editors currently show.

## Creating a template from scratch

The create button opens a small form for name, description, category and org id. On submit the
app makes a template with a new `_id`, status `DRAFT`, version 1, no blocks, a basic default
stylesheet, current timestamps and the ownership fields filled in. It gets selected straight away
and you start dragging blocks in. Export works the same as for the loaded templates.

## Things I did not get to, or deliberately left out

- Touch drag support. The native drag and drop API is desktop only, so on a tablet the palette
  falls back to click-to-append.
- The HTML editor edits the block-generated body markup, not a whole email document. The document
  wrapper belongs to the renderer, which I think is the right split.
- Undo history is capped at 50 steps and lives in memory. Reload the page and state resets, since
  there is no backend. Saving means exporting JSON.
- Button label and URL share one string in the JSON. Splitting them into separate fields would
  mean changing the supplied schema, so I did not.
- CSS inlining for Gmail-style clients is not done. The preview uses the template's CSS directly.
