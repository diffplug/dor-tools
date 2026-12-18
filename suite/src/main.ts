// `node dist/main.js <kind> <target>`: a built-in Tool run from this package as
// a user Tool (its `dormouse.yml`), doing what `dor __view-<kind> <target>`
// does for the bundled one.
import { BUILTIN_HANDLERS, builtinHandler } from './file-viewer-format.js';
import { runFileViewer, runFolderViewer } from './runtime.js';

const [kind, target, ...rest] = process.argv.slice(2);
const builtin = builtinHandler('kind', kind);
if (!builtin || target === undefined || rest.length) {
  process.stderr.write(`usage: node dist/main.js <${BUILTIN_HANDLERS.map(handler => handler.kind).join('|')}> <target>\n`);
  process.exitCode = 2;
} else {
  try {
    await (builtin.opens === 'folder' ? runFolderViewer(target) : runFileViewer(target, builtin.format));
  } catch (error) {
    process.stderr.write(`Error: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
