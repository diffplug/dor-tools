// What a host gives a viewer it runs: a run's key, and the child arguments
// that send what the viewer tells its host to its standard output.
import { fileURLToPath } from 'node:url';

export const RUN_KEY = 'Kx7_-Kx7_-Kx7_-Kx7_-Kx';
export const TERMINAL_TO_STDOUT = ['--import', fileURLToPath(new URL('./terminal-to-stdout.mjs', import.meta.url))];
export const HOST_ENV = { ...process.env, DOR_TOOL_KEY: RUN_KEY };
/** `output` with the key gone from every message that carries it, as a host reads them. */
export const unkeyed = output => output.replaceAll(`;${RUN_KEY}\x07`, '\x07');
