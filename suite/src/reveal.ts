import { spawn } from 'node:child_process';
import { dirname, win32 } from 'node:path';

export type RevealResult = { ok: true } | { ok: false; error: string };
/** Shows a canonical path selected in the file manager. Never opens it: the
 * system would run a program, a script, or an application bundle, which on
 * macOS is a folder, and the folder shown may be one a stranger wrote. */
export type Reveal = (path: string) => Promise<RevealResult>;

/** What this platform calls its file manager, for the page's menu. */
export function fileManagerName(platform: NodeJS.Platform = process.platform): string {
  return platform === 'darwin' ? 'Finder' : platform === 'win32' ? 'File Explorer' : 'File Manager';
}

/** The command that reveals the absolute `path` on `platform`. The path is
 * always one whole argument, and absolute, so never read as a flag. */
export function revealCommand(path: string, platform: NodeJS.Platform = process.platform): { file: string; args: string[] } {
  if (platform === 'darwin') return { file: '/usr/bin/open', args: ['-R', path] };
  if (platform === 'win32') {
    // Explorer reads its own command line, where `/select,` must lead the
    // quoted path; a Windows path holds no `"`. It exits 1 even on success.
    return { file: win32.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe'), args: [`/select,"${path}"`] };
  }
  // xdg-open has no reveal: show the folder that holds it.
  return { file: 'xdg-open', args: [dirname(path)] };
}

/** How long to wait for the command to fail before calling it launched. */
const SETTLE_MS = 5000;

/** Runs the platform's command, detached so the file manager outlives this Tool. */
export const reveal: Reveal = path => new Promise(resolve => {
  const { file, args } = revealCommand(path);
  const windows = process.platform === 'win32';
  let stderr = '';
  const child = spawn(file, args, { detached: true, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true, windowsVerbatimArguments: windows });
  const timer = setTimeout(() => { child.unref(); child.stderr?.destroy(); resolve({ ok: true }); }, SETTLE_MS);
  child.stderr?.setEncoding('utf8').on('data', (chunk: string) => { if (stderr.length < 1024) stderr += chunk; });
  child.once('error', error => { clearTimeout(timer); resolve({ ok: false, error: `Cannot run ${file}: ${error.message}` }); });
  child.once('exit', code => {
    clearTimeout(timer);
    resolve(windows || code === 0 ? { ok: true } : { ok: false, error: stderr.trim().split('\n')[0] || `${file} exited with ${code}` });
  });
});
