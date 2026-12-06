// What a host gives a viewer it runs: a run's key, and the child arguments
// that send what the viewer tells its host to its standard output.
export const RUN_KEY = 'Kx7_-Kx7_-Kx7_-Kx7_-Kx';
// A URL, since `--import` reads a Windows path's drive as a scheme.
export const TERMINAL_TO_STDOUT = ['--import', new URL('./terminal-to-stdout.mjs', import.meta.url).href];
export const HOST_ENV = { ...process.env, DOR_TOOL_KEY: RUN_KEY };
/** `output` with the key gone from every message that carries it, as a host reads them. */
export const unkeyed = output => output.replaceAll(`;${RUN_KEY}\x1b\\`, '\x1b\\');
