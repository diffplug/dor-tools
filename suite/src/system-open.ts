import { spawn } from 'node:child_process';
import { basename, dirname, extname, win32 } from 'node:path';

export type SystemOpenResult = { ok: true } | { ok: false; error: string };
/** Hands a canonical path to the operating system: `reveal` shows it selected
 * in the file manager, otherwise it opens in its default app. Never open a
 * folder: on macOS an application bundle is one, and opening it runs it. */
export type SystemOpen = (path: string, reveal: boolean) => Promise<SystemOpenResult>;

/** What this platform calls its file manager, for the page's menu. */
export function fileManagerName(platform: NodeJS.Platform = process.platform): string {
  return platform === 'darwin' ? 'Finder' : platform === 'win32' ? 'File Explorer' : 'File Manager';
}

/** Types whose default app shows them rather than running them. A page or an
 * SVG runs its script, and an older Office file may hold macros, so neither is here. */
const DOCUMENTS = new Set(('txt md markdown log csv tsv json yaml yml toml pdf rtf docx xlsx pptx odt ods odp '
  + 'png jpg jpeg gif webp avif bmp tif tiff ico heic mp3 m4a aac wav flac ogg opus mp4 m4v mov webm mkv avi').split(' '));

/** Whether opening the file `path`, of `mode`, may run it: its type is not a
 * known document's, or it is marked executable, which Windows has no bit for. */
export function mayRun(path: string, mode: number, platform: NodeJS.Platform = process.platform): boolean {
  return !DOCUMENTS.has(extname(path).slice(1).toLowerCase()) || (platform !== 'win32' && (mode & 0o111) !== 0);
}

/** The file name for a prompt, with the invisible characters that could
 * reorder or hide part of it, such as its extension, spelled out. */
export function promptName(path: string): string {
  return basename(path).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, char => `<U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}>`);
}

/** The command that opens or reveals the absolute `path` on `platform`. The
 * path is always one whole argument, and absolute, so never read as a flag. */
export function systemOpenCommand(path: string, reveal: boolean, platform: NodeJS.Platform = process.platform): { file: string; args: string[] } {
  if (platform === 'darwin') return { file: '/usr/bin/open', args: reveal ? ['-R', path] : [path] };
  if (platform === 'win32') {
    // Explorer reads its own command line, where `/select,` must lead the
    // quoted path; a Windows path holds no `"`. It exits 1 even on success.
    const file = win32.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe');
    return { file, args: [reveal ? `/select,"${path}"` : `"${path}"`] };
  }
  // xdg-open has no reveal: show the folder that holds it.
  return { file: 'xdg-open', args: [reveal ? dirname(path) : path] };
}

/** Explorer splits its command line at commas and runs a file it is handed, so
 * a folder named `x,` could turn a reveal into a launch. */
export const explorerTakes = (path: string): boolean => !path.includes(',');

/** How long to wait for the opener to fail before calling it launched. */
const SETTLE_MS = 5000;

/** Runs the platform's opener, detached so the app it starts outlives this Tool. */
export const systemOpen: SystemOpen = (path, reveal) => new Promise(resolve => {
  const windows = process.platform === 'win32';
  if (windows && !explorerTakes(path)) return resolve({ ok: false, error: 'File Explorer cannot take a path with a comma' });
  const { file, args } = systemOpenCommand(path, reveal);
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
