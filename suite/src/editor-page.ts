import { escapeHtml } from '@dor-tools/scaffold/shared';
import { pageHead } from './page-head.js';

// The editor pages load only their own scripts, workers, fonts, and images;
// the Markdown page renders document HTML through its own allowlist.
export const EDITOR_CSP = "default-src 'none'; script-src 'self' 'unsafe-inline'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'none'; object-src 'none'; media-src 'none'; base-uri 'none'; form-action 'none'";

const CONFIRM = '<dialog id="confirm"><form method="dialog"><h2>Discard unsaved changes?</h2><p>Reloading replaces your edits with the file on disk.</p><div><button value="cancel"><kbd>1</kbd> Keep edits</button><button value="discard"><kbd>2</kbd> Discard and reload</button></div></form></dialog>';

export function editorPage(name: string): string {
  return `${pageHead(name, '<link rel="stylesheet" href="assets/editor.css">')}<body>
<header><span id="filename" data-tip-text="${escapeHtml(name)}">${escapeHtml(name)}</span><span id="state" role="status">Loading…</span><button id="wrap" data-tip="Toggle word wrap" aria-pressed="false">Wrap</button><button id="reload" data-tip="Reload from disk">Reload</button><button id="save" aria-disabled="true" data-tip="Save [Cmd/Ctrl+S]">Save</button></header>
<div id="error" role="alert" hidden></div><main id="editor" aria-label="Code editor"></main><footer><span id="language"></span><span id="position"></span><span id="encoding">UTF-8</span></footer>
${CONFIRM}
<script type="module" src="assets/editor.js"></script></body></html>`;
}

/** The rich Markdown editor (docs/specs/dor-tools-suite.md -> Markdown editor);
 * the document arrives from `source` as JSON, never in this markup. */
export function markdownPage(name: string): string {
  return reactPage(name, 'markdown');
}

/** The image editor (docs/specs/dor-tools-suite.md -> Image editor); the
 * pixels arrive from `source`, never in this markup. */
export function imagePage(name: string): string {
  return reactPage(name, 'image');
}

/** A page whose script, `assets/<asset>.js`, renders into `#root`. */
function reactPage(name: string, asset: string): string {
  return `${pageHead(name, `<link rel="stylesheet" href="assets/${asset}.css">`)}<body>
<div id="root"></div>${CONFIRM}<script type="module" src="assets/${asset}.js"></script></body></html>`;
}
