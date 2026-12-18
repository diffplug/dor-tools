import { spawn } from 'node:child_process';
import { dirname, win32 } from 'node:path';

export type SystemOpenResult = { ok: true } | { ok: false; error: string };
/** Hands a canonical path to the operating system: `reveal` shows it selected
 * in the file manager, otherwise it opens in its default app (a folder in the
 * file manager). */
export type SystemOpen = (path: string, reveal: boolean) => Promise<SystemOpenResult>;

/** What this platform calls its file manager, for the page's menu. */
export function fileManagerName(platform: NodeJS.Platform = process.platform): string {
  return platform === 'darwin' ? 'Finder' : platform === 'win32' ? 'File Explorer' : 'File Manager';
}

/** The command that opens or reveals the absolute `path` on `platform`. The
 * path is always one whole argument, and absolute, so never read as a flag. */
export function systemOpenCommand(path: string, reveal: boolean, platform: NodeJS.Platform = process.platform):
{ file: string; args: string[]; verbatim?: boolean; exitCodes: boolean } {
  if (platform === 'darwin') return { file: '/usr/bin/open', args: reveal ? ['-R', path] : [path], exitCodes: true };
  if (platform === 'win32') {
    // Explorer reads its own command line, where `/select,` must lead the
    // quoted path; a Windows path holds no `"`. It exits 1 even on success.
    const file = win32.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe');
    return { file, args: [reveal ? `/select,"${path}"` : `"${path}"`], verbatim: true, exitCodes: false };
  }
  // xdg-open has no reveal: show the folder that holds it.
  return { file: 'xdg-open', args: [reveal ? dirname(path) : path], exitCodes: true };
}

/** How long to wait for the opener to fail before calling it launched. */
const SETTLE_MS = 5000;

/** Runs the platform's opener, detached so the app it starts outlives this Tool. */
export const systemOpen: SystemOpen = (path, reveal) => new Promise(resolve => {
  const { file, args, verbatim, exitCodes } = systemOpenCommand(path, reveal);
  let stderr = '';
  const child = spawn(file, args, { detached: true, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true, windowsVerbatimArguments: verbatim });
  const timer = setTimeout(() => { child.unref(); child.stderr?.destroy(); resolve({ ok: true }); }, SETTLE_MS);
  child.stderr?.setEncoding('utf8').on('data', (chunk: string) => { if (stderr.length < 1024) stderr += chunk; });
  child.once('error', error => { clearTimeout(timer); resolve({ ok: false, error: `Cannot run ${file}: ${error.message}` }); });
  child.once('exit', code => {
    clearTimeout(timer);
    resolve(!exitCodes || code === 0 ? { ok: true } : { ok: false, error: stderr.trim().split('\n')[0] || `${file} exited with ${code}` });
  });
});
